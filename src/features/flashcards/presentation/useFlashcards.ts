/**
 * Hooks reutilizáveis do baralho: lista, cartão de uma seleção (criar /
 * retirar) e versículos de um capítulo com cartão. Usados pelo leitor e pelo
 * ecrã « Cartes »; qualquer outro ecrã pode juntar o botão de cartão com eles.
 */
import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  createFlashcard,
  deleteFlashcard,
  listFlashcards,
  subscribeFlashcards,
} from "../data/flashcardStore";
import {
  flashcardId,
  normalizeVerses,
  type Flashcard,
  type VerseSelection,
} from "../domain/flashcard";

export function useFlashcardList(): Flashcard[] {
  return useSyncExternalStore(subscribeFlashcards, listFlashcards, listFlashcards);
}

/** Cartão da seleção atual e o gesto de criar / retirar. */
export function useVerseFlashcard(selection: VerseSelection | null) {
  const list = useFlashcardList();
  const id = useMemo(() => {
    if (!selection) return null;
    const verses = normalizeVerses(selection.verses);
    return verses.length ? flashcardId({ ...selection, verses }) : null;
  }, [selection]);
  const card = id ? (list.find((c) => c.id === id) ?? null) : null;

  const create = useCallback(
    () => (selection ? createFlashcard(selection) : null),
    [selection],
  );
  const remove = useCallback(() => {
    if (id) deleteFlashcard(id);
  }, [id]);

  return { id, card, create, remove };
}

/** Versículos do capítulo que já estão num cartão (marcador no leitor). */
export function useChapterFlashcardVerses(
  versionId: string,
  bookId: string,
  chapterId: string,
): ReadonlySet<number> {
  const list = useFlashcardList();
  return useMemo(() => {
    const found = new Set<number>();
    const book = bookId.toUpperCase();
    for (const card of list) {
      if (
        card.versionId === versionId &&
        card.bookId === book &&
        card.chapterId === chapterId
      ) {
        card.verses.forEach((n) => found.add(n));
      }
    }
    return found;
  }, [list, versionId, bookId, chapterId]);
}
