/**
 * Vídeo-letra → ficheiro de vídeo, no aparelho (sem servidor, sem FFmpeg).
 *
 * Caminhos, do melhor para o de recurso (`videoExportMode`, decidido ao
 * abrir o ecrã):
 * 1. WebCodecs: H.264 1080×1920 30 fps + AAC → mp4 (`mp4-muxer`), mais rápido
 *    que o tempo real (Chrome Android, Safari 26+, Chrome Windows/macOS).
 * 2. MediaRecorder em tempo real (canvas + voz): Safari iOS sem AudioEncoder
 *    grava mp4 H.264/AAC; noutros browsers o formato que houver.
 * 3. WebCodecs com Opus (sem AAC nem gravador em mp4, p. ex. Chrome Linux).
 * Nenhum → `null` (o ecrã diz que o aparelho não permite).
 *
 * Rapidez sem perder qualidade (WebCodecs): o ecrã só muda quando entra uma
 * frase (0,25 s de fade) — as imagens iguais não se redesenham nem se
 * codificam: cada imagem dura até à seguinte (taxa variável, normal no mp4),
 * com uma imagem-chave a cada 2 s para o vídeo se poder percorrer. Uma
 * resposta de 5 min passa de ~9000 imagens a ~1000.
 *
 * Qualidade adaptativa: começa em 1080×1920; se, medido o ritmo real do
 * aparelho nos primeiros instantes, o vídeo fosse demorar mais do que
 * `ADAPT_BUDGET_MS`, recomeça em 720×1280 (texto continua nítido; o WhatsApp
 * mostra os estados a 720p). O resultado diz a qualidade usada (lado curto:
 * 1080 ou 720).
 *
 * H.264 nível 4.0 (`…28`): 1080×1920 não cabe no nível 3.1 (`avc1.42001f`,
 * máx. 1280×720).
 */
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type { LyricLine } from "../../domain/lyricsLines";
import {
  lyricsFrameKey,
  renderLyricsFrame,
  VIDEO_HEIGHT,
  VIDEO_WIDTH,
  type FrameContext,
} from "./renderLyricsFrame";

export const VIDEO_FPS = 30;
/* Texto sobre fundo liso: 1 Mbps fica nítido e mantém a resposta inteira
   leve (5 min ≈ 37 MB). A voz original é mp3 a 64 kbps. */
const VIDEO_BITRATE = 1_000_000;

/** Degraus de qualidade (do melhor para o mais leve). */
export const VIDEO_TIERS = [
  { width: VIDEO_WIDTH, height: VIDEO_HEIGHT, bitrate: VIDEO_BITRATE },
  { width: 720, height: 1280, bitrate: 700_000 },
] as const;
export type VideoTier = (typeof VIDEO_TIERS)[number];
/** Ritmo medido depois deste tempo (o arranque do codificador não conta). */
export const ADAPT_PROBE_MS = 1500;
/** Previsão acima disto → degrau mais leve. */
export const ADAPT_BUDGET_MS = 45_000;
const AUDIO_BITRATE = 64_000;
const AUDIO_RATE = 48_000;
const KEYFRAME_EVERY = VIDEO_FPS * 2;
const AVC_CODECS = ["avc1.640028", "avc1.4d0028", "avc1.420028"];
const RECORDER_TYPES = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

export type VideoExportMode =
  | { kind: "webcodecs"; videoCodec: string; audioCodec: "mp4a.40.2" | "opus" }
  | { kind: "recorder"; mimeType: string };

const hasWebCodecs = () =>
  typeof VideoEncoder !== "undefined" &&
  typeof VideoFrame !== "undefined" &&
  typeof AudioEncoder !== "undefined" &&
  typeof AudioData !== "undefined";

async function codecSupports(codec: string, tier: VideoTier): Promise<boolean> {
  try {
    const { supported } = await VideoEncoder.isConfigSupported({
      codec,
      width: tier.width,
      height: tier.height,
      bitrate: tier.bitrate,
      framerate: VIDEO_FPS,
      avc: { format: "avc" },
    });
    return Boolean(supported);
  } catch {
    return false; /* configuração recusada */
  }
}

