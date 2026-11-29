import type { YouVersionBible } from "../youversion/client";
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

export const loadHt1998Root = ht1998.loadRoot;
export const ht1998Books = ht1998.books;
export const ht1998Passage = ht1998.passage;
