/**
 * Reconstrói o Diksyonè Vilsen a partir do Creo.txt (parte 2, OCR bruto):
 * separa as duas colunas de cada página pelo texto, segmenta as entradas e
 * funde com data/bible/study/dict/ht-vilsen.json.
 *
 * Usage: npm run dict:rebuild -- --creo <Creo.txt> [--write]
 * Sem --write só gera o relatório (docs/review/dicvilsen-rebuild-report.md).
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { Bigrams, deinterleavePages } from "./dict-ocr/deinterleave.ts";
import { segmentEntries } from "./dict-ocr/segment.ts";
import { Vocabulary, correctText, normalizePos, type CorrectionLog } from "./dict-ocr/correct.ts";
import { readCreoVilsen } from "./dict-ocr/creo.ts";
import { entryConfidence, markCutNeighbours, mergeWithCurrent, type DictRow } from "./dict-ocr/merge.ts";
import { foldKey } from "./dict-ocr/headword.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DICT = join(ROOT, "data/bible/study/dict/ht-vilsen.json");
const REPORT = join(ROOT, "docs/review/dicvilsen-rebuild-report.md");

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** Métricas de integridade (as mesmas da auditoria inicial). */
export function integrityMetrics(rows: readonly DictRow[]) {
  let noLemma = 0, header = 0, ocrChars = 0, numbering = 0, embedded = 0;
  for (const [, lemma, , gloss] of rows) {
    const k = foldKey(lemma);
    if (gloss.length >= 80 && !/\s/.test(k)) {
      const stem = k.slice(0, Math.max(3, k.length - 2));
      if (!foldKey(gloss).split(" ").some((w) => w.startsWith(stem))) noLemma++;
    }
    if (/Pagina \d+ \/ 511|Diksyon[eè] Krey[oò]l Vilsen|(^|\s)-\d{1,3}-(\s|$)/.test(gloss)) header++;
    if (/[ėēı]/.test(gloss)) ocrChars++;
    const nums = [...gloss.matchAll(/(?:^|\s)(\d)\.\s/g)].map((m) => Number(m[1]));
    if (nums.length >= 2 && nums.some((n, i) => i > 0 && n !== nums[i - 1]! + 1)) numbering++;
    if (/[\p{L}]\.:\s/u.test(gloss)) embedded++;
  }
  return { entradas: rows.length, glossSemOLema: noLemma, cabecalhoDePagina: header, caracteresOcr: ocrChars, numeracaoQuebrada: numbering, entradaEmbutida: embedded };
}

function main() {
  const creo = arg("creo");
  if (!creo) throw new Error("--creo <Creo.txt> é obrigatório");
  const write = process.argv.includes("--write");

  const current = JSON.parse(readFileSync(DICT, "utf8")) as { entries: DictRow[] } & Record<string, unknown>;

  // Vocabulário e bigramas: HT98 (limpo) + Creo.txt (ruidoso).
  const vocab = new Vocabulary();
  const lm = new Bigrams();
  const ht = JSON.parse(readFileSync(join(ROOT, "public/bibles/ht1998.json"), "utf8"));
  for (const b of ht.books) for (const c of b.chapters) for (const v of c.verses) {
    vocab.add(v.text, "clean");
    lm.add(v.text);
  }
  const ocr = readCreoVilsen(creo);
  // Dentro de cada linha do OCR a ordem das palavras é fiável: bigramas também daí.
  for (const p of ocr) for (const l of p.lines) {
    vocab.add(l.text, "noisy");
    lm.add(l.text);
  }

  const pages = deinterleavePages(ocr, lm);
  const disorder = new Map(pages.map((p) => [p.page, p.disorder]));
  const seg = segmentEntries(pages);
  const usedLines = seg.entries.reduce((n, e) => n + e.source.length, 0);

  const log: CorrectionLog = [];
  const rebuilt = markCutNeighbours(seg.entries.map((e) => {
    const lemma = correctText(e.lemma, vocab, log);
    const gloss = correctText(e.gloss, vocab, log);
    const fixed = { ...e, lemma, key: foldKey(lemma), pos: normalizePos(e.pos), gloss };
    return { ...fixed, confidence: entryConfidence(fixed, vocab, disorder) };
  }));
  const merged = mergeWithCurrent(current.entries, rebuilt);

  const before = integrityMetrics(current.entries);
  const after = integrityMetrics(merged.rows);
  const high = rebuilt.filter((e) => e.confidence.level === "high").length;

  const md: string[] = [];
  md.push("# Reconstrução do Diksyonè Vilsen a partir do Creo.txt", "");
  md.push(`Páginas lidas: ${pages.length} · linhas: ${seg.totalLines} · linhas usadas: ${usedLines} (${usedLines === seg.totalLines ? "conservação 100%" : "⚠ conservação falhou"}) · páginas com lemas fora de ordem (colunas incertas): ${pages.filter((p) => p.disorder > 1).length}`, "");
  md.push(`Entradas reconstruídas: ${rebuilt.length} (confiança alta: ${high}, baixa: ${rebuilt.length - high}) · cabeçalhos ilegíveis: ${seg.unparsedHeads.length} · correções de OCR: ${log.length}`, "");
  md.push("## Métricas de integridade", "", "| Métrica | Antes | Depois |", "|---|---|---|");
  for (const k of Object.keys(before) as (keyof typeof before)[]) md.push(`| ${k} | ${before[k]} | ${after[k]} |`);
  md.push("", `Substituídas: ${merged.replaced.length} · novas (antes embutidas noutras): ${merged.added.length} · para revisão: ${merged.review.length} · atuais sem par no scan: ${merged.unmatchedCurrent}`, "");
  md.push("## Para revisão (confiança baixa — mantém-se a versão atual)", "");
  for (const r of merged.review.slice(0, 400)) {
    md.push(`### ${r.lemma}${r.id >= 0 ? ` — id ${r.id}` : " — nova"}`, "", `- **Motivos:** ${r.reasons.join("; ")}`, `- **Atual:** ${r.current || "—"}`, `- **Reconstruída:** ${r.rebuilt}`, "- [ ] **Decisão:** ", "");
  }
  md.push("## Amostra de substituições", "");
  for (const r of merged.replaced.slice(0, 60)) md.push(`- **${r.lemma}** — antes: ${r.before.slice(0, 140)}…`, `  depois: ${r.after.slice(0, 140)}…`);
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, md.join("\n") + "\n", "utf8");

  if (write) {
    const out = { ...current, source: "Creo.txt parte 2 (OCR do Diksyonè Kreyòl Vilsen, colunas separadas pelo texto)", count: merged.rows.length, entries: merged.rows };
    writeFileSync(DICT, `${JSON.stringify(out)}\n`, "utf8");
  }
  console.log(JSON.stringify({ pages: pages.length, lines: seg.totalLines, used: usedLines, rebuilt: rebuilt.length, high, replaced: merged.replaced.length, added: merged.added.length, review: merged.review.length, before, after, written: write }, null, 1));
}

main();
