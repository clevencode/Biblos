/**
 * Navegação do leitor — fonte única das três decisões de « sair »:
 *
 * - `readerBackTarget`  → voltar UM nível (Android, navegador, Escape, pill ‹
 *                         do topo): fecha a camada de cima, LIFO.
 * - `readerCloseTarget` → ✕ do topo numa jornada (menu, submenus, painel do
 *                         versículo, Partager): sai da jornada inteira.
 * - `readerTopBar`      → o que o topo mostra: passagem à esquerda ou pill
 *                         ‹ + ✕ (jornada / retorno de estudo), e qual o botão
 *                         da direita.
 *
 * Padrão do topo em todas as jornadas, com ou sem plano:
 * [‹ título] à esquerda (voltar = `readerBackTarget`) · [✕] à direita
 * (`readerCloseTarget`). O retorno de estudo (leitura aberta a partir do
 * Histórico, das Marcas, da Pesquisa ou das referências) usa o mesmo padrão:
 * [‹ Retourner à …] · [✕ sai da cadeia]. Sem nada disto, numa leitura de
 * plano: [‹ Retourner à <plano> n/n] · [✕ sai do plano].
 */

export type ReaderNavInput = {
  /** Roda de cor por cima do painel do versículo. */
  colorEditorOpen: boolean;
  /** Hub de tabs do painel do versículo. */
  verseHubOpen: boolean;
  /** Nota do dia no fim de um passo do plano. */
  dayNoteOpen: boolean;
  shareOpen: boolean;
  historyOpen: boolean;
  marksOpen: boolean;
  wordSearchOpen: boolean;
  pickerOpen: boolean;
  bookSearchOpen: boolean;
  toolsMenuOpen: boolean;
  /** Painel do versículo (Options). */
  versePanelOpen: boolean;
  /** Pilha de saltos de estudo não vazia. */
  studyJumpOpen: boolean;
  planReading: boolean;
};

export type ReaderBackTarget =
  | "colorEditor"
  | "verseHub"
  | "dayNote"
  | "share"
  | "historyOrMarks"
  | "wordSearch"
  | "picker"
  | "bookSearch"
  | "tools"
  | "versePanel"
  | "studyJump"
  | "plan";

/** Voltar um nível: a camada de cima fecha primeiro. `null` = nada a fechar. */
export function readerBackTarget(i: ReaderNavInput): ReaderBackTarget | null {
  /* Camadas por cima do painel do versículo. */
  if (i.colorEditorOpen) return "colorEditor";
  if (i.verseHubOpen) return "verseHub";
  if (i.dayNoteOpen) return "dayNote";
  if (i.shareOpen) return "share";
  /* Submenus do menu: voltar regressa ao menu. */
  if (i.historyOpen || i.marksOpen) return "historyOrMarks";
  if (i.wordSearchOpen) return "wordSearch";
  if (i.pickerOpen) return "picker";
  if (i.bookSearchOpen) return "bookSearch";
  if (i.toolsMenuOpen) return "tools";
  if (i.versePanelOpen) return "versePanel";
  /* Depois das camadas: retornos do fluxo de leitura. */
  if (i.studyJumpOpen) return "studyJump";
  if (i.planReading) return "plan";
  return null;
}

export type ReaderCloseTarget =
  | "verseJourney"
  | "historyOrMarks"
  | "wordSearch"
  | "tools";

/**
 * ✕ do topo numa jornada: saída total. O painel do versículo, a roda de cor e
 * o Partager formam uma só jornada (fecha também a seleção).
 */
export function readerCloseTarget(i: ReaderNavInput): ReaderCloseTarget | null {
  if (i.shareOpen || i.versePanelOpen) return "verseJourney";
  if (i.historyOpen || i.marksOpen) return "historyOrMarks";
  if (i.wordSearchOpen) return "wordSearch";
  if (i.toolsMenuOpen) return "tools";
  return null;
}

/** Jornada com navbar de retorno ([‹ título] · [✕]) no topo. */
export function readerJourneyOpen(i: ReaderNavInput): boolean {
  return (
    i.shareOpen ||
    i.versePanelOpen ||
    i.toolsMenuOpen ||
    i.wordSearchOpen ||
    i.historyOpen ||
    i.marksOpen
  );
}

export type ReaderTopBarInput = ReaderNavInput & {
  /** Roll do seletor de passagem visível (o seletor tem o seu ✕). */
  pickerRollOpen: boolean;
  /** Leitura de plano com saída para o hub. */
  planExitAvailable: boolean;
  /** Retorno de estudo pronto (Histórico / Marcas / Pesquisa / refs). */
  studyReturnReady: boolean;
  /** Veio de outro ecrã da app (ex. conversa IA) com retorno para lá. */
  appReturnAvailable?: boolean;
  /** O gatilho do menu vive no topo (senão flutua no rodapé). */
  menuInHeader: boolean;
};

export type ReaderTopBarTools =
  /** ✕ que recolhe o seletor de passagem. */
  | "pickerDismiss"
  /** Navbar de retorno da jornada: [‹ título] · [✕]. */
  | "journey"
  /** Retorno de estudo: [‹ Retourner à …] · [✕ sai da cadeia]. */
  | "studyReturn"
  /** Retorno ao plano: [‹ Retourner à <plano> n/n] · [✕ sai do plano]. */
  | "planReturn"
  /** Retorno a outro ecrã da app (IA): [‹ Retourner à IA] · [✕]. */
  | "appReturn"
  /** Gatilho ☰ do menu. */
  | "menu";

export type ReaderTopBar = {
  /** Passagem (roll / skips) à esquerda — escondida numa jornada ou retorno. */
  showPassage: boolean;
  tools: ReaderTopBarTools | null;
};

export function readerTopBar(i: ReaderTopBarInput): ReaderTopBar {
  const journey = readerJourneyOpen(i);
  const studyReturn = i.studyReturnReady && !journey && !i.pickerOpen;
  const tools: ReaderTopBarTools | null = i.pickerRollOpen
    ? "pickerDismiss"
    : i.pickerOpen
      ? null
      : journey
        ? "journey"
        : studyReturn
          ? "studyReturn"
          : i.appReturnAvailable
            ? "appReturn"
            : i.planExitAvailable
            ? "planReturn"
            : i.menuInHeader
              ? "menu"
              : null;
  return {
    showPassage:
      tools !== "journey" &&
      tools !== "studyReturn" &&
      tools !== "planReturn" &&
      tools !== "appReturn",
    tools,
  };
}
