/**
 * Voz da IA (« Ditar e ouvir »): contas puras do cliente — texto de uma
 * resposta pronto a ler em voz alta, língua pedida à xAI, formato da
 * gravação e junção do ditado ao campo.
 */
import type { UiLocale } from "../../../i18n/uiLocale";
import { scriptureQuote, sectionHeading } from "./answerText";
import { MAX_QUESTION_CHARS } from "./selectionAsk";

/** Teto do texto lido por pedido (= servidor `VOICE_LIMITS.ttsTextMax`). */
export const TTS_TEXT_MAX = 6000;
/** Ditado mais longo: pára sozinho (≈ 60 s cabem no limite do servidor). */
export const DICTATION_MAX_S = 60;

export type VoiceLanguage = "fr" | "en" | "auto";

export type VoiceErrorCode =
  | "network"
  | "busy"
  | "forbidden"
  | "empty"
  | "denied"
  | "unsupported"
  | "failed";

/** Mensagem do erro de voz (chave do uiCopy). */
export function voiceErrorKey(code: VoiceErrorCode) {
  return `voice.error.${code}` as const;
}

/**
 * Língua pedida à xAI: o francês é suportado; o crioulo haitiano não está
 * na lista da API — `auto` (deteção / leitura automática).
 */
export function voiceLanguage(locale: UiLocale): VoiceLanguage {
  return locale === "fr" ? "fr" : "auto";
}

/** Gravações que o STT da xAI deteta sozinho, por preferência. */
const RECORDER_MIMES = [
  "audio/webm;codecs=opus",
  "audio/ogg;codecs=opus",
  "audio/mp4",
  "audio/webm",
];

/** Primeiro formato suportado pelo MediaRecorder; "" = o do aparelho. */
export function pickRecorderMime(
  isSupported: (mime: string) => boolean,
): string {
  return RECORDER_MIMES.find((mime) => isSupported(mime)) ?? "";
}

/** Corta numa frase (ou palavra) sem passar `max`. */
function clipSpeech(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const sentence = Math.max(
    cut.lastIndexOf(". "),
    cut.lastIndexOf("! "),
    cut.lastIndexOf("? "),
    cut.lastIndexOf("» "),
  );
  if (sentence > max * 0.6) return cut.slice(0, sentence + 1).trim();
  const space = cut.lastIndexOf(" ");
  return (space > 0 ? cut.slice(0, space) : cut).trim();
}

/**
 * Resposta → texto para ler: títulos de secção viram frases, citações das
 * Escrituras ficam com as aspas, sem emojis nem marcas (> * _ •).
 */
export function speechText(answer: string, max = TTS_TEXT_MAX): string {
  const parts = answer
    .split(/\n{2,}/)
    .map((paragraph) => {
      const quote = scriptureQuote(paragraph);
      if (quote) return quote;
      const heading = sectionHeading(paragraph);
      if (heading) return /[.!?:]$/.test(heading) ? heading : `${heading}.`;
      return paragraph;
    })
    .map((part) =>
      part
        .replace(/\p{Extended_Pictographic}️?/gu, "")
        .replace(/^[ \t]*(?:>|[-*•]|\d+[.)])[ \t]+/gm, "")
        .replace(/[*_`#]+/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);
  return clipSpeech(parts.join(" "), max);
}

/** Ditado junta-se ao que já está no campo, sem passar o limite. */
export function appendDictation(current: string, dictated: string): string {
  const text = dictated.trim();
  if (!text) return current;
  const base = current.trimEnd();
  return (base ? `${base} ${text}` : text).slice(0, MAX_QUESTION_CHARS);
}

/** Segundos → « 0:07 ». */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
