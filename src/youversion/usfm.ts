/** Converte referência humana → USFM (ex. Jean 3.16 → JHN.3.16). Port Flashbible. */

/** Clés sans accents (foldBookKey). */
const BOOKS: Record<string, string> = {
  genesis: "GEN",
  genese: "GEN",
  exodus: "EXO",
  exode: "EXO",
  leviticus: "LEV",
  levitique: "LEV",
  numbers: "NUM",
  nombres: "NUM",
  deuteronomy: "DEU",
  deuteronome: "DEU",
  joshua: "JOS",
  josue: "JOS",
  judges: "JDG",
  juges: "JDG",
  ruth: "RUT",
  "1 samuel": "1SA",
  "2 samuel": "2SA",
  "1 kings": "1KI",
  "1 rois": "1KI",
  "2 kings": "2KI",
  "2 rois": "2KI",
  "1 chronicles": "1CH",
  "1 chroniques": "1CH",
  "2 chronicles": "2CH",
  "2 chroniques": "2CH",
  ezra: "EZR",
  esdras: "EZR",
  nehemiah: "NEH",
  nehemie: "NEH",
  esther: "EST",
  job: "JOB",
  psalm: "PSA",
  psaumes: "PSA",
  psaume: "PSA",
  proverbs: "PRO",
  proverbes: "PRO",
  ecclesiastes: "ECC",
  ecclesiaste: "ECC",
  "song of solomon": "SNG",
  "cantique des cantiques": "SNG",
  cantiques: "SNG",
  isaiah: "ISA",
  esaie: "ISA",
  jeremiah: "JER",
  jeremie: "JER",
  lamentations: "LAM",
  ezekiel: "EZK",
  ezechiel: "EZK",
  daniel: "DAN",
  hosea: "HOS",
  osee: "HOS",
  joel: "JOL",
  amos: "AMO",
  obadiah: "OBA",
  abdias: "OBA",
  jonah: "JON",
  jonas: "JON",
  micah: "MIC",
  michee: "MIC",
  nahum: "NAM",
  habakkuk: "HAB",
  habacuc: "HAB",
  zephaniah: "ZEP",
  sophonie: "ZEP",
  haggai: "HAG",
  aggee: "HAG",
  zechariah: "ZEC",
  zacharie: "ZEC",
  malachi: "MAL",
  malachie: "MAL",
  matthew: "MAT",
  matthieu: "MAT",
  mark: "MRK",
  marc: "MRK",
  luke: "LUK",
  luc: "LUK",
  john: "JHN",
  jean: "JHN",
  acts: "ACT",
  actes: "ACT",
  romans: "ROM",
  romains: "ROM",
  "1 corinthians": "1CO",
  "1 corinthiens": "1CO",
  "2 corinthians": "2CO",
  "2 corinthiens": "2CO",
  galatians: "GAL",
  galates: "GAL",
  ephesians: "EPH",
  ephesiens: "EPH",
  philippians: "PHP",
  philippiens: "PHP",
  colossians: "COL",
  colossiens: "COL",
  "1 thessalonians": "1TH",
  "1 thessaloniciens": "1TH",
  "2 thessalonians": "2TH",
  "2 thessaloniciens": "2TH",
  "1 timothy": "1TI",
  "1 timothee": "1TI",
  "2 timothy": "2TI",
  "2 timothee": "2TI",
  titus: "TIT",
  tite: "TIT",
  philemon: "PHM",
  hebrews: "HEB",
  hebreux: "HEB",
  james: "JAS",
  jacques: "JAS",
  "1 peter": "1PE",
  "1 pierre": "1PE",
  "2 peter": "2PE",
  "2 pierre": "2PE",
  "1 john": "1JN",
  "1 jean": "1JN",
  "2 john": "2JN",
  "2 jean": "2JN",
  "3 john": "3JN",
  "3 jean": "3JN",
  jude: "JUD",
  revelation: "REV",
  apocalypse: "REV",
  exod: "EXO",
  deut: "DEU",
  josh: "JOS",
  judg: "JDG",
  "1sam": "1SA",
  "2sam": "2SA",
  "1kgs": "1KI",
  "2kgs": "2KI",
  "1chr": "1CH",
  "2chr": "2CH",
  esth: "EST",
  ps: "PSA",
  prov: "PRO",
  eccl: "ECC",
  song: "SNG",
  isa: "ISA",
  jer: "JER",
  ezek: "EZK",
  "1thess": "1TH",
  "2thess": "2TH",
  "1tim": "1TI",
  "2tim": "2TI",
  phlm: "PHM",
  jas: "JAS",
  "1pet": "1PE",
  "2pet": "2PE",
  "1john": "1JN",
  "2john": "2JN",
  "3john": "3JN",
  matt: "MAT",
  mt: "MAT",
  mc: "MRK",
  mr: "MRK",
  lc: "LUK",
  jn: "JHN",
  ac: "ACT",
  rm: "ROM",
  rom: "ROM",
  ga: "GAL",
  ep: "EPH",
  ph: "PHP",
  col: "COL",
  he: "HEB",
  jc: "JAS",
  ap: "REV",
  gn: "GEN",
  ge: "GEN",
  ex: "EXO",
  lv: "LEV",
  nb: "NUM",
  dt: "DEU",
  jg: "JDG",
  rt: "RUT",
  esd: "EZR",
  ne: "NEH",
  jb: "JOB",
  pr: "PRO",
  ec: "ECC",
  ct: "SNG",
  es: "ISA",
  jr: "JER",
  lm: "LAM",
  ez: "EZK",
  dn: "DAN",
  os: "HOS",
  jl: "JOL",
  am: "AMO",
  ab: "OBA",
  mi: "MIC",
  na: "NAM",
  ha: "HAB",
  so: "ZEP",
  ag: "HAG",
  za: "ZEC",
  ml: "MAL",
  "1jn": "1JN",
  "2jn": "2JN",
  "3jn": "3JN",
  "1p": "1PE",
  "2p": "2PE",
  "1tm": "1TI",
  "2tm": "2TI",
  "1th": "1TH",
  "2th": "2TH",
  "1co": "1CO",
  "2co": "2CO",
  // Abreviações TSK / Strong (ex.: « Psa 33:6 ; 104:30 »)
  gen: "GEN",
  exo: "EXO",
  lev: "LEV",
  num: "NUM",
  deu: "DEU",
  jos: "JOS",
  jdg: "JDG",
  rut: "RUT",
  "1sa": "1SA",
  "2sa": "2SA",
  "1ki": "1KI",
  "2ki": "2KI",
  "1ch": "1CH",
  "2ch": "2CH",
  ezr: "EZR",
  neh: "NEH",
  est: "EST",
  psa: "PSA",
  pro: "PRO",
  ecc: "ECC",
  son: "SNG",
  lam: "LAM",
  eze: "EZK",
  dan: "DAN",
  hos: "HOS",
  joe: "JOL",
  amo: "AMO",
  oba: "OBA",
  jon: "JON",
  mic: "MIC",
  nah: "NAM",
  hab: "HAB",
  zep: "ZEP",
  hag: "HAG",
  zec: "ZEC",
  mal: "MAL",
  mat: "MAT",
  mar: "MRK",
  mrk: "MRK",
  luk: "LUK",
  joh: "JHN",
  act: "ACT",
  gal: "GAL",
  eph: "EPH",
  php: "PHP",
  phi: "PHP",
  "1ti": "1TI",
  "2ti": "2TI",
  tit: "TIT",
  phm: "PHM",
  heb: "HEB",
  jam: "JAS",
  "1pe": "1PE",
  "2pe": "2PE",
  "1jo": "1JN",
  "2jo": "2JN",
  "3jo": "3JN",
  jud: "JUD",
  rev: "REV",
};

