/**
 * Vídeo-letra (Statut WhatsApp): texto narrado → linhas curtas com tempo.
 *
 * - `videoChunks`: a resposta inteira em partes da voz (o vídeo dura o áudio
 *   todo); `shiftLines` põe as linhas de cada parte no tempo do vídeo.
 * - `parseTimestampsToLines`: marcas de tempo da voz (por carácter ou por
 *   palavra) → palavras → linhas (quebra em « . : ; ! ? »; frase longa em
 *   linhas equilibradas de ≤ 35 caracteres, boa leitura no telemóvel). Sem marcas, os tempos são estimados pelo
 *   tamanho das palavras (+ pausa nas pontuações) ao longo da duração.
 */
import { nextSpeechChunk, speechParagraphs } from "./voiceText";

export type LyricLine = { text: string; start: number; end: number };
export type TimedMark = { text: string; start: number; end: number };

/** Comprimento alvo de uma linha no ecrã do telemóvel. */
export const LINE_MAX_CHARS = 35;

const LINE_BREAK = /[.:;!?…»"]$/u;

/**
 * Resposta inteira → textos das partes da voz (parágrafos inteiros, até
 * `CHUNK_MAX` cada, como na leitura), pela ordem.
 */
export function videoChunks(answer: string): string[] {
  const paragraphs = speechParagraphs(answer, true);
  const chunks: string[] = [];
  for (let cursor = 0; ; ) {
    const taken = nextSpeechChunk(paragraphs, cursor, false);
    if (!taken) break;
    chunks.push(taken.chunk.text);
    cursor = taken.next;
  }
  return chunks;
}

/** Linhas de uma parte → tempo do vídeo inteiro (parte começa em `offset`). */
export function shiftLines(lines: readonly LyricLine[], offset: number): LyricLine[] {
  return lines.map((line) => ({ ...line, start: line.start + offset, end: line.end + offset }));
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
