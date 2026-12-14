/**
 * 📁 src/features/ai-study/data/readerProfile.ts  (cliente)
 *
 * Perfil do leitor para personalizar a IA: resumo compacto da atividade na
 * app (leituras recentes, marcas, notas, planos, pesquisas), lido dos stores
 * locais no momento de cada pedido. Só é enviado pelo serviço cloud, que é
 * só-admin; o servidor volta a cortar tudo (PROFILE_LIMITS).
 */
import { listBibleReadingHistory } from "../../../activityLog";
import { resolveBookDisplay } from "../../../bible/bibleCatalogRepository";
import { exportVerseNoteStore } from "../../../bible/verseNotes";
import { readRecentWordSearches } from "../../../hooks/useRecentWordSearches";
import { VERSE_COLORS } from "../../../verseColors";
import { listAllVerseMarks } from "../../../verseMarks";
import { loadPublishedPlansCache } from "../../reading-plans/data/readingPlansLocalCache";
import { exportDayNoteStore } from "../../reading-plans/domain/planDayNote";
import {
  exportPlanProgressStore,
  isPlanComplete,
  progressCounts,
} from "../../reading-plans/domain/planProgress";
import type { BibleTextVersionId } from "../../../bible/bibleVersions";

export type ReaderProfile = {
  recentReadings: string[];
  highlights: { ref: string; color?: string }[];
  notes: { ref?: string; text: string }[];
  plans: { name: string; progress?: string }[];
  searches: string[];
};

const MAX = { readings: 12, highlights: 15, notes: 8, plans: 5 } as const;
/** Nomes das cores do marcador (FR) — o modelo percebe « jaune », não #e8b923. */
const COLOR_NAMES: Record<string, string> = {
  blue: "bleu",
  yellow: "jaune",
  green: "vert",
  orange: "orange",
  pink: "rose",
  purple: "violet",
};

const verseRef = (bookId: string, chapter: string | number, verse?: number | null) =>
  `${resolveBookDisplay(bookId)} ${chapter}${verse ? `.${verse}` : ""}`;

function colorName(hex: string): string | undefined {
  const id = VERSE_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.id;
  return id ? COLOR_NAMES[id] : undefined;
}

function recentReadings(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const event of listBibleReadingHistory()) {
    const meta = (event.meta ?? {}) as { bookId?: string; chapterId?: string };
    if (!meta.bookId || !meta.chapterId) continue;
    const label = verseRef(meta.bookId, meta.chapterId);
    if (seen.has(label)) continue;
    seen.add(label);
    out.push(label);
    if (out.length >= MAX.readings) break;
  }
  return out;
}

function highlights(): ReaderProfile["highlights"] {
  return listAllVerseMarks()
    .slice(0, MAX.highlights)
    .map((mark) => {
      const color = colorName(mark.color);
      return { ref: verseRef(mark.bookId, mark.chapterId, mark.verse), ...(color ? { color } : {}) };
    });
}

function notes(planTitles: Map<string, string>): ReaderProfile["notes"] {
  const verseNotes = Object.values(exportVerseNoteStore()).map((note) => ({
    at: note.updatedAt,
    ref: verseRef(note.usfm, note.chapter, note.verse),
    text: note.text,
  }));
  const dayNotes = Object.entries(exportDayNoteStore()).map(([key, note]) => {
    const [planId, jour] = key.split(":");
    const plan = planTitles.get(planId ?? "") ?? "Plan";
    return { at: note.updatedAt, ref: `${plan}, jour ${jour}`, text: note.text };
  });
  return [...verseNotes, ...dayNotes]
    .filter((note) => note.text.trim())
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .slice(0, MAX.notes)
    .map(({ ref, text }) => ({ ref, text }));
}

function plans(): { list: ReaderProfile["plans"]; titles: Map<string, string> } {
  const catalog = loadPublishedPlansCache()?.plans ?? [];
  const titles = new Map(catalog.map((plan) => [plan.id, plan.title]));
  const list = Object.entries(exportPlanProgressStore())
    .flatMap(([planId, progress]) => {
      const plan = catalog.find((p) => p.id === planId);
      if (!plan || !progress) return [];
      const { done, total } = progressCounts(plan, progress);
      const status = isPlanComplete(plan, progress) ? "terminé" : `${done}/${total} jours`;
      return [{ at: progress.startedAt, name: plan.title, progress: status }];
    })
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .slice(0, MAX.plans)
    .map(({ name, progress }) => ({ name, progress }));
  return { list, titles };
}

/** Lê os stores locais (síncrono); falhas de leitura → secção vazia. */
export function buildReaderProfile(versionId: string): ReaderProfile {
  const safe = <T,>(read: () => T, fallback: T): T => {
    try {
      return read();
    } catch {
      return fallback;
    }
  };
  const planInfo = safe(plans, { list: [], titles: new Map<string, string>() });
  return {
    recentReadings: safe(recentReadings, []),
    highlights: safe(highlights, []),
    notes: safe(() => notes(planInfo.titles), []),
    plans: planInfo.list,
    searches: safe(() => readRecentWordSearches(versionId as BibleTextVersionId), []),
  };
}
