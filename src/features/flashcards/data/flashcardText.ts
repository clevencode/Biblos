/**
 * Texto dos versículos de um cartão, lido da Bíblia da versão do cartão
 * (leitor partilhado `bible/verseText`: offline, um pedido por capítulo).
 */
import { loadChapterVerses } from "../../../bible/verseText";
import type { Flashcard } from "../domain/flashcard";

/** Texto do cartão (versículos separados por espaço); vazio se indisponível. */
export async function loadFlashcardText(card: Flashcard): Promise<string> {
  try {
    const lines = await loadChapterVerses(
      card.versionId,
      card.bookId,
      card.chapterId,
    );
    const byNumber = new Map(lines.map((line) => [line.number, line.text]));
    return card.verses
      .map((n) => byNumber.get(n))
      .filter(Boolean)
      .join(" ");
  } catch {
    return "";
  }
}