async function supportedVideoCodec(): Promise<string | null> {
  if (typeof VideoEncoder === "undefined") return null;
  for (const codec of AVC_CODECS) {
    if (await codecSupports(codec, VIDEO_TIERS[0])) return codec;
  }
  return null;
}

async function audioSupported(codec: string): Promise<boolean> {
  if (typeof AudioEncoder === "undefined") return false;
  try {
    const { supported } = await AudioEncoder.isConfigSupported({
      codec,
      sampleRate: AUDIO_RATE,
      numberOfChannels: 1,
      bitrate: AUDIO_BITRATE,
    });
    return Boolean(supported);
  } catch {
    return false;
  }
}

/** Tipo do gravador: H.264 declarado, qualquer mp4 ou qualquer um. */
function recorderType(kind: "avc" | "mp4" | "any"): string | null {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof HTMLCanvasElement === "undefined" ||
    typeof HTMLCanvasElement.prototype.captureStream !== "function"
  ) {
    return null;
  }
  return (
    RECORDER_TYPES.filter((type) =>
      kind === "avc" ? type.includes("avc1") : kind === "mp4" ? type.startsWith("video/mp4") : true,
    ).find((type) =>
      MediaRecorder.isTypeSupported(type),
    ) ?? null
  );
}

/** Melhor caminho de exportação neste aparelho (null = nenhum). */
export async function videoExportMode(): Promise<VideoExportMode | null> {
  const videoCodec = hasWebCodecs() ? await supportedVideoCodec() : null;
  if (videoCodec && (await audioSupported("mp4a.40.2"))) {
    return { kind: "webcodecs", videoCodec, audioCodec: "mp4a.40.2" };
  }
  /* H.264 garantido antes de tudo (o « video/mp4 » simples pode sair VP9). */
  const avcRecorder = recorderType("avc");
  if (avcRecorder) return { kind: "recorder", mimeType: avcRecorder };
  if (videoCodec && (await audioSupported("opus"))) {
    return { kind: "webcodecs", videoCodec, audioCodec: "opus" };
  }
  const anyRecorder = recorderType("mp4") ?? recorderType("any");
  return anyRecorder ? { kind: "recorder", mimeType: anyRecorder } : null;
}

/** Extensão do ficheiro produzido por um caminho. */
export function videoExtension(mode: VideoExportMode): "mp4" | "webm" {
  return mode.kind === "recorder" && mode.mimeType.startsWith("video/webm") ? "webm" : "mp4";
}

/**
 * Imagens a codificar (índices a 30 fps): a 1.ª, a última, cada mudança de
 * imagem e uma a cada `keyEvery` (imagem-chave). `keyOf(i)` = chave da
 * imagem i (`lyricsFrameKey`). Pura — testada.
 */
export function plannedFrames(
  total: number,
  keyOf: (index: number) => string,
  keyEvery: number,
): { index: number; keyFrame: boolean }[] {
  const out: { index: number; keyFrame: boolean }[] = [];
  let lastKey = "";
  let lastKeyFrame = 0;
  for (let i = 0; i < total; i += 1) {
    const key = keyOf(i);
    const keyFrame = i === 0 || i - lastKeyFrame >= keyEvery;
    if (keyFrame || key !== lastKey || i === total - 1) {
      out.push({ index: i, keyFrame });
      if (keyFrame) lastKeyFrame = i;
      lastKey = key;
    }
  }
  return out;
}

/** Previsão do tempo total pelo ritmo até agora (null = cedo demais). */
export function projectedMs(elapsedMs: number, doneFraction: number): number | null {
  if (elapsedMs < ADAPT_PROBE_MS || doneFraction <= 0) return null;
  return elapsedMs / doneFraction;
}

/** `quality`: lado curto do vídeo (1080 / 720 → « 1080p » / « 720p »). */
export type ExportedVideo = { file: File; quality: number };

type ExportOptions = {
  mode: VideoExportMode;
  audioBlob: Blob;
  lines: readonly LyricLine[];
  referenceTitle?: string | null;
  fileName: string;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
};

function aborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("aborted", "AbortError");
}

function frameCanvas(
  width: number,
  height: number,
): { canvas: OffscreenCanvas | HTMLCanvasElement; ctx: FrameContext } {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (ctx) return { canvas, ctx };
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no-canvas");
  return { canvas, ctx };
}

