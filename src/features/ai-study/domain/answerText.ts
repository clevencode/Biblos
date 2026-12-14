/**
 * Texto da resposta da IA (texto simples, chega em streaming) → formato da
 * UI: parágrafos separados por linha vazia, cada item « • » na sua linha,
 * intertítulos com emoji (« 📖 Texte ») como parágrafo próprio, citações das
 * Escrituras « > » (uma por parágrafo, as linhas seguidas juntas). Funciona com
 * texto parcial (cada frame do streaming) e com o final. As referências
 * citadas no texto viram os chips da resposta. As marcas de memória
 * (`[[mémoire: …]]`) nunca chegam ao ecrã.
 */
import { citationRefs } from "./citations";
import { stripMemoryTags } from "./memoryTags";
import type { VerseStudyAnswer } from "./types";

/** Teto da resposta guardada (estudo longo cabe com folga). */
export const ANSWER_TEXT_MAX = 9000;
/** Chips de referência por resposta. */
const REF_CHIPS_MAX = 5;

/** Remove controlo/zero-width, une espaços, Unicode NFC. */
function cleanLine(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u2028\u2029\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Prefixo de uma citação das Escrituras no texto normalizado. */
export const SCRIPTURE_PREFIX = "> ";

/** Linhas « > » seguidas (citação em várias linhas) → uma só linha. */
function joinQuoteLines(text: string): string {
  return text.replace(/^[ \t]*>[^\n]*(?:\n[ \t]*>[^\n]*)+/gm, (block) =>
    `> ${block
      .split("\n")
      .map((line) => line.replace(/^[ \t]*>[ \t]?/, "").trim())
      .filter(Boolean)
      .join(" ")}`,
  );
}

/**
 * Parágrafo que é uma citação das Escrituras: marcado « > » pela IA, ou
 * (respostas antigas) só uma citação entre « » seguida da referência.
 * Devolve o texto da citação, ou null.
 */
export function scriptureQuote(paragraph: string): string | null {
  if (paragraph.startsWith(SCRIPTURE_PREFIX)) {
    return paragraph.slice(SCRIPTURE_PREFIX.length).trim() || null;
  }
  return /^«[^«»]{12,}»\s*\([^()]{3,40}\)\.?$/u.test(paragraph)
    ? paragraph
    : null;
}

export function normalizeAnswerText(raw: string): string {
  return (
    joinQuoteLines(stripMemoryTags(raw).replace(/\r\n?/g, "\n"))
      /* Markdown que escape ao pedido: negrito/itálico e # de títulos. */
      .replace(/\*\*([^*\n]+)\*\*/g, "$1")
      .replace(/^[ \t]*#{1,6}[ \t]+/gm, "")
      /* Intertítulo (« 📖 Texte ») sozinho na linha → parágrafo próprio. */
      .replace(/^[ \t]*(\p{Extended_Pictographic}️?[^\n]{1,48}?)[ \t]*$/gmu, "\n\n$1\n\n")
      /* Parágrafos; cada item « • » / « - » / « * » e cada citação « > »
         fica na sua linha. */
      .split(/\n{2,}|\n(?=\s*[•*-]\s)|\n(?=\s*>)|(?<=^\s*>[^\n]*)\n/m)
      .map((paragraph) =>
        cleanLine(paragraph)
          .replace(/^[-*]\s/, "• ")
          .replace(/^>\s*/, SCRIPTURE_PREFIX),
      )
      .filter(Boolean)
      .join("\n\n")
      .slice(0, ANSWER_TEXT_MAX)
  );
}

/** Texto final (ou parcial, ao parar) → resposta com chips das citações. */
export function answerFromText(raw: string, stopped = false): VerseStudyAnswer {
  const text = normalizeAnswerText(raw);
  return {
    text,
    refs: citationRefs(text, REF_CHIPS_MAX),
    ...(stopped ? { stopped: true } : {}),
  };
}
