/**
 * « Écouter » uma resposta da IA: um só leitor para o app inteiro (ouvir
 * outra resposta pára a anterior). Lê por partes (padrão de voz em
 * streaming): a 1.ª parte é curta e é pedida logo, a seguinte é pedida
 * enquanto a atual toca — a voz começa em segundos, mesmo com a resposta
 * ainda a ser escrita (`streamAnswerSpeech`). Áudio de cada parte guardado em
 * memória (ouvir de novo não se paga duas vezes). Estado lido pelos botões
 * com `useAnswerSpeech(key)`; progresso (parágrafo lido) com
 * `subscribeSpeechProgress`.
 *
 * Controlo do leitor (mini-leitor da resposta):
 * - recuar / avançar 10 s (`seekAnswerSpeech`) atravessa as partes: as já
 *   tocadas ficam numa lista (voltar atrás toca a anterior do ponto certo);
 * - tempo decorrido (e total, quando todas as partes já têm duração) com
 *   `useSpeechClock`;
 * - volume (`setSpeechVolume`, guardado no aparelho; no iOS o sistema
 *   ignora o volume da página e só conta o do aparelho);
 * - áudio completo num só mp3 (`answerAudioBlob`) para descarregar —
 *   reaproveita as partes já pedidas.
 */
import { useSyncExternalStore } from "react";
import {
  synthesize,
  VoiceError,
  type VoiceErrorCode,
} from "../data/voiceService";
import {
  nextSpeechChunk,
  speechParagraphAt,
  speechParagraphs,
  type SpeechChunk,
  type SpeechParagraph,
  type VoiceLanguage,
} from "../domain/voiceText";
import { selectedVoice } from "../domain/voicePrefs";
import { readVoicePrefs } from "../data/voiceSettings";
import { joinMp3 } from "../domain/audioJoin";

export type SpeechPhase = "idle" | "loading" | "playing" | "paused" | "error";

type State = {
  key: string | null;
  phase: SpeechPhase;
  error: VoiceErrorCode | null;
};

/** Partes com áudio guardado (URLs de blob; as mais antigas saem). */
const CACHE_MAX = 32;

type Pending = { chunk: SpeechChunk; url: Promise<string> };

/** Leitura em curso de uma resposta (que pode ainda estar a crescer). */
type Session = {
  key: string;
  language: VoiceLanguage;
  voice: string;
  paragraphs: SpeechParagraph[];
  /** Resposta completa: depois do último parágrafo, acaba. */
  final: boolean;
  /** Próximo parágrafo ainda não pedido à voz. */
  cursor: number;
  /** Parte já pedida, à espera de tocar (só uma à frente). */
  next: Pending | null;
  /** Parte a tocar (ou pausada). */
  current: SpeechChunk | null;
  /** Partes já tocadas (ou a tocar), por ordem: recuar atravessa-as. */
  history: Played[];
  /** Posição de `current` em `history`. */
  index: number;
  /** Avanço que passou o fim da parte: a parte nova começa neste ponto (s). */
  carry: number;
  controller: AbortController;
};

type Played = { chunk: SpeechChunk; url: string; duration: number };

let state: State = { key: null, phase: "idle", error: null };
const listeners = new Set<() => void>();
const cache = new Map<string, string>();
let audio: HTMLAudioElement | null = null;
let session: Session | null = null;

/* Parágrafo a ser lido: para o destaque do texto. */
type ProgressListener = (key: string, paragraph: number) => void;
const progressListeners = new Set<ProgressListener>();

/* Relógio (tempo decorrido / total) para o mini-leitor. */
const clockListeners = new Set<() => void>();
function emitClock() {
  clockListeners.forEach((listener) => listener());
}

/* Volume da página (0–1), guardado no aparelho. */
const VOLUME_KEY = "biblos:ai-voice-volume";
let volume = readStoredVolume();
const volumeListeners = new Set<() => void>();

function readStoredVolume(): number {
  try {
    const raw = Number(localStorage.getItem(VOLUME_KEY));
    return localStorage.getItem(VOLUME_KEY) != null && Number.isFinite(raw)
      ? Math.min(1, Math.max(0, raw))
      : 1;
  } catch {
    return 1;
  }
}

function set(next: State) {
  state = next;
  listeners.forEach((listener) => listener());
}

function emitProgress() {
  const s = session;
  if (!audio || !s?.current) return;
  const fraction =
    Number.isFinite(audio.duration) && audio.duration
      ? audio.currentTime / audio.duration
      : 0;
  const paragraph = speechParagraphAt(s.current.segments, fraction);
  progressListeners.forEach((listener) => listener(s.key, paragraph));
}