/** Normalise le nom de livre pour lookup (accents → ASCII). */
export function foldBookKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeUsfm(usfm: string): string {
  return usfm.trim().toUpperCase().replace(/:/g, ".");
}

/** Code USFM si livre connu, sinon null (évite « Jour » → JOU). */
export function knownBookCode(name: string): string | null {
  return BOOKS[foldBookKey(name)] ?? null;
}

function bookCode(name: string): string {
  return knownBookCode(name) ?? name.slice(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function toUsfm(reference: string): string {
  const trimmed = reference.trim();
  if (/^[A-Z0-9]{2,3}\.\d+/i.test(trimmed)) {
    return normalizeUsfm(trimmed);
  }

  const match = trimmed.match(
    /^([\d]?\s*[A-Za-zÀ-ÿ.]+)\s+(\d+)[:.](\d+)(?:\s*[-–]\s*(\d+))?/u,
  );
  if (!match) {
    // Chapitre seul : "Jean 3" / "JHN 3" / "Rm 6"
    const chapterOnly = trimmed.match(/^([\d]?\s*[A-Za-zÀ-ÿ.]+)\s+(\d+)$/u);
    if (chapterOnly) {
      return `${bookCode(chapterOnly[1]!.trim())}.${chapterOnly[2]}`;
    }
    return normalizeUsfm(trimmed);
  }

  const book = bookCode(match[1]!.trim());
  const chapter = match[2]!;
  const verse = match[3]!;
  const end = match[4];
  if (end) return `${book}.${chapter}.${verse}-${end}`;
  return `${book}.${chapter}.${verse}`;
}

/** Frente VERSECARD : « JEAN 3.16 » ou « JEAN 3.16-18 » (majuscules). */
export function formatVerseCardFront(
  bookTitle: string,
  chapter: string | number,
  verse: number,
  verseEnd?: number | null,
): string {
  const book = String(bookTitle || "")
    .trim()
    .toUpperCase();
  const start = verse;
  const end = verseEnd != null && verseEnd !== verse ? verseEnd : null;
  return end != null ? `${book} ${chapter}.${start}-${end}` : `${book} ${chapter}.${start}`;
}

type ParsedFrenteRef = {
  book: string;
  chapter: string;
  versePart: string;
};

function parseFrenteRef(frente: string): ParsedFrenteRef | null {
  const raw = String(frente || "").trim();
  if (!raw) return null;
  const match = raw.match(
    /^((?:[123]\s+)?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.\-]*(?:\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.\-]*){0,5})\s+(\d+)[.:](.+)$/u,
  );
  if (!match) return null;
  return {
    book: match[1]!.trim(),
    chapter: match[2]!,
    versePart: match[3]!.trim(),
  };
}

