/**
 * Bible S21 hors ligne — assets embutidos (/bible/s21/…).
 * APK: leitura direta dos assets (sempre offline).
 * Web: os mesmos ficheiros, guardados na Cache Storage `biblos-s21-json` (a
 * mesma que o service worker serve em CacheFirst). « Guardada offline » =
 * os 66 livros estão nessa cache — contados, nunca presumidos.
 */

import { Capacitor } from "@capacitor/core";
import { buildS21BookList, bundledBookAssetUrl, fetchBundledBookJson } from "./bibleS21Canon";
import { requestPersistentStorage } from "./offlineStorageGuard";
import type {
  BibleSearchHit,
  YouVersionPassage,
  YouVersionVerse,
} from "./youversion/client";
import { toUsfm } from "./youversion/usfm";

export const OFFLINE_BOOK_TOTAL = 66;
/** Cache do service worker para os livros S21 (vite.config.ts → runtimeCaching). */
export const S21_CACHE_NAME = "biblos-s21-json";

export type S21BookJson = {
  version?: string;
  book?: string;
  usfm?: string;
  title?: string;
  chapters: {
    chapter: number;
    verses: { number: number; text: string }[];
  }[];
};

export type OfflineDownloadProgress = {
  done: number;
  total: number;
  usfm: string;
};

export type ChapterLayoutRow = {
  key: string;
  bookId: string;
  chapterId: string;
  verseCount: number;
  contentCharLength: number;
  indexedAt: number;
};

export function chapterLayoutKey(bookId: string, chapterId: string): string {
  return `${String(bookId || "").toUpperCase()}.${String(chapterId || "1")}`;
}