/** Voz descodificada a 48 kHz (o AAC só aceita 44,1 / 48 kHz). */
export async function decodeVoice(blob: Blob): Promise<AudioBuffer> {
  const Offline =
    window.OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!Offline) throw new Error("no-audio-context");
  const ctx = new Offline(1, 1, AUDIO_RATE);
  return ctx.decodeAudioData(await blob.arrayBuffer());
}

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Lançado quando o ritmo medido pede o degrau mais leve. */
class TooSlow extends Error {}

async function encodeTier(
  mode: Extract<VideoExportMode, { kind: "webcodecs" }>,
  options: ExportOptions,
  voice: AudioBuffer,
  tier: VideoTier,
  adapt: boolean,
  progress: (fraction: number) => void,
): Promise<File> {
  const { lines, referenceTitle, signal } = options;
  const channels = 1;
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width: tier.width, height: tier.height, frameRate: VIDEO_FPS },
    audio: {
      codec: mode.audioCodec === "opus" ? "opus" : "aac",
      numberOfChannels: channels,
      sampleRate: AUDIO_RATE,
    },
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });
  let failure: unknown = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      failure = err;
    },
  });
  videoEncoder.configure({
    codec: mode.videoCodec,
    width: tier.width,
    height: tier.height,
    bitrate: tier.bitrate,
    framerate: VIDEO_FPS,
    avc: { format: "avc" },
  });
  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (err) => {
      failure = err;
    },
  });
  audioEncoder.configure({
    codec: mode.audioCodec,
    sampleRate: AUDIO_RATE,
    numberOfChannels: channels,
    bitrate: AUDIO_BITRATE,
  });
  try {
    /* Voz: blocos de 0,1 s (mono — a voz da IA é mono). */
    const pcm = voice.getChannelData(0);
    const step = AUDIO_RATE / 10;
    for (let at = 0; at < pcm.length; at += step) {
      const frames = Math.min(step, pcm.length - at);
      const data = new AudioData({
        format: "f32-planar",
        sampleRate: AUDIO_RATE,
        numberOfFrames: frames,
        numberOfChannels: channels,
        timestamp: Math.round((at / AUDIO_RATE) * 1e6),
        data: pcm.slice(at, at + frames),
      });
      audioEncoder.encode(data);
      data.close();
    }

    /* Imagens: só as que mudam (cada uma dura até à seguinte), desenhadas
       pelo mesmo motor da pré-visualização. */
    const { canvas, ctx } = frameCanvas(tier.width, tier.height);
    const total = Math.max(1, Math.ceil(voice.duration * VIDEO_FPS));
    const frameUs = 1e6 / VIDEO_FPS;
    const plan = plannedFrames(total, (i) => lyricsFrameKey(i / VIDEO_FPS, lines), KEYFRAME_EVERY);
    const startedAt = performance.now();
    for (let n = 0; n < plan.length; n += 1) {
      aborted(signal);
      if (failure) throw failure;
      const { index, keyFrame } = plan[n]!;
      renderLyricsFrame(ctx, tier.width, tier.height, index / VIDEO_FPS, lines, referenceTitle);
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round(index * frameUs),
        duration: Math.round(frameUs),
      });
      videoEncoder.encode(frame, { keyFrame });
      frame.close();
      /* Contrapressão: não acumular imagens à espera do codificador. */
      while (videoEncoder.encodeQueueSize > 6) await nextTask();
      if (n % 4 === 0) {
        const done = n / plan.length;
        progress(done * 0.96);
        const projected = adapt ? projectedMs(performance.now() - startedAt, done) : null;
        if (projected !== null && projected > ADAPT_BUDGET_MS) throw new TooSlow();
        await nextTask();
      }
    }
    await videoEncoder.flush();
    await audioEncoder.flush();
    if (failure) throw failure;
    muxer.finalize();
    progress(1);
    return new File([target.buffer], options.fileName, { type: "video/mp4" });
  } finally {
    if (videoEncoder.state !== "closed") videoEncoder.close();
    if (audioEncoder.state !== "closed") audioEncoder.close();
  }
}

