/**
 * Colunas a partir das caixas de linha do OneOCR (saída de ocr_scan.py).
 *
 * Geometria, não inferência: a calha é a posição vertical perto do centro que
 * nenhuma linha atravessa; cada linha vai para a coluna do seu centro e é
 * ordenada por y. O recuo pendente do livro distingue início de entrada
 * (encostado à margem) de continuação (recuada).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export type OcrBoxLine = { text: string; x1: number; x2: number; y1: number; y2: number };
export type PageOcr = { page: number; width: number; height: number; lines: OcrBoxLine[] };

export type ColumnLine = {
  page: number;
  column: 0 | 1;
  text: string;
  x1: number;
  y1: number;
  /** Encostada à margem da coluna (início de entrada) vs recuada (continuação). */
  flush: boolean;
};

export type PageColumns = {
  page: number;
  gutter: number;
  /** Linhas que atravessam a calha (devem ser 0; >0 = página a rever). */
  crossing: number;
  lines: ColumnLine[];
};

const RUNNING_HEADER = /^(Diksyon[eèé] Krey[oòó]l Vilsen.*|-\s?\d{1,3}\s?-|\d{1,3})$/i;

export function readPageOcrDir(dir: string): PageOcr[] {
  return readdirSync(dir)
    .filter((f) => /^page-\d+\.json$/.test(f))
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as PageOcr)
    .sort((a, b) => a.page - b.page);
}

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

export function splitPageColumns(p: PageOcr): PageColumns {
  const bodyTop = p.height * 0.2;
  const body = p.lines.filter(
    (l) => !(l.y1 < bodyTop && RUNNING_HEADER.test(l.text.trim())),
  );

  // Calha: x perto do centro atravessado pelo menor nº de linhas.
  let gutter = p.width / 2;
  let crossing = Infinity;
  for (let x = Math.floor(p.width * 0.35); x <= Math.ceil(p.width * 0.65); x++) {
    const n = body.reduce((acc, l) => acc + (l.x1 < x && x < l.x2 ? 1 : 0), 0);
    if (n < crossing || (n === crossing && Math.abs(x - p.width / 2) < Math.abs(gutter - p.width / 2))) {
      crossing = n;
      gutter = x;
    }
  }

  const heights = body.map((l) => l.y2 - l.y1);
  const lineH = median(heights) || 16;
  const out: ColumnLine[] = [];
  for (const column of [0, 1] as const) {
    const lines = body
      .filter((l) => ((l.x1 + l.x2) / 2 < gutter ? 0 : 1) === column)
      .sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1);
    // Fragmentos da mesma linha (sobreposição vertical > 50%) → uma linha.
    const rows: OcrBoxLine[][] = [];
    for (const l of lines) {
      const last = rows.at(-1);
      const ref = last?.[0];
      const overlap = ref ? Math.min(ref.y2, l.y2) - Math.max(ref.y1, l.y1) : 0;
      if (ref && overlap > 0.5 * Math.min(ref.y2 - ref.y1, l.y2 - l.y1)) last!.push(l);
      else rows.push([l]);
    }
    const merged = rows.map((r) => {
      const sorted = [...r].sort((a, b) => a.x1 - b.x1);
      return {
        text: sorted.map((x) => x.text.trim()).join(" "),
        x1: sorted[0]!.x1,
        y1: Math.min(...sorted.map((x) => x.y1)),
      };
    });
    // Margem da coluna = recuo mais à esquerda frequente (percentil 10).
    const xs = merged.map((m) => m.x1).sort((a, b) => a - b);
    const margin = xs[Math.floor(xs.length * 0.1)] ?? 0;
    const tol = Math.max(5, lineH * 0.5);
    for (const m of merged) {
      out.push({ page: p.page, column, text: m.text, x1: m.x1, y1: m.y1, flush: m.x1 - margin < tol });
    }
  }
  return { page: p.page, gutter, crossing: Number.isFinite(crossing) ? crossing : 0, lines: out };
}
