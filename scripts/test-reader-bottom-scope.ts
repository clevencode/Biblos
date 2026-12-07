/** Escopo do rodapé do leitor. Uso: `npm run test:reader-bottom-scope`. */
import {
  readerBottomScope,
  readerBottomShowsReadingControls,
  type ReaderBottomScopeInput,
} from "../src/bible/viewState/readerBottomScope";

let fails = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) fails += 1;
}
const none: ReaderBottomScopeInput = {
  shareOpen: false,
  versePanelOpen: false,
  overlayOpen: false,
  studyReturnReady: false,
  planReturnReady: false,
};
const scope = (p: Partial<ReaderBottomScopeInput>) => readerBottomScope({ ...none, ...p });

check("nada aberto: leitura", scope({}) === "reading");
check(
  "Partager por cima do retorno a Surlignages: só share",
  scope({ shareOpen: true, studyReturnReady: true }) === "share",
);
check(
  "Partager numa leitura de plano: só share",
  scope({ shareOpen: true, planReturnReady: true }) === "share",
);
check(
  "painel do versículo ganha aos retornos",
  scope({ versePanelOpen: true, studyReturnReady: true, planReturnReady: true }) === "verse_panel",
);
check(
  "overlay aberto (seletor, pesquisa, menu, biblioteca) esconde os retornos",
  scope({ overlayOpen: true, studyReturnReady: true, planReturnReady: true }) === "overlay",
);
check(
  "retorno de estudo ganha ao do plano",
  scope({ studyReturnReady: true, planReturnReady: true }) === "study_return",
);
check("só plano: retorno ao plano", scope({ planReturnReady: true }) === "plan_return");
check(
  "controlos de leitura (‹ › e ▶) fora no Partager, painel e overlay",
  (["share", "verse_panel", "overlay"] as const).every((s) => !readerBottomShowsReadingControls(s)),
);
check(
  "controlos de leitura na leitura e nos retornos",
  (["reading", "study_return", "plan_return"] as const).every(readerBottomShowsReadingControls),
);

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