export function cleanVerseText(text: string): string {
  return String(text || "")
    .replace(/''/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

let s21ReadableProbe: Promise<boolean> | null = null;

/** O texto S21 pode ser lido agora (APK: sempre; web: o Génesis responde). */
export async function isS21Readable(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) return true;
  if (!s21ReadableProbe) {
    s21ReadableProbe = fetchBundledBookJson("GEN")
      .then(Boolean)
      .catch(() => false);
  }
  return s21ReadableProbe;
}

const hasCaches = () => typeof caches !== "undefined";

/** Livros S21 (OSIS) presentes nas respostas guardadas de uma cache. */
export function s21BooksInRequests(requests: readonly { url: string }[]): Set<string> {
  const books = new Set<string>();
  for (const request of requests) {
    const match = /\/bible\/s21\/books\/([^/?#]+)\.json/i.exec(request.url);
    if (match?.[1]) books.add(match[1].toUpperCase());
  }
  return books;
}

/** Quantos livros S21 estão guardados no aparelho (APK: todos). */
export async function cachedS21BookCount(): Promise<number> {
  if (Capacitor.isNativePlatform()) return OFFLINE_BOOK_TOTAL;
  if (!hasCaches()) return 0;
  try {
    if (!(await caches.has(S21_CACHE_NAME))) return 0;
    const keys = await (await caches.open(S21_CACHE_NAME)).keys();
    return s21BooksInRequests(keys).size;
  } catch {
    return 0;
  }
}

/** Bíblia S21 inteira guardada offline (os 66 livros na cache, ou APK). */
export async function isS21SavedOffline(): Promise<boolean> {
  return (await cachedS21BookCount()) >= OFFLINE_BOOK_TOTAL;
}

function chapterLayoutsFromBook(book: S21BookJson): ChapterLayoutRow[] {
  const bookId = String(book.book || book.usfm || "")
    .trim()
    .toUpperCase();
  if (!bookId) return [];
  const at = Date.now();
  return (book.chapters ?? []).map((ch) => {
    const chapterId = String(ch.chapter);
    const verses = (ch.verses ?? []).filter((v) => v.text);
    const contentCharLength = verses.reduce((acc, v) => acc + String(v.text).length, 0);
    return {
      key: chapterLayoutKey(bookId, chapterId),
      bookId,
      chapterId,
      verseCount: Math.max(verses.length, 1),
      contentCharLength: Math.max(contentCharLength, verses.length * 40),
      indexedAt: at,
    };
  });
}

/*
 * Livros S21 já lidos (promessa partilhada, LRU pequeno). Abrir um capítulo
 * pede o livro 2× (layout + texto) e o prefetch pede os vizinhos — sem isto,
 * cada pedido voltava a descarregar e a fazer JSON.parse do livro inteiro.
 * Só sucessos ficam guardados; os JSON são só lidos (nunca mutados).
 */
const S21_BOOK_CACHE_MAX = 4;
const s21BookCache = new Map<string, Promise<S21BookJson | null>>();

/** Livro: assets embarcados (APK e web). Sem escrita IndexedDB. */
export function resolveS21Book(usfm: string): Promise<S21BookJson | null> {
  const key = String(usfm || "")
    .trim()
    .toUpperCase()
    .split(".")[0];
  if (!key) return Promise.resolve(null);

  const hit = s21BookCache.get(key);
  if (hit) {
    /* LRU: o mais recente vai para o fim. */
    s21BookCache.delete(key);
    s21BookCache.set(key, hit);
    return hit;
  }
  const pending = fetchBundledBookJson(key)
    .catch(() => null)
    .then((book) => {
      if (!book && s21BookCache.get(key) === pending) s21BookCache.delete(key);
      return book;
    });
  s21BookCache.set(key, pending);
  while (s21BookCache.size > S21_BOOK_CACHE_MAX) {
    const oldest = s21BookCache.keys().next().value;
    if (oldest === undefined) break;
    s21BookCache.delete(oldest);
  }
  return pending;
}

/**
 * Invalida índice S21 em RAM.
 * Não importa verseSearchClient — verseIndexCache é partilhado pelos workers;
 * puxar o client cria ciclo Worker↔Worker no Vite. Caller na main deve chamar
 * invalidateSearchIndexInWorker("s21").
 */
export async function clearOfflineBible(): Promise<void> {
  warmSuppressed = true;
  s21BookCache.clear();
  s21ReadableProbe = null;
  if (!Capacitor.isNativePlatform() && hasCaches()) {
    await caches.delete(S21_CACHE_NAME).catch(() => false);
  }
  const { invalidateVerseIndex } = await import("./bible/verseIndexCache");
  invalidateVerseIndex("s21");
}

export async function getChapterLayout(
  bookId: string,
  chapterId: string,
): Promise<ChapterLayoutRow | null> {
  const bookJson = await resolveS21Book(bookId);
  if (!bookJson) return null;
  const chapter = String(chapterId || "1");
  const layouts = chapterLayoutsFromBook(bookJson);
  return layouts.find((row) => row.chapterId === chapter) ?? null;
}

/** Métricas do capítulo a partir do JSON do livro (assets). */
export async function resolveChapterVerseCount(
  bookId: string,
  chapterId: string,
): Promise<{ verseCount: number; contentCharLength: number } | null> {
  const bookJson = await resolveS21Book(bookId);
  if (!bookJson) return null;
  const chapter = Number(chapterId);
  const found = (bookJson.chapters ?? []).find((item) => Number(item.chapter) === chapter);
  if (!found) return null;
  const verses = (found.verses ?? []).filter((v) => v.text);
  if (!verses.length) return null;
  const contentCharLength = verses.reduce((acc, v) => acc + String(v.text).length, 0);
  return {
    verseCount: verses.length,
    contentCharLength: Math.max(contentCharLength, verses.length * 40),
  };
}

function parseUsfmRef(usfm: string) {
  const normalized = String(usfm || "")
    .trim()
    .toUpperCase()
    .replace(/:/g, ".");
  const [book = "JHN", chapterRaw = "1", versePart] = normalized.split(".");
  const chapter = Number(chapterRaw);
  let verseStart: number | null = null;
  let verseEnd: number | null = null;
  if (versePart) {
    const [a, b] = String(versePart).split("-");
    verseStart = Number(a);
    verseEnd = b ? Number(b) : verseStart;
  }
  return {
    book,
    chapter: Number.isFinite(chapter) && chapter > 0 ? chapter : 1,
    verseStart: Number.isFinite(verseStart!) ? verseStart : null,
    verseEnd: Number.isFinite(verseEnd!) ? verseEnd : null,
  };
}

function chapterVerses(
  bookJson: S21BookJson,
  chapter: number,
  verseStart: number | null,
  verseEnd: number | null,
): YouVersionVerse[] | null {
  const found = (bookJson.chapters ?? []).find((item) => Number(item.chapter) === chapter);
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

export async function offlinePassage(
  reference: string,
): Promise<{ ok: true; passage: YouVersionPassage } | { ok: false; error: string }> {
  const usfm = toUsfm(reference);
  const ref = parseUsfmRef(usfm);
  const bookJson = await resolveS21Book(ref.book);
  if (!bookJson) {
    return { ok: false, error: "Livre hors ligne introuvable" };
  }
  const verses = chapterVerses(bookJson, ref.chapter, ref.verseStart, ref.verseEnd);
  if (!verses?.length) {
    return { ok: false, error: "Passage introuvable (hors ligne)" };
  }
  const title = bookJson.title || ref.book;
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
}

export async function offlineSearch(
  q: string,
  limit = 40,
  bookOrder?: Map<string, number>,
  bookFilter?: Iterable<string> | null,
  scope?: import("./bible/verseSearchEngine").SearchScope,
): Promise<
  | {
      ok: true;
      q: string;
      total: number;
      results: BibleSearchHit[];
      bookCounts: Record<string, number>;
      facets?: import("./bible/verseSearchEngine").SearchFacets;
      matchMode?: import("./bible/verseSearchEngine").MatchMode;
      matchedTerms?: string[];
    }
  | { ok: false; error: string }
> {
  if (!(await isS21Readable())) {
    return { ok: false, error: "Bible hors ligne incomplete" };
  }

  const books = buildS21BookList();
  const order =
    bookOrder ?? new Map(books.map((b, i) => [b.id.toUpperCase(), i]));

  const { runLocalVerseSearch } = await import("./bible/localVerseSearch");
  return runLocalVerseSearch({
    version: "s21",
    q,
    limit,
    bookFilter: scope ? null : bookFilter,
    bookOrder: order,
    scope,
  });
}

const DOWNLOAD_CONCURRENCY = 4;

let warming: Promise<boolean> | null = null;
/** Limpeza pedida nesta sessão (Stockage / perfil): não voltar a guardar sozinho. */
let warmSuppressed = false;

/**
 * Guarda a S21 inteira em segundo plano (padrão da HT98): só com rede, sem
 * « poupança de dados » nem 2G, e nunca depois de uma limpeza nesta sessão.
 * Devolve se ficou guardada.
 */
export function warmS21Offline(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) return Promise.resolve(true);
  if (warming) return warming;
  if (warmSuppressed) return Promise.resolve(false);
  warming = (async () => {
    if (await isS21SavedOffline()) return true;
    const conn = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (navigator.onLine === false || conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? "")) {
      return false;
    }
    try {
      await downloadOfflineBible();
    } catch {
      return false;
    }
    if (warmSuppressed) {
      await caches.delete(S21_CACHE_NAME).catch(() => false);
      return false;
    }
    return isS21SavedOffline();
  })().finally(() => {
    warming = null;
  });
  return warming;
}

/**
 * Guarda os 66 livros S21 na cache (web) — só os que faltam; progresso real.
 * Cada livro é validado (tem capítulos e versículos) antes de ser guardado.
 * APK: nada a fazer (assets no pacote). Erros: rede, quota, dados inválidos.
 */
export async function downloadOfflineBible(
  onProgress?: (p: OfflineDownloadProgress) => void,
  signal?: AbortSignal,
): Promise<void> {
  const total = OFFLINE_BOOK_TOTAL;
  const aborted = () => {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  };
  aborted();
  if (Capacitor.isNativePlatform()) {
    onProgress?.({ done: total, total, usfm: "REV" });
    return;
  }
  if (!hasCaches()) throw new Error("Stockage hors ligne indisponible dans ce navigateur");
  const cache = await caches.open(S21_CACHE_NAME);
  const saved = s21BooksInRequests(await cache.keys());
  const missing = buildS21BookList().filter((book) => {
    const url = bundledBookAssetUrl(book.id);
    return url && !saved.has(url.replace(/^.*\/([^/]+)\.json$/, "$1").toUpperCase());
  });
  let done = total - missing.length;
  onProgress?.({ done, total, usfm: missing[0]?.id ?? "REV" });
  void requestPersistentStorage();

  let next = 0;
  const worker = async () => {
    while (next < missing.length) {
      aborted();
      const book = missing[next++]!;
      const url = bundledBookAssetUrl(book.id)!;
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`Échec du téléchargement (${book.id})`);
      const json = (await response.clone().json().catch(() => null)) as S21BookJson | null;
      const hasVerse = json?.chapters?.some((ch) => ch.verses?.some((v) => String(v?.text ?? "").trim()));
      if (!hasVerse) throw new Error(`Données invalides (${book.id})`);
      await cache.put(url, response);
      done++;
      onProgress?.({ done, total, usfm: book.id });
    }
  };
  await Promise.all(Array.from({ length: DOWNLOAD_CONCURRENCY }, worker));
}
