/**
 * « Demander à propos » (padrão Google AI Mode): selecionar texto na
 * conversa mostra um botão; tocar leva o excerto para a barra de mensagem
 * como citação. Contas puras: texto da seleção, posição do botão (fora da
 * barra de ferramentas nativa e da faixa do fast scroller) e o pedido final.
 */

/** Limite do pedido enviado ao serviço (= campo da barra). */
export const MAX_QUESTION_CHARS = 500;
/** Excerto citado: no máximo isto (o resto vira « … »). */
export const QUOTE_MAX_CHARS = 180;
/** Campo com citação: menos espaço (citação + moldura cabem no limite). */
export const QUOTED_QUESTION_MAX = 280;
/** Seleções mais curtas não mostram o botão (toque acidental). */
export const MIN_SELECTION_CHARS = 2;
/** Folga entre a seleção e o botão (px). */
export const ASK_GAP_PX = 10;
/** Margem lateral mínima do botão (px). */
export const ASK_EDGE_PX = 12;

/** Texto selecionado limpo (espaços e quebras colapsados); null se curto. */
export function normalizeSelection(raw: string): string | null {
  const text = raw.replace(/\s+/g, " ").trim();
  return text.length >= MIN_SELECTION_CHARS ? text : null;
}

/** Citação curta, cortada numa palavra, com « … » se cortada. */
export function clipQuote(text: string, max = QUOTE_MAX_CHARS): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * Pedido com citação: `template` tem `{quote}` e `{question}`; pergunta
 * vazia → `fallback`. Nunca passa `MAX_QUESTION_CHARS` (a citação encolhe).
 */
export function composeAskAbout(
  quote: string,
  question: string,
  template: string,
  fallback: string,
): string {
  const ask = question.trim() || fallback;
  const frame = template.replace("{quote}", "").replace("{question}", ask);
  const room = Math.max(20, MAX_QUESTION_CHARS - frame.length);
  const clipped = clipQuote(quote, Math.min(QUOTE_MAX_CHARS, room));
  return template.replace("{quote}", clipped).replace("{question}", ask);
}

export type Box = { left: number; top: number; right: number; bottom: number };
export type AskPlacement = {
  left: number;
  top: number;
  /** Abaixo da seleção (a barra nativa Copier/Partager fica por cima). */
  below: boolean;
};

/**
 * Posição do botão (canto sup. esquerdo, px na área `area`): centrado na
 * seleção, por baixo dela; sem espaço em baixo, por cima. Nunca entra na
 * faixa direita `reserveRight` (fast scroller / sumário). Seleção fora da
 * área visível → null (esconde).
 */
export function placeAskButton(
  selection: Box,
  area: Box,
  size: { width: number; height: number },
  reserveRight: number,
): AskPlacement | null {
  if (selection.bottom < area.top || selection.top > area.bottom) return null;
  const center = (selection.left + selection.right) / 2;
  const minLeft = area.left + ASK_EDGE_PX;
  const maxLeft = area.right - reserveRight - size.width;
  const left = Math.max(minLeft, Math.min(maxLeft, center - size.width / 2));
  const belowTop = selection.bottom + ASK_GAP_PX;
  if (belowTop + size.height <= area.bottom) {
    return { left, top: belowTop, below: true };
  }
  const aboveTop = selection.top - ASK_GAP_PX - size.height;
  if (aboveTop >= area.top) return { left, top: aboveTop, below: false };
  /* Seleção maior que a área: fica no fundo visível. */
  return { left, top: area.bottom - size.height - ASK_GAP_PX, below: true };
}