function titleCaseWords(value: string): string {
  return value
    .toLocaleLowerCase("fr")
    .replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toLocaleUpperCase("fr"));
}

function versePartIsPlural(versePart: string): boolean {
  return /[-–—·,]|\d+\s+\d+/.test(versePart);
}

/**
 * Affichage recto : « 1 SAMUEL CHAPITRE 3 LE VERSET 2 »
 * (à partir d’une référence stockée type « 1 SAMUEL 3.2 »).
 */
export function formatVerseCardSpokenFront(frente: string): string {
  const parsed = parseFrenteRef(frente);
  if (!parsed) return String(frente || "").trim().toUpperCase();
  const label = versePartIsPlural(parsed.versePart) ? "LES VERSETS" : "LE VERSET";
  return `${parsed.book.toUpperCase()} CHAPITRE ${parsed.chapter} ${label} ${parsed.versePart}`.toUpperCase();
}

/** Parties structurées pour l’affichage hiérarchisé du recto. */
export function parseVerseCardDisplay(frente: string): {
  book: string;
  chapter: string;
  versePart: string;
  verseLabel: string;
  spoken: string;
} | null {
  const parsed = parseFrenteRef(frente);
  if (!parsed) return null;
  const plural = versePartIsPlural(parsed.versePart);
  return {
    book: titleCaseWords(parsed.book),
    chapter: parsed.chapter,
    versePart: parsed.versePart,
    verseLabel: plural ? "Versets" : "Verset",
    spoken: formatVerseCardSpokenFront(frente),
  };
}

/**
 * Affichage verso (kicker) : « 1 Samuel 3.2 » — casse normale.
 */
export function formatVerseCardPlainRef(frente: string): string {
  const parsed = parseFrenteRef(frente);
  if (!parsed) return titleCaseWords(String(frente || "").trim());
  return `${titleCaseWords(parsed.book)} ${parsed.chapter}.${parsed.versePart}`;
}

export type ParsedPassage = {
  usfm: string;
  bookId: string;
  chapter: number;
  verse: number | null;
  verseEnd: number | null;
};

/** Décompose un USFM (ex. JHN.3.16-18) en livre / chapitre / versets. */
export function parseUsfmLocation(usfm: string): ParsedPassage | null {
  const normalized = normalizeUsfm(usfm);
  const match = normalized.match(
    /^([A-Z0-9]{2,3})\.(\d+)(?:\.(\d+)(?:-(\d+))?)?$/i,
  );
  if (!match) return null;
  const bookId = match[1]!.toUpperCase();
  const chapter = Number(match[2]);
  const verse = match[3] ? Number(match[3]) : null;
  const verseEnd = match[4] ? Number(match[4]) : null;
  if (!Number.isFinite(chapter) || chapter < 1) return null;
  if (verse != null && (!Number.isFinite(verse) || verse < 1)) return null;
  if (verseEnd != null && (!Number.isFinite(verseEnd) || verseEnd < 1)) return null;
  const usfmOut =
    verse == null
      ? `${bookId}.${chapter}`
      : verseEnd != null && verseEnd !== verse
        ? `${bookId}.${chapter}.${verse}-${verseEnd}`
        : `${bookId}.${chapter}.${verse}`;
  return { usfm: usfmOut, bookId, chapter, verse, verseEnd };
}

/** Référence chapitre seule (ex. « JEAN 3.16 » → « JHN.3 ») pour Lecture. */
export function chapterFocusFromRef(reference: string): string | null {
  if (!isPassageRef(reference)) return null;
  const parsed = parseUsfmLocation(toUsfm(reference));
  if (!parsed) return null;
  return `${parsed.bookId}.${parsed.chapter}`;
}

/** True se o texto é uma referência de passagem com livro bíblico conhecido. */
export function isPassageRef(text: string): boolean {
  const cleaned = text.replace(/\.+$/, "").trim();
  if (!cleaned || cleaned.length > 80) return false;
  if (/^(jour|day|objectif|defi|défi|texte|question|semaine)\b/i.test(cleaned)) {
    return false;
  }
  if (/^[A-Z0-9]{2,3}\.\d+/i.test(cleaned)) return true;

  const withVerse = cleaned.match(
    /^((?:[123]\s+)?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.\-]*(?:\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.\-]*){0,3})\s+\d+([.:]\d+)?(?:\s*[-–—]\s*\d+([.:]\d+)?)?(?:\s*,\s*\d+(?:\s*[-–—]\s*\d+)?)*$/u,
  );
  if (!withVerse) return false;
  const code = knownBookCode(withVerse[1]!.trim());
  if (!code) return false;
  const usfm = toUsfm(cleaned);
  return /^[A-Z0-9]{2,3}\.\d+/i.test(usfm);
}
