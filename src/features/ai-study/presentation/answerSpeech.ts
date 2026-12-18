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
 * - navegação por bloco: tocar num parágrafo da resposta (`seekToParagraph`)
 *   ou ⏮ / ⏭ (`stepParagraph`) salta para o início desse bloco. As partes já
 *   tocadas ficam numa lista ordenada (voltar a um bloco ouvido não pede a
 *   voz outra vez); um bloco ainda não pedido começa uma parte curta nova a
 *   partir dele, que pára antes da parte seguinte já guardada (sem repetir);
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
  speechParagraphStart,
  speechParagraphs,
  type SpeechChunk,
  type SpeechParagraph,
  type VoiceLanguage,
} from "../domain/voiceText";
import { selectedVoice } from "../domain/voicePrefs";
import { readVoicePrefs, setVoicePrefs, subscribeVoicePrefs } from "../data/voiceSettings";
import { holdAudioFocus, markAudioFocusLost, releaseAudioFocus, type FocusChange } from "../data/audioFocus";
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

/** `from` / `to`: posições (na lista `paragraphs`) que a parte cobre. */
type Pending = { chunk: SpeechChunk; url: Promise<string>; from: number; to: number };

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
  /** A próxima parte a pedir é a 1.ª (curta) — no início ou depois de um salto. */
  fresh: boolean;
  /** Parte já pedida, à espera de tocar (só uma à frente). */
  next: Pending | null;
  /** Parte a tocar (ou pausada). */
  current: SpeechChunk | null;
  /** Partes já tocadas (ou a tocar), ordenadas por `from` (podem ter buracos). */
  history: Played[];
  /** Posição de `current` em `history`. */
  index: number;
  /** Parágrafo a ser lido (índice do ecrã): base de ⏮ / ⏭. */
  paragraph: number;
  /** Muda a cada salto: uma parte que chega depois já não toca. */
  seq: number;
  controller: AbortController;
};

type Played = { chunk: SpeechChunk; url: string; duration: number; from: number; to: number };

let state: State = { key: null, phase: "idle", error: null };
const listeners = new Set<() => void>();
const cache = new Map<string, string>();
let audio: HTMLAudioElement | null = null;
let session: Session | null = null;
/**
 * Leitura parada por falha da voz a meio: parágrafo (índice do ecrã) onde
 * retomar — « Reprendre » continua daí em vez de recomeçar do início.
 */
let resumePoint: { key: string; paragraph: number } | null = null;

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

/**
 * O próprio WebView pode pedir o foco ao começar cada parte (o mesmo app):
 * uma « perda » logo a seguir a a voz arrancar não é outra app — ignorada,
 * senão a leitura pararia no início da 2.ª parte.
 */
const FOCUS_SELF_MS = 2000;
let ownStartAt = 0;

