/**
 * Escopo do rodapé do leitor: uma só superfície é dona da linha de baixo e
 * só os controlos desse fluxo aparecem. Ordem = o que está por cima ganha.
 *
 * - share        → só o ecrã Partager (sem retornos nem skips do leitor)
 * - verse_panel  → pill [Marquer | Partager] do painel do versículo
 * - overlay      → um overlay do leitor aberto (seletor de passagem, pesquisa,
 *                  menu, Histórico, Surlignages): o fluxo dele manda, sem
 *                  retornos nem skips por cima
 * - study_return → controlos de leitura (o « Retourner à … » e o ✕ vivem no
 *                  topo — `readerTopBar`); no retorno às Surlignages o pill
 *                  ‹ › salta entre marcas, e no retorno ao Histórico entre
 *                  leituras, em vez de capítulos
 * - plan_return  → controlos de leitura (o retorno ao plano e o ✕ vivem no
 *                  topo — `readerTopBar` « planReturn »)
 * - reading      → só os controlos de leitura (skips ‹ › de capítulo e ▶)
 */
export type ReaderBottomScope =
  | "share"
  | "verse_panel"
  | "overlay"
  | "study_return"
  | "plan_return"
  | "reading";

export type ReaderBottomScopeInput = {
  shareOpen: boolean;
  versePanelOpen: boolean;
  /** Algum overlay do leitor aberto (o painel do versículo já ganhou antes). */
  overlayOpen: boolean;
  /** Pilha de saltos de estudo com destino pronto (não pendente). */
  studyReturnReady: boolean;
  /** Leitura de plano com saída para o ecrã do plano. */
  planReturnReady: boolean;
};

export function readerBottomScope(i: ReaderBottomScopeInput): ReaderBottomScope {
  if (i.shareOpen) return "share";
  if (i.versePanelOpen) return "verse_panel";
  if (i.overlayOpen) return "overlay";
  if (i.studyReturnReady) return "study_return";
  if (i.planReturnReady) return "plan_return";
  return "reading";
}

/**
 * Controlos de leitura (skips ‹ › de capítulo e play ▶): pertencem à leitura
 * (sozinhos ou ao lado de um retorno). Noutro escopo ficam escondidos.
 */
export function readerBottomShowsReadingControls(scope: ReaderBottomScope): boolean {
  return scope === "reading" || scope === "study_return" || scope === "plan_return";
}
