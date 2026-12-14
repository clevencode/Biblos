/** Navegação do leitor: voltar / ✕ / topo. Uso: `npm run test:reader-nav`. */
import {
  readerBackTarget,
  readerCloseTarget,
  readerTopBar,
  type ReaderNavInput,
  type ReaderTopBarInput,
} from "../src/bible/viewState/readerNav";

let fails = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) fails += 1;
}
const none: ReaderNavInput = {
  colorEditorOpen: false,
  verseHubOpen: false,
  dayNoteOpen: false,
  shareOpen: false,
  historyOpen: false,
  marksOpen: false,
  wordSearchOpen: false,
  pickerOpen: false,
  bookSearchOpen: false,
  toolsMenuOpen: false,
  versePanelOpen: false,
  studyJumpOpen: false,
  planReading: false,
};
const back = (p: Partial<ReaderNavInput>) => readerBackTarget({ ...none, ...p });
const close = (p: Partial<ReaderNavInput>) => readerCloseTarget({ ...none, ...p });
const top = (p: Partial<ReaderTopBarInput>) =>
  readerTopBar({
    ...none,
    pickerRollOpen: false,
    planExitAvailable: false,
    studyReturnReady: false,
    menuInHeader: true,
    ...p,
  });

check(
  "retorno à IA no topo (acima do plano, abaixo do retorno de estudo)",
  top({ appReturnAvailable: true, planExitAvailable: true }).tools === "appReturn" &&
    top({ appReturnAvailable: true, studyReturnReady: true }).tools === "studyReturn" &&
    !top({ appReturnAvailable: true }).showPassage,
);

/* Voltar: camada de cima primeiro (LIFO). */
check("nada aberto: voltar não consome", back({}) === null);
check(
  "roda de cor por cima do painel: fecha só a roda",
  back({ colorEditorOpen: true, versePanelOpen: true }) === "colorEditor",
);
check(
  "Partager no plano: fecha só o Partager (não sai do plano)",
  back({ shareOpen: true, planReading: true }) === "share",
);
check(
  "Histórico: volta ao menu antes de tudo o resto",
  back({ historyOpen: true, studyJumpOpen: true }) === "historyOrMarks",
);
check("Recherche: volta ao menu", back({ wordSearchOpen: true }) === "wordSearch");
check(
  "painel do versículo antes do retorno de estudo",
  back({ versePanelOpen: true, studyJumpOpen: true }) === "versePanel",
);
check(
  "retorno de estudo antes do retorno ao plano",
  back({ studyJumpOpen: true, planReading: true }) === "studyJump",
);
check("só plano: voltar ao plano", back({ planReading: true }) === "plan");

/* ✕: saída total da jornada. */
check(
  "✕ no Partager fecha a jornada do versículo",
  close({ shareOpen: true }) === "verseJourney",
);
check(
  "✕ na roda de cor fecha a jornada do versículo",
  close({ colorEditorOpen: true, versePanelOpen: true }) === "verseJourney",
);
check("✕ nas Surlignages: saída total", close({ marksOpen: true }) === "historyOrMarks");
check("✕ sem jornada: nada", close({ planReading: true }) === null);

/* Topo: [‹ título] à esquerda · ✕ à direita em todas as jornadas. */
check(
  "Partager no plano: navbar da jornada, não o ✕ do plano",
  (() => {
    const t = top({ shareOpen: true, planReading: true, planExitAvailable: true });
    return t.tools === "journey" && !t.showPassage;
  })(),
);
check(
  "painel do versículo no plano: navbar da jornada",
  top({ versePanelOpen: true, planExitAvailable: true }).tools === "journey",
);
check(
  "plano sem jornada: pill ‹ do plano + ✕ no topo, sem passagem",
  (() => {
    const t = top({ planReading: true, planExitAvailable: true });
    return t.tools === "planReturn" && !t.showPassage;
  })(),
);
check("leitura livre: gatilho do menu", top({}).tools === "menu");
check(
  "menu flutuante (compacto): nada no topo",
  top({ menuInHeader: false }).tools === null,
);
check(
  "menu flutuante com jornada aberta: navbar no topo",
  top({ menuInHeader: false, toolsMenuOpen: true }).tools === "journey",
);
check(
  "seletor com roll: ✕ do seletor ganha",
  top({ pickerOpen: true, pickerRollOpen: true, planExitAvailable: true }).tools ===
    "pickerDismiss",
);
check(
  "seletor sem roll: nada à direita",
  top({ pickerOpen: true, planExitAvailable: true }).tools === null,
);
{
  const t = top({ studyReturnReady: true, planReading: true, planExitAvailable: true });
  check(
    "retorno de estudo (Histórico / Marcas / Pesquisa): pill ‹ + ✕ no topo, sem passagem",
    t.tools === "studyReturn" && !t.showPassage,
  );
}
check(
  "retorno de estudo com menu flutuante: continua no topo",
  top({ studyReturnReady: true, menuInHeader: false }).tools === "studyReturn",
);
check(
  "jornada aberta por cima do retorno: a jornada manda",
  top({ studyReturnReady: true, historyOpen: true }).tools === "journey",
);
check(
  "seletor aberto no retorno: passagem volta, sem pill",
  (() => {
    const t = top({ studyReturnReady: true, pickerOpen: true });
    return t.tools === null && t.showPassage;
  })(),
);

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
