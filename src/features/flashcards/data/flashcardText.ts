/**
 * Texto dos versículos de um cartão, lido da Bíblia da versão do cartão
 * (offline: S21 empacotada, HT98 e Apocryphes locais). Um pedido por
 * capítulo, guardado em memória durante a sessão.
 */
import {
  BIBLE_TEXT_VERSIONS,
  type BibleTextVersionId,
} from "../../../bible/bibleVersions";
import { fetchPassageForVersion } from "../../../bible/passageForVersion";
import type { Flashcard } from "../domain/flashcard";

const chapters = new Map<string, Promise<Map<number, string>>>();

function versionOf(id: string): BibleTextVersionId {
  return (
    BIBLE_TEXT_VERSIONS.find((v) => v.id === id)?.id ?? "s21"
  ) as BibleTextVersionId;
}

function loadChapter(card: Flashcard): Promise<Map<number, string>> {
  const key = `${card.versionId}:${card.bookId}.${card.chapterId}`;
  let pending = chapters.get(key);
  if (!pending) {
    pending = fetchPassageForVersion(
      versionOf(card.versionId),
      `${card.bookId}.${card.chapterId}`,
    ).then((result) => {
      const map = new Map<number, string>();
      if (result.ok) {
        for (const verse of result.passage?.verses ?? []) {
          const text = String(verse.text || "").replace(/\s+/g, " ").trim();
          if (text) map.set(verse.number, text);
        }
      }
      if (!map.size) chapters.delete(key);
      return map;
    });
    chapters.set(key, pending);
  }
  return pending;
}

/** Texto do cartão (versículos separados por espaço); vazio se indisponível. */
export async function loadFlashcardText(card: Flashcard): Promise<string> {
  try {
    const map = await loadChapter(card);
    return card.verses
      .map((n) => map.get(n))
      .filter(Boolean)
      .join(" ");
  } catch {
    return "";
  }
}
