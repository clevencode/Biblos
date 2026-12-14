/**
 * Texto de versículos de uma versão (offline: S21 empacotada, HT98 e
 * Apocryphes locais), um pedido por capítulo, guardado em memória durante a
 * sessão. Partilhado pelos flashcards e pela pré-visualização de referências
 * das respostas da IA.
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

/** Referência USFM (« JHN.3.16-18 », « JHN.3 ») → partes; null se inválida. */
export function parseUsfm(
  usfm: string,
): { bookId: string; chapter: number; from?: number; to?: number } | null {
  const match = /^([1-4]?[A-Z]{2,3})\.(\d{1,3})(?:\.(\d{1,3})(?:-(\d{1,3}))?)?$/.exec(usfm);
  if (!match) return null;
  const [, bookId, chapter, from, to] = match;
  return {
    bookId: bookId!,
    chapter: Number(chapter),
    ...(from ? { from: Number(from) } : {}),
    ...(from ? { to: Number(to ?? from) } : {}),
  };
}

/** Versículos de uma referência USFM (capítulo inteiro sem versículo). */
export async function loadUsfmVerses(
  versionId: string,
  usfm: string,
): Promise<VerseLine[]> {
  const ref = parseUsfm(usfm);
  if (!ref) return [];
  const lines = await loadChapterVerses(versionId, ref.bookId, ref.chapter);
  if (ref.from == null) return lines;
  return lines.filter(
    (line) => line.number >= ref.from! && line.number <= (ref.to ?? ref.from!),
  );
}
