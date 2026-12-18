/**
 * Vídeo-letra (Statut WhatsApp): texto narrado → linhas curtas com tempo.
 *
 * - `videoExcerpt`: o trecho do vídeo — parágrafos inteiros do início da
 *   resposta até ~1 min de voz (o Statut corta vídeos longos); um 1.º
 *   parágrafo maior que isso é cortado na última frase que cabe.
 * - `parseTimestampsToLines`: marcas de tempo da voz (por carácter ou por
 *   palavra) → palavras → linhas (quebra em « . : ; ! ? »; frase longa em
 *   linhas equilibradas de ≤ 35 caracteres, boa leitura no telemóvel). Sem marcas, os tempos são estimados pelo
 *   tamanho das palavras (+ pausa nas pontuações) ao longo da duração.
 */
import { speechParagraphs } from "./voiceText";

export type LyricLine = { text: string; start: number; end: number };
export type TimedMark = { text: string; start: number; end: number };

/** Caracteres de voz que cabem no vídeo (~14 car./s → ≈ 50 s). */
export const VIDEO_TEXT_MAX = 700;
/** Comprimento alvo de uma linha no ecrã do telemóvel. */
export const LINE_MAX_CHARS = 35;

const LINE_BREAK = /[.:;!?…»"]$/u;

/** Trecho do vídeo: início da resposta (parágrafos inteiros) até ~1 min. */
export function videoExcerpt(answer: string, max = VIDEO_TEXT_MAX): string {
  const parts = speechParagraphs(answer, true).map((part) => part.text);
  let out = "";
  for (const part of parts) {
    const next = out ? `${out} ${part}` : part;
    if (next.length <= max) {
      out = next;
      continue;
    }
    if (!out) out = cutAtSentence(part, max);
    break;
  }
  return out;
}

/** Corta na última frase que cabe em `max` (senão na última palavra). */
function cutAtSentence(text: string, max: number): string {
  const head = text.slice(0, max);
  const sentence = head.match(/^[\s\S]*[.!?…](?=\s|$)/u)?.[0];
  if (sentence && sentence.length >= max * 0.4) return sentence.trim();
  const word = head.replace(/\s+\S*$/u, "");
  return `${(word || head).trim()}…`;
}

type Word = { text: string; start: number; end: number };

/** Marcas por carácter (a maioria com 1 carácter) → palavras; por palavra → tal e qual. */
function marksToWords(marks: readonly TimedMark[]): Word[] {
  const charLevel =
    marks.filter((mark) => [...mark.text].length <= 1).length >= marks.length * 0.8;
  if (!charLevel) {
    return marks
      .map((mark) => ({ text: mark.text.trim(), start: mark.start, end: mark.end }))
      .filter((word) => word.text);
  }
  const words: Word[] = [];
  let current: Word | null = null;
  for (const mark of marks) {
    if (/^\s*$/u.test(mark.text)) {
      if (current) words.push(current);
      current = null;
      continue;
    }
    if (current) {
      current.text += mark.text;
      current.end = Math.max(current.end, mark.end);
    } else {
      current = { text: mark.text, start: mark.start, end: mark.end };
    }
  }
  if (current) words.push(current);
  return words;
}

/** Sem marcas: tempos pelo tamanho das palavras (pausa a mais nas pontuações). */
function estimateWords(text: string, duration: number): Word[] {
  const tokens = text.split(/\s+/u).filter(Boolean);
  const weights = tokens.map(
    (token) => token.length + 1 + (LINE_BREAK.test(token) ? 6 : /,$/u.test(token) ? 3 : 0),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const span = Math.max(0, duration);
  let at = 0;
  return tokens.map((token, i) => {
    const start = total ? (at / total) * span : 0;
    at += weights[i]!;
    return { text: token, start, end: total ? (at / total) * span : 0 };
  });
}

/**
 * Palavras → linhas: cada frase (até « . : ; ! ? ») vira uma ou mais linhas;
 * uma frase maior que `LINE_MAX_CHARS` é partida em linhas de tamanho
 * parecido (nada de uma palavra sozinha no fim).
 */
function wordsToLines(words: readonly Word[]): LyricLine[] {
  const lines: LyricLine[] = [];
  let sentence: Word[] = [];
  const flush = () => {
    if (sentence.length) lines.push(...balancedLines(sentence));
    sentence = [];
  };
  for (const word of words) {
    sentence.push(word);
    if (LINE_BREAK.test(word.text)) flush();
  }
  flush();
  return lines;
}

function balancedLines(words: readonly Word[]): LyricLine[] {
  const length = words.reduce((sum, word) => sum + word.text.length, 0) + words.length - 1;
  const target = length / Math.ceil(length / LINE_MAX_CHARS);
  const lines: LyricLine[] = [];
  let current: LyricLine | null = null;
  for (const word of words) {
    if (current) {
      const joined = current.text.length + 1 + word.text.length;
      /* Parte quando passa do máximo, ou quando parar aqui fica mais perto do alvo. */
      if (joined > LINE_MAX_CHARS || Math.abs(current.text.length - target) < Math.abs(joined - target)) {
        lines.push(current);
        current = null;
      }
    }
    if (current) {
      current.text = `${current.text} ${word.text}`;
      current.end = word.end;
    } else {
      current = { text: word.text, start: word.start, end: word.end };
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Marcas de tempo da voz → linhas `{ text, start, end }` (segundos). `marks`
 * null / vazio → tempos estimados pelo texto ao longo de `duration`.
 */
export function parseTimestampsToLines(
  text: string,
  marks: readonly TimedMark[] | null,
  duration: number,
): LyricLine[] {
  const words = marks?.length ? marksToWords(marks) : [];
  return wordsToLines(words.length ? words : estimateWords(text.trim(), duration));
}

/** Linha a mostrar em destaque no instante `t` (-1 antes da 1.ª). */
export function activeLineIndex(lines: readonly LyricLine[], t: number): number {
  let index = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i]!.start <= t) index = i;
    else break;
  }
  return index;
}
