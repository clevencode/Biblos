/**
 * Capítulo atual do leitor, para a IA — em qualquer conversa (geral, de
 * versículo, retomada). Só memória, nada persistido nem sincronizado.
 *
 * Custo zero durante a leitura: o leitor regista uma sonda (`registerReading
 * Probe`) lida apenas no momento do pedido. Os versículos visíveis medem-se ao
 * fim de cada scroll (com atraso) e ficam guardados, porque quando o chat IA
 * está aberto o painel da Bíblia está `hidden` e já não tem medidas.
 */

export type CurrentReading = {
  /** USFM do capítulo (ex. « JHN.4 »). */
  usfm: string;
  /** Referência legível (ex. « Jean 4 »). */
  reference: string;
  /** Tradução (ex. « Segond 21 »). */
  version: string;
  /** Faixa de versículos visível no ecrã (ex. « 10-18 »), se medida. */
  visible?: string;
  /** Texto dos versículos visíveis (numerados, com teto). */
  text?: string;
};

export type ReadingVerse = { number: number; text: string };

/** Mesmo teto do texto de versículo aceite pelo servidor. */
export const READING_TEXT_MAX = 1500;

type Probe = () => CurrentReading | null;

let probe: Probe | null = null;

/** O leitor regista a sonda; devolve a função que a remove (só se for a sua). */
export function registerReadingProbe(next: Probe): () => void {
  probe = next;
  return () => {
    if (probe === next) probe = null;
  };
}

/** Capítulo atual no momento do pedido; `null` sem leitor / sem capítulo. */
export function currentReadingForAi(): CurrentReading | null {
  try {
    return probe?.() ?? null;
  } catch {
    return null;
  }
}

/** « 10-18 », « 7 » ou `undefined`. */
export function formatVerseRange(range: { from: number; to: number } | null): string | undefined {
  if (!range) return undefined;
  const from = Math.min(range.from, range.to);
  const to = Math.max(range.from, range.to);
  return from === to ? String(from) : `${from}-${to}`;
}

/**
 * Texto dos versículos da faixa, numerados, até `max` caracteres (corta no
 * último versículo inteiro; um só versículo longo corta no limite com « … »).
 */
export function readingText(
  verses: readonly ReadingVerse[],
  range: { from: number; to: number } | null,
  max = READING_TEXT_MAX,
): string | undefined {
  if (!range) return undefined;
  let out = "";
  for (const verse of verses) {
    if (verse.number < range.from || verse.number > range.to) continue;
    const text = String(verse.text ?? "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const piece = `${out ? " " : ""}${verse.number} ${text}`;
    if (out.length + piece.length > max) {
      if (!out) out = `${piece.slice(0, max - 1).trimEnd()}…`;
      break;
    }
    out += piece;
  }
  return out || undefined;
}

/**
 * Primeiro e último versículo cujo bloco cruza a janela `[top, bottom]`.
 * `rects` em ordem do documento (versículos não se sobrepõem em altura), por
 * isso a busca é binária: barato mesmo no Salmo 119.
 */
export function visibleRange(
  rects: readonly { number: number; top: number; bottom: number }[],
  top: number,
  bottom: number,
): { from: number; to: number } | null {
  if (!rects.length || !(bottom > top)) return null;
  let lo = 0;
  let hi = rects.length - 1;
  let first = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (rects[mid].bottom > top) {
      first = mid;
      hi = mid - 1;
    } else lo = mid + 1;
  }
  if (first < 0 || rects[first].top >= bottom) return null;
  let last = first;
  while (last + 1 < rects.length && rects[last + 1].top < bottom) last += 1;
  return { from: rects[first].number, to: rects[last].number };
}

/** Mede os versículos visíveis dentro do `root` com scroll; `null` se oculto. */
export function measureVisibleVerses(root: HTMLElement | null): { from: number; to: number } | null {
  if (!root) return null;
  const box = root.getBoundingClientRect();
  if (!(box.height > 0)) return null;
  const top = Math.max(box.top, 0);
  const bottom = Math.min(box.bottom, window.innerHeight || box.bottom);
  const rects: { number: number; top: number; bottom: number }[] = [];
  for (const el of root.querySelectorAll<HTMLElement>("[data-verse]")) {
    const number = Number(el.dataset.verse);
    if (!Number.isInteger(number) || number < 1) continue;
    const rect = el.getBoundingClientRect();
    if (!(rect.height > 0)) continue;
    rects.push({ number, top: rect.top, bottom: rect.bottom });
  }
  return visibleRange(rects, top, bottom);
}
