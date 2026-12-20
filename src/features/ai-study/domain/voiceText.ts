/**
 * Voz da IA (« Ditar e ouvir »): contas puras do cliente — texto de uma
 * resposta pronto a ler em voz alta, língua pedida à xAI, formato da
 * gravação e junção do ditado ao campo.
 */
import type { UiLocale } from "../../../i18n/uiLocale";
import { scriptureQuote, sectionHeading } from "./answerText";
import { speakCertainty } from "./certainty";
import { MAX_QUESTION_CHARS } from "./selectionAsk";

/** Teto do texto de um pedido à voz (= servidor `VOICE_LIMITS.ttsTextMax`). */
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

/** Parágrafo da resposta pronto a ler: índice no ecrã e texto limpo. */
export type SpeechParagraph = { index: number; text: string };

/** Trecho de uma parte lida: o parágrafo e onde começa / acaba no texto. */
export type SpeechSegment = { paragraph: number; start: number; end: number };

/** Parte enviada à voz (um pedido TTS): texto e mapa dos parágrafos. */
export type SpeechChunk = { text: string; segments: SpeechSegment[] };

/** 1.ª parte curta (a voz começa cedo); abaixo disto junta o parágrafo seguinte. */
export const FIRST_CHUNK_MIN = 80;
/** Partes seguintes: parágrafos inteiros até este tamanho. */
export const CHUNK_MAX = 1200;

/**
 * Resposta → parágrafos para ler: títulos de secção viram frases, citações
 * das Escrituras ficam com as aspas, sem emojis nem marcas (> * _ •);
 * etiquetas de certeza lidas só como palavra (« [Débattu] » → « débattu »).
 * Os índices são os do ecrã (`answer.split(/\n{2,}/)`). Com a resposta
 * ainda a ser escrita (`final` falso), o último parágrafo fica de fora — pode
 * estar a meio.
 */
export function speechParagraphs(
  answer: string,
  final: boolean,
): SpeechParagraph[] {
  const blocks = answer.split(/\n{2,}/);
  if (!final) blocks.pop();
  return blocks
    .map((paragraph, index) => {
      const quote = scriptureQuote(paragraph);
      const heading = quote ? null : sectionHeading(paragraph);
      const raw = quote
        ? quote
        : heading
          ? /[.!?:]$/.test(heading)
            ? heading
            : `${heading}.`
          : paragraph;
      const text = speakCertainty(raw)
        .replace(/\p{Extended_Pictographic}️?/gu, "")
        .replace(/^[ \t]*(?:>|[-*•]|\d+[.)])[ \t]+/gm, "")
        .replace(/[*_`#]+/g, "")
        .replace(/\s+/g, " ")
        .trim();
      return { index, text: clipSpeech(text, TTS_TEXT_MAX) };
    })
    .filter((part) => part.text);
}

/**
 * Próxima parte a pedir à voz a partir de `from` (parágrafos inteiros, por
 * ordem): a 1.ª é um só parágrafo (mais o seguinte se for muito curto, p. ex.
 * um título); as outras juntam o que já houver até `CHUNK_MAX`. null = nada.
 */
export function nextSpeechChunk(
  paragraphs: readonly SpeechParagraph[],
  from: number,
  first: boolean,
): { chunk: SpeechChunk; next: number } | null {
  if (from >= paragraphs.length) return null;
  const parts = [paragraphs[from]];
  let length = parts[0].text.length;
  for (let i = from + 1; i < paragraphs.length; i += 1) {
    const add = paragraphs[i].text.length + 1;
    if (first ? length >= FIRST_CHUNK_MIN : length + add > CHUNK_MAX) break;
    parts.push(paragraphs[i]);
    length += add;
    if (first) break;
  }
  const segments: SpeechSegment[] = [];
  let at = 0;
  for (const part of parts) {
    segments.push({
      paragraph: part.index,
      start: at,
      end: at + part.text.length,
    });
    at += part.text.length + 1;
  }
  return {
    chunk: { text: parts.map((part) => part.text).join(" "), segments },
    next: from + parts.length,
  };
}

/** Pausa da voz entre parágrafos, em caracteres equivalentes. */
const PARAGRAPH_PAUSE_CHARS = 14;

/**
 * Parágrafo a ser lido no ponto `fraction` (0–1) do áudio de uma parte: o
 * tempo é repartido pelos parágrafos segundo o tamanho (mais uma pausa cada)
 * — a voz não dá marcas de tempo. -1 sem trechos.
 */
export function speechParagraphAt(
  segments: readonly SpeechSegment[],
  fraction: number,
): number {
  if (!segments.length) return -1;
  const weights = segments.map(
    (segment) => segment.end - segment.start + PARAGRAPH_PAUSE_CHARS,
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let position = Math.min(Math.max(fraction, 0), 1) * total;
  for (let i = 0; i < segments.length; i += 1) {
    if (position < weights[i]) return segments[i].paragraph;
    position -= weights[i];
  }
  return segments[segments.length - 1].paragraph;
}

/**
 * Inverso de `speechParagraphAt`: ponto (0–1) do áudio de uma parte onde
 * começa o parágrafo `paragraph` (mesmos pesos). -1 se não estiver na parte.
 */
export function speechParagraphStart(
  segments: readonly SpeechSegment[],
  paragraph: number,
): number {
  const weights = segments.map(
    (segment) => segment.end - segment.start + PARAGRAPH_PAUSE_CHARS,
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let before = 0;
  for (let i = 0; i < segments.length; i += 1) {
    if (segments[i].paragraph === paragraph) return total ? before / total : 0;
    before += weights[i];
  }
  return -1;
}

/** Texto ditado sem mudanças durante isto → enviado sozinho. */
export const DICTATION_AUTOSEND_MS = 10_000;

/** Segundos que faltam para o envio automático (contagem « 10 … 1 »). */
export function autoSendSeconds(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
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
