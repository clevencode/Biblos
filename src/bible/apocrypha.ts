/**
 * Versão « Apocryphes » (teste): livros fora do cânon, em francês, servidos
 * pelos assets (`data/bible/apocrypha` → `public/bible/apocrypha`).
 * Por agora só o Livre d'Hénoch (trad. F. Martin, 1906).
 */
import type { YouVersionBible } from "../youversion/client";
import { createLocalBible, fetchLocalBibleJson, type LocalBibleBook } from "./localBible";

export const APOC_BIBLE_META: YouVersionBible = {
  id: 2,
  abbreviation: "APOC",
  title: "Apocryphes",
  languageCode: "fr",
};

/** Um JSON por livro (formato dos livros do Biblos). */
const APOC_BOOK_URLS = ["/bible/apocrypha/eno-martin1906.json"] as const;

const UNAVAILABLE = "Apocryphes indisponibles";

const apocrypha = createLocalBible({
  load: async () => ({
    abbreviation: APOC_BIBLE_META.abbreviation,
    title: APOC_BIBLE_META.title,
    languageCode: "fr",
    books: await Promise.all(
      APOC_BOOK_URLS.map((url) => fetchLocalBibleJson<LocalBibleBook>(url, UNAVAILABLE)),
    ),
  }),
  messages: {
    unavailable: UNAVAILABLE,
    empty: UNAVAILABLE,
    bookNotFound: "Livre introuvable dans les apocryphes",
  },
});

export const loadApocryphaRoot = apocrypha.loadRoot;
export const apocryphaBooks = apocrypha.books;
export const apocryphaPassage = apocrypha.passage;
