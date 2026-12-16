import { useCallback, useEffect, useState } from "react";
import { buildS21BookList, S21_BIBLE_META } from "../bibleS21Canon";
import { readBrowserOffline, resolveBookDisplay } from "../bible/bibleCatalogRepository";
import type { YouVersionBible, YouVersionBook } from "../youversion/client";

export type UseBibleCatalogResult = {
  /** Livros S21 (canon estático dos assets — nunca vazio, sem carregamento). */
  books: YouVersionBook[];
  /** Meta da Bíblia ativa (muda com a versão: S21, HT98, Apocryphes). */
  bible: YouVersionBible;
  setBible: (b: YouVersionBible | null) => void;
  isOffline: boolean;
  resolveBookTitle: (bookId: string) => string;
};

const S21_BOOKS = buildS21BookList();

export function useBibleCatalog(): UseBibleCatalogResult {
  const [bible, setBibleState] = useState<YouVersionBible>(() => ({ ...S21_BIBLE_META }));
  const [isOffline, setIsOffline] = useState(readBrowserOffline);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const setBible = useCallback((next: YouVersionBible | null) => {
    if (next) setBibleState(next);
  }, []);

  const resolveBookTitle = useCallback((bookId: string) => resolveBookDisplay(bookId, S21_BOOKS), []);

  return { books: S21_BOOKS, bible, setBible, isOffline, resolveBookTitle };
}
