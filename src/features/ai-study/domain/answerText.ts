/**
 * Texto da resposta da IA (texto simples, chega em streaming) → formato da
 * UI: parágrafos separados por linha vazia, cada item « • » e cada pergunta
 * numerada « 1. » na sua linha, intertítulos « ## Texte » como parágrafo
 * próprio, sem nenhum emoji (pedido do utilizador), citações das
 * Escrituras « > » (uma por parágrafo, as linhas seguidas juntas). Funciona com
 * texto parcial (cada frame do streaming) e com o final. As referências
 * citadas no texto viram os chips da resposta. As marcas de memória
 * (`[[mémoire: …]]`) nunca chegam ao ecrã.
 */
import { citationRefs } from "./citations";
import { stripMemoryTags } from "./memoryTags";
import type { VerseStudyAnswer } from "./types";

/** Teto da resposta guardada (estudo longo + continuações cabem com folga). */
export const ANSWER_TEXT_MAX = 20000;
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
const SCRIPTURE_PREFIX = "> ";
/** Prefixo de um intertítulo no texto normalizado. */
const HEADING_PREFIX = "## ";
/** Emoji à frente de um título (respostas guardadas com « ## 📖 Texte »). */
const HEADING_EMOJI = /^\p{Extended_Pictographic}\uFE0F?\s*/u;
/** Qualquer emoji (com seletor de variação, junção e tom de pele) e o espaço antes dele. */
const EMOJI = /[ \t]*[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}]\uFE0F?(?:\u200D[\p{Extended_Pictographic}]\uFE0F?)*/gu;
/** Intertítulo das respostas antigas: emoji + texto curto (« 📖 Texte »). */
const LEGACY_EMOJI_HEADING = /^\p{Extended_Pictographic}\uFE0F?\s*(\S[^\n]{0,46})$/u;

/**
 * Parágrafo que é um intertítulo: « ## Texte » (também « ## 📖 Texte »
 * guardado), ou (respostas antigas) só com emoji à frente. Devolve o título
 * sem marca nem emoji, ou null.
 */
export function sectionHeading(paragraph: string): string | null {
  if (paragraph.startsWith(HEADING_PREFIX)) {
    return paragraph.slice(HEADING_PREFIX.length).replace(HEADING_EMOJI, "").trim() || null;
  }
  return LEGACY_EMOJI_HEADING.exec(paragraph)?.[1]?.trim() ?? null;
}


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
      /* Negrito/itálico Markdown que escape ao pedido. */
      .replace(/\*\*([^*\n]+)\*\*/g, "$1")
      /* Linhas « # » longas não são intertítulos: ficam texto. */
      .replace(/^[ \t]*#{1,6}[ \t]+(?=[^\n]{61,}$)/gm, "")
      /* Intertítulo « ## Texte » (curto, sozinho na linha) → parágrafo
         próprio; emoji à frente sai. */
      .replace(
        /^[ \t]*#{1,6}[ \t]+(?:\p{Extended_Pictographic}\uFE0F?\s*)?([^\n]{1,60}?)[ \t]*$/gmu,
        `\n\n${HEADING_PREFIX}$1\n\n`,
      )
      /* Título só com emoji à frente (sem « ## ») → intertítulo sem emoji. */
      .replace(
        /^[ \t]*\p{Extended_Pictographic}\uFE0F?[ \t]*([^\n]{1,48}?)[ \t]*$/gmu,
        `\n\n${HEADING_PREFIX}$1\n\n`,
      )
      /* Nenhum emoji no resto do texto. */
      .replace(EMOJI, "")
      /* Parágrafos; cada item « • » / « - » / « * », cada pergunta « 1. » e
         cada citação « > » fica na sua linha. */
      .split(/\n{2,}|\n(?=\s*[•*-]\s)|\n(?=\s*\d{1,2}[.)]\s)|\n(?=\s*>)|(?<=^\s*>[^\n]*)\n/m)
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
