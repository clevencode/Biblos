/**
 * Texto S21 e pesquisa — só dos assets embutidos (`/bible/s21/…`, copiados no
 * build por `stage-bible-assets`). Sem servidor: a antiga `/api/youversion`
 * duplicava estes mesmos ficheiros e foi removida.
 */
import { S21_BIBLE_META } from "../bibleS21Canon";
import { toUsfm } from "./usfm";
import { isOfflineBibleReady, offlinePassage, offlineSearch } from "../bibleOffline";

export type YouVersionVerse = {
  number: number;
  text: string;
};

export type YouVersionPassage = {
  id: string;
  content: string;
  reference: string | null;
  verses?: YouVersionVerse[] | null;
};

export type YouVersionBook = {
  id: string;
  title: string;
  fullTitle: string | null;
  abbreviation: string | null;
  chapters: { id: string; passageId: string; title: string | null }[];
};

export type YouVersionBible = {
  id: number;
  abbreviation: string;
  title: string;
  languageCode: string | null;
};

export type PassageResult = {
  ok: boolean;
  bibleId?: number;
  bible?: YouVersionBible;
  passage?: YouVersionPassage;
  error?: string;
};

export async function fetchPassage(reference: string): Promise<PassageResult> {
  const local = await offlinePassage(toUsfm(reference));
  if (local.ok) {
    return { ok: true, bibleId: S21_BIBLE_META.id, bible: S21_BIBLE_META, passage: local.passage };
  }
  return { ok: false, error: local.error };
}

export type BibleSearchHit = {
  usfm: string;
  bookTitle: string;
  chapter: number;
  verse: number;
  text: string;
  snippet: string;
};

export type BibleSearchResponse = {
  ok?: boolean;
  error?: string;
  bible?: YouVersionBible;
  q?: string;
  total?: number;
  results?: BibleSearchHit[];
  bookCounts?: Record<string, number>;
  facets?: import("../bible/verseSearchEngine").SearchFacets;
  matchMode?: import("../bible/verseSearchEngine").MatchMode;
  matchedTerms?: string[];
};

export async function searchVerses(
  q: string,
  limit = 40,
  options?: {
    books?: string[] | null;
    scope?: import("../bible/verseSearchEngine").SearchScope;
  },
): Promise<BibleSearchResponse> {
  if (!(await isOfflineBibleReady())) {
    return { ok: false, error: "Index biblique en cours…" };
  }
  const books = options?.books?.length
    ? options.books.map((id) => String(id).toUpperCase()).filter(Boolean)
    : null;
  const local = await offlineSearch(q, limit, undefined, options?.scope ? null : books, options?.scope);
  if (!local.ok) return { ok: false, error: local.error ?? "Index biblique en cours…" };
  return {
    ok: true,
    bible: S21_BIBLE_META,
    q: local.q,
    total: local.total,
    results: local.results,
    bookCounts: local.bookCounts,
    facets: local.facets,
    matchMode: local.matchMode,
    matchedTerms: local.matchedTerms,
  };
}

/** Identifiant local S21. */
export const LSG_BIBLE_ID = 0;

/** Chapitre précédent / suivant avec passage de livre (fin Matthieu → Marc 1). */
export function adjacentChapter(
  books: YouVersionBook[],
  bookId: string,
  chapterId: string,
  delta: -1 | 1,
): { bookId: string; chapterId: string } | null {
  if (!books.length) return null;
  const bookIndex = books.findIndex((b) => b.id.toUpperCase() === bookId.toUpperCase());
  if (bookIndex < 0) return null;
  const book = books[bookIndex]!;
  const chapters =
    book.chapters?.length > 0
      ? book.chapters.map((c) => c.id)
      : Array.from({ length: 50 }, (_, i) => String(i + 1));
  const chapterIndex = chapters.findIndex((id) => id === chapterId || id === String(Number(chapterId)));
  const idx = chapterIndex >= 0 ? chapterIndex : Math.max(0, Number(chapterId) - 1);
  const nextIdx = idx + delta;
  if (nextIdx >= 0 && nextIdx < chapters.length) {
    return { bookId: book.id, chapterId: chapters[nextIdx]! };
  }
  const nextBook = books[bookIndex + delta];
  if (!nextBook) return null;
  const nextChapters =
    nextBook.chapters?.length > 0
      ? nextBook.chapters.map((c) => c.id)
      : ["1"];
  return {
    bookId: nextBook.id,
    chapterId: delta > 0 ? nextChapters[0]! : nextChapters[nextChapters.length - 1]!,
  };
}

export function chapterUsfm(bookId: string, chapterId: string): string {
  return `${bookId}.${chapterId}`;
}

export function parseUsfmParts(reference: string): {
  bookId: string;
  chapterId: string;
  verse?: number;
} {
  const usfm = toUsfm(reference);
  const [book = "JHN", chapter = "1", versePart] = usfm.split(".");
  const verse = versePart ? Number(String(versePart).split("-")[0]) : undefined;
  return {
    bookId: book,
    chapterId: chapter,
    verse: Number.isFinite(verse) ? verse : undefined,
  };
}
