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
 * - velocidade (`setSpeechRate`, preferência `rate`: 0,5×–2×, tom mantido);
 * - foco de áudio (preferência `mix`, `data/audioFocus`): por omissão a voz
 *   pausa a música de outras apps enquanto fala e devolve-a no fim (largado
 *   1,5 s depois de parar, para não a acordar entre partes); outra app que
 *   toma o foco pausa a voz (perda passageira → retoma sozinha);
 * - áudio completo num só mp3 (`answerAudioBlob`) para descarregar —
 *   reaproveita as partes já pedidas.
 *
 * Normalização da voz (preferência `normalize`, ligada por omissão) e
 * efeito predefinido (`effect`: Podcast / Clarté / Sanctuaire): o leitor
 * passa por Web Audio — ganho por parte (nível medido ao descodificar a
 * parte, `normalizeGain`) → efeito (`VOICE_EFFECTS`) → limitador (picos) →
 * saída. O grafo
 * só nasce num gesto (tocar « Écouter » / enviar com leitura automática):
 * fora de um gesto o AudioContext ficaria suspenso e o áudio mudo. Sem Web
 * Audio → leitor simples (sem normalização). O ficheiro descarregado leva o
 * mesmo ganho por parte, sem recodificar (`joinMp3` com passos); o efeito
 * fica só na escuta (pô-lo no ficheiro exigiria recodificar).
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
import { readVoicePrefs, setVoicePrefs, subscribeVoicePrefs } from "../data/voiceSettings";
import { holdAudioFocus, releaseAudioFocus, type FocusChange } from "../data/audioFocus";
import { joinMp3, MP3_GAIN_STEP_DB, mp3GainSteps } from "../domain/audioJoin";
import { FILE_PEAK_CEILING, normalizeGain } from "../domain/audioLevel";
import { reverbImpulse, VOICE_EFFECTS, type VoiceEffectId } from "../domain/voiceEffects";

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

/* Foco de áudio: largado só depois de uma pausa real (não entre partes). */
const FOCUS_RELEASE_MS = 1500;
let focusTimer: ReturnType<typeof setTimeout> | null = null;
/** Pausada porque outra app tomou o foco por pouco tempo (retoma no fim). */
let pausedByFocus = false;

function keepFocus(): void {
  if (focusTimer) clearTimeout(focusTimer);
  focusTimer = null;
  holdAudioFocus(readVoicePrefs().mix, onFocusChange);
}

function scheduleFocusRelease(): void {
  if (focusTimer) clearTimeout(focusTimer);
  focusTimer = setTimeout(() => {
    focusTimer = null;
    if (state.phase !== "playing" && state.phase !== "loading") releaseAudioFocus();
  }, FOCUS_RELEASE_MS);
}

function onFocusChange(change: FocusChange): void {
  if (change === "lossTransient" || change === "loss") {
    if (audio && !audio.paused && state.key) {
      pausedByFocus = change === "lossTransient";
      audio.pause();
    }
  } else if (change === "gain" && pausedByFocus) {
    pausedByFocus = false;
    if (state.phase === "paused") void audio?.play().catch(() => {});
  }
}

/** Velocidade nas preferências → elemento (`src` novo volta ao padrão). */
function applyRate(el: HTMLAudioElement): void {
  const rate = readVoicePrefs().rate;
  el.defaultPlaybackRate = rate;
  if (el.playbackRate !== rate) el.playbackRate = rate;
}

/* Grafo Web Audio do leitor (um só, como o leitor):
   elemento → nível da parte → efeito (filtros / compressão / eco) → pós →
   limitador (com normalização) → saída. */
type Graph = {
  ctx: AudioContext;
  level: GainNode;
  post: GainNode;
  limiter: DynamicsCompressorNode;
  out: AudioNode;
  /** Ganho por parte + limitador ligados (preferência). */
  on: boolean;
  /** Efeito montado entre `level` e `post`. */
  effect: VoiceEffectId | null;
  chain: AudioNode[];
};
let graph: Graph | null = null;
let graphFailed = false;
/** Nível de cada parte (URL do áudio → ganho), medido uma vez. */
const levels = new Map<string, Promise<number>>();

function audioContextClass(): typeof AudioContext | undefined {
  if (typeof window === "undefined") return undefined;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  );
}

