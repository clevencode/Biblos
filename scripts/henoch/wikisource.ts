/**
 * Livre d'Hénoch (Martin, 1906) — fonte Wikisource (fr).
 *
 * As páginas do scan (`Page:…djvu/N`) separam a tradução (secção `texte`, ou
 * a coluna francesa `gauche` / a 1.ª célula das tabelas no apêndice) do
 * aparato crítico e do comentário (`notes`, `<ref>`). Usamos só a tradução;
 * as notas servem apenas para tirar as chamadas de nota do texto.
 *
 * Instantâneo fixo (revisão de cada página) em `data/bible/apocrypha/sources/`
 * para a importação ser reproduzível sem rede.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { ScanPage } from "../import-henoch.ts";

export const WIKISOURCE_INDEX = "Michel Martin - Livre Henoch ethiopien, Letouzey, 1906.djvu";
/** Páginas do djvu com a tradução (cap. I – CVIII). */
export const WS_FIRST_PAGE = 160;
export const WS_LAST_PAGE = 446;
/** djvu (Wikisource) = página do OCR do archive.org + 1. */
export const WS_PAGE_OFFSET = 1;

export type WikisourcePage = { revid: number; quality: number; wikitext: string };
export type WikisourceSnapshot = {
  source: string;
  index: string;
  fetchedAt: string;
  pages: Record<string, WikisourcePage>;
};

const API = "https://fr.wikisource.org/w/api.php";

/** Descarrega as páginas (revisão actual) — só com `--fetch`. */
export async function fetchSnapshot(): Promise<WikisourceSnapshot> {
  const pages: Record<string, WikisourcePage> = {};
  for (let start = WS_FIRST_PAGE; start <= WS_LAST_PAGE; start += 50) {
    const titles: string[] = [];
    for (let p = start; p < Math.min(start + 50, WS_LAST_PAGE + 1); p++) {
      titles.push(`Page:${WIKISOURCE_INDEX}/${p}`);
    }
    const url =
      `${API}?action=query&prop=revisions&rvprop=ids|content&rvslots=main` +
      `&format=json&formatversion=2&titles=${encodeURIComponent(titles.join("|"))}`;
    const res = await fetch(url, { headers: { "User-Agent": "BiblosApp-import/1.0" } });
    if (!res.ok) throw new Error(`Wikisource: HTTP ${res.status}`);
    const json = (await res.json()) as {
      query: { pages: { title: string; missing?: boolean; revisions?: { revid: number; slots: { main: { content: string } } }[] }[] };
    };
    for (const pg of json.query.pages) {
      const n = pg.title.split("/").pop()!;
      if (pg.missing || !pg.revisions?.[0]) throw new Error(`Wikisource: página ${n} em falta`);
      const wikitext = pg.revisions[0].slots.main.content;
      const quality = Number(wikitext.match(/pagequality level="(\d)"/)?.[1] ?? 0);
      pages[n] = { revid: pg.revisions[0].revid, quality, wikitext };
    }
  }
  return {
    source: `https://fr.wikisource.org/wiki/Livre_d’Hénoch_(éthiopien)/Livre_d’Hénoch`,
    index: WIKISOURCE_INDEX,
    fetchedAt: new Date().toISOString(),
    pages,
  };
}

export function readSnapshot(path: string): WikisourceSnapshot {
  return JSON.parse(readFileSync(path, "utf8")) as WikisourceSnapshot;
}

export function writeSnapshot(path: string, snapshot: WikisourceSnapshot): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(snapshot, null, 1) + "\n", "utf8");
}

/** Conteúdo de uma secção `<section begin=X/>…<section end=X/>` (com ou sem aspas). */
function section(wikitext: string, name: string): string {
  const re = new RegExp(
    `<section begin="?${name}"?\\s*/>([\\s\\S]*?)<section end="?${name}"?\\s*/>`,
    "g",
  );
  return [...wikitext.matchAll(re)].map((m) => m[1]!).join("\n");
}

