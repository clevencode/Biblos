/**
 * Entradas a partir das colunas separadas: fluxo de leitura
 * coluna esquerda → coluna direita → página seguinte. Uma linha de cabeçalho
 * abre entrada; as outras continuam a entrada aberta (incluindo a que vem da
 * coluna / página anterior). Nada é inventado: cada linha entra numa só
 * entrada (conservação verificável).
 */
import { foldKey } from "./headword.ts";

export type ColumnLine = {
  page: number;
  column: 0 | 1;
  text: string;
  /** Cabeçalho de entrada ("lema: pos.") vs continuação. */
  head: boolean;
};

export type PageColumns = {
  page: number;
  /** Cabeçalhos fora da ordem alfabética dentro das colunas (0 = página limpa). */
  disorder: number;
  lines: ColumnLine[];
};

export type RawEntry = {
  lemma: string;
  key: string;
  pos: string;
  gloss: string;
  /** Linhas de origem (página, coluna, índice) — rastreabilidade. */
  source: { page: number; column: 0 | 1; text: string }[];
};

const POS =
  "(?:n\\s*\\.?\\s*fr|n|v|a|adv|np|prep|pr|konj|kon|pwo|ono|ent|entj|entw|eskl|fr|pej|det|vf|nf|sin)";
/** "lema[ (variante)] [. pos.] : resto" — cabeçalho já reconhecido pelo recuo. */
const HEAD = new RegExp(
  `^(?<lemma>[^:]{1,80}?)\\s*(?:\\.\\s*(?<pos1>${POS})\\s*\\.?\\s*)?(?:\\d\\s*)?[:;]\\s*(?<rest>.*)$`,
  "u",
);
const POS_AFTER = new RegExp(`^(?<pos2>${POS})\\s*[.,]\\s*`, "u");

/**
 * Junta duas linhas. Hífen no fim da linha:
 * - antes de minúscula = palavra partida → une sem hífen ("pye-" + "bwa" → "pyebwa");
 * - antes de maiúscula ou algarismo = composto real → mantém ("Moriso-Lewa", "1804-1806").
 */
export function joinLines(a: string, b: string): string {
  if (/[\p{L}\d]-$/u.test(a)) {
    if (/^\p{Ll}/u.test(b)) return a.slice(0, -1) + b;
    if (/^[\p{Lu}\d]/u.test(b)) return a + b;
  }
  return `${a} ${b}`;
}

export function parseHead(text: string): { lemma: string; pos: string; rest: string } | null {
  const m = text.match(HEAD);
  if (!m?.groups) return null;
  let rest = m.groups.rest!.trim();
  let pos = (m.groups.pos1 ?? "").replace(/\s+/g, "");
  if (!pos) {
    const p = rest.match(POS_AFTER);
    if (p?.groups) {
      pos = p.groups.pos2!.replace(/\s+/g, "");
      rest = rest.slice(p[0].length).trim();
    }
  }
  const lemma = m.groups.lemma!.replace(/\s+/g, " ").replace(/[.,]+$/, "").trim();
  if (!lemma) return null;
  return { lemma, pos: pos ? `${pos}.` : "", rest };
}

export function segmentEntries(pages: readonly PageColumns[]): {
  entries: RawEntry[];
  /** Cabeçalhos que não deu para ler (a rever). */
  unparsedHeads: ColumnLine[];
  totalLines: number;
} {
  const entries: RawEntry[] = [];
  const unparsedHeads: ColumnLine[] = [];
  let totalLines = 0;
  let open: { lines: ColumnLine[] } | null = null;
  const flush = () => {
    if (!open) return;
    const lines = open.lines;
    open = null;
    // Cabeçalho pode ocupar 2 linhas ("Desalin, Janjak (Dessalines, Jean" + "Jacques). : …").
    let headText = lines[0]!.text;
    let used = 1;
    let head = parseHead(headText);
    if (!head && lines[1]) {
      head = parseHead(joinLines(headText, lines[1].text));
      if (head) {
        headText = joinLines(headText, lines[1].text);
        used = 2;
      }
    }
    if (!head) {
      unparsedHeads.push(lines[0]!);
      // Sem cabeçalho legível: anexa à entrada anterior (não se perde texto).
      const prev = entries.at(-1);
      if (prev) {
        for (const l of lines) {
          prev.gloss = joinLines(prev.gloss, l.text);
          prev.source.push({ page: l.page, column: l.column, text: l.text });
        }
      }
      return;
    }
    let gloss = head.rest;
    for (const l of lines.slice(used)) gloss = gloss ? joinLines(gloss, l.text) : l.text;
    entries.push({
      lemma: head.lemma,
      key: foldKey(head.lemma),
      pos: head.pos,
      gloss: gloss.replace(/\s+/g, " ").trim(),
      source: lines.map((l) => ({ page: l.page, column: l.column, text: l.text })),
    });
  };

  for (const page of pages) {
    for (const column of [0, 1] as const) {
      for (const line of page.lines.filter((l) => l.column === column)) {
        totalLines++;
        if (line.head || !open) {
          flush();
          open = { lines: [line] };
        } else {
          open.lines.push(line);
        }
      }
    }
  }
  flush();
  return { entries, unparsedHeads, totalLines };
}
