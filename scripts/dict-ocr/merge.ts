/**
 * Fusão das entradas reconstruídas (Creo.txt → colunas separadas) com o
 * dicionário atual: mantém os ids, troca só o que tem confiança alta e manda o
 * resto para revisão.
 */
import { foldKey } from "./headword.ts";
import type { RawEntry } from "./segment.ts";
import type { Vocabulary } from "./correct.ts";

export type DictRow = [number, string, string, string];

const CUT = "definição acaba a meio da frase";

export type Confidence = { level: "high" | "low"; reasons: string[]; oovRate: number };

export type MergeResult = {
  rows: DictRow[];
  replaced: { id: number; lemma: string; before: string; after: string }[];
  added: { id: number; lemma: string; gloss: string }[];
  review: { id: number; lemma: string; current: string; rebuilt: string; reasons: string[] }[];
  unmatchedCurrent: number;
};

/**
 * Confiança de uma entrada reconstruída. Baixa quando há sinal de que a
 * separação das colunas pode ter falhado ou o texto está estragado.
 */
export function entryConfidence(
  e: RawEntry,
  vocab: Vocabulary,
  pageDisorder: ReadonlyMap<number, number>,
): Confidence {
  const reasons: string[] = [];
  const pages = new Set(e.source.map((s) => s.page));
  for (const p of pages) if ((pageDisorder.get(p) ?? 0) > 1) reasons.push(`página ${p} com lemas fora de ordem (colunas incertas)`);
  if (e.gloss && !/[.!?)»"]$/.test(e.gloss.trim())) reasons.push(CUT);
  const nums = [...e.gloss.matchAll(/(?:^|\s)(\d)\.\s/g)].map((m) => Number(m[1]));
  if (nums.some((n, i) => (i === 0 ? n !== 1 && n !== 2 : n !== nums[i - 1]! + 1))) reasons.push("numeração dos sentidos quebrada");
  const ws = e.gloss.toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? [];
  const oov = ws.filter((w) => !vocab.known(w)).length;
  const oovRate = ws.length ? oov / ws.length : 0;
  if (oovRate > 0.25) reasons.push(`${Math.round(oovRate * 100)}% de palavras desconhecidas (OCR)`);
  if (!e.gloss.trim()) reasons.push("definição vazia");
  if (e.gloss.length > 1500) reasons.push("definição invulgarmente longa");
  return { level: reasons.length ? "low" : "high", reasons, oovRate };
}

/**
 * Uma entrada que acaba a meio da frase costuma ter perdido a última linha
 * para a entrada seguinte (ordem das linhas do OCR): a seguinte também fica
 * com confiança baixa.
 */
export function markCutNeighbours<T extends { confidence: Confidence }>(entries: T[]): T[] {
  return entries.map((e, i) => {
    const prev = entries[i - 1];
    if (!prev?.confidence.reasons.includes(CUT)) return e;
    const reasons = [...e.confidence.reasons, "a entrada anterior acaba a meio da frase"];
    return { ...e, confidence: { ...e.confidence, level: "low", reasons } };
  });
}

export function mergeWithCurrent(
  current: readonly DictRow[],
  rebuilt: readonly (RawEntry & { confidence: Confidence })[],
): MergeResult {
  // Ocorrências por chave, na ordem do livro (homógrafos casam pela ordem).
  const queue = new Map<string, DictRow[]>();
  for (const row of current) {
    const k = foldKey(row[1]);
    (queue.get(k) ?? queue.set(k, []).get(k)!).push(row);
  }
  const byId = new Map(current.map((r) => [r[0], [...r] as DictRow]));
  let nextId = Math.max(...current.map((r) => r[0])) + 1;
  const result: MergeResult = { rows: [], replaced: [], added: [], review: [], unmatchedCurrent: 0 };
  const matched = new Set<number>();

  for (const e of rebuilt) {
    const match = queue.get(e.key)?.shift();
    if (match) {
      matched.add(match[0]);
      const row = byId.get(match[0])!;
      if (e.confidence.level === "high") {
        if (row[3] !== e.gloss) result.replaced.push({ id: row[0], lemma: row[1], before: row[3], after: e.gloss });
        row[1] = e.lemma;
        if (e.pos) row[2] = e.pos;
        row[3] = e.gloss;
      } else {
        result.review.push({ id: row[0], lemma: row[1], current: row[3], rebuilt: e.gloss, reasons: e.confidence.reasons });
      }
    } else if (e.confidence.level === "high") {
      const row: DictRow = [nextId++, e.lemma, e.pos, e.gloss];
      byId.set(row[0], row);
      result.added.push({ id: row[0], lemma: e.lemma, gloss: e.gloss });
    } else {
      result.review.push({ id: -1, lemma: e.lemma, current: "", rebuilt: e.gloss, reasons: ["entrada nova", ...e.confidence.reasons] });
    }
  }
  result.unmatchedCurrent = current.filter((r) => !matched.has(r[0])).length;
  result.rows = [...byId.values()].sort((a, b) => a[0] - b[0]);
  return result;
}