/** Um template `{{nome|a|b…}}` (sem templates dentro) → texto. */
function renderTemplate(inner: string): string {
  const parts = inner.split("|").map((x) => x.trim());
  const name = parts[0]!.toLowerCase();
  const args = parts.slice(1).filter((x) => !/^\w+=/.test(x)); // sem fs=, m=…
  switch (name) {
    // Títulos e blocos centrados: linha própria.
    case "c":
    case "centré":
    case "t2":
    case "t3":
    case "t4":
    case "t5":
      return `\n${args[0] ?? ""}\n`;
    case "taille":
    case "sc":
    case "lié":
    case "rom-maj":
      return args[0] ?? "";
    case "rom":
      return (args[0] ?? "").toUpperCase();
    case "e":
      return args[0] ?? "e";
    // Palavra partida entre páginas: a 1.ª página leva a palavra inteira.
    case "tiret":
      return `${args[0] ?? ""}${args[1] ?? ""}`;
    case "tiret2":
      return "";
    // Latim do apêndice, âncoras, separadores, cabeçalhos corridos: fora.
    default:
      return "\n";
  }
}

/** Marcação wiki → texto (templates de dentro para fora, ligações, notas). */
export function wikiToText(s: string): string {
  let t = s
    .replace(/<noinclude>[\s\S]*?<\/noinclude>/g, "")
    .replace(/<includeonly>[\s\S]*?<\/includeonly>/g, "") // sumário
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/<nowiki\s*\/>/g, "")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/\^\^\w+/g, "") // chamadas de nota ^^1
    .replace(/&nbsp;/g, " ")
    .replace(/'''|''/g, "")
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1") // [[alvo|texto]]
    .replace(/\[\[([^\]]*)\]\]/g, "$1");
  for (let i = 0; i < 8 && /\{\{/.test(t); i++) {
    t = t.replace(/\{\{([^{}]*)\}\}/g, (_, inner: string) => renderTemplate(inner));
  }
  return t;
}

/** Restituições `< >` saem (como no README); espaços normalizados. */
function cleanLine(l: string): string {
  return l
    .replace(/<\s*/g, "")
    .replace(/\s*>/g, "")
    // "3.Et alors" → "3. Et alors" (número de versículo colado pelo OCR).
    .replace(/(^|[\s[(«])(\d{1,3})\.(?=[«"A-ZÀ-ÝŒa-zà-ÿ([])/gu, "$1$2. ")
    // OCR: « l » lido como « 1 » no artigo ("1es oiseaux" → "les oiseaux").
    .replace(/(^|\s)1(?=(?:es|e|a)(?:\s|$))/gu, "$1l")
    // OCR: « Il » lido como « 11 » no início de frase ("11 y a six portes").
    .replace(/(^|[.!?»]\s+)11(?=\s+[a-zà-ÿ])/gu, "$1Il")
    // OCR: apóstrofo perdido em « n’y » ("il n y aura").
    .replace(/\bn y\b/gu, "n’y")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** Linha só de traços/separadores (fio de composição), sem texto. */
const RULE_LINE = /^[-—_=.\s]+$/;

/** Apêndice (tabelas FR | LA): só a 1.ª célula (francês). */
function frenchTableCells(wikitext: string): string {
  const out: string[] = [];
  for (const m of wikitext.matchAll(/\{\|[\s\S]*?\|\}/g)) {
    const cells = m[0].split(/\n\|(?=width=)/).slice(1);
    const fr = cells.find((c) => !/\{\{lang\|la\|/.test(c));
    if (fr) out.push(fr.replace(/^width=[^|]*\|/, ""));
  }
  return out.join("\n");
}

const ROMAN_DIGITS: [number, string][] = [
  [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
];
function toRoman(n: number): string {
  let out = "";
  for (const [v, r] of ROMAN_DIGITS) while (n >= v) { out += r; n -= v; }
  return out;
}

/**
 * Páginas do Wikisource → `ScanPage` (numeração do OCR do archive.org), só com
 * a tradução em `lines` e o aparato em `notes`.
 *
 * Número do capítulo: a âncora `{{refancre|CH057}}` é a referência (o título
 * visível pode ter erro de transcrição, ex. « CHAPITRE LVIII » na p. 274);
 * cada divergência corrigida vai para `corrections`.
 */
export function wikisourceScanPages(
  snapshot: WikisourceSnapshot,
  corrections: string[] = [],
): ScanPage[] {
  const out: ScanPage[] = [];
  for (let n = WS_FIRST_PAGE; n <= WS_LAST_PAGE; n++) {
    const wikitext = snapshot.pages[String(n)]?.wikitext;
    if (wikitext == null) throw new Error(`instantâneo sem a página ${n}`);
    let text: string;
    let notes: string;
    if (/<section begin="?texte"?/.test(wikitext) || /<section begin="?gauche"?/.test(wikitext)) {
      // Texto; na zona de colunas (XXII grego/etíope, CVI francês/latim) só a
      // coluna da esquerda (tradução do etíope / francês).
      // Pela ordem em que aparecem na página (na p. 221 as colunas vêm antes
      // do texto corrido do cap. XXIII; na p. 219, depois).
      const wanted = ["entete", "texte", "appendice", "gauche"];
      text = [...wikitext.matchAll(/<section begin="?([\w-]+)"?\s*\/>/g)]
        .map((m) => m[1]!)
        .filter((name, i, all) => wanted.includes(name) && all.indexOf(name) === i)
        .map((name) => section(wikitext, name))
        .filter(Boolean)
        .join("\n");
      notes = [section(wikitext, "notes"), section(wikitext, "note")].join("\n");
    } else {
      // Apêndice formatado: tabelas FR|LA, depois texto; notas em <ref> e após {{—}}.
      const body = wikitext.replace(/<noinclude>[\s\S]*?<\/noinclude>/g, "");
      const tables = frenchTableCells(body);
      const afterTables = body.replace(/\{\|[\s\S]*?\|\}/g, "");
      const main = afterTables.split(/\{\{—\|/)[0]!;
      text = [tables, main].join("\n");
      notes = afterTables.split(/\{\{—\|/).slice(1).join("\n");
    }
    // Âncora do capítulo → marcador (lido abaixo, antes de cleanLine).
    const anchored = text.replace(/\{\{refancre\|CH(\d{3})\}\}/g, "\n@@CH$1@@\n");
    let pendingAnchor: number | null = null;
    const lines = wikiToText(anchored)
      .split("\n")
      .flatMap((l) => {
        const a = l.trim().match(/^@@CH(\d{3})@@$/);
        if (a) {
          pendingAnchor = Number(a[1]);
          return [];
        }
        const ch = l.trim().match(/^CHAPITRE\s+([IVXLC]+|Ier)\s*\.?$/);
        if (ch && pendingAnchor != null) {
          const shown = ch[1] === "Ier" ? "I" : ch[1]!;
          const want = toRoman(pendingAnchor);
          if (shown !== want) {
            corrections.push(`p. ${n}: « CHAPITRE ${shown} » → CHAPITRE ${want} (âncora CH${String(pendingAnchor).padStart(3, "0")})`);
          }
          pendingAnchor = null;
          return [`CHAPITRE ${want}`];
        }
        return [l];
      })
      .map(cleanLine)
      // "CVI. 1 • Et après…" (OCR do ponto do versículo) → "CVI. 1. Et après…"
      .map((l) => l.replace(/^(C[VI]+)\.\s*1\s*[•·]\s*/, "$1. 1. "))
      // "CHAPITRE II." → "CHAPITRE II" (linha de capítulo do parser)
      .map((l) => l.replace(/^(CHAPITRE\s+(?:[IVXLC]+|Ier))\s*\.$/, "$1"))
      .filter((l) => l && !RULE_LINE.test(l));
    const noteLines = wikiToText(notes).split("\n").map(cleanLine).filter(Boolean);
    out.push({ page: n - WS_PAGE_OFFSET, lines, notes: noteLines });
  }
  return out;
}