/**
 * Liga o leitor ao grafo (só num gesto e com normalização ou efeito
 * ligados; uma vez ligado, o elemento passa sempre pelo grafo).
 */
function ensureGraph(): void {
  if (graph) {
    if (graph.ctx.state !== "running") void graph.ctx.resume().catch(() => {});
    return;
  }
  const prefs = readVoicePrefs();
  if (graphFailed || (!prefs.normalize && !prefs.effect)) return;
  const Ctx = audioContextClass();
  if (!Ctx) {
    graphFailed = true;
    return;
  }
  try {
    const ctx = new Ctx();
    const el = player();
    const source = ctx.createMediaElementSource(el);
    const level = ctx.createGain();
    const post = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    /* Limitador: só os picos acima de -3 dBFS (fala normal passa intacta). */
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    const out = ctx.destination;
    source.connect(level);
    level.connect(post);
    limiter.connect(out);
    graph = { ctx, level, post, limiter, out, on: !prefs.normalize, effect: null, chain: [] };
    applyPrefs();
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
  } catch {
    graphFailed = true;
  }
}

/** Nós de um efeito (entrada → saída), feitos no contexto `ctx`. */
function buildEffect(ctx: AudioContext, id: VoiceEffectId): { input: AudioNode; output: AudioNode; nodes: AudioNode[] } {
  const spec = VOICE_EFFECTS[id];
  const nodes: AudioNode[] = [];
  const input = ctx.createGain();
  nodes.push(input);
  let tail: AudioNode = input;
  for (const filter of spec.filters) {
    const node = ctx.createBiquadFilter();
    node.type = filter.type;
    node.frequency.value = filter.frequency;
    if (filter.Q != null) node.Q.value = filter.Q;
    if (filter.gain != null) node.gain.value = filter.gain;
    tail.connect(node);
    nodes.push(node);
    tail = node;
  }
  if (spec.compressor) {
    const node = ctx.createDynamicsCompressor();
    node.threshold.value = spec.compressor.threshold;
    node.knee.value = spec.compressor.knee;
    node.ratio.value = spec.compressor.ratio;
    node.attack.value = spec.compressor.attack;
    node.release.value = spec.compressor.release;
    tail.connect(node);
    nodes.push(node);
    tail = node;
  }
  const output = ctx.createGain();
  output.gain.value = 10 ** ((spec.makeup ?? 0) / 20);
  nodes.push(output);
  tail.connect(output);
  if (spec.reverb) {
    /* Eco em paralelo (a voz seca continua à frente). */
    const impulse = reverbImpulse(spec.reverb.seconds, spec.reverb.decay, ctx.sampleRate);
    const buffer = ctx.createBuffer(2, impulse[0].length, ctx.sampleRate);
    buffer.copyToChannel(impulse[0] as Float32Array<ArrayBuffer>, 0);
    buffer.copyToChannel(impulse[1] as Float32Array<ArrayBuffer>, 1);
    const convolver = ctx.createConvolver();
    convolver.buffer = buffer;
    const wet = ctx.createGain();
    wet.gain.value = spec.reverb.mix;
    tail.connect(convolver);
    convolver.connect(wet);
    wet.connect(output);
    nodes.push(convolver, wet);
  }
  return { input, output, nodes };
}

/** Preferências mudaram: normalização e efeito ao vivo. */
function applyPrefs(): void {
  const g = graph;
  if (!g) return;
  const prefs = readVoicePrefs();
  if (prefs.effect !== g.effect) {
    g.level.disconnect();
    g.chain.forEach((node) => node.disconnect());
    g.chain = [];
    g.effect = prefs.effect;
    if (prefs.effect) {
      try {
        const built = buildEffect(g.ctx, prefs.effect);
        g.level.connect(built.input);
        built.output.connect(g.post);
        g.chain = built.nodes;
      } catch {
        g.level.connect(g.post);
      }
    } else {
      g.level.connect(g.post);
    }
  }
  if (prefs.normalize !== g.on) {
    g.post.disconnect();
    g.post.connect(prefs.normalize ? g.limiter : g.out);
    g.on = prefs.normalize;
    const played = session?.history[session.index];
    if (!g.on) g.level.gain.setTargetAtTime(1, g.ctx.currentTime, 0.02);
    else if (played) void levelOf(played.url).then((gain) => setLevel(gain));
  }
}
subscribeVoicePrefs(() => {
  applyPrefs();
  if (audio) applyRate(audio);
  /* Mistura mudada a meio da leitura: pede / larga o foco já. */
  if (state.phase === "playing") keepFocus();
});