/** Segue o parágrafo lido (a cada `timeupdate` e ao mudar de parte). */
export function subscribeSpeechProgress(listener: ProgressListener) {
  progressListeners.add(listener);
  return () => {
    progressListeners.delete(listener);
  };
}

function player(): HTMLAudioElement {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = "auto";
  audio.volume = volume;
  audio.addEventListener("ended", () => {
    const s = session;
    if (!s) return;
    /* Recuou para uma parte anterior: segue para a que já tinha tocado. */
    if (s.index < s.history.length - 1) {
      void playEntry(s, s.index + 1, 0, true);
      return;
    }
    s.current = null;
    pump();
  });
  audio.addEventListener("loadedmetadata", () => {
    const played = session?.history[session.index];
    if (played && audio && Number.isFinite(audio.duration)) played.duration = audio.duration;
    emitClock();
  });
  audio.addEventListener("pause", () => {
    if (state.phase === "playing" && !audio?.ended)
      set({ ...state, phase: "paused" });
  });
  audio.addEventListener("play", () => {
    if (state.key) set({ ...state, phase: "playing" });
  });
  audio.addEventListener("timeupdate", emitProgress);
  audio.addEventListener("seeked", emitProgress);
  audio.addEventListener("timeupdate", emitClock);
  audio.addEventListener("seeked", emitClock);
  audio.addEventListener("error", () => {
    /* Só um erro do áudio atual (o de um `src` já trocado vem com
       `audio.error` a null). */
    if (state.key && audio?.error && audio.getAttribute("src"))
      fail(state.key, new VoiceError("failed"));
  });
  return audio;
}

function remember(key: string, url: string) {
  cache.set(key, url);
  while (cache.size > CACHE_MAX) {
    const [oldest, oldUrl] = cache.entries().next().value as [string, string];
    cache.delete(oldest);
    URL.revokeObjectURL(oldUrl);
  }
}

