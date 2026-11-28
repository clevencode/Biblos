/**
 * Separação das duas colunas de cada página do Creo.txt, só pelo texto.
 *
 * O OCR do Creo.txt é fiável palavra a palavra, mas intercala as linhas das
 * duas colunas. Reconstrução em dois passos:
 *  1. Cabeçalhos ("lema: pos.") → coluna pela ordem alfabética: na página, a
 *     coluna esquerda vem antes da direita, e cada coluna é crescente na ordem
 *     do OCR (com lemas fora de ordem tratados como empate).
 *  2. Linhas de continuação → programação dinâmica que escolhe, para cada
 *     linha, a coluna onde ela continua melhor a frase (hífen, pontuação,
 *     maiúscula/minúscula, bigramas do texto HT98, eco do lema da coluna).
 * Medido contra a página 131 revista à mão (scripts/test-dict-rebuild.ts).
 */
import type { OcrPage } from "./creo.ts";
import { foldKey } from "./headword.ts";
import { parseHead, type ColumnLine, type PageColumns } from "./segment.ts";

/** Bigramas de palavras (texto limpo) para a continuidade entre linhas. */
export class Bigrams {
  private uni = new Map<string, number>();
  private bi = new Map<string, number>();
  private total = 0;

  add(text: string): void {
    const ws = text.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
    for (let i = 0; i < ws.length; i++) {
      this.uni.set(ws[i]!, (this.uni.get(ws[i]!) ?? 0) + 1);
      this.total++;
      if (i > 0) {
        const k = `${ws[i - 1]} ${ws[i]}`;
        this.bi.set(k, (this.bi.get(k) ?? 0) + 1);
      }
    }
  }

  /** log P(b | a) suavizado menos log P(b): > 0 quando a junção é provável. */
  pmi(a: string, b: string): number {
    const ca = this.uni.get(a) ?? 0;
    const cb = this.uni.get(b) ?? 0;
    if (!ca || !cb) return 0;
    const cab = this.bi.get(`${a} ${b}`) ?? 0;
    const pCond = (cab + 0.1) / (ca + 0.1 * 1000);
    const pB = cb / this.total;
    return Math.max(-3, Math.min(3, Math.log(pCond / pB)));
  }
}

const lastWord = (s: string) => (s.toLowerCase().match(/[\p{L}\p{M}]+(?=[^\p{L}\p{M}]*$)/u) ?? [""])[0]!;
const firstWord = (s: string) => (s.toLowerCase().match(/^[^\p{L}\p{M}]*([\p{L}\p{M}]+)/u) ?? ["", ""])[1]!;

/** Cabeçalho de entrada: "lema[ (var)][. pos.] :" com lema curto. */
export function isHeadLine(text: string): boolean {
  const h = parseHead(text);
  if (!h) return false;
  // ";" só abre entrada com categoria ("lema; n."), senão é pontuação ("met; clev, …").
  const sep = text.slice(h.lemma.length).match(/[:;]/)?.[0];
  if (sep === ";" && !h.pos) return false;
  const words = h.lemma.split(/\s+/);
  if (words.length > 5 || h.lemma.length > 45) return false;
  // Continuação com ":" ("2. Moun …", "Egzanp: …") — lema começa por letra.
  if (!/^\p{L}/u.test(h.lemma)) return false;
  return true;
}

/** Pontuação de "B continua A na mesma coluna". */
/**
 * Eco do lema: maior raiz de uma palavra do lema (incl. variante entre
 * parênteses) que aparece no início de uma palavra de b. 0 = não ecoa.
 */
export function echoLength(b: string, lemma: string): number {
  const bw = foldKey(b).split(" ");
  let best = 0;
  for (const w of foldKey(lemma.replace(/[()]/g, " ")).split(" ")) {
    if (w.length < 3) continue;
    const stem = w.slice(0, Math.max(3, Math.ceil(w.length * 0.75)));
    if (bw.some((x) => x.startsWith(stem))) best = Math.max(best, stem.length);
  }
  return best;
}

/**
 * Marcas de biografia/topónimo numa linha: nomes próprios fora do início de
 * frase e anos. As entradas "np." (pessoas, lugares) estão cheias delas; as
 * palavras comuns quase não as têm.
 */
