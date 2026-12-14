/**
 * 📁 src/features/flashcards/domain/flashcard.ts
 *
 * Cartão de memorização de um ou vários versículos (mesmo capítulo e versão).
 * Guarda só a referência e o estado da repetição espaçada — nunca o texto
 * bíblico, carregado da Bíblia offline na revisão (flashcardText).
 */

/** Estado FSRS serializável (datas em ISO; ver scheduler.ts). */
export type SrsState = {
  due: string;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  learning_steps: number;
  /** 0 novo · 1 a aprender · 2 em revisão · 3 a reaprender (ts-fsrs `State`). */
  state: 0 | 1 | 2 | 3;
  last_review?: string;
};

export type Flashcard = {
  id: string;
  versionId: string;
  bookId: string;
  chapterId: string;
  /** Versículos ordenados, sem repetição. */
  verses: number[];
  createdAt: string;
  /** Última alteração (criação ou revisão) — a sync usa-a para a fusão. */
  updatedAt: string;
  srs: SrsState;
};

export type VerseSelection = {
  versionId: string;
  bookId: string;
  chapterId: string;
  verses: readonly number[];
};

/** Versículos únicos e ordenados. */
export function normalizeVerses(verses: readonly number[]): number[] {
  return [...new Set(verses.filter((n) => Number.isInteger(n) && n > 0))].sort(
    (a, b) => a - b,
  );
}

/** « 16-18, 20 »: intervalos seguidos juntos. */
export function verseRanges(verses: readonly number[]): [number, number][] {
  const ranges: [number, number][] = [];
  for (const n of normalizeVerses(verses)) {
    const last = ranges[ranges.length - 1];
    if (last && n === last[1] + 1) last[1] = n;
    else ranges.push([n, n]);
  }
  return ranges;
}

export function verseListLabel(verses: readonly number[]): string {
  return verseRanges(verses)
    .map(([a, b]) => (a === b ? String(a) : `${a}-${b}`))
    .join(", ");
}

/** Id estável: versão + livro.capítulo + versículos (« s21:JHN.3.16-18,20 »). */
export function flashcardId(selection: VerseSelection): string {
  const list = verseRanges(selection.verses)
    .map(([a, b]) => (a === b ? String(a) : `${a}-${b}`))
    .join(",");
  return `${selection.versionId}:${selection.bookId.toUpperCase()}.${selection.chapterId}.${list}`;
}

/** Referência legível: « Jean 3.16-18, 20 ». */
export function flashcardLabel(
  card: Pick<Flashcard, "chapterId" | "verses">,
  bookTitle: string,
): string {
  return `${bookTitle} ${card.chapterId}.${verseListLabel(card.verses)}`;
}

/** USFM para abrir no leitor (1.º versículo ou intervalo). */
export function flashcardOpenUsfm(card: Pick<Flashcard, "bookId" | "chapterId" | "verses">): string {
  const [first] = verseRanges(card.verses);
  const base = `${card.bookId.toUpperCase()}.${card.chapterId}`;
  if (!first) return base;
  return first[0] === first[1] ? `${base}.${first[0]}` : `${base}.${first[0]}-${first[1]}`;
}
