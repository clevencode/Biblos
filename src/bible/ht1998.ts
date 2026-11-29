import type { BibleSearchHit, YouVersionBible } from "../youversion/client";
import { createLocalBible, fetchLocalBibleJson, type LocalBibleRoot } from "./localBible";

export const HT1998_BIBLE_META: YouVersionBible = {
  id: 1,
  abbreviation: "HAT98",
  title: "1998 Haïtienne",
  languageCode: "ht",
};

export const HT1998_JSON_URL = "/bibles/ht1998.json";

export type Ht1998Root = LocalBibleRoot;

const ht1998 = createLocalBible({
  load: () => fetchLocalBibleJson<Ht1998Root>(HT1998_JSON_URL, "Traduction haïtienne indisponible"),
  messages: {
    unavailable: "Traduction haïtienne indisponible",
    empty: "Catalogue haïtien vide",
    bookNotFound: "Livre introuvable dans la version haïtienne",
  },
});

/**
 * Invalida caches HT98 no índice (RAM).
 * Não importa verseSearchClient aqui — workers partilham este módulo via
 * verseIndexCache; um import do client cria ciclo Worker A ↔ Worker B no Vite.
 * O caller na main thread deve também chamar invalidateSearchIndexInWorker("ht98").
 */
export function invalidateHt1998CatalogCache() {
  ht1998.invalidate();
  void import("./verseIndexCache").then(({ invalidateVerseIndex }) => {
    invalidateVerseIndex("ht98");
  });
}

function normalizeSearchText(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export const loadHt1998Root = ht1998.loadRoot;
export const ht1998Books = ht1998.books;
export const ht1998Passage = ht1998.passage;

export async function ht1998Search(
  q: string,
  limit = 40,
  bookFilter?: string[] | null,
  scope?: import("./verseSearchEngine").SearchScope,
): Promise<
  | {
      ok: true;
      q: string;
      total: number;
      results: BibleSearchHit[];
      bookCounts: Record<string, number>;
      facets?: import("./verseSearchEngine").SearchFacets;
      matchMode?: import("./verseSearchEngine").MatchMode;
      matchedTerms?: string[];
    }
  | { ok: false; error: string }
> {
  const query = String(q || "").trim();
  if (normalizeSearchText(query).length < 2) {
    return { ok: false, error: "Tape omwen 2 karaktè" };
  }

  const { runLocalVerseSearch } = await import("./localVerseSearch");
  const found = await runLocalVerseSearch({
    version: "ht98",
    q: query,
    limit,
    bookFilter: scope ? null : bookFilter,
    scope,
  });
  if (!found.ok) return found;
  return {
    ok: true,
    q: found.q,
    total: found.total,
    results: found.results,
    bookCounts: found.bookCounts,
    facets: found.facets,
    matchMode: found.matchMode,
    matchedTerms: found.matchedTerms,
  };
}
