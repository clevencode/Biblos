/**
 * Voz da IA (« Ditar e ouvir »): validação pura dos pedidos ao proxy
 * `api/voice.mjs` — sem rede, testável.
 * - `stt`: áudio gravado no app (base64) → texto (xAI /v1/stt);
 * - `tts`: texto de uma resposta → mp3 (xAI /v1/tts), numa das vozes
 *   oferecidas no painel « Voix » (`VOICE_IDS`).
 */

export const VOICE_LIMITS = Object.freeze({
  /** Áudio descodificado: ~60 s de Opus/AAC cabem com folga. */
  audioBytesMax: 2_000_000,
  /** Corpo JSON (base64 ≈ 4/3 do áudio + campos); abaixo dos 4,5 MB da Vercel. */
  bodyBytesMax: 3_000_000,
  /** Texto lido em voz alta por pedido (o cliente corta numa frase). */
  ttsTextMax: 6000,
});

/** Línguas aceites: `auto` = deteção (STT) / leitura automática (TTS). */
export const VOICE_LANGUAGES = Object.freeze(["fr", "en", "auto"]);

/** Contentores que o STT da xAI deteta sozinho (gravações do browser). */
const AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/aac",
  "audio/x-m4a",
]);

/** Extensão do ficheiro enviado ao STT (só para o nome no multipart). */
const EXTENSIONS = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/aac": "aac",
  "audio/x-m4a": "m4a",
};

export class VoiceInputError extends Error {}

/**
 * Vozes oferecidas no app (a 1.ª é a por omissão). Igual à lista do cliente
 * (`src/features/ai-study/domain/voicePrefs.ts`; o teste ai-study compara).
 */
export const VOICE_IDS = Object.freeze(["altair", "lux", "leo", "zenith", "sal"]);
export const DEFAULT_VOICE = VOICE_IDS[0];

/** Voz escolhida no app; ausente → a por omissão; fora da lista → erro. */
export function voiceId(value) {
  if (value == null || value === "") return DEFAULT_VOICE;
  const id = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!VOICE_IDS.includes(id)) throw new VoiceInputError("Voix invalide.");
  return id;
}

function language(value) {
  const lang = typeof value === "string" ? value.trim().toLowerCase() : "auto";
  if (!VOICE_LANGUAGES.includes(lang)) throw new VoiceInputError("Langue non prise en charge.");
  return lang;
}

/** `audio/webm;codecs=opus` → `audio/webm` (se aceite). */
export function baseMime(value) {
  const mime = String(value ?? "").split(";")[0].trim().toLowerCase();
  if (!AUDIO_MIMES.has(mime)) throw new VoiceInputError("Format audio non pris en charge.");
  return mime;
}

/**
 * @param {unknown} body `{ mode: "stt", audio: base64, mime, language? }`
 * @returns {{ audio: Buffer, mime: string, filename: string, language: string }}
 */
export function parseSttInput(body) {
  if (!body || typeof body !== "object") throw new VoiceInputError("Requête invalide.");
  const { audio, mime } = /** @type {Record<string, unknown>} */ (body);
  if (typeof audio !== "string" || !audio) throw new VoiceInputError("Audio manquant.");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) throw new VoiceInputError("Audio invalide.");
  const bytes = Buffer.from(audio, "base64");
  if (bytes.length < 200) throw new VoiceInputError("Enregistrement trop court.");
  if (bytes.length > VOICE_LIMITS.audioBytesMax)
    throw new VoiceInputError("Enregistrement trop long.");
  const type = baseMime(mime);
  return {
    audio: bytes,
    mime: type,
    filename: `dictee.${EXTENSIONS[type]}`,
    language: language(/** @type {Record<string, unknown>} */ (body).language),
  };
}

/**
 * @param {unknown} body `{ mode: "tts", text, language? }`
 * @returns {{ text: string, language: string, voice: string }}
 */
export function parseTtsInput(body) {
  if (!body || typeof body !== "object") throw new VoiceInputError("Requête invalide.");
  const raw = /** @type {Record<string, unknown>} */ (body).text;
  const text = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  if (!text) throw new VoiceInputError("Texte manquant.");
  if (text.length > VOICE_LIMITS.ttsTextMax) throw new VoiceInputError("Texte trop long.");
  const fields = /** @type {Record<string, unknown>} */ (body);
  return {
    text,
    language: language(fields.language),
    voice: voiceId(fields.voice),
    /** Vídeo-letra: pede também as marcas de tempo (resposta em JSON). */
    timestamps: fields.timestamps === true,
  };
}

