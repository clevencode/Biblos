/**
 * 📁 src/features/ai-study/data/readerProfile.ts  (cliente)
 *
 * Perfil do leitor para personalizar a IA: toda a atividade na app, resumida
 * — data de hoje, preferências, estatísticas (leituras por livro e por mês,
 * totais), leituras recentes datadas, marcas, notas, planos, pesquisas e
 * conversas anteriores com a IA. Lido dos stores locais no momento de cada
 * pedido; só é enviado pelo serviço cloud (só-admin) e com a personalização
 * ligada. O servidor volta a cortar tudo (PROFILE_LIMITS).
 */
import { listBibleReadingHistory, MAX_EVENTS } from "../../../activityLog";
import { resolveBookDisplay } from "../../../bible/bibleCatalogRepository";
import {
  BIBLE_TEXT_VERSIONS,
  type BibleTextVersionId,
} from "../../../bible/bibleVersions";
import { exportVerseNoteStore } from "../../../bible/verseNotes";
import { readRecentWordSearches } from "../../../hooks/useRecentWordSearches";
import { uiLocaleFromVersion } from "../../../i18n/uiLocale";
import { VERSE_COLORS } from "../../../verseColors";
import { listAllVerseMarks } from "../../../verseMarks";
import { loadPublishedPlansCache } from "../../reading-plans/data/readingPlansLocalCache";
import { exportDayNoteStore } from "../../reading-plans/domain/planDayNote";
import {
  exportPlanProgressStore,
  isPlanComplete,
  progressCounts,
} from "../../reading-plans/domain/planProgress";
import { listConversations } from "./conversationStore";

export type ReaderStats = {
  /** Capítulos lidos registados (histórico local: até MAX_EVENTS). */
  readingsTotal: number;
  /** Data (AAAA-MM-DD) da leitura mais antiga registada. */
  readingsSince?: string;
  /** O histórico atingiu o teto: leituras mais antigas não contam. */
  readingsCapped: boolean;
  booksRead: { book: string; chapters: number }[];
  readingsByMonth: { month: string; chapters: number }[];
  highlightsTotal: number;
  highlightsByBook: { book: string; count: number }[];
  notesTotal: number;
  plansActive: number;
  plansDone: number;
  aiConversationsTotal: number;
};

export type ReaderProfile = {
  /** Data de hoje (AAAA-MM-DD): « cette année », « ce mois-ci »… */
  today: string;
  preferences: { version: string; language: string };
  stats: ReaderStats;
  recentReadings: string[];
  highlights: { ref: string; color?: string }[];
  notes: { ref?: string; text: string }[];
  plans: { name: string; progress?: string }[];
  searches: string[];
  /** Títulos das conversas anteriores com a IA (mais recentes primeiro). */
  aiTopics: string[];
};

const MAX = {
  readings: 20,
  highlights: 25,
  notes: 15,
  plans: 8,
  searches: 10,
  aiTopics: 10,
  books: 12,
  months: 12,
} as const;

/** Nomes das cores do marcador (FR) — o modelo percebe « jaune », não #e8b923. */
const COLOR_NAMES: Record<string, string> = {
  blue: "bleu",
  yellow: "jaune",
  green: "vert",
  orange: "orange",
  pink: "rose",
  purple: "violet",
};

const verseRef = (
  bookId: string,
  chapter: string | number,
  verse?: number | null,
) => `${resolveBookDisplay(bookId)} ${chapter}${verse ? `.${verse}` : ""}`;

const day = (iso: string) => iso.slice(0, 10);

function colorName(hex: string): string | undefined {
  const id = VERSE_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase(),
  )?.id;
  return id ? COLOR_NAMES[id] : undefined;
}

/** Contagens → lista ordenada (maior primeiro), com teto. */
function topCounts(counts: Map<string, number>, max: number) {
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, max);
}

type ReadingEvent = { bookId: string; chapterId: string; at: string };

function readingEvents(): ReadingEvent[] {
  return listBibleReadingHistory().flatMap((event) => {
    const meta = (event.meta ?? {}) as { bookId?: string; chapterId?: string };
    return meta.bookId && meta.chapterId
      ? [{ bookId: meta.bookId, chapterId: meta.chapterId, at: event.at }]
      : [];
  });
}

/** Capítulos distintos mais recentes, com a data da última leitura. */
function recentReadings(events: readonly ReadingEvent[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const event of events) {
    const label = verseRef(event.bookId, event.chapterId);
    if (seen.has(label)) continue;
    seen.add(label);
    out.push(`${label} (${day(event.at)})`);
    if (out.length >= MAX.readings) break;
  }
  return out;
}

function readingStats(events: readonly ReadingEvent[]) {
  const byBook = new Map<string, number>();
  const byMonth = new Map<string, number>();
  for (const event of events) {
    const book = resolveBookDisplay(event.bookId);
    byBook.set(book, (byBook.get(book) ?? 0) + 1);
    const month = event.at.slice(0, 7);
    byMonth.set(month, (byMonth.get(month) ?? 0) + 1);
  }
  const oldest = events[events.length - 1];
  return {
    readingsTotal: events.length,
    ...(oldest ? { readingsSince: day(oldest.at) } : {}),
    readingsCapped: events.length >= MAX_EVENTS,
    booksRead: topCounts(byBook, MAX.books).map(([book, chapters]) => ({
      book,
      chapters,
    })),
    readingsByMonth: [...byMonth.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, MAX.months)
      .map(([month, chapters]) => ({ month, chapters })),
  };
}

