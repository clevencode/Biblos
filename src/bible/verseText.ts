/**
 * Texto de versículos de uma versão (offline: S21 empacotada, HT98 e
 * Apocryphes locais), um pedido por capítulo, guardado em memória durante a
 * sessão. Usado pelos flashcards.
 */
import { BIBLE_TEXT_VERSIONS, type BibleTextVersionId } from "./bibleVersions";
import { fetchPassageForVersion } from "./passageForVersion";

export type VerseLine = { number: number; text: string };

const chapters = new Map<string, Promise<VerseLine[]>>();

/** Id de versão conhecido (desconhecido → S21). */
export function textVersionOf(id: string): BibleTextVersionId {
  return (BIBLE_TEXT_VERSIONS.find((v) => v.id === id)?.id ??
    "s21") as BibleTextVersionId;
}

/** Versículos do capítulo, por ordem (vazio se indisponível). */
export function loadChapterVerses(
  versionId: string,
  bookId: string,
  chapter: number | string,
): Promise<VerseLine[]> {
  const version = textVersionOf(versionId);
  const key = `${version}:${bookId}.${chapter}`;
  let pending = chapters.get(key);
  if (!pending) {
    pending = fetchPassageForVersion(version, `${bookId}.${chapter}`)
      .then((result) =>
        (result.ok ? (result.passage?.verses ?? []) : []).flatMap((verse) => {
          const text = String(verse.text || "").replace(/\s+/g, " ").trim();
          return text ? [{ number: verse.number, text }] : [];
        }),
      )
      .catch(() => [] as VerseLine[]);
    void pending.then((lines) => {
      if (!lines.length) chapters.delete(key);
    });
    chapters.set(key, pending);
  }
  return pending;
}
