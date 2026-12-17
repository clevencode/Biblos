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
  return { text, language: language(fields.language), voice: voiceId(fields.voice) };
}

/** Transcrição do STT → texto limpo (vazio = nada percebido). */
export function sttText(data) {
  const text = data && typeof data === "object" ? data.text : "";
  return typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
}
