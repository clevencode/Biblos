/**
 * Reconstrução do Diksyonè Vilsen a partir do scan: colunas geométricas,
 * segmentação em entradas (escopo de cada palavra) e correção de OCR.
 * Fixture: OCR (OneOCR, caixas por linha) da página 131 do livro, revista à
 * mão contra a imagem.
 * Usage: npx tsx scripts/test-dict-rebuild.ts  (npm run test:dict-rebuild)
 */
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readPageOcrDir, splitPageColumns } from "./dict-ocr/columns.ts";
import { segmentEntries, joinLines } from "./dict-ocr/segment.ts";
import { Vocabulary, correctText, normalizePos } from "./dict-ocr/correct.ts";

const FIX = join(dirname(fileURLToPath(import.meta.url)), "fixtures/dict-ocr");
const pages = readPageOcrDir(FIX).map(splitPageColumns);
const p131 = pages.find((p) => p.page === 131)!;

// --- Colunas por geometria ---
assert.equal(p131.crossing, 0, "nenhuma linha atravessa a calha");
const left = p131.lines.filter((l) => l.column === 0);
const right = p131.lines.filter((l) => l.column === 1);
assert.ok(left[0]!.text.startsWith("direkteman"), "coluna esquerda começa em direkteman");
assert.ok(right[0]!.text.startsWith("desė") || right[0]!.text.startsWith("desè"), "coluna direita começa em desètasyon (sem perder a 1.ª letra)");
assert.ok(!p131.lines.some((l) => /^-?\d{1,3}-?$/.test(l.text)), "sem número de página");
// Fragmentos da mesma linha juntos
assert.ok(left[0]!.text.includes("San pase akote"), "direkteman: adv, + San pase akote na mesma linha");

// --- Entradas: cada definição no seu escopo ---
const seg = segmentEntries(pages);
const used = seg.entries.reduce((n, e) => n + e.source.length, 0);
assert.equal(used, seg.totalLines, "conservação: cada linha numa só entrada");
assert.equal(seg.unparsedHeads.length, 0);
assert.equal(seg.entries.length, 28);
const get = (lemma: string, nth = 0) => seg.entries.filter((e) => e.lemma === lemma)[nth]!;
assert.match(get("diri ole").gloss, /Diri ole se bon labouyi\.$/);
assert.ok(!/dirijab|Yon moun osinon/.test(get("diri ole").gloss), "diri ole não engole dirijab");
assert.match(get("dirijab").gloss, /^Yon moun osinon yon bagay moun kapab/);
assert.equal(seg.entries.filter((e) => e.lemma === "disip").length, 2, "homógrafos disip separados");
assert.match(get("disip", 1).gloss, /antrenman/);
assert.equal(get("dis").pos, "n.");
assert.equal(normalizePos(get("diri ole").pos), "n.fr.");
assert.equal(get("disann (desann)").lemma, "disann (desann)");

// --- Hífen de fim de linha ---
assert.equal(joinLines("fe gref nan pye-", "bwa a"), "fe gref nan pyebwa a", "palavra partida");
assert.equal(joinLines("Feliks Moriso-", "Lewa te adapte"), "Feliks Moriso-Lewa te adapte", "composto com maiúscula");
assert.equal(joinLines("ant 1804-", "1806. Li"), "ant 1804-1806. Li", "intervalo de anos");
assert.equal(joinLines("Mwen te fè yon", "sèl desant"), "Mwen te fè yon sèl desant");

// --- Correção conservadora ---
{
  const v = new Vocabulary();
  v.add("dirije dirije dirije etidye etidye etidye estil estil estil mwen mwen mwen", "clean");
  assert.equal(correctText("moun kapab dirijc.", v), "moun kapab dirije.");
  assert.equal(correctText("Pa cstil pa nwen", v), "Pa estil pa mwen");
  assert.equal(correctText("Zwazo", v), "Zwazo", "palavra desconhecida sem candidato fica como está");
}

console.log(`test-dict-rebuild: ok (${seg.entries.length} entradas, ${seg.totalLines} linhas)`);