/** Teto de marcas de tempo devolvidas (texto ≤ 6000 car.). */
const MARKS_MAX = 8000;

const AUDIO_KEYS = ["audio", "audio_base64", "audio_data", "data"];
const TIMING_KEYS = ["audio_timestamps", "timestamps", "alignment", "word_timestamps", "words"];
const TEXT_KEYS = ["text", "word", "char", "character", "token"];

function seconds(entry, names) {
  for (const name of names) {
    const value = entry[name];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      return name.endsWith("_ms") ? value / 1000 : value;
    }
  }
  return null;
}

/** Áudio (base64) da resposta JSON da voz com marcas de tempo; null se não vier. */
export function ttsAudioBase64(data) {
  if (!data || typeof data !== "object") return null;
  for (const key of AUDIO_KEYS) {
    const value = data[key];
    if (typeof value === "string" && value.length > 16 && /^[A-Za-z0-9+/=\s]+$/.test(value.slice(0, 64))) {
      return value.replace(/\s+/g, "");
    }
  }
  return null;
}

/**
 * Marcas de tempo da voz → `[{ text, start, end }]` (segundos), por carácter
 * ou por palavra, pela ordem. Aceita as formas usuais (listas paralelas
 * `characters` + `…start_times…` / `…end_times…`, ou lista de objetos com
 * `text|word|char` + `start|start_time|start_ms` / `end…`); outra forma →
 * null (o cliente estima os tempos pelo texto).
 */
export function timestampMarks(data) {
  if (!data || typeof data !== "object") return null;
  for (const key of TIMING_KEYS) {
    const timing = data[key];
    if (!timing || typeof timing !== "object") continue;
    /* Listas paralelas. */
    if (!Array.isArray(timing)) {
      /* Forma do xAI: `graph_chars` + `graph_times` ([início, fim] por carácter). */
      if (Array.isArray(timing.graph_chars) && Array.isArray(timing.graph_times)) {
        const marks = [];
        const count = Math.min(timing.graph_chars.length, timing.graph_times.length, MARKS_MAX);
        for (let i = 0; i < count; i += 1) {
          const text = timing.graph_chars[i];
          const pair = timing.graph_times[i];
          const [start, end] = Array.isArray(pair) ? pair.map(Number) : [NaN, NaN];
          if (typeof text !== "string" || !Number.isFinite(start) || !Number.isFinite(end)) return null;
          marks.push({ text, start: Math.max(0, start), end: Math.max(start, end) });
        }
        return marks.length ? marks : null;
      }
      const chars = timing.characters ?? timing.chars ?? timing.words;
      const starts =
        timing.character_start_times_seconds ?? timing.start_times_seconds ?? timing.start_times ?? timing.starts;
      const ends =
        timing.character_end_times_seconds ?? timing.end_times_seconds ?? timing.end_times ?? timing.ends;
      if (Array.isArray(chars) && Array.isArray(starts) && Array.isArray(ends)) {
        const marks = [];
        const count = Math.min(chars.length, starts.length, ends.length, MARKS_MAX);
        for (let i = 0; i < count; i += 1) {
          const [text, start, end] = [chars[i], Number(starts[i]), Number(ends[i])];
          if (typeof text !== "string" || !Number.isFinite(start) || !Number.isFinite(end)) return null;
          marks.push({ text, start: Math.max(0, start), end: Math.max(start, end) });
        }
        return marks.length ? marks : null;
      }
      continue;
    }
    /* Lista de objetos. */
    const marks = [];
    for (const entry of timing.slice(0, MARKS_MAX)) {
      if (!entry || typeof entry !== "object") return null;
      const textKey = TEXT_KEYS.find((name) => typeof entry[name] === "string");
      const start = seconds(entry, ["start", "start_time", "start_s", "start_seconds", "start_ms", "start_time_ms"]);
      const end = seconds(entry, ["end", "end_time", "end_s", "end_seconds", "end_ms", "end_time_ms"]);
      if (!textKey || start == null || end == null) return null;
      marks.push({ text: entry[textKey], start, end: Math.max(start, end) });
    }
    return marks.length ? marks : null;
  }
  return null;
}

/** Transcrição do STT → texto limpo (vazio = nada percebido). */
export function sttText(data) {
  const text = data && typeof data === "object" ? data.text : "";
  return typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
}
