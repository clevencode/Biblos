/**
 * Reconstrução do Diksyonè Vilsen a partir do Creo.txt: separação das duas
 * colunas só pelo texto, segmentação em entradas (escopo de cada palavra) e
 * correção de OCR.
 * Fixture: linhas da página 131 do Creo.txt com a coluna de cada uma,
 * conferida à mão contra a imagem do scan.
 * Usage: npx tsx scripts/test-dict-rebuild.ts  (npm run test:dict-rebuild)
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { Bigrams, deinterleavePages, isHeadLine } from "./dict-ocr/deinterleave.ts";
import { segmentEntries, joinLines } from "./dict-ocr/segment.ts";
import { Vocabulary, correctText, normalizePos } from "./dict-ocr/correct.ts";
import { entryConfidence, markCutNeighbours } from "./dict-ocr/merge.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const gold = JSON.parse(readFileSync(join(ROOT, "scripts/fixtures/dict-ocr/creo-page-131.json"), "utf8")) as {
  page: number;
  lines: { text: string; column: 0 | 1 }[];
};

const lm = new Bigrams();
const ht = JSON.parse(readFileSync(join(ROOT, "public/bibles/ht1998.json"), "utf8"));
for (const b of ht.books) for (const c of b.chapters) for (const v of c.verses) lm.add(v.text);

const page = { page: gold.page, lines: gold.lines.map((l, idx) => ({ page: gold.page, idx, text: l.text })) };
const [cols] = deinterleavePages([page], lm);

// --- Colunas: cada linha do OCR na coluna certa ---
const colOf = new Map(cols!.lines.map((l) => [l.text, l.column]));
const wrong = gold.lines.filter((l) => colOf.get(l.text) !== l.column);
assert.equal(cols!.lines.length, gold.lines.length, "conservação: nenhuma linha perdida");
assert.ok(wrong.length <= 2, `≥ 97% das linhas na coluna certa (erradas: ${wrong.map((l) => l.text).join(" | ")})`);
assert.equal(colOf.get("direkteman: adv."), 0, "lema fora de ordem (desètasyon) não troca as colunas");
assert.equal(colOf.get("desètasyon: n. Devlopman yon sijè, alekri;"), 1);
assert.ok(!isHeadLine("met; clev, apot, patizan,"), "\";\" sem categoria não é cabeçalho");
assert.ok(isHeadLine("disipline (displinen): a. Ki gen disiplin. 2."));

// --- Entradas: cada definição no seu escopo ---
const seg = segmentEntries([cols!]);
assert.equal(seg.entries.reduce((n, e) => n + e.source.length, 0), seg.totalLines, "conservação: cada linha numa só entrada");
assert.equal(seg.unparsedHeads.length, 0);
assert.equal(seg.entries.length, 28);
const get = (lemma: string, nth = 0) => seg.entries.filter((e) => e.lemma === lemma)[nth]!;
assert.match(get("dis").gloss, /anvan onz\. Madan Sentan gen dis pitit\.$/);
assert.match(get("disann (desann)").gloss, /2\. Denigre\. .* bagay konsa\.$/);
assert.ok(!/Diskisyon/.test(get("disann (desann)").gloss), "disann não engole diskisyon");
assert.match(get("diskisyon").gloss, /^1\. Konvesasyon, deba\. Diskisyon sa a enteresan/);
assert.match(get("disipline (displinen)").gloss, /2\. v\. Mete lod$/);
assert.equal(seg.entries.filter((e) => e.lemma === "disip").length, 2, "homógrafos disip separados");
assert.equal(get("dis").pos, "n.");
assert.equal(normalizePos(get("diri ole").pos), "n.fr.");

// --- Confiança: linha trocada pelo OCR (labouyi.) → diri ole e dirijab em revisão ---
{
  const v = new Vocabulary();
  for (const l of gold.lines) v.add(l.text, "clean");
  const conf = markCutNeighbours(seg.entries.map((e) => ({ ...e, confidence: entryConfidence(e, v, new Map()) })));
  const level = (lemma: string) => conf.find((e) => e.lemma === lemma)!.confidence.level;
  assert.equal(level("diri ole"), "low");
  assert.equal(level("dirijab"), "low");
  assert.equal(level("dis"), "high");
}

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

console.log(`test-dict-rebuild: ok (${seg.entries.length} entradas, ${seg.totalLines} linhas, ${gold.lines.length - wrong.length}/${gold.lines.length} na coluna certa)`);