export function properNounMarks(b: string): number {
  const ws = b.split(/\s+/);
  let n = 0;
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i]!;
    const sentenceStart = i === 0 ? false : /[.!?:]$/.test(ws[i - 1]!);
    if (i > 0 && !sentenceStart && /^\p{Lu}\p{Ll}/u.test(w)) n++;
    if (/^\(?(1[5-9]\d\d|20\d\d)\b/.test(w)) n++;
  }
  return Math.min(n, 3);
}

export type OpenEntry = { lemma: string; pos: string };

/**
 * Pontuação de "b continua a na mesma coluna". `own` = entrada aberta nessa
 * coluna; `other` = a aberta na outra (o eco dela puxa b para lá).
 */
export function continuation(a: string, b: string, lm: Bigrams, own: OpenEntry, other: OpenEntry = { lemma: "", pos: "" }): number {
  const lemma = own.lemma;
  const otherLemma = other.lemma;
  let s = 0;
  const bLower = /^\p{Ll}/u.test(b);
  const bUpper = /^\p{Lu}/u.test(b);
  const bNum = /^\d+\s*\./.test(b);
  if (/[\p{L}]-$/u.test(a)) s += bLower ? 3 : -1;
  else if (/[.!?]["»)]?$/.test(a)) s += bUpper || bNum ? 1.5 : bLower ? -1.5 : 0;
  else if (/[,;:]$/.test(a)) s += bLower ? 1.5 : 0;
  else s += bLower ? 1.5 : bUpper ? -0.3 : 0;
  if (/(?:^|\s)\d\.$/.test(a) && bUpper) s += 1.5;
  s += 0.5 * lm.pmi(lastWord(a), firstWord(b));
  const echo = echoLength(b, lemma) - echoLength(b, otherLemma);
  s += Math.max(-2.5, Math.min(2.5, 0.4 * echo));
  // Nomes próprios e anos ficam com a biografia (np.), não com a palavra comum.
  const marks = properNounMarks(b);
  if (marks) {
    const bio = (e: OpenEntry) => (/^np/.test(e.pos) || /^\p{Lu}/u.test(e.lemma) ? 1 : 0);
    s += 0.6 * marks * (bio(own) - bio(other));
  }
  return s;
}

/**
 * Cabeçalhos → coluna. Na página a coluna esquerda vem alfabeticamente antes
 * da direita e cada coluna é crescente na ordem do OCR:
 *  1. corte alfabético com menos inversões dentro das colunas;
 *  2. lemas fora de ordem no livro (ex. "desètasyon" no meio dos "dis…")
 *     mudam de coluna quando isso tira inversões.
 * Devolve as atribuições candidatas (índices, na ordem dos cabeçalhos, que
 * vão para a direita) com o mínimo de inversões.
 */
function splitHeads(keys: readonly string[]): Set<number>[] {
  const all = [...keys.keys()];
  const total = (right: Set<number>) => headInversions(keys, right);
  const order = [...all].sort((i, j) => (keys[i]! < keys[j]! ? -1 : keys[i]! > keys[j]! ? 1 : i - j));
  let best = { cost: Infinity, right: new Set<number>() };
  for (let cut = 0; cut <= order.length; cut++) {
    const right = new Set(order.slice(cut));
    const cost = total(right) + Math.abs(keys.length - 2 * right.size) * 0.01;
    if (cost < best.cost) best = { cost, right };
  }
  // Melhoria local a partir do corte, nas duas ordens: empates (lema fora de
  // ordem — qual dos dois muda?) ficam como candidatos e decide o texto, na DP.
  const improve = (order: number[]) => {
    const right = new Set(best.right);
    for (let changed = true; changed; ) {
      changed = false;
      for (const i of order) {
        const before = total(right);
        flip(right, i);
        if (total(right) < before) changed = true;
        else flip(right, i);
      }
    }
    return right;
  };
  const starts = [improve(all), improve([...all].reverse())];
  const min = Math.min(...starts.map(total));
  const out = new Map<string, Set<number>>();
  const keep = (s: Set<number>) => {
    if (total(s) <= min) out.set([...s].sort((a, b) => a - b).join(","), s);
  };
  for (const s of starts) {
    keep(s);
    for (const i of all) {
      const alt = new Set(s);
      flip(alt, i);
      keep(alt);
    }
  }
  return [...out.values()];
}

/** Cabeçalhos fora da ordem alfabética dentro das colunas (0 = página limpa). */
function headInversions(keys: readonly string[], right: ReadonlySet<number>): number {
  let n = 0;
  for (const side of [false, true]) {
    const ks = keys.filter((_, i) => right.has(i) === side);
    for (let i = 1; i < ks.length; i++) if (ks[i]! < ks[i - 1]!) n++;
  }
  return n;
}

/** Soma do prefixo comum entre cabeçalhos consecutivos de cada coluna. */
function neighbourPrefix(keys: readonly string[], right: ReadonlySet<number>): number {
  let sum = 0;
  for (const side of [false, true]) {
    const ks = keys.filter((_, i) => right.has(i) === side);
    for (let i = 1; i < ks.length; i++) {
      let p = 0;
      while (p < ks[i]!.length && ks[i]![p] === ks[i - 1]![p]) p++;
      sum += p;
    }
  }
  return sum;
}

function flip(set: Set<number>, i: number): void {
  if (set.has(i)) set.delete(i);
  else set.add(i);
}

export type DeinterleaveCarry = { text: string; entry: OpenEntry } | null;

/**
 * Separa uma página. `carry` = última linha (e lema) aberta da página anterior,
 * que a coluna esquerda pode continuar.
 */
export function deinterleavePage(page: OcrPage, lm: Bigrams, carry: DeinterleaveCarry): PageColumns {
  const lines = page.lines.map((l) => l.text);
  const head = lines.map(isHeadLine);
  // Cabeçalho com inicial fora do intervalo da página = falso positivo ("met; …").
  const initials = lines.flatMap((t, i) => (head[i] ? [foldKey(parseHead(t)!.lemma).charAt(0)] : [])).sort();
  const lo = initials[Math.floor(initials.length * 0.1)] ?? "";
  const hi = initials[Math.ceil(initials.length * 0.9) - 1] ?? "";
  lines.forEach((t, i) => {
    if (!head[i]) return;
    const c = foldKey(parseHead(t)!.lemma).charAt(0);
    if (initials.length >= 5 && (c < lo || c > hi)) head[i] = false;
  });
  const headIdx = lines.map((_, i) => i).filter((i) => head[i]);
  const keys = headIdx.map((i) => foldKey(parseHead(lines[i]!)!.lemma));
  let best: { score: number; col: (0 | 1)[]; disorder: number } = { score: -Infinity, col: [], disorder: 0 };
  for (const rightHeads of splitHeads(keys)) {
    const forced = new Map<number, 0 | 1>();
    headIdx.forEach((li, k) => forced.set(li, rightHeads.has(k) ? 1 : 0));
    const r = assignLines(lines, head, forced, lm, carry);
    // Trocar as colunas inteiras dá a mesma continuidade: desempata a
    // vizinhança alfabética (prefixo comum entre cabeçalhos seguidos na coluna).
    const score = r.score + 0.5 * neighbourPrefix(keys, rightHeads);
    if (score > best.score) best = { score, col: r.col, disorder: headInversions(keys, rightHeads) };
  }
  const out: ColumnLine[] = [];
  for (const c of [0, 1] as const) {
    for (let i = 0; i < lines.length; i++) if (best.col[i] === c) out.push({ page: page.page, column: c, text: lines[i]!, head: head[i]! });
  }
  return { page: page.page, disorder: best.disorder, lines: out };
}

/** DP das linhas de continuação, com os cabeçalhos já numa coluna. */
function assignLines(
  lines: readonly string[],
  head: readonly boolean[],
  forced: ReadonlyMap<number, 0 | 1>,
  lm: Bigrams,
  carry: DeinterleaveCarry,
): { score: number; col: (0 | 1)[] } {
  const n = lines.length;
  // DP: estado após a linha i = (coluna de i, última linha da outra coluna ou -1).
  type Cell = { score: number; prev: string | null };
  const dp: Map<string, Cell>[] = Array.from({ length: n }, () => new Map());
  const keyOf = (c: number, k: number) => `${c},${k}`;
  // Entrada aberta em cada coluna até à linha i (os cabeçalhos já têm coluna).
  const none: OpenEntry = { lemma: "", pos: "" };
  const open: [OpenEntry[], OpenEntry[]] = [[], []];
  {
    const cur: [OpenEntry, OpenEntry] = [carry?.entry ?? none, none];
    for (let i = 0; i < n; i++) {
      if (head[i]) {
        const h = parseHead(lines[i]!)!;
        cur[forced.get(i)!] = { lemma: h.lemma, pos: h.pos };
      }
      open[0].push(cur[0]);
      open[1].push(cur[1]);
    }
  }
  const lemmaBefore = (i: number, c: 0 | 1): OpenEntry => (i < 0 ? (c === 0 ? carry?.entry ?? none : none) : open[c][i]!);
  // "Anterior" virtual da coluna esquerda = carry; da direita = nada (começa a meio só se continuar a esquerda).
  const startScore = (c: 0 | 1, i: number): number => {
    if (head[i]) return 0;
    if (c === 0) return carry ? continuation(carry.text, lines[i]!, lm, carry.entry) : -2;
    return -1; // direita a começar em continuação: só se a coluna esquerda acabou a meio.
  };
  const trans = (prevLine: number, i: number, c: 0 | 1): number => {
    if (head[i]) {
      // Entrada nova: a anterior dessa coluna deve ter fechado a frase.
      if (prevLine < 0) return 0.5;
      const a = lines[prevLine]!;
      return /[.!?]["»)]?$/.test(a) ? 1 : /[-,;]$/.test(a) ? -1.5 : 0;
    }
    if (prevLine < 0) return startScore(c, i);
    return continuation(lines[prevLine]!, lines[i]!, lm, lemmaBefore(prevLine, c), lemmaBefore(i - 1, (1 - c) as 0 | 1));
  };
  const allowed = (i: number, c: 0 | 1) => !forced.has(i) || forced.get(i) === c;

  for (const c of [0, 1] as const) {
    if (!allowed(0, c) || n === 0) continue;
    dp[0]!.set(keyOf(c, -1), { score: startScore(c, 0), prev: null });
  }
  for (let i = 0; i + 1 < n; i++) {
    for (const [key, cell] of dp[i]!) {
      const [c, k] = key.split(",").map(Number) as [0 | 1, number];
      const o = (1 - c) as 0 | 1;
      // i+1 na mesma coluna que i.
      if (allowed(i + 1, c)) {
        const s = cell.score + trans(i, i + 1, c);
        const nk = keyOf(c, k);
        if (!dp[i + 1]!.has(nk) || dp[i + 1]!.get(nk)!.score < s) dp[i + 1]!.set(nk, { score: s, prev: key });
      }
      // i+1 na outra coluna (continua a linha k dessa coluna).
      if (allowed(i + 1, o)) {
        const s = cell.score + trans(k, i + 1, o);
        const nk = keyOf(o, i);
        if (!dp[i + 1]!.has(nk) || dp[i + 1]!.get(nk)!.score < s) dp[i + 1]!.set(nk, { score: s, prev: key });
      }
    }
  }
  const col: (0 | 1)[] = new Array(n).fill(0);
  let best = -Infinity;
  if (n) {
    let bestKey = "";
    for (const [key, cell] of dp[n - 1]!) if (cell.score > best) { best = cell.score; bestKey = key; }
    let key: string | null = bestKey;
    for (let i = n - 1; i >= 0 && key; i--) {
      col[i] = Number(key.split(",")[0]) as 0 | 1;
      key = dp[i]!.get(key)!.prev;
    }
  }
  return { score: best, col };
}

/** Todas as páginas, com a continuação de uma página para a seguinte. */
export function deinterleavePages(pages: readonly OcrPage[], lm: Bigrams): PageColumns[] {
  let carry: DeinterleaveCarry = null;
  const out: PageColumns[] = [];
  for (const p of pages) {
    const cols = deinterleavePage(p, lm, carry);
    out.push(cols);
    const last = cols.lines.at(-1);
    if (last) {
      let entry = carry?.entry ?? { lemma: "", pos: "" };
      for (const l of cols.lines) {
        const h = l.head ? parseHead(l.text) : null;
        if (h) entry = { lemma: h.lemma, pos: h.pos };
      }
      carry = { text: last.text, entry };
    }
  }
  return out;
}
