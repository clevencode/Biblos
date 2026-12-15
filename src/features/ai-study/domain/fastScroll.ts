/**
 * Fast scroller da conversa (padrão Google Docs / Android « fast scroll »):
 * contas puras — posição da alça ↔ scroll e secção (pergunta) à vista.
 * A alça tem tamanho fixo e percorre a pista em proporção ao scroll.
 */

/** Pergunta « atual » = a última cujo topo passou esta fração da área. */
export const SPY_LINE = 0.35;
/** Altura da alça (px). */
export const THUMB_PX = 48;
/** Sem rolar durante isto (e sem arrastar): a alça esconde-se. */
export const HIDE_MS = 1500;
/** Só vale a pena com pelo menos isto de ecrãs de conteúdo. */
export const MIN_SCREENS = 2;

export type ScrollBox = {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function maxScroll(box: ScrollBox): number {
  return Math.max(0, box.scrollHeight - box.clientHeight);
}

/** Conversa longa o bastante para mostrar a alça. */
export function isLongScroll(box: ScrollBox): boolean {
  return (
    box.clientHeight > 0 && box.scrollHeight >= box.clientHeight * MIN_SCREENS
  );
}

/** Topo da alça na pista (px) para o scroll atual. */
export function thumbOffset(
  box: ScrollBox,
  trackHeight: number,
  thumb = THUMB_PX,
): number {
  const room = Math.max(0, trackHeight - thumb);
  const max = maxScroll(box);
  return max ? clamp(box.scrollTop / max, 0, 1) * room : 0;
}

/** Scroll (px) que corresponde à alça com o topo em `offset` na pista. */
export function scrollForThumb(
  offset: number,
  box: ScrollBox,
  trackHeight: number,
  thumb = THUMB_PX,
): number {
  const room = Math.max(0, trackHeight - thumb);
  const progress = room ? clamp(offset / room, 0, 1) : 0;
  return Math.round(progress * maxScroll(box));
}

/**
 * Secção à vista: índice da última cujo topo (`offsets`, px no conteúdo)
 * passou a linha de leitura; no fim do conteúdo, a última. −1 sem secções.
 */
export function sectionIndexAt(
  offsets: readonly number[],
  box: ScrollBox,
): number {
  if (!offsets.length) return -1;
  if (maxScroll(box) - box.scrollTop < 4) return offsets.length - 1;
  const line = box.scrollTop + box.clientHeight * SPY_LINE;
  let index = 0;
  offsets.forEach((offset, i) => {
    if (offset <= line) index = i;
  });
  return index;
}
