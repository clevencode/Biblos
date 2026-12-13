/** Skips entre marcas (fluxo Surlignages). Uso: `npm run test:mark-skip`. */
import {
  historySkipNeighbors,
  markSkipHasTarget,
  markSkipKey,
  markSkipNeighbors,
} from "../src/bible/viewState/markSkip";

let fails = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) fails += 1;
}
const m = (bookId: string, chapterId: string, verse: number) => ({ bookId, chapterId, verse });
const list = [m("JHN", "3", 16), m("PRO", "11", 17), m("PSA", "23", 1)];
const k = (i: number) => markSkipKey(list[i]!);

let s = markSkipNeighbors(list, k(0));
check("primeira: sem ‹, › = segunda", s.prev === null && s.next === list[1] && s.index === 0);
s = markSkipNeighbors(list, k(1));
check("meio: ‹ = primeira, › = terceira", s.prev === list[0] && s.next === list[2]);
s = markSkipNeighbors(list, k(2));
check("última: sem ›", s.next === null && s.prev === list[1]);
check("chave normaliza o livro", markSkipKey(m("jhn", "3", 16)) === "JHN.3.16");
s = markSkipNeighbors([list[0]!, list[2]!], k(1), 1);
check("marca desmarcada: › segue para a que ficou no lugar", s.index === -1 && s.prev === list[0] && s.next === list[2]);
s = markSkipNeighbors([list[0]!], k(2), 2);
check("desmarcada no fim: só ‹", s.prev === list[0] && s.next === null);
s = markSkipNeighbors([], k(0), 0);
check("lista vazia: nada", s.prev === null && s.next === null);
s = markSkipNeighbors(list, null);
check("sem marca actual: nada", s.prev === null && s.next === null);
check("uma marca só: sem pill", !markSkipHasTarget(markSkipNeighbors([list[0]!], k(0))));
check("com vizinha: pill", markSkipHasTarget(markSkipNeighbors(list, k(0))));

/* Histórico: fotografia mais recente primeiro; ‹ = mais antiga, › = mais recente. */
const hist = [{ id: "c" }, { id: "b" }, { id: "a" }];
let h = historySkipNeighbors(hist, 0);
check("histórico: a mais recente só tem ‹ (mais antiga)", h.prev?.id === "b" && h.prev.index === 1 && h.next === null);
h = historySkipNeighbors(hist, 1);
check("histórico: meio ‹ = mais antiga, › = mais recente", h.prev?.id === "a" && h.next?.id === "c" && h.next.index === 0);
h = historySkipNeighbors(hist, 2);
check("histórico: a mais antiga só tem ›", h.prev === null && h.next?.id === "b");
check("histórico: uma leitura só → sem pill", !markSkipHasTarget(historySkipNeighbors([hist[0]!], 0)));
check("histórico: índice fora → nada", !markSkipHasTarget(historySkipNeighbors(hist, 5)));

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