function onFocusChange(change: FocusChange): void {
  if ((change === "lossTransient" || change === "loss") && Date.now() - ownStartAt < FOCUS_SELF_MS) return;
  if (change === "loss") markAudioFocusLost();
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
  s.paragraph = paragraph;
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
    const done = s.history[s.index];
    /* Parte seguinte já guardada e contígua (voltou-se atrás): toca-a. */
    const after = s.history[s.index + 1];
    if (done && after && after.from === done.to) {
      void playEntry(s, s.index + 1, 0, true).then(pump, (err) => fail(s.key, err));
      return;
    }
    /* Senão segue do fim desta parte (a pedida à frente, se for essa). */
    if (done && s.next?.from !== done.to) {
      dropNext(s);
      s.cursor = done.to;
      s.fresh = false;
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
    ownStartAt = Date.now();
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
      fail(state.key, new VoiceError("failed"), session?.paragraph);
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
 * Guarda uma parte na lista (ordenada por `from`). Se se sobrepõe a partes
 * guardadas: `replace` tira-as (é a que vai tocar), senão não a guarda (-1).
 */
function storePlayed(s: Session, played: Played, replace: boolean): number {
  const overlaps = (other: Played) => other.from < played.to && played.from < other.to;
  if (s.history.some(overlaps)) {
    if (!replace) return -1;
    const keep = s.history[s.index];
    s.history = s.history.filter((other) => !overlaps(other));
    s.index = keep ? s.history.indexOf(keep) : -1;
  }
  let at = s.history.findIndex((other) => other.from > played.from);
  if (at < 0) at = s.history.length;
  s.history.splice(at, 0, played);
  if (s.index >= 0 && at <= s.index) s.index += 1;
  return at;
}

/** Larga a parte pedida à frente (salto): o áudio, quando chegar, fica guardado. */
function dropNext(s: Session): void {
  const pending = s.next;
  s.next = null;
  if (!pending) return;
  pending.url.then(
    (url) => {
      if (session === s)
        storePlayed(s, { chunk: pending.chunk, url, duration: NaN, from: pending.from, to: pending.to }, false);
    },
    () => {},
  );
}

/** Fim da sequência contígua de partes guardadas a partir de `index`. */
function runEnd(s: Session, index: number): number {
  let end = s.history[index].to;
  for (let i = index + 1; s.history[i]?.from === end; i += 1) end = s.history[i].to;
  return end;
}

/**
 * Motor da leitura: pede a próxima parte (uma à frente) e, sem nada a tocar,
 * toca a que estiver pedida. Sem partes e resposta completa → acaba.
 */
function pump() {
  const s = session;
  if (!s) return;
  if (!s.next) {
    /* A tocar uma parte guardada: a próxima a pedir vem depois das que já
       estão guardadas a seguir. */
    if (s.current && s.history[s.index]?.chunk === s.current) s.cursor = runEnd(s, s.index);
    /* Pára antes da próxima parte guardada (sem a repetir). */
    const limit = s.history.find((played) => played.from > s.cursor)?.from ?? s.paragraphs.length;
    const taken = nextSpeechChunk(s.paragraphs.slice(0, limit), s.cursor, s.fresh);
    if (taken) {
      const from = s.cursor;
      s.cursor = taken.next;
      s.fresh = false;
      const url = chunkAudio(s, taken.chunk);
      /* Erro tratado ao tocar (evita « unhandled rejection » se ficar à
         espera atrás de uma pausa). */
      url.catch(() => {});
      /* Nível medido enquanto a parte atual toca (pronto ao mudar). */
      if (graph?.on) void url.then(levelOf, () => {});
      s.next = { chunk: taken.chunk, url, from, to: taken.next };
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

/** A voz ainda não chegou depois disto (fim de uma parte) → « Préparation… ». */
const GAP_LOADING_MS = 250;

async function playNext(s: Session) {
  const pending = s.next;
  if (!pending || s.current) return;
  s.next = null;
  s.current = pending.chunk;
  const seq = s.seq;
  /* Parte seguinte ainda a ser gerada: o botão mostra a espera, não « Pause ». */
  const gap = setTimeout(() => {
    if (session === s && s.seq === seq && state.key === s.key && state.phase !== "loading")
      set({ key: s.key, phase: "loading", error: null });
  }, GAP_LOADING_MS);
  try {
    const url = await pending.url;
    clearTimeout(gap);
    if (session !== s) return;
    /* Guardada por ordem (mesmo que um salto entretanto a tenha passado). */
    const played: Played = { chunk: pending.chunk, url, duration: NaN, from: pending.from, to: pending.to };
    const at = storePlayed(s, played, s.seq === seq);
    if (s.seq !== seq || at < 0) return;
    await playEntry(s, at, 0, true);
    /* Já a tocar esta: pede a seguinte. */
    pump();
  } catch (err) {
    clearTimeout(gap);
    if (session !== s || s.seq !== seq) return;
    fail(s.key, err, pending.chunk.segments[0]?.paragraph);
  }
}

/**
 * Toca a parte `index` da lista já tocada, a partir do ponto `fraction`
 * (0–1) do seu áudio. `resume` false: fica em pausa no ponto.
 */
async function playEntry(s: Session, index: number, fraction: number, resume: boolean) {
  const played = s.history[index];
  if (!played) return;
  const seq = s.seq;
  if (graph?.on) {
    /* Ganho da parte antes de tocar (medido de antemão; teto de espera). */
    const gain = await Promise.race([
      levelOf(played.url),
      new Promise<number>((resolve) => setTimeout(() => resolve(NaN), 400)),
    ]);
    if (session !== s || s.seq !== seq) return;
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
    el.currentTime = Math.max(0, Math.min(fraction * end, Math.max(0, end - 0.05)));
  };
  if (el.readyState >= 1) place();
  else if (fraction > 0) el.addEventListener("loadedmetadata", place, { once: true });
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

/** `paragraph`: onde a leitura parou (a parte que falhou) — ponto de retoma. */
function fail(key: string, err: unknown, paragraph?: number) {
  session?.controller.abort();
  session = null;
  resumePoint = paragraph != null && paragraph > 0 ? { key, paragraph } : null;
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
  resumePoint = null;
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
  /** Parágrafo (índice do ecrã) onde começar; omitido = o início. */
  from?: number,
) {
  stopAnswerSpeech();
  player();
  const paragraphs = speechParagraphs(answer, final);
  session = {
    key,
    language,
    voice,
    paragraphs,
    final,
    cursor: Math.max(0, from == null ? 0 : paragraphs.findIndex((part) => part.index === from)),
    fresh: true,
    next: null,
    current: null,
    history: [],
    index: -1,
    paragraph: -1,
    seq: 0,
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
  /* Parou por falha a meio: retoma no bloco que falhou. */
  const from = resumePoint?.key === key ? resumePoint.paragraph : undefined;
  startSession(key, answer, true, language, voice, from);
}

/** Parágrafo onde « Reprendre » retoma depois de uma falha (null = do início). */
export function speechResumePoint(key: string): number | null {
  return resumePoint?.key === key ? resumePoint.paragraph : null;
}

/**
 * Duplo toque num bloco de uma resposta sem leitura ativa: liga o áudio e
 * toca a partir desse parágrafo (índice do ecrã). Se esta resposta já está a
 * ser lida, só salta para ele.
 */
export function playAnswerFrom(
  key: string,
  answer: string,
  language: VoiceLanguage,
  paragraph: number,
  voice: string = selectedVoice(readVoicePrefs()),
): void {
  ensureGraph();
  if (state.key === key && session?.key === key) return seekToParagraph(key, paragraph);
  startSession(key, answer, true, language, voice, paragraph);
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

/**
 * Salta para o início do parágrafo `paragraph` (índice do ecrã) da resposta
 * `key` e toca a partir daí: numa parte já guardada, do ponto certo; senão
 * pede uma parte nova a começar nele (curta, para a voz voltar depressa).
 * Parágrafo ainda sem texto completo (a ser escrito): nada.
 */
export function seekToParagraph(key: string, paragraph: number): void {
  const s = session;
  if (!s || s.key !== key) return;
  const position = s.paragraphs.findIndex((part) => part.index === paragraph);
  if (position < 0) return;
  ensureGraph();
  s.seq += 1;
  s.paragraph = paragraph;
  progressListeners.forEach((listener) => listener(s.key, paragraph));
  const stored = s.history.findIndex((played) => played.from <= position && position < played.to);
  if (stored >= 0) {
    /* A parte pedida à frente deixa de ser a seguinte desta: volta a pedir. */
    if (s.next && s.next.from !== runEnd(s, stored)) dropNext(s);
    const fraction = Math.max(0, speechParagraphStart(s.history[stored].chunk.segments, paragraph));
    void playEntry(s, stored, fraction, true).then(pump, (err) => fail(s.key, err));
    return;
  }
  audio?.pause();
  s.current = null;
  if (s.next?.from !== position) {
    dropNext(s);
    s.cursor = position;
    s.fresh = true;
  }
  set({ key: s.key, phase: "loading", error: null });
  pump();
}

/** ⏮ / ⏭: parágrafo anterior (`-1`) ou seguinte (`1`) ao que está a ser lido. */
export function stepParagraph(key: string, direction: -1 | 1): void {
  const s = session;
  if (!s || s.key !== key) return;
  const position = Math.max(0, s.paragraphs.findIndex((part) => part.index === s.paragraph));
  const target = s.paragraphs[position + direction];
  if (target) seekToParagraph(key, target.index);
  else if (direction < 0 && s.paragraphs[0]) seekToParagraph(key, s.paragraphs[0].index);
}

/** Tempo decorrido e total (null enquanto houver partes por pedir). */
function clockOf(key: string): { elapsed: number; total: number | null } | null {
  const s = session;
  if (!s || s.key !== key || !audio || s.index < 0) return null;
  const before = s.history
    .slice(0, s.index)
    .reduce((sum, played) => sum + (Number.isFinite(played.duration) ? played.duration : 0), 0);
  const elapsed = before + (audio.currentTime || 0);
  /* Total só com a resposta toda guardada, sem buracos (depois de saltos
     pode faltar um troço). */
  const complete =
    s.final &&
    s.history.length > 0 &&
    s.history[0].from === 0 &&
    s.history.every(
      (played, i) =>
        Number.isFinite(played.duration) && (i === 0 || played.from === s.history[i - 1].to),
    ) &&
    s.history[s.history.length - 1].to >= s.paragraphs.length;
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
