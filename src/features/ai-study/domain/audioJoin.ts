/**
 * Áudio de uma resposta da IA num só ficheiro: a voz chega por partes (mp3
 * por parte, `answerSpeech`); para « Télécharger » juntam-se os frames.
 *
 * MP3 é uma sequência de frames independentes, mas cada parte pode trazer
 * no início uma etiqueta ID3 e um frame « Xing / Info / VBRI » com a duração
 * DESSA parte — deixado no meio (ou só o do 1.º) faz leitores mostrarem a
 * duração errada ou pararem cedo. Por isso saem de todas as partes; o
 * ficheiro final é só frames de áudio (a duração é calculada ao tocar).
 * Normalização sem perda (padrão mp3gain): o ganho de cada parte muda o
 * « global_gain » de cada frame (passos de 1,5 dB) — nada é recodificado.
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

/** Passo do « global_gain » do MP3 (dB). */
export const MP3_GAIN_STEP_DB = 1.5;

/** Ganho linear → passos de « global_gain » (arredondado). */
export function mp3GainSteps(gain: number): number {
  return gain > 0 && Number.isFinite(gain)
    ? Math.round((20 * Math.log10(gain)) / MP3_GAIN_STEP_DB)
    : 0;
}

function readBits8(bytes: Uint8Array, bit: number): number {
  const byte = bit >> 3;
  const shift = bit & 7;
  const word = (bytes[byte]! << 8) | (bytes[byte + 1] ?? 0);
  return (word >> (8 - shift)) & 0xff;
}

function writeBits8(bytes: Uint8Array, bit: number, value: number): void {
  const byte = bit >> 3;
  const shift = bit & 7;
  const word = ((bytes[byte]! << 8) | (bytes[byte + 1] ?? 0)) & ~(0xff << (8 - shift));
  const next = word | ((value & 0xff) << (8 - shift));
  bytes[byte] = next >> 8;
  if (byte + 1 < bytes.length) bytes[byte + 1] = next & 0xff;
}

/**
 * Soma `steps` × 1,5 dB a todos os frames (cópia; o original fica). Frames
 * com CRC ficam como estão (mudar o ganho invalidaria o CRC).
 */
export function adjustMp3Gain(bytes: Uint8Array, steps: number): Uint8Array {
  if (!steps) return bytes;
  const out = bytes.slice();
  for (let at = 0; ; ) {
    const length = mp3FrameLength(out, at);
    if (!length || at + length > out.length) break;
    const b1 = out[at + 1]!;
    const mono = ((out[at + 3]! >> 6) & 3) === 3;
    const channels = mono ? 1 : 2;
    const mpeg1 = ((b1 >> 3) & 3) === 3;
    if (b1 & 1) {
      /* Sem CRC: a informação lateral começa logo depois do cabeçalho. */
      let bit = (at + 4) * 8;
      bit += mpeg1 ? 9 + (mono ? 5 : 3) + 4 * channels : 8 + (mono ? 1 : 2);
      const granules = mpeg1 ? 2 : 1;
      const block = mpeg1 ? 59 : 63;
      for (let g = 0; g < granules * channels; g++) {
        const gainBit = bit + g * block + 21; // depois de part2_3_length + big_values
        const value = readBits8(out, gainBit);
        writeBits8(out, gainBit, Math.min(255, Math.max(0, value + steps)));
      }
    }
    at += length;
  }
  return out;
}

/**
 * Partes mp3 → um só mp3 (só frames de áudio, pela ordem); `steps[i]` =
 * ganho da parte i em passos de 1,5 dB (normalização), omitido = 0.
 */
export function joinMp3(parts: readonly Uint8Array[], steps: readonly number[] = []): Uint8Array {
  const clean = parts.map((part, i) =>
    adjustMp3Gain(stripVbrHeader(stripId3(part)), steps[i] ?? 0),
  );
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
 * Nome do ficheiro: « Biblos - <título> - AAAA-MM-DD.<ext> » (mp3 do áudio,
 * mp4 / webm do vídeo-letra) — só ASCII
 * (acentos tirados, « » e travessões fora: o Chromium troca um nome com
 * outros caracteres por « download »), aceite em Android/Windows/macOS,
 * numa linha, com teto.
 */
export function mediaFileName(
  title: string,
  extension: "mp3" | "mp4" | "webm" = "mp3",
  now = new Date(),
): string {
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
  return `Biblos - ${clean || "Reponse"} - ${day}.${extension}`;
}
