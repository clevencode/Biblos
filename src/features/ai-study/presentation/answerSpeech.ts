/**
 * « Écouter » uma resposta da IA: um só leitor para o app inteiro (ouvir
 * outra resposta pára a anterior). Lê por partes (padrão de voz em
 * streaming): a 1.ª parte é curta e é pedida logo, a seguinte é pedida
 * enquanto a atual toca — a voz começa em segundos, mesmo com a resposta
 * ainda a ser escrita (`streamAnswerSpeech`). Áudio de cada parte guardado em
 * memória (ouvir de novo não se paga duas vezes). Estado lido pelos botões
 * com `useAnswerSpeech(key)`; progresso (parágrafo lido) com
 * `subscribeSpeechProgress`.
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
  controller: AbortController;
};

let state: State = { key: null, phase: "idle", error: null };
const listeners = new Set<() => void>();
const cache = new Map<string, string>();
let audio: HTMLAudioElement | null = null;
let session: Session | null = null;

/* Parágrafo a ser lido: para o destaque do texto. */
type ProgressListener = (key: string, paragraph: number) => void;
const progressListeners = new Set<ProgressListener>();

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
  audio.addEventListener("ended", () => {
    if (!session) return;
    session.current = null;
    pump();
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
async function chunkAudio(s: Session, chunk: SpeechChunk): Promise<string> {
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
    const el = player();
    el.src = url;
    emitProgress();
    await el.play();
    /* Já a tocar esta: pede a seguinte. */
    pump();
  } catch (err) {
    if (session !== s) return;
    fail(s.key, err);
  }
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
