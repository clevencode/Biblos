/**
 * Catálogo bíblico S21 — estático (canon dos assets embutidos), nunca vazio —
 * e preferências do leitor.
 */
import { buildS21BookList } from "../bibleS21Canon";
import {
  getStorageAdapter,
  STORAGE_PREF_KEYS,
} from "../services/storage/StorageAdapter";
import { CANON_BOOKS } from "../youversion/canon";
import type { YouVersionBook } from "../youversion/client";

export const BIBLE_READER_PREFS_KEY = STORAGE_PREF_KEYS.reader;

export type BibleReadingPrefs = {
  bookId?: string;
  chapterId?: string;
  fontSize?: number;
  /** Família do texto bíblico (`typography/bibleFonts`). */
  bibleFont?: string;
  /** Alinhamento do texto (`typography/bibleLayout`). */
  textAlign?: "left" | "justify";
  /** Exibição: versículos em bloco ou fluxo de parágrafos. */
  displayMode?: "verses" | "paragraphs";
  textVersion?: import("./bibleVersions").BibleTextVersionId;
  /** Último lugar lido em cada versão (voltar a ele ao regressar à versão). */
  lastPlaceByVersion?: Partial<
    Record<
      import("./bibleVersions").BibleTextVersionId,
      import("./versionPassageMap").VersionLastPlace
    >
  >;
};

let seedBookById: Map<string, YouVersionBook> | null = null;

function seedBookMap(): Map<string, YouVersionBook> {
  if (!seedBookById) {
    seedBookById = new Map(
      buildS21BookList().map((book) => [book.id.toUpperCase(), book]),
    );
  }
  return seedBookById;
}

/** Leitura síncrona (localStorage / espelho Preferences). */
export function readReadingPrefs(): BibleReadingPrefs {
  try {
    const raw = localStorage.getItem(BIBLE_READER_PREFS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as BibleReadingPrefs;
  } catch {
    return {};
  }
}

export function writeReadingPrefs(prefs: BibleReadingPrefs): void {
  const raw = JSON.stringify(prefs);
  try {
    localStorage.setItem(BIBLE_READER_PREFS_KEY, raw);
  } catch {
    /* private mode */
  }
  void getStorageAdapter().setString(BIBLE_READER_PREFS_KEY, raw);
}

export function readBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function resolveBookDisplay(
  bookId: string,
  books?: YouVersionBook[] | null,
): string {
  const key = String(bookId || "")
    .trim()
    .toUpperCase();
  if (!key) return "Genèse";

  const fromList = books?.find((b) => b.id.toUpperCase() === key);
  if (fromList?.title?.trim()) return fromList.title.trim();

  const fromSeed = seedBookMap().get(key);
  if (fromSeed?.title?.trim()) return fromSeed.title.trim();

  const fromCanon = CANON_BOOKS.find((b) => b.id.toUpperCase() === key);
  if (fromCanon?.title?.trim()) return fromCanon.title.trim();

  return key;
}

/** Título, nº de capítulos e testamento de um livro (catálogo semente). */
export function bookCatalogInfo(
  bookId: string,
): { title: string; chapters: number; testament?: "at" | "nt" } | undefined {
  const key = String(bookId || "").trim().toUpperCase();
  const seed = seedBookMap().get(key);
  const canon = CANON_BOOKS.find((b) => b.id.toUpperCase() === key);
  if (!seed && !canon) return undefined;
  return {
    title: resolveBookDisplay(key),
    chapters: seed?.chapters.length ?? 0,
    ...(canon ? { testament: canon.testament } : {}),
  };
}
