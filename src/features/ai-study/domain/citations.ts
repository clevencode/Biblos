/**
 * Referências citadas no texto das respostas da IA (« Genèse 16.2 »,
 * « 1 Corinthiens 13.4-7 », « Jean 3 », « Jan 3.16 ») → segmentos clicáveis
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

const BOOK_IDS = new Map<string, string>([
  ...CANON_BOOKS.map((book) => [book.title, book.id] as const),
  ...Object.entries(ALIASES),
  ...Object.entries(HT98_TITLES),
]);

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* Nomes mais longos primeiro: « 1 Jean » antes de « Jean ». */
const BOOK_PATTERN = [...BOOK_IDS.keys()]
  .sort((a, b) => b.length - a.length)
  .map(escapeRegExp)
  .join("|");

/** Livro + capítulo, versículo e fim de intervalo opcionais. */
const CITATION_RE = new RegExp(
  `(?<![\\p{L}\\d])(${BOOK_PATTERN})\\s+(\\d{1,3})(?:[.:,](\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?)?(?![\\p{L}\\d])`,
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
    const [whole, book, chapter, verse, verseEnd] = match;
    const bookId = BOOK_IDS.get(book!);
    if (!bookId || Number(chapter) < 1) continue;
    if (!verse && NEEDS_VERSE.has(book!)) continue;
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
