/**
 * Áudio de uma resposta da IA num só ficheiro: a voz chega por partes (mp3
 * por parte, `answerSpeech`); para « Télécharger » juntam-se os frames.
 *
 * MP3 é uma sequência de frames independentes, mas cada parte pode trazer
 * no início uma etiqueta ID3 e um frame « Xing / Info / VBRI » com a duração
 * DESSA parte — deixado no meio (ou só o do 1.º) faz leitores mostrarem a
 * duração errada ou pararem cedo. Por isso saem de todas as partes; o
 * ficheiro final é só frames de áudio (a duração é calculada ao tocar).
 * Puro (sem DOM): testável em Node.
 */

const MPEG1_BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const MPEG2_BITRATES = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SAMPLE_RATES: Record<number, readonly number[]> = {
  3: [44100, 48000, 32000], // MPEG 1
  2: [22050, 24000, 16000], // MPEG 2
  0: [11025, 12000, 8000], // MPEG 2.5
};

/** Sem a etiqueta ID3v2 do início (se houver). */
export function stripId3(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return bytes;
  }
  /* Tamanho « syncsafe » (7 bits por byte) + cabeçalho; rodapé opcional. */
  const size =
    ((bytes[6]! & 0x7f) << 21) |
    ((bytes[7]! & 0x7f) << 14) |
    ((bytes[8]! & 0x7f) << 7) |
    (bytes[9]! & 0x7f);
  const footer = bytes[5]! & 0x10 ? 10 : 0;
  return bytes.subarray(Math.min(bytes.length, 10 + size + footer));
}

/** Tamanho do frame MPEG Layer III em `offset` (0 = não é um frame válido). */
export function mp3FrameLength(bytes: Uint8Array, offset = 0): number {
  if (offset + 4 > bytes.length) return 0;
  const b1 = bytes[offset + 1]!;
  const b2 = bytes[offset + 2]!;
  if (bytes[offset] !== 0xff || (b1 & 0xe0) !== 0xe0) return 0;
  const version = (b1 >> 3) & 3;
  const layer = (b1 >> 1) & 3;
  if (version === 1 || layer !== 1) return 0; // reservado / não Layer III
  const bitrate = (version === 3 ? MPEG1_BITRATES : MPEG2_BITRATES)[b2 >> 4];
  const sampleRate = SAMPLE_RATES[version]?.[(b2 >> 2) & 3];
  if (!bitrate || !sampleRate) return 0;
  const padding = (b2 >> 1) & 1;
  const factor = version === 3 ? 144000 : 72000;
  return Math.floor((factor * bitrate) / sampleRate) + padding;
}

const VBR_TAGS = ["Xing", "Info", "VBRI"];

/** O 1.º frame é só um cabeçalho de duração (Xing/Info/VBRI)? → sai. */
export function stripVbrHeader(bytes: Uint8Array): Uint8Array {
  const length = mp3FrameLength(bytes);
  if (!length || length > bytes.length) return bytes;
  const head = String.fromCharCode(...bytes.subarray(0, Math.min(length, 64)));
  return VBR_TAGS.some((tag) => head.includes(tag)) ? bytes.subarray(length) : bytes;
}

/** Partes mp3 → um só mp3 (só frames de áudio, pela ordem). */
export function joinMp3(parts: readonly Uint8Array[]): Uint8Array {
  const clean = parts.map((part) => stripVbrHeader(stripId3(part)));
  const out = new Uint8Array(clean.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of clean) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** « 1:05 » / « 12:30 » / « 1:02:03 » (segundos inteiros, para baixo). */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

const NAME_MAX = 60;

/**
 * Nome do ficheiro: « Biblos - <título> - AAAA-MM-DD.mp3 » — só ASCII
 * (acentos tirados, « » e travessões fora: o Chromium troca um nome com
 * outros caracteres por « download »), aceite em Android/Windows/macOS,
 * numa linha, com teto.
 */
export function audioFileName(title: string, now = new Date()): string {
  const clean = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x20-\x7e]+/g, " ")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NAME_MAX)
    .trim()
    .replace(/[. ]+$/, "");
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
  return `Biblos - ${clean || "Reponse"} - ${day}.mp3`;
}
