/**
 * Escopo do rodapé do leitor: uma só superfície é dona da linha de baixo e
 * só os controlos desse fluxo aparecem. Ordem = o que está por cima ganha.
 *
 * - share        → só o ecrã Partager (sem retornos nem skips do leitor)
 * - verse_panel  → pill [Marquer | Partager] do painel do versículo
 * - library      → Histórico / Surlignages abertos (o ‹ da topbar volta)
 * - study_return → « Retourner à … » (+ skips entre marcas) + skips de capítulo
 * - plan_return  → « Retour » ao plano + skips de capítulo
 * - reading      → só os skips de capítulo
 */
export type ReaderBottomScope =
  | "share"
  | "verse_panel"
  | "library"
  | "study_return"
  | "plan_return"
  | "reading";

export type ReaderBottomScopeInput = {
  shareOpen: boolean;
  versePanelOpen: boolean;
  libraryOpen: boolean;
  /** Pilha de saltos de estudo com destino pronto (não pendente). */
  studyReturnReady: boolean;
  /** Leitura de plano com saída para o ecrã do plano. */
  planReturnReady: boolean;
};

export function readerBottomScope(i: ReaderBottomScopeInput): ReaderBottomScope {
  if (i.shareOpen) return "share";
  if (i.versePanelOpen) return "verse_panel";
  if (i.libraryOpen) return "library";
  if (i.studyReturnReady) return "study_return";
  if (i.planReturnReady) return "plan_return";
  return "reading";
}

/**
 * Skips ‹ › de capítulo: pertencem à leitura. Fora no Partager e no painel
 * do versículo (aí o mesmo pill é [Marquer | Partager]).
 */
export function readerBottomShowsChapterSkips(scope: ReaderBottomScope): boolean {
  return scope !== "share" && scope !== "verse_panel";
}