/** PCM descodificado de um mp3 (sem gesto: OfflineAudioContext). */
async function decode(bytes: ArrayBuffer): Promise<AudioBuffer> {
  const Offline =
    typeof window !== "undefined"
      ? (window.OfflineAudioContext ??
        (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext)
      : undefined;
  const ctx = graph?.ctx ?? (Offline ? new Offline(1, 1, 44100) : null);
  if (!ctx) throw new Error("no-audio-context");
  return ctx.decodeAudioData(bytes);
}

function channelsOf(buffer: AudioBuffer): Float32Array[] {
  return Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
}

/** Ganho de normalização de uma parte (1 se não der para medir). */
function levelOf(url: string): Promise<number> {
  let level = levels.get(url);
  if (!level) {
    level = fetch(url)
      .then((response) => response.arrayBuffer())
      .then(decode)
      .then((buffer) => normalizeGain(channelsOf(buffer), buffer.sampleRate))
      .catch(() => 1);
    levels.set(url, level);
  }
  return level;
}

function setLevel(gain: number): void {
  const g = graph;
  if (!g?.on) return;
  g.level.gain.setTargetAtTime(gain, g.ctx.currentTime, 0.02);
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
  applyRate(audio);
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
    scheduleFocusRelease();
  });
  audio.addEventListener("play", () => {
    /* Contexto suspenso pelo sistema (chamada, app em segundo plano). */
    if (graph && graph.ctx.state !== "running") void graph.ctx.resume().catch(() => {});
    if (state.key) {
      pausedByFocus = false;
      keepFocus();
      set({ ...state, phase: "playing" });
    }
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
    levels.delete(oldUrl);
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
      /* Nível medido enquanto a parte atual toca (pronto ao mudar). */
      if (graph?.on) void url.then(levelOf, () => {});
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
  if (graph?.on) {
    /* Ganho da parte antes de tocar (medido de antemão; teto de espera). */
    const gain = await Promise.race([
      levelOf(played.url),
      new Promise<number>((resolve) => setTimeout(() => resolve(NaN), 400)),
    ]);
    if (session !== s) return;
    if (Number.isFinite(gain)) setLevel(gain);
    else void levelOf(played.url).then((late) => session === s && s.index === index && setLevel(late));
  }
  s.index = index;
  s.current = played.chunk;
  const el = player();
  if (el.getAttribute("src") !== played.url) el.src = played.url;
  applyRate(el);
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
  scheduleFocusRelease();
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
  ensureGraph();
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
  scheduleFocusRelease();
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
  ensureGraph();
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

/** Velocidade da leitura (0,5×–2×), guardada nas preferências de voz. */
export function setSpeechRate(rate: number): void {
  setVoicePrefs({ rate });
}

/** Passos de ganho de uma parte no ficheiro (0 se não der para medir). */
async function fileGainSteps(bytes: Uint8Array): Promise<number> {
  try {
    const buffer = await decode(bytes.slice().buffer);
    const gain = normalizeGain(channelsOf(buffer), buffer.sampleRate, FILE_PEAK_CEILING);
    /* Para baixo: o arredondamento a 1,5 dB nunca passa o teto do pico. */
    return Math.min(mp3GainSteps(gain), Math.floor((20 * Math.log10(gain)) / MP3_GAIN_STEP_DB));
  } catch {
    return 0;
  }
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
  const steps: number[] = [];
  const normalize = readVoicePrefs().normalize;
  onProgress?.(0, chunks.length);
  for (const chunk of chunks) {
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    const url = await chunkAudio(source, chunk);
    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
    parts.push(bytes);
    /* Mesmo nível da leitura, sem saturar (o ficheiro não tem limitador). */
    steps.push(normalize ? await fileGainSteps(bytes) : 0);
    onProgress?.(parts.length, chunks.length);
  }
  return new Blob([joinMp3(parts, steps) as BlobPart], { type: "audio/mpeg" });
}