function highlightInfo() {
  const marks = listAllVerseMarks();
  const byBook = new Map<string, number>();
  for (const mark of marks) {
    const book = resolveBookDisplay(mark.bookId);
    byBook.set(book, (byBook.get(book) ?? 0) + 1);
  }
  return {
    total: marks.length,
    byBook: topCounts(byBook, MAX.books).map(([book, count]) => ({
      book,
      count,
    })),
    list: marks.slice(0, MAX.highlights).map((mark) => {
      const color = colorName(mark.color);
      return {
        ref: verseRef(mark.bookId, mark.chapterId, mark.verse),
        ...(color ? { color } : {}),
      };
    }),
  };
}

function noteInfo(planTitles: Map<string, string>) {
  const verseNotes = Object.values(exportVerseNoteStore()).map((note) => ({
    at: note.updatedAt,
    ref: verseRef(note.usfm, note.chapter, note.verse),
    text: note.text,
  }));
  const dayNotes = Object.entries(exportDayNoteStore()).map(([key, note]) => {
    const [planId, jour] = key.split(":");
    const plan = planTitles.get(planId ?? "") ?? "Plan";
    return {
      at: note.updatedAt,
      ref: `${plan}, jour ${jour}`,
      text: note.text,
    };
  });
  const all = [...verseNotes, ...dayNotes]
    .filter((note) => note.text.trim())
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return {
    total: all.length,
    list: all.slice(0, MAX.notes).map(({ ref, text }) => ({ ref, text })),
  };
}

function planInfo() {
  const catalog = loadPublishedPlansCache()?.plans ?? [];
  const titles = new Map(catalog.map((plan) => [plan.id, plan.title]));
  let active = 0;
  let done = 0;
  const list = Object.entries(exportPlanProgressStore())
    .flatMap(([planId, progress]) => {
      const plan = catalog.find((p) => p.id === planId);
      if (!plan || !progress) return [];
      const complete = isPlanComplete(plan, progress);
      if (complete) done += 1;
      else active += 1;
      const counts = progressCounts(plan, progress);
      const status = complete
        ? "terminé"
        : `${counts.done}/${counts.total} jours, commencé le ${day(progress.startedAt)}`;
      return [{ at: progress.startedAt, name: plan.title, progress: status }];
    })
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .slice(0, MAX.plans)
    .map(({ name, progress }) => ({ name, progress }));
  return { list, titles, active, done };
}

/** Pesquisas de palavras nas duas versões, sem repetir. */
function searches(): string[] {
  const all = BIBLE_TEXT_VERSIONS.flatMap((version) =>
    readRecentWordSearches(version.id as BibleTextVersionId),
  );
  return [...new Set(all)].slice(0, MAX.searches);
}

function aiInfo() {
  const list = listConversations();
  return {
    total: list.length,
    topics: list.slice(0, MAX.aiTopics).map((c) => c.reference),
  };
}

/** Lê os stores locais (síncrono); falhas de leitura → secção vazia. */
export function buildReaderProfile(
  versionId: string,
  now = new Date(),
): ReaderProfile {
  const safe = <T>(read: () => T, fallback: T): T => {
    try {
      return read();
    } catch {
      return fallback;
    }
  };
  const events = safe(readingEvents, []);
  const plans = safe(planInfo, {
    list: [],
    titles: new Map<string, string>(),
    active: 0,
    done: 0,
  });
  const marks = safe(highlightInfo, { total: 0, byBook: [], list: [] });
  const notes = safe(() => noteInfo(plans.titles), { total: 0, list: [] });
  const ai = safe(aiInfo, { total: 0, topics: [] });
  const version =
    BIBLE_TEXT_VERSIONS.find((v) => v.id === versionId) ??
    BIBLE_TEXT_VERSIONS[0]!;
  return {
    today: now.toISOString().slice(0, 10),
    preferences: {
      version: version.title,
      language:
        uiLocaleFromVersion(version.id as BibleTextVersionId) === "ht"
          ? "créole haïtien"
          : "français",
    },
    stats: {
      ...readingStats(events),
      highlightsTotal: marks.total,
      highlightsByBook: marks.byBook,
      notesTotal: notes.total,
      plansActive: plans.active,
      plansDone: plans.done,
      aiConversationsTotal: ai.total,
    },
    recentReadings: safe(() => recentReadings(events), []),
    highlights: marks.list,
    notes: notes.list,
    plans: plans.list,
    searches: safe(searches, []),
    aiTopics: ai.topics,
  };
}

/** O que a IA vê, em números (transparência na gaveta da IA). */
export type ProfileSummaryItem = {
  key:
    | "readings"
    | "highlights"
    | "notes"
    | "plans"
    | "searches"
    | "conversations";
  count: number;
};

export function summarizeReaderProfile(
  profile: ReaderProfile,
): ProfileSummaryItem[] {
  const { stats } = profile;
  return [
    { key: "readings", count: stats.readingsTotal },
    { key: "highlights", count: stats.highlightsTotal },
    { key: "notes", count: stats.notesTotal },
    { key: "plans", count: stats.plansActive + stats.plansDone },
    { key: "searches", count: profile.searches.length },
    { key: "conversations", count: stats.aiConversationsTotal },
  ];
}
