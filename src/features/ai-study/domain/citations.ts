/**
 * Referências citadas no texto das respostas da IA (« Genèse 16.2 »,
 * « 1 Corinthiens 13.4-7 », « Jean 3 », « Jean 3:16 », « Rm 8:28 »,
 * « Jan 3.16 ») → segmentos clicáveis
 * com USFM. Nomes dos livros em francês (S21) e em crioulo (HT98); os rótulos
 * dos chips (`refs`) também contam, com o USFM que a IA lhes deu.
 */
import { CANON_BOOKS } from "../../../youversion/canon";
import type { StudyRef } from "./types";

export type CitationSegment =
  { kind: "text"; text: string } | { kind: "ref"; text: string; usfm: string };

/** Formas usuais além do título do cânone (singular, sem acentos…). */
const ALIASES: Record<string, string> = {
  Psaume: "PSA",
  Ps: "PSA",
  "Cantique des cantiques": "SNG",
};

/** Nomes dos livros na Bíblia haitiana 1998 (HT98), cânone de 66 livros. */
const HT98_TITLES: Record<string, string> = {
  Jenèz: "GEN",
  Egzòd: "EXO",
  Levitik: "LEV",
  Nonb: "NUM",
  Detewonòm: "DEU",
  Jozye: "JOS",
  Jij: "JDG",
  Rit: "RUT",
  "1 Samyèl": "1SA",
  "2 Samyèl": "2SA",
  "1 Wa": "1KI",
  "2 Wa": "2KI",
  "1 Kwonik": "1CH",
  "2 Kwonik": "2CH",
  Esdras: "EZR",
  Neyemi: "NEH",
  Estè: "EST",
  Jòb: "JOB",
  Sòm: "PSA",
  Pwovèb: "PRO",
  Eklezyas: "ECC",
  Kantik: "SNG",
  Ezayi: "ISA",
  Jeremi: "JER",
  Lamantasyon: "LAM",
  Ezekyèl: "EZK",
  Danyèl: "DAN",
  Oze: "HOS",
  Jowèl: "JOL",
  Amòs: "AMO",
  Abdyas: "OBA",
  Jonas: "JON",
  Miche: "MIC",
  Nawoum: "NAM",
  Abakik: "HAB",
  Sofoni: "ZEP",
  Aje: "HAG",
  Zakari: "ZEC",
  Malachi: "MAL",
  Matye: "MAT",
  Mak: "MRK",
  Lik: "LUK",
  Jan: "JHN",
  Travay: "ACT",
  Women: "ROM",
  "1 Korent": "1CO",
  "2 Korent": "2CO",
  Galat: "GAL",
  Efezyen: "EPH",
  Filipyen: "PHP",
  Kolosyen: "COL",
  "1 Tesalonisyen": "1TH",
  "2 Tesalonisyen": "2TH",
  "1 Timote": "1TI",
  "2 Timote": "2TI",
  Tit: "TIT",
  Filemon: "PHM",
  Ebre: "HEB",
  Jak: "JAS",
  "1 Pyè": "1PE",
  "2 Pyè": "2PE",
  "1 Jan": "1JN",
  "2 Jan": "2JN",
  "3 Jan": "3JN",
  Jid: "JUD",
  Revelasyon: "REV",
};

/**
 * Nomes HT que também são palavras correntes em crioulo (« jan » = maneira,
 * « travay » = trabalho…): só contam como referência com versículo.
 */
const NEEDS_VERSE = new Set([
  "Jan",
  "Mak",
  "Lik",
  "Travay",
  "Women",
  "Jij",
  "Rit",
  "Tit",
  "Jak",
  "Jid",
  "Nonb",
  "Aje",
  "Oze",
  "Galat",
  "Ebre",
  "Kantik",
  "Sòm",
]);

/**
 * Abreviaturas francesas usuais (Segond / TOB / BJ: « Rm 8:28 », « 1 Co 13.4 »,
 * « Jn 3.16 »). Curtas e por vezes palavras correntes: só contam com
 * versículo (« Rm 8 » sozinho não).
 */
const FR_ABBREVIATIONS: Record<string, string> = {
  Gn: "GEN", Ex: "EXO", Lv: "LEV", Nb: "NUM", Dt: "DEU", Jos: "JOS",
  Jg: "JDG", Rt: "RUT", "1 S": "1SA", "2 S": "2SA", "1 R": "1KI",
  "2 R": "2KI", "1 Ch": "1CH", "2 Ch": "2CH", Esd: "EZR", Né: "NEH",
  Ne: "NEH", Est: "EST", Jb: "JOB", Ps: "PSA", Pr: "PRO", Ec: "ECC",
  Qo: "ECC", Ct: "SNG", Es: "ISA", Is: "ISA", Jr: "JER", Lm: "LAM",
  Ez: "EZK", Dn: "DAN", Os: "HOS", Jl: "JOL", Am: "AMO", Ab: "OBA",
  Jon: "JON", Mi: "MIC", Na: "NAM", Ha: "HAB", So: "ZEP", Ag: "HAG",
  Za: "ZEC", Ml: "MAL", Mt: "MAT", Mc: "MRK", Lc: "LUK", Jn: "JHN",
  Ac: "ACT", Rm: "ROM", "1 Co": "1CO", "2 Co": "2CO", Ga: "GAL",
  Ep: "EPH", Ph: "PHP", Col: "COL", "1 Th": "1TH", "2 Th": "2TH",
  "1 Tm": "1TI", "2 Tm": "2TI", Tt: "TIT", Phm: "PHM", Hé: "HEB",
  He: "HEB", Jc: "JAS", "1 P": "1PE", "2 P": "2PE", "1 Jn": "1JN",
  "2 Jn": "2JN", "3 Jn": "3JN", Jd: "JUD", Ap: "REV",
};

