/**
 * Skips entre marcas (fluxo « Retourner à Surlignages »): ‹ › percorrem a
 * lista de surlignages na MESMA ordem do painel (mais recente primeiro).
 */
export type MarkSkipRef = { bookId: string; chapterId: string; verse: number };

export function markSkipKey(ref: MarkSkipRef): string {
  return `${ref.bookId.toUpperCase()}.${ref.chapterId}.${ref.verse}`;
}

export type MarkSkipState<T extends MarkSkipRef> = {
  /** Posição da marca actual na lista (-1 se já não existe). */
  index: number;
  prev: T | null;
  next: T | null;
};

/**
 * Vizinhos da marca actual. Se a marca foi desmarcada entretanto, usa a
 * última posição conhecida: › segue para a marca que ficou nesse lugar.
 */
export function markSkipNeighbors<T extends MarkSkipRef>(
  list: readonly T[],
  currentKey: string | null,
  lastIndex = -1,
): MarkSkipState<T> {
  const index = currentKey ? list.findIndex((m) => markSkipKey(m) === currentKey) : -1;
  if (index >= 0) {
    return {
      index,
      prev: index > 0 ? list[index - 1]! : null,
      next: index < list.length - 1 ? list[index + 1]! : null,
    };
  }
  if (lastIndex < 0 || list.length === 0) return { index: -1, prev: null, next: null };
  const at = Math.min(lastIndex, list.length);
  return {
    index: -1,
    prev: at > 0 ? list[at - 1]! : null,
    next: at < list.length ? list[at]! : null,
  };
}

/** Pill [‹ | ›] só faz sentido com pelo menos um destino (uma marca só → sem pill). */
export function markSkipHasTarget(state: { prev: unknown; next: unknown }): boolean {
  return state.prev !== null || state.next !== null;
}

/**
 * Skips entre leituras (fluxo « Retourner à l’historique »): percorrem uma
 * FOTOGRAFIA da lista tirada ao escolher a leitura — ler acrescenta entradas
 * ao histórico, e a lista viva mudaria a ordem por baixo dos skips. A lista
 * vem como o painel a mostra (mais recente primeiro); os skips seguem o
 * tempo: ‹ = leitura anterior (mais antiga), › = seguinte (mais recente).
 */
export type HistorySkipState<T> = {
  prev: (T & { index: number }) | null;
  next: (T & { index: number }) | null;
};

export function historySkipNeighbors<T>(
  queue: readonly T[],
  index: number,
): HistorySkipState<T> {
  if (index < 0 || index >= queue.length) return { prev: null, next: null };
  const at = (i: number) =>
    i >= 0 && i < queue.length ? { ...queue[i]!, index: i } : null;
  return { prev: at(index + 1), next: at(index - 1) };
}