async function exportWithWebCodecs(
  mode: Extract<VideoExportMode, { kind: "webcodecs" }>,
  options: ExportOptions,
): Promise<ExportedVideo> {
  const voice = await decodeVoice(options.audioBlob);
  aborted(options.signal);
  /* Progresso nunca recua (ao recomeçar mais leve, espera até passar). */
  let shown = 0;
  const progress = (fraction: number) => {
    if (fraction <= shown) return;
    shown = fraction;
    options.onProgress?.(fraction);
  };
  const [best, light] = VIDEO_TIERS;
  const canLighten = await codecSupports(mode.videoCodec, light);
  try {
    const file = await encodeTier(mode, options, voice, best, canLighten, progress);
    return { file, quality: best.width };
  } catch (err) {
    if (!(err instanceof TooSlow)) throw err;
    const file = await encodeTier(mode, options, voice, light, false, progress);
    return { file, quality: light.width };
  }
}

async function exportWithRecorder(
  mode: Extract<VideoExportMode, { kind: "recorder" }>,
  options: ExportOptions,
  audioContext: AudioContext,
): Promise<ExportedVideo> {
  const { lines, referenceTitle, onProgress, signal } = options;
  const voice = await audioContext.decodeAudioData(await options.audioBlob.arrayBuffer());
  aborted(signal);
  const canvas = document.createElement("canvas");
  canvas.width = VIDEO_WIDTH;
  canvas.height = VIDEO_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no-canvas");
  renderLyricsFrame(ctx, VIDEO_WIDTH, VIDEO_HEIGHT, 0, lines, referenceTitle);
  const destination = audioContext.createMediaStreamDestination();
  const source = audioContext.createBufferSource();
  source.buffer = voice;
  source.connect(destination);
  const stream = new MediaStream([
    ...canvas.captureStream(VIDEO_FPS).getVideoTracks(),
    ...destination.stream.getAudioTracks(),
  ]);
  const recorder = new MediaRecorder(stream, {
    mimeType: mode.mimeType,
    videoBitsPerSecond: VIDEO_BITRATE,
    audioBitsPerSecond: AUDIO_BITRATE,
  });
  const parts: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size) parts.push(event.data);
  };
  if (audioContext.state !== "running") await audioContext.resume().catch(() => {});
  return new Promise<ExportedVideo>((resolve, reject) => {
    let raf = 0;
    let startedAt = 0;
    const stop = () => {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((track) => track.stop());
    };
    recorder.onstop = () => {
      stop();
      void audioContext.close().catch(() => {});
      if (signal?.aborted) return reject(new DOMException("aborted", "AbortError"));
      const type = mode.mimeType.split(";")[0]!;
      onProgress?.(1);
      resolve({ file: new File(parts, options.fileName, { type }), quality: VIDEO_WIDTH });
    };
    recorder.onerror = () => {
      stop();
      reject(new Error("recorder-failed"));
    };
    signal?.addEventListener("abort", () => {
      try {
        source.stop();
      } catch {
        /* ainda não começou */
      }
      if (recorder.state !== "inactive") recorder.stop();
    });
    const draw = () => {
      const t = audioContext.currentTime - startedAt;
      renderLyricsFrame(ctx, VIDEO_WIDTH, VIDEO_HEIGHT, t, lines, referenceTitle);
      onProgress?.(Math.min(0.99, t / voice.duration));
      raf = requestAnimationFrame(draw);
    };
    source.onended = () => {
      /* Última imagem fica um instante (o gravador fecha o vídeo inteiro). */
      setTimeout(() => recorder.state !== "inactive" && recorder.stop(), 300);
    };
    recorder.start(1000);
    startedAt = audioContext.currentTime;
    source.start();
    draw();
  });
}

/** O caminho precisa de um toque para começar (gravador: AudioContext). */
export function needsGesture(mode: VideoExportMode): boolean {
  return mode.kind === "recorder";
}

/**
 * Exporta o vídeo-letra (mp4 9:16 com a voz). Caminho por gravador: chamar
 * DENTRO de um toque (precisa de um AudioContext criado num gesto, criado
 * aqui antes de qualquer espera); WebCodecs pode começar sozinho.
 */
export function exportLyricsVideo(options: ExportOptions): Promise<ExportedVideo> {
  const { mode } = options;
  if (mode.kind === "recorder") {
    const audioContext = new AudioContext();
    return exportWithRecorder(mode, options, audioContext);
  }
  return exportWithWebCodecs(mode, options);
}