const BOOK_IDS = new Map<string, string>([
  ...Object.entries(FR_ABBREVIATIONS),
  ...CANON_BOOKS.map((book) => [book.title, book.id] as const),
  ...Object.entries(ALIASES),
  ...Object.entries(HT98_TITLES),
]);

/** Nomes que só contam com versículo (crioulo ambíguo + abreviaturas). */
const VERSE_REQUIRED = new Set([
  ...NEEDS_VERSE,
  ...Object.keys(FR_ABBREVIATIONS).filter(
    (abbr) => !CANON_BOOKS.some((book) => book.title === abbr) && abbr !== "Ps",
  ),
]);

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* Nomes mais longos primeiro: « 1 Jean » antes de « Jean ». */
const BOOK_PATTERN = [...BOOK_IDS.keys()]
  .sort((a, b) => b.length - a.length)
  .map(escapeRegExp)
  .join("|");

/**
 * Livro + capítulo, versículo e fim de intervalo opcionais, e mais versículos
 * do mesmo capítulo separados por vírgulas (« Jean 3:16, 18, 21 »,
 * « Romains 8:28, 31-39 ») — o conjunto é UM link. Um número seguido de « : »
 * / « . » + número (outro capítulo) ou que começa um livro (« 2 Corinthiens »)
 * não entra na lista.
 */
const VERSE_LIST_ITEM = `\\s*,\\s*(?!(?:${BOOK_PATTERN})(?![\\p{L}]))\\d{1,3}(?:\\s*[-–]\\s*\\d{1,3})?(?![\\p{L}\\d]|[.:]\\d)`;
const CITATION_RE = new RegExp(
  `(?<![\\p{L}\\d])(${BOOK_PATTERN})\\s+(\\d{1,3})(?:[.:,](\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?((?:${VERSE_LIST_ITEM})*))?(?![\\p{L}\\d])`,
  "gu",
);

function citationUsfm(
  bookId: string,
  chapter: string,
  verse?: string,
  verseEnd?: string,
): string {
  if (!verse) return `${bookId}.${Number(chapter)}`;
  const end =
    verseEnd && Number(verseEnd) > Number(verse) ? `-${Number(verseEnd)}` : "";
  return `${bookId}.${Number(chapter)}.${Number(verse)}${end}`;
}

/** Texto → segmentos de texto e de referência clicável, pela ordem. */
export function splitCitations(
  text: string,
  refs: readonly StudyRef[] = [],
): CitationSegment[] {
  /* Rótulo exato de um chip: usa o USFM que a IA deu a esse rótulo. */
  const byLabel = new Map(refs.map((ref) => [ref.label.trim(), ref.usfm]));
  const segments: CitationSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(CITATION_RE)) {
    const [whole, book, chapter, verse, rangeEnd, list] = match;
    /* Conjunto: abre do 1.º ao último versículo (todos à vista). */
    const listEnd = list
      ? Math.max(...(list.match(/\d{1,3}/g) ?? []).map(Number))
      : 0;
    const verseEnd =
      listEnd > Number(rangeEnd ?? verse ?? 0) ? String(listEnd) : rangeEnd;
    const bookId = BOOK_IDS.get(book!);
    if (!bookId || Number(chapter) < 1) continue;
    if (!verse && VERSE_REQUIRED.has(book!)) continue;
    const start = match.index!;
    if (start > last)
      segments.push({ kind: "text", text: text.slice(last, start) });
    segments.push({
      kind: "ref",
      text: whole,
      usfm:
        byLabel.get(whole) ?? citationUsfm(bookId, chapter!, verse, verseEnd),
    });
    last = start + whole.length;
  }
  if (last < text.length)
    segments.push({ kind: "text", text: text.slice(last) });
  return segments;
}

/**
 * Referências citadas no texto, sem repetidos, pela ordem — os chips da
 * resposta (o modelo já não as devolve à parte).
 */
export function citationRefs(text: string, max: number): StudyRef[] {
  const seen = new Set<string>();
  const refs: StudyRef[] = [];
  for (const segment of splitCitations(text)) {
    if (segment.kind !== "ref" || seen.has(segment.usfm)) continue;
    seen.add(segment.usfm);
    refs.push({ label: segment.text, usfm: segment.usfm });
    if (refs.length >= max) break;
  }
  return refs;
}
