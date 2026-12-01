/**
 * Bíblia local num único JSON (`{ books: [{ usfm, title, chapters }] }`),
 * servida pelos assets da app: catálogo de livros e passagens.
 * Usado pela HT98 (`/bibles/ht1998.json`) e pelos Apocryphes.
 */
import type {
  YouVersionBook,
  YouVersionPassage,
  YouVersionVerse,
} from "../youversion/client";
import { toUsfm } from "../youversion/usfm";
import { parseUsfmRef } from "./parseUsfmRef";

export type LocalBibleVerse = { number: number; text: string };
export type LocalBibleChapter = { chapter: number; verses: LocalBibleVerse[] };
export type LocalBibleBook = {
  usfm: string;
  title: string;
  shortTitle?: string;
  chapters: LocalBibleChapter[];
};
export type LocalBibleRoot = {
  abbreviation?: string;
  title?: string;
  languageCode?: string;
  books: LocalBibleBook[];
};

export type LocalPassageResult =
  | { ok: true; passage: YouVersionPassage }
  | { ok: false; error: string };

export type LocalBible = {
  loadRoot(): Promise<LocalBibleRoot>;
  books(): Promise<YouVersionBook[]>;
  passage(reference: string): Promise<LocalPassageResult>;
  /** Esquece o JSON em memória (ex.: depois de atualizar os assets). */
  invalidate(): void;
};

export type LocalBibleMessages = {
  unavailable: string;
  empty: string;
  bookNotFound: string;
};

function cleanVerseText(text: string): string {
  return String(text || "")
    .replace(/\s+/g, " ")
    .trim();
}

function chapterVerses(
  book: LocalBibleBook,
  chapter: number,
  verseStart: number | null,
  verseEnd: number | null,
): YouVersionVerse[] | null {
  const found = (book.chapters ?? []).find((item) => Number(item.chapter) === chapter);
  if (!found) return null;
  let verses = (found.verses ?? [])
    .map((verse) => ({
      number: Number(verse.number),
      text: cleanVerseText(verse.text),
    }))
    .filter((verse) => Number.isFinite(verse.number) && verse.text);
  if (verseStart != null) {
    const end = verseEnd ?? verseStart;
    verses = verses.filter((verse) => verse.number >= verseStart && verse.number <= end);
  }
  return verses;
}

export function createLocalBible(options: {
  /** Função (não string) para os assets poderem ser resolvidos tarde. */
  load: () => Promise<LocalBibleRoot>;
  messages: LocalBibleMessages;
}): LocalBible {
  let cachedRoot: LocalBibleRoot | null = null;
  let inflight: Promise<LocalBibleRoot> | null = null;
  let cachedBooks: YouVersionBook[] | null = null;

  async function loadRoot(): Promise<LocalBibleRoot> {
    if (cachedRoot) return cachedRoot;
    if (!inflight) {
      inflight = (async () => {
        const json = await options.load();
        if (!json?.books?.length) throw new Error(options.messages.empty);
        cachedRoot = json;
        return json;
      })().finally(() => {
        inflight = null;
      });
    }
    return inflight;
  }

  async function books(): Promise<YouVersionBook[]> {
    if (cachedBooks) return cachedBooks;
    const root = await loadRoot();
    cachedBooks = root.books.map((book) => {
      const id = String(book.usfm || "").trim().toUpperCase();
      const title = String(book.title || id);
      const chapters = book.chapters ?? [];
      return {
        id,
        title,
        fullTitle: title,
        abbreviation: book.shortTitle ?? id,
        chapters: chapters.map((ch) => {
          const chap = String(ch.chapter);
          return { id: chap, passageId: `${id}.${chap}`, title: null };
        }),
      };
    });
    return cachedBooks;
  }

  async function passage(reference: string): Promise<LocalPassageResult> {
    try {
      const usfm = toUsfm(reference);
      const ref = parseUsfmRef(usfm);
      const root = await loadRoot();
      const book = root.books.find((b) => String(b.usfm).toUpperCase() === ref.book);
      if (!book) return { ok: false, error: options.messages.bookNotFound };
      const verses = chapterVerses(book, ref.chapter, ref.verseStart, ref.verseEnd);
      if (!verses?.length) return { ok: false, error: "Passage introuvable" };
      const title = book.title || ref.book;
      const label =
        ref.verseStart != null
          ? `${title} ${ref.chapter}.${ref.verseStart}${
              ref.verseEnd && ref.verseEnd !== ref.verseStart ? `-${ref.verseEnd}` : ""
            }`
          : `${title} ${ref.chapter}`;
      return {
        ok: true,
        passage: {
          id: `${ref.book}.${ref.chapter}`,
          content: verses.map((verse) => verse.text).join(" "),
          reference: label,
          verses,
        },
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Erreur de chargement",
      };
    }
  }

  return {
    loadRoot,
    books,
    passage,
    invalidate() {
      cachedRoot = null;
      cachedBooks = null;
    },
  };
}

/** Carrega um JSON dos assets (APK embutido / Workbox na web). */
/** Sem resposta (cabeçalhos) dentro deste prazo → falha (rede « presa »). */
const LOCAL_BIBLE_RESPONSE_TIMEOUT_MS = 12_000;

/** Falha por falta de rede (sem cópia no aparelho) — distinta de « indisponível ». */
export class LocalBibleOfflineError extends Error {
  constructor(message = "offline") {
    super(message);
    this.name = "LocalBibleOfflineError";
  }
}

export function isLocalBibleOfflineError(err: unknown): boolean {
  return err instanceof Error && err.name === "LocalBibleOfflineError";
}

/**
 * JSON de uma Bíblia local. O service worker serve-o da cache quando existe;
 * sem cópia e sem rede (ou rede sem resposta em 12 s, ex. Wi-Fi sem
 * internet) falha depressa com LocalBibleOfflineError em vez de ficar preso.
 * O prazo é só até à resposta: a descarga em si (vários MB) não é cortada.
 */
export async function fetchLocalBibleJson<T>(url: string, unavailable: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOCAL_BIBLE_RESPONSE_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, { signal: controller.signal });
  } catch (err) {
    const offline =
      controller.signal.aborted ||
      (typeof navigator !== "undefined" && navigator.onLine === false) ||
      err instanceof TypeError;
    throw offline ? new LocalBibleOfflineError() : err;
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error(unavailable);
  return (await res.json()) as T;
}
