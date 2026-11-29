import type { BibleSearchResponse, YouVersionBible } from "../youversion/client";
import { fetchPassage, LSG_BIBLE_ID, searchVerses } from "../youversion/client";
import { bibleVersionDef, type BibleTextVersionId } from "./bibleVersions";
import { HT1998_BIBLE_META, ht1998Books, ht1998Passage, ht1998Search } from "./ht1998";
import { APOC_BIBLE_META, apocryphaBooks, apocryphaPassage } from "./apocrypha";

/** Bíblias locais em JSON: meta, catálogo e passagem. */
const LOCAL = {
  ht98: { meta: HT1998_BIBLE_META, books: ht1998Books, passage: ht1998Passage },
  apoc: { meta: APOC_BIBLE_META, books: apocryphaBooks, passage: apocryphaPassage },
} as const;

export type LocalVersionId = keyof typeof LOCAL;

export function isLocalVersion(version: BibleTextVersionId): version is LocalVersionId {
  return version in LOCAL;
}

/** Meta da Bíblia de uma versão local (HT98, Apocryphes). */
export function localBibleMeta(version: LocalVersionId): YouVersionBible {
  return LOCAL[version].meta;
}

/** Catálogo de livros de uma versão local. */
export function localBooksForVersion(version: LocalVersionId) {
  return LOCAL[version].books();
}

export type VersionedPassageResult = Awaited<ReturnType<typeof fetchPassage>>;

export async function fetchPassageForVersion(
  version: BibleTextVersionId,
  usfm: string,
): Promise<VersionedPassageResult> {
  if (version === "s21") {
    return fetchPassage(usfm);
  }
  const { meta, passage } = LOCAL[version];
  const local = await passage(usfm);
  if (local.ok) {
    return {
      ok: true,
      hasKey: true,
      bibleId: meta.id,
      bible: meta,
      usingFallback: false,
      passage: local.passage,
    };
  }
  return {
    ok: false,
    hasKey: true,
    bibleId: meta.id,
    bible: meta,
    error: local.error,
  };
}

export async function searchVersesForVersion(
  version: BibleTextVersionId,
  q: string,
  limit = 40,
  options?: {
    books?: string[] | null;
    scope?: import("./verseSearchEngine").SearchScope;
  },
): Promise<BibleSearchResponse> {
  if (!bibleVersionDef(version).searchable) {
    return { ok: false, hasKey: true, bible: LOCAL.apoc.meta, error: "Recherche indisponible pour cette version" };
  }
  if (version !== "ht98") {
    return searchVerses(q, limit, options);
  }
  const local = await ht1998Search(
    q,
    limit,
    options?.scope ? null : (options?.books ?? null),
    options?.scope,
  );
  if (local.ok) {
    return {
      ok: true,
      hasKey: true,
      bible: HT1998_BIBLE_META satisfies YouVersionBible,
      q: local.q,
      total: local.total,
      results: local.results,
      bookCounts: local.bookCounts,
      facets: local.facets,
      matchMode: local.matchMode,
      matchedTerms: local.matchedTerms,
    };
  }
  return {
    ok: false,
    hasKey: true,
    bible: HT1998_BIBLE_META,
    error: local.error,
  };
}

export function versionedBibleId(version: BibleTextVersionId): number {
  return version === "s21" ? LSG_BIBLE_ID : LOCAL[version].meta.id;
}