/** Áudio de uma parte (da memória, ou pedido à voz). */
async function chunkAudio(
  s: Pick<Session, "voice" | "language"> & { controller: { signal: AbortSignal } },
  chunk: SpeechChunk,
): Promise<string> {
  const cacheKey = `${s.voice}|${s.language}|${chunk.text}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;
  const blob = await synthesize(
    chunk.text,
    s.language,
    s.voice,
    s.controller.signal,
  );
  const url = URL.createObjectURL(blob);
  remember(cacheKey, url);
  return url;
}

/**
 * Motor da leitura: pede a próxima parte (uma à frente) e, sem nada a tocar,
 * toca a que estiver pedida. Sem partes e resposta completa → acaba.
 */
function pump() {
  const s = session;
  if (!s) return;
  if (!s.next) {
    const taken = nextSpeechChunk(s.paragraphs, s.cursor, s.cursor === 0);
    if (taken) {
      s.cursor = taken.next;
      const url = chunkAudio(s, taken.chunk);
      /* Erro tratado ao tocar (evita « unhandled rejection » se ficar à
         espera atrás de uma pausa). */
      url.catch(() => {});
      s.next = { chunk: taken.chunk, url };
    }
  }
  if (s.current) return;
  if (s.next) {
    void playNext(s);
  } else if (s.final) {
    finish(s);
  } else if (state.phase !== "loading") {
    /* À espera do texto seguinte (a resposta ainda está a ser escrita). */
    set({ key: s.key, phase: "loading", error: null });
  }
}

async function playNext(s: Session) {
  const pending = s.next;
  if (!pending || s.current) return;
  s.next = null;
  s.current = pending.chunk;
  try {
    const url = await pending.url;
    if (session !== s) return;
    s.history.push({ chunk: pending.chunk, url, duration: NaN });
    const at = s.carry;
    s.carry = 0;
    await playEntry(s, s.history.length - 1, at, true);
    /* Já a tocar esta: pede a seguinte. */
    pump();
  } catch (err) {
    if (session !== s) return;
    fail(s.key, err);
  }
}

/**
 * Toca a parte `index` da lista já tocada, a partir de `at` segundos (< 0 =
 * a contar do fim). `resume` false: fica em pausa no ponto (estava pausado).
 */
async function playEntry(s: Session, index: number, at: number, resume: boolean) {
  const played = s.history[index];
  if (!played) return;
  s.index = index;
  s.current = played.chunk;
  const el = player();
  if (el.getAttribute("src") !== played.url) el.src = played.url;
  const place = () => {
    const end = Number.isFinite(el.duration) ? el.duration : 0;
    const target = at < 0 ? end + at : at;
    if (target > 0) el.currentTime = Math.max(0, Math.min(target, Math.max(0, end - 0.05)));
  };
  if (at !== 0) {
    if (el.readyState >= 1) place();
    else el.addEventListener("loadedmetadata", place, { once: true });
  }
  emitProgress();
  emitClock();
  if (resume) await el.play();
  else if (state.key) set({ ...state, phase: "paused" });
}

function finish(s: Session) {
  if (session !== s) return;
  session = null;
  set({ key: null, phase: "idle", error: null });
}

function fail(key: string, err: unknown) {
  session?.controller.abort();
  session = null;
  if (err instanceof DOMException && err.name === "AbortError") return;
  /* Leitura automática bloqueada pelo sistema (sem gesto): sem erro, o
     botão « Écouter » continua lá. */
  if (err instanceof DOMException && err.name === "NotAllowedError") {
    set({ key: null, phase: "idle", error: null });
    return;
  }
  set({
    key,
    phase: "error",
    error: err instanceof VoiceError ? err.code : "failed",
  });
}

/** Chave de uma resposta no leitor (botão « Écouter » e leitura automática). */
export function answerSpeechKey(
  anchors: string | undefined,
  exchangeId: number,
): string {
  return `${anchors ?? "study"}:${exchangeId}`;
}

/** Som vazio (WAV de 0 amostras): desbloqueia o leitor dentro de um gesto. */
const SILENCE =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

/**
 * Leitura automática: no toque de enviar, o leitor é « desbloqueado » (iOS e
 * alguns Android só deixam tocar áudio começado num gesto), para a resposta
 * poder tocar sozinha enquanto é escrita.
 */
export function primeAnswerSpeech(): void {
  if (state.key) return;
  const el = player();
  el.src = SILENCE;
  void el
    .play()
    .then(() => el.pause())
    .catch(() => {});
}

/** Pára a leitura (e os pedidos em curso). */
export function stopAnswerSpeech(): void {
  session?.controller.abort();
  session = null;
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
  if (state.key) set({ key: null, phase: "idle", error: null });
}

function startSession(
  key: string,
  answer: string,
  final: boolean,
  language: VoiceLanguage,
  voice: string,
) {
  stopAnswerSpeech();
  player();
  session = {
    key,
    language,
    voice,
    paragraphs: speechParagraphs(answer, final),
    final,
    cursor: 0,
    next: null,
    current: null,
    history: [],
    index: -1,
    carry: 0,
    controller: new AbortController(),
  };
  set({ key, phase: "loading", error: null });
  pump();
}

/**
 * Botão « Écouter » de uma resposta: lê / pausa / retoma; noutra resposta,
 * pára a atual e começa esta. `voice` omitida = a das preferências.
 */
export function toggleAnswerSpeech(
  key: string,
  answer: string,
  language: VoiceLanguage,
  voice: string = selectedVoice(readVoicePrefs()),
): void {
  if (state.key === key) {
    if (state.phase === "playing") return void audio?.pause();
    if (state.phase === "paused") return void audio?.play().catch(() => {});
    if (state.phase === "loading") return stopAnswerSpeech();
  }
  startSession(key, answer, true, language, voice);
}

/**
 * Leitura automática de uma resposta enquanto é escrita: `start` começa; as
 * chamadas seguintes entregam o texto novo (`final` quando acaba). Se o
 * leitor entretanto parou ou mudou de resposta, não recomeça.
 */
export function streamAnswerSpeech(
  key: string,
  answer: string,
  final: boolean,
  language: VoiceLanguage,
  start: boolean,
): void {
  if (start) {
    startSession(key, answer, final, language, selectedVoice(readVoicePrefs()));
    return;
  }
  const s = session;
  if (!s || s.key !== key) return;
  s.paragraphs = speechParagraphs(answer, final);
  s.final = final;
  pump();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Estado do leitor para a resposta `key` (idle se for outra). */
export function useAnswerSpeech(key: string): {
  phase: SpeechPhase;
  error: VoiceErrorCode | null;
} {
  const current = useSyncExternalStore(subscribe, () => state);
  return current.key === key
    ? { phase: current.phase, error: current.error }
    : { phase: "idle", error: null };
}

/** Passo dos botões « recuar / avançar ». */
export const SEEK_STEP_S = 10;

/**
 * Recua (`delta` < 0) ou avança no áudio da resposta `key`, atravessando as
 * partes: antes do início da parte → a anterior (do ponto certo); depois do
 * fim → a seguinte já tocada, ou o fim desta (a leitura segue para a parte
 * nova). Mantém pausa / leitura como estava.
 */
export function seekAnswerSpeech(key: string, delta: number): void {
  const s = session;
  const el = audio;
  if (!s || s.key !== key || !el || !s.current || s.index < 0) return;
  const resume = !el.paused;
  const t = el.currentTime + delta;
  const duration = Number.isFinite(el.duration) ? el.duration : NaN;
  if (t < 0) {
    if (s.index > 0) void playEntry(s, s.index - 1, Math.min(-0.01, t), resume).catch(() => {});
    else el.currentTime = 0;
    return;
  }
  if (Number.isFinite(duration) && t >= duration - 0.05) {
    if (s.index < s.history.length - 1) {
      void playEntry(s, s.index + 1, t - duration, resume).catch(() => {});
    } else if (resume) {
      /* Fim desta parte: « ended » passa à seguinte (ou acaba), que começa
         no ponto do avanço. */
      s.carry = Math.max(0, t - duration);
      el.currentTime = duration;
    } else {
      el.currentTime = Math.max(0, duration - 0.05);
    }
    return;
  }
  el.currentTime = t;
}

/** Tempo decorrido e total (null enquanto houver partes por pedir). */
function clockOf(key: string): { elapsed: number; total: number | null } | null {
  const s = session;
  if (!s || s.key !== key || !audio || s.index < 0) return null;
  const before = s.history
    .slice(0, s.index)
    .reduce((sum, played) => sum + (Number.isFinite(played.duration) ? played.duration : 0), 0);
  const elapsed = before + (audio.currentTime || 0);
  const complete =
    s.final &&
    !s.next &&
    s.cursor >= s.paragraphs.length &&
    s.history.every((played) => Number.isFinite(played.duration));
  const total = complete
    ? s.history.reduce((sum, played) => sum + played.duration, 0)
    : null;
  return { elapsed, total };
}

let clockSnapshot = "";

/** Relógio do mini-leitor (segundos inteiros; só muda ao mudar o segundo). */
export function useSpeechClock(key: string): { elapsed: number; total: number | null } {
  const snapshot = useSyncExternalStore(
    (listener) => {
      clockListeners.add(listener);
      listeners.add(listener);
      return () => {
        clockListeners.delete(listener);
        listeners.delete(listener);
      };
    },
    () => {
      const clock = clockOf(key);
      const next = clock
        ? `${Math.floor(clock.elapsed)}|${clock.total == null ? "" : Math.round(clock.total)}`
        : "0|";
      if (next !== clockSnapshot) clockSnapshot = next;
      return next;
    },
  );
  const [elapsed, total] = snapshot.split("|");
  return { elapsed: Number(elapsed) || 0, total: total ? Number(total) : null };
}

/** Volume da leitura (0–1), guardado no aparelho. */
export function setSpeechVolume(next: number): void {
  volume = Math.min(1, Math.max(0, Number.isFinite(next) ? next : 1));
  if (audio) audio.volume = volume;
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    /* sem armazenamento: vale nesta sessão */
  }
  volumeListeners.forEach((listener) => listener());
}

export function readSpeechVolume(): number {
  return volume;
}

export function useSpeechVolume(): number {
  return useSyncExternalStore(
    (listener) => {
      volumeListeners.add(listener);
      return () => volumeListeners.delete(listener);
    },
    () => volume,
  );
}

/**
 * Áudio completo de uma resposta num só mp3 (« Télécharger »): as mesmas
 * partes da leitura (as já pedidas vêm da memória, as outras pedem-se uma a
 * uma), juntas sem cabeçalhos de duração parciais. `onProgress(feitas, total)`.
 */
export async function answerAudioBlob(
  answer: string,
  language: VoiceLanguage,
  signal: AbortSignal,
  onProgress?: (done: number, total: number) => void,
  voice: string = selectedVoice(readVoicePrefs()),
): Promise<Blob> {
  const paragraphs = speechParagraphs(answer, true);
  const chunks: SpeechChunk[] = [];
  for (let cursor = 0; ; ) {
    const taken = nextSpeechChunk(paragraphs, cursor, cursor === 0);
    if (!taken) break;
    chunks.push(taken.chunk);
    cursor = taken.next;
  }
  if (!chunks.length) throw new VoiceError("empty");
  const source = { voice, language, controller: { signal } };
  const parts: Uint8Array[] = [];
  onProgress?.(0, chunks.length);
  for (const chunk of chunks) {
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    const url = await chunkAudio(source, chunk);
    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
    parts.push(bytes);
    onProgress?.(parts.length, chunks.length);
  }
  return new Blob([joinMp3(parts) as BlobPart], { type: "audio/mpeg" });
}
