/**
 * 📁 src/features/ai-study/data/readerProfile.ts  (cliente)
 *
 * Perfil do leitor para personalizar a IA: toda a atividade na app, resumida
 * — data de hoje, preferências, hábitos de leitura de longo prazo (memória
 * diária: regularidade, séries, períodos do dia, livros, meses, anos),
 * totais, leituras recentes datadas, marcas, notas, planos, pesquisas,
 * conversas anteriores e o que a IA retém do leitor (aiMemory). Lido dos
 * stores locais no momento de cada pedido; só é enviado pelo serviço cloud
 * (só-admin) e com a personalização ligada. O servidor volta a cortar tudo
 * (PROFILE_LIMITS).
 */
import { exportActivityStore, listBibleReadingHistory } from "../../../activityLog";
import {
  bookCatalogInfo,
  resolveBookDisplay,
} from "../../../bible/bibleCatalogRepository";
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
import { listUserPlans } from "../../reading-plans/data/userPlanStore";
import type { ReadingPlan } from "../../reading-plans/domain/types";
import { exportDayNoteStore } from "../../reading-plans/domain/planDayNote";
import {
  exportPlanProgressStore,
  isPlanComplete,
  progressCounts,
} from "../../reading-plans/domain/planProgress";
import { foldReadingHabits, localDay, readingDay, readReadingHabits } from "../../../readingHabits";
import { summarizeHabits, type ReadingHabits } from "../domain/habitSummary";
import { listMemoryNotes } from "./aiMemory";
import { listConversations } from "./conversationStore";

export type ReaderStats = {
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
  /** Hábitos de leitura de longo prazo (ausente sem leituras). */
  habits?: ReadingHabits;
  /** O que a IA retém do leitor: `[id] texto` (o id serve para esquecer). */
  memories: { id: string; text: string }[];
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
  memories: 40,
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

/** Dia LOCAL de um instante ISO (não UTC: às 20h no Haiti já é amanhã em UTC). */
const day = (iso: string) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso; // já é um dia (ex. início de plano)
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso.slice(0, 10) : localDay(date);
};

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

/** Leituras para a IA: só capítulos lidos (aberturas não qualificadas ficam de fora). */
function readingEvents(): ReadingEvent[] {
  return listBibleReadingHistory().flatMap((event) => {
    const meta = (event.meta ?? {}) as { bookId?: string; chapterId?: string; read?: boolean };
    return meta.bookId && meta.chapterId && meta.read !== false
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
  /* Planos do leitor (criados pela IA) e do catálogo. */
  const mine = listUserPlans();
  const catalog = [...mine, ...(loadPublishedPlansCache()?.plans ?? [])];
  const titles = new Map(catalog.map((plan) => [plan.id, plan.title]));
  const progressStore = exportPlanProgressStore();
  let active = 0;
  let done = 0;
  const label = (plan: ReadingPlan) =>
    plan.owner === "ai" ? `${plan.title} (créé avec l’IA)` : plan.title;
  const list = Object.entries(progressStore)
    .flatMap(([planId, progress]) => {
      const plan = catalog.find((p) => p.id === planId);
      if (!plan || !progress) return [];
      const complete = isPlanComplete(plan, progress);
      if (complete) done += 1;
      else active += 1;
      const counts = progressCounts(plan, progress);
      const unit = plan.unit === "passage" ? "passages" : "jours";
      const status = complete
        ? "terminé"
        : `${counts.done}/${counts.total} ${unit}, commencé le ${day(progress.startedAt)}`;
      return [{ at: progress.startedAt, name: label(plan), progress: status }];
    })
    /* Criados pela IA e ainda não começados: a IA sabe que já existem. */
    .concat(
      mine
        .filter((plan) => !progressStore[plan.id])
        .map((plan) => ({
          at: plan.createdAt ?? "",
          name: label(plan),
          progress: `pas commencé, ${plan.totalDays} passages`,
        })),
    )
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
  /* Memória diária em dia com o journal (também para quem já tinha leituras
     de antes desta memória existir). */
  const habits = safe(() => {
    foldReadingHabits(exportActivityStore().events, now);
    return summarizeHabits(readReadingHabits(), readingDay(now), bookCatalogInfo);
  }, null);
  const memories = safe(
    () =>
      listMemoryNotes()
        .slice(0, MAX.memories)
        .map(({ id, text }) => ({ id, text })),
    [],
  );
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
    today: readingDay(now),
    preferences: {
      version: version.title,
      language:
        uiLocaleFromVersion(version.id as BibleTextVersionId) === "ht"
          ? "créole haïtien"
          : "français",
    },
    stats: {
      highlightsTotal: marks.total,
      highlightsByBook: marks.byBook,
      notesTotal: notes.total,
      plansActive: plans.active,
      plansDone: plans.done,
      aiConversationsTotal: ai.total,
    },
    ...(habits ? { habits } : {}),
    memories,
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
    | "opened"
    | "highlights"
    | "notes"
    | "plans"
    | "searches"
    | "conversations"
    | "memories";
  count: number;
};

export function summarizeReaderProfile(
  profile: ReaderProfile,
): ProfileSummaryItem[] {
  const { stats } = profile;
  return [
    /* Lidos = só verificados; aberturas antigas à parte (nunca « lidas »). */
    { key: "readings", count: profile.habits?.verified?.chapters ?? 0 },
    { key: "opened", count: profile.habits?.unverified ?? 0 },
    { key: "highlights", count: stats.highlightsTotal },
    { key: "notes", count: stats.notesTotal },
    { key: "plans", count: stats.plansActive + stats.plansDone },
    { key: "searches", count: profile.searches.length },
    { key: "conversations", count: stats.aiConversationsTotal },
    { key: "memories", count: profile.memories.length },
  ];
}
