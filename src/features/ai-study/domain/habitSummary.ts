/**
 * Retrato dos hábitos de leitura a partir da memória diária (readingHabits):
 * regularidade (dias, séries), ritmo, períodos do dia e dias da semana
 * preferidos, testamentos, livros (lidos, terminados, em curso), meses e
 * anos. Puro: o catálogo dos livros chega por parâmetro (testável).
 */
import type { HabitStore } from "../../../readingHabits";

export type BookInfo = {
  title: string;
  chapters: number;
  testament?: "at" | "nt";
};

export type Share = { label: string; share: number };

export type ReadingHabits = {
  /** Primeiro dia registado e último dia com leitura. */
  since: string;
  lastDay: string;
  daysActive: number;
  /** Leituras (capítulos lidos de verdade, releituras incluídas; antes de `measuredSince`: abertos). */
  chaptersRead: number;
  /** Capítulos diferentes lidos ao todo e % da Bíblia (1189 capítulos). */
  distinctChapters: number;
  biblePercent: number;
  perActiveDay: number;
  streakCurrent: number;
  streakLongest: number;
  last30: { days: number; chapters: number; minutes: number };
  /** Minutos de leitura ativa medidos (só dias medidos). */
  activeMinutes: number;
  /** 1.º dia com leitura medida (tempo ativo + fim do capítulo); null = nenhum. */
  measuredSince: string | null;
  timeOfDay: Share[];
  weekdays: Share[];
  testaments: Share[];
  books: { book: string; reads: number; covered: string }[];
  booksDone: string[];
  byMonth: { month: string; chapters: number }[];
  byYear: { year: string; chapters: number; days: number }[];
};

const MAX = { books: 12, done: 30, months: 12, years: 6 } as const;
const BIBLE_CHAPTERS = 1189;
const SLOT_LABELS = ["matin", "après-midi", "soir", "nuit"] as const;
const WEEKDAY_LABELS = [
  "dimanche",
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
] as const;
const DAY_MS = 86_400_000;

/** Dia AAAA-MM-DD → nº de dias (UTC, só para diferenças entre dias). */
const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);

function shares(counts: readonly number[], labels: readonly string[]): Share[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return [];
  return counts
    .map((count, i) => ({
      label: labels[i]!,
      share: Math.round((count / total) * 100),
    }))
    .filter((row) => row.share > 0)
    .sort((a, b) => b.share - a.share);
}

/** @param today dia local de hoje (AAAA-MM-DD) */
export function summarizeHabits(
  store: HabitStore,
  today: string,
  bookInfo: (id: string) => BookInfo | undefined,
): ReadingHabits | null {
  const days = Object.keys(store).sort();
  if (!days.length) return null;

  const todayN = dayNumber(today);
  let chaptersRead = 0;
  let last30Days = 0;
  let last30Chapters = 0;
  let last30Minutes = 0;
  let activeMinutes = 0;
  let measuredSince: string | null = null;
  const slots = [0, 0, 0, 0];
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  const testaments = [0, 0];
  const reads = new Map<string, number>();
  const covered = new Map<string, Set<number>>();
  const months = new Map<string, number>();
  const years = new Map<string, { chapters: number; days: number }>();

  for (const day of days) {
    const record = store[day]!;
    chaptersRead += record.n;
    const minutes = record.q ? Math.max(0, Number(record.m) || 0) : 0;
    if (record.q && !measuredSince) measuredSince = day;
    activeMinutes += minutes;
    if (todayN - dayNumber(day) < 30) {
      last30Days += 1;
      last30Chapters += record.n;
      last30Minutes += minutes;
    }
    record.s.forEach((count, i) => (slots[i]! += count));
    weekdays[new Date(`${day}T12:00:00Z`).getUTCDay()]! += record.n;
    months.set(day.slice(0, 7), (months.get(day.slice(0, 7)) ?? 0) + record.n);
    const year = years.get(day.slice(0, 4)) ?? { chapters: 0, days: 0 };
    year.chapters += record.n;
    year.days += 1;
    years.set(day.slice(0, 4), year);
    for (const [book, chapters] of Object.entries(record.b)) {
      reads.set(book, (reads.get(book) ?? 0) + chapters.length);
      const set = covered.get(book) ?? new Set<number>();
      chapters.forEach((c) => set.add(c));
      covered.set(book, set);
      const testament = bookInfo(book)?.testament;
      if (testament) testaments[testament === "at" ? 0 : 1]! += chapters.length;
    }
  }

  /* Séries: dias seguidos com leitura; a atual conta até hoje ou ontem. */
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  for (const day of days) {
    const n = dayNumber(day);
    run = prev !== null && n - prev === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = n;
  }
  const lastN = dayNumber(days[days.length - 1]!);
  const current = todayN - lastN <= 1 ? run : 0;

  let distinct = 0;
  const booksDone: string[] = [];
  for (const [book, set] of covered) {
    distinct += set.size;
    const info = bookInfo(book);
    if (info && info.chapters > 0 && set.size >= info.chapters) {
      booksDone.push(info.title);
    }
  }

  const books = [...reads.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX.books)
    .map(([book, count]) => {
      const info = bookInfo(book);
      const size = covered.get(book)?.size ?? 0;
      return {
        book: info?.title ?? book,
        reads: count,
        covered: info?.chapters ? `${size}/${info.chapters}` : String(size),
      };
    });

  return {
    since: days[0]!,
    lastDay: days[days.length - 1]!,
    daysActive: days.length,
    chaptersRead,
    distinctChapters: distinct,
    biblePercent: Math.min(100, Math.round((distinct / BIBLE_CHAPTERS) * 1000) / 10),
    perActiveDay: Math.round((chaptersRead / days.length) * 10) / 10,
    streakCurrent: current,
    streakLongest: longest,
    last30: { days: last30Days, chapters: last30Chapters, minutes: last30Minutes },
    activeMinutes,
    measuredSince,
    timeOfDay: shares(slots, SLOT_LABELS),
    weekdays: shares(weekdays, WEEKDAY_LABELS).slice(0, 3),
    testaments: shares(testaments, ["Ancien Testament", "Nouveau Testament"]),
    books,
    booksDone: booksDone.slice(0, MAX.done),
    byMonth: [...months.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, MAX.months)
      .map(([month, chapters]) => ({ month, chapters })),
    byYear: [...years.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, MAX.years)
      .map(([year, v]) => ({ year, chapters: v.chapters, days: v.days })),
  };
}
