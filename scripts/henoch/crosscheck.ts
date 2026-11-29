/**
 * Validação cruzada entre duas leituras independentes do mesmo livro
 * (Wikisource × OCR do archive.org). O texto fica o da fonte principal; a
 * referência só serve para (1) repor fronteiras de versículo cujo número a
 * fonte principal perdeu e (2) listar as divergências para revisão humana.
 */
import type { HenochBook, HenochVerse } from "../import-henoch.ts";

type Token = { word: string; start: number; end: number };

/** Palavras normalizadas (minúsculas, apóstrofos e ligaduras unificados) com posição. */
export function tokens(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    out.push({
      word: m[0].toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae"),
      start: m.index!,
      end: m.index! + m[0].length,
    });
  }
  return out;
}

/** Posição (no texto) onde começa a sequência `needle`, se existir só uma vez. */
function findUnique(hay: Token[], needle: string[], from: number): number | null {
  let found: number | null = null;
  for (let i = from; i + needle.length <= hay.length; i++) {
    if (needle.every((w, k) => hay[i + k]!.word === w)) {
      if (found != null) return null; // ambíguo
      found = hay[i]!.start;
    }
  }
  return found;
}

/**
 * Versículos que a referência tem e a fonte principal não: separa-os do
 * versículo anterior da fonte principal, no ponto onde começa o texto da
 * referência (4 → 3 palavras; só se o ponto for único).
 */
export function repairMissingVerses(book: HenochBook, ref: HenochBook, issues: string[]): void {
  for (const chapter of book.chapters) {
    const refCh = ref.chapters.find((c) => c.chapter === chapter.chapter);
    if (!refCh) continue;
    for (const refVerse of refCh.verses) {
      if (chapter.verses.some((v) => v.number === refVerse.number)) continue;
      const prev = [...chapter.verses].reverse().find((v) => v.number < refVerse.number);
      if (!prev) continue;
      const refWords = tokens(refVerse.text).map((t) => t.word);
      const hay = tokens(prev.text);
      let at: number | null = null;
      for (const k of [6, 5, 4, 3]) {
        if (refWords.length < k) continue;
        // Não cortar no início do próprio versículo anterior.
        at = findUnique(hay, refWords.slice(0, k), 2);
        if (at != null) break;
      }
      if (at == null) {
        issues.push(`${chapter.chapter}:${refVerse.number}: em falta — início do OCR (« ${refVerse.text.slice(0, 50)} ») não encontrado no v. ${prev.number}`);
        continue;
      }
      // Recua sobre « [ ( que abrem o versículo.
      let cut = at;
      while (cut > 0 && /[«"[(\s]/.test(prev.text[cut - 1]!)) cut--;
      // O número mal lido que abria o versículo fica no fim do anterior: sai.
      const head = prev.text.slice(0, cut).trim().replace(/\s\d{1,3}[.,]?$/, "");
      const tail = prev.text.slice(cut).trim();
      prev.text = head;
      const added: HenochVerse = { number: refVerse.number, text: tail };
      chapter.verses.push(added);
      chapter.verses.sort((x, y) => x.number - y.number);
      issues.push(`${chapter.chapter}:${refVerse.number}: separado do v. ${prev.number} com a fronteira do OCR (« ${tail.slice(0, 50)} »)`);
    }
  }
}

/** Distância de edição por palavras (para medir a concordância). */
function wordDiff(a: string[], b: string[]): { dist: number; changes: string[] } {
  const n = a.length;
  const m = b.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => [i, ...Array(m).fill(0)]);
  for (let j = 1; j <= m; j++) d[0]![j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      d[i]![j] = Math.min(
        d[i - 1]![j]! + 1,
        d[i]![j - 1]! + 1,
        d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  // Caminho de volta: só as substituições (palavra lida de forma diferente).
  const changes: string[] = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) { i--; j--; continue; }
    if (d[i]![j] === d[i - 1]![j - 1]! + 1) {
      changes.unshift(`${a[i - 1]} ≠ ${b[j - 1]}`);
      i--; j--;
    } else if (d[i]![j] === d[i - 1]![j]! + 1) {
      changes.unshift(`+${a[i - 1]}`);
      i--;
    } else {
      changes.unshift(`-${b[j - 1]}`);
      j--;
    }
  }
  while (i > 0) changes.unshift(`+${a[--i]}`);
  while (j > 0) changes.unshift(`-${b[--j]}`);
  return { dist: d[n]![m]!, changes };
}

export type VerseAgreement = {
  ref: string;
  /** 1 = as duas leituras coincidem palavra a palavra. */
  agreement: number;
  changes: string[];
};

/** Concordância por versículo entre a fonte principal e a referência. */
export function compareBooks(book: HenochBook, ref: HenochBook): VerseAgreement[] {
  const out: VerseAgreement[] = [];
  for (const chapter of book.chapters) {
    const refCh = ref.chapters.find((c) => c.chapter === chapter.chapter);
    for (const v of chapter.verses) {
      const rv = refCh?.verses.find((x) => x.number === v.number);
      const a = tokens(v.text).map((t) => t.word);
      if (!rv) {
        out.push({ ref: `${chapter.chapter}:${v.number}`, agreement: 0, changes: ["(sem versículo no OCR)"] });
        continue;
      }
      const b = tokens(rv.text).map((t) => t.word);
      const { dist, changes } = wordDiff(a, b);
      out.push({
        ref: `${chapter.chapter}:${v.number}`,
        agreement: 1 - dist / Math.max(1, a.length, b.length),
        changes,
      });
    }
  }
  return out;
}
