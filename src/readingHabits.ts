/**
 * Memória dos hábitos de leitura — um registo por dia (hora local do aparelho):
 * leituras, capítulos distintos por livro, período do dia e minutos ativos.
 *
 * Autenticidade (ver `bible/readingEngagement`): conta só capítulos LIDOS
 * (tempo ativo + fim do capítulo), não abertos. Aberturas novas nascem com
 * `read: false` e só contam quando qualificadas. Eventos de antes da medição
 * (sem o campo `read`) continuam a contar como antes, e o dia fica sem `q`
 * — o resumo diz à IA desde quando as contagens são medidas. O journal de
 * atividade guarda só os últimos MAX_EVENTS eventos; este resumo diário fica
 * para sempre (é pequeno) e dá à IA o retrato de longo prazo do leitor.
 *
 * Alimentado pelo `activityLog` sempre que o journal muda (antes de cortar os
 * eventos antigos). Sincronizado entre aparelhos pelo `user-sync` (store
 * « readingHabits »: uma entrada por dia, última alteração ganha).
 */
import {
  persistLocalString,
  removePersistedString,
  STORAGE_PREF_KEYS,
} from "./services/storage/StorageAdapter";

export const READING_HABITS_KEY = STORAGE_PREF_KEYS.readingHabits;
const HABITS_EVENT = "biblos-reading-habits";

/** Períodos do dia: manhã 5–12 h, tarde 12–18 h, noite 18–23 h, madrugada. */
export const DAY_SLOTS = ["morning", "afternoon", "evening", "night"] as const;
export type DaySlot = (typeof DAY_SLOTS)[number];

export type DayHabit = {
  /** Leituras do dia (capítulos lidos, releituras incluídas; antes da medição: abertos). */
  n: number;
  /** Livro (USFM) → capítulos distintos lidos no dia. */
  b: Record<string, number[]>;
  /** Leituras por período do dia, na ordem de DAY_SLOTS. */
  s: [number, number, number, number];
  /** Última atualização (ISO) — a sync usa-a para a fusão. */
  at: string;
  /** Minutos de leitura ativa medidos no dia. */
  m?: number;
  /** 1 = dia medido (leitura qualificada); ausente = contagem antiga de aberturas. */
  q?: 1;
  /** Dia medido: quantas das `n` são aberturas antigas (não verificadas). */
  u?: number;
  /** Dia medido: capítulos de `b` vindos só de aberturas antigas. */
  o?: Record<string, number[]>;
};

/** Chave do dia: AAAA-MM-DD. */
export type HabitStore = Record<string, DayHabit>;

/** Leitura mínima de um evento `bible.read` do journal. */
export type ReadEvent = {
  type: string;
  at: string;
  meta?: Record<string, unknown> | null;
};

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n: number) => String(n).padStart(2, "0");

/** Dia de calendário local (AAAA-MM-DD) de uma data. */
export function localDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * O dia de leitura muda às 4h, não à meia-noite (padrão do Anki, « Next day
 * starts at »): ler à 1h da manhã ainda é « hoje » para quem não dormiu.
 */
export const DAY_ROLLOVER_HOUR = 4;

/** Dia de leitura (AAAA-MM-DD) de uma data, com a viragem às 4h locais. */
export function readingDay(date: Date): string {
  return localDay(new Date(date.getTime() - DAY_ROLLOVER_HOUR * 3_600_000));
}

/** Tolerância a relógios adiantados: eventos mais no futuro são ignorados. */
const FUTURE_SKEW_MS = 10 * 60_000;

export function slotOfHour(hour: number): number {
  if (hour >= 5 && hour < 12) return 0;
  if (hour >= 12 && hour < 18) return 1;
  if (hour >= 18 && hour < 23) return 2;
  return 3;
}

function isDayHabit(value: unknown): value is DayHabit {
  const v = value as Partial<DayHabit> | null;
  return Boolean(
    v &&
    typeof v.n === "number" &&
    v.n > 0 &&
    v.b &&
    typeof v.b === "object" &&
    Array.isArray(v.s) &&
    v.s.length === 4 &&
    typeof v.at === "string",
  );
}

function cleanStore(raw: unknown): HabitStore {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).filter(
      ([day, value]) => DAY_RE.test(day) && isDayHabit(value),
    ),
  ) as HabitStore;
}

function readStore(): HabitStore {
  try {
    if (typeof localStorage === "undefined") return {};
    return cleanStore(
      JSON.parse(localStorage.getItem(READING_HABITS_KEY) ?? "{}") as unknown,
    );
  } catch {
    return {};
  }
}

function emit() {
  try {
    if (typeof window !== "undefined")
      window.dispatchEvent(new CustomEvent(HABITS_EVENT));
  } catch {
    /* ignore */
  }
}

function writeStore(store: HabitStore) {
  if (Object.keys(store).length) {
    persistLocalString(READING_HABITS_KEY, JSON.stringify(store));
  } else {
    removePersistedString(READING_HABITS_KEY);
  }
  emit();
}

const sortedBooks = (books: Record<string, Set<number>>) =>
  Object.fromEntries(
    Object.entries(books).map(([book, set]) => [book, [...set].sort((x, y) => x - y)]),
  );

/** Registo de um dia, montado a partir dos eventos desse dia. */
function dayFromEvents(events: readonly ReadEvent[], at: string): DayHabit {
  const books: Record<string, Set<number>> = {};
  const verifiedBooks: Record<string, Set<number>> = {};
  const legacyBooks: Record<string, Set<number>> = {};
  const slots: DayHabit["s"] = [0, 0, 0, 0];
  let activeSec = 0;
  let measured = false;
  let legacy = 0;
  for (const event of events) {
    if (typeof event.meta?.read === "boolean") {
      measured = true;
      activeSec += Math.max(0, Number(event.meta.activeSec) || 0);
    }
  }
  const reads = events.filter(countsAsRead);
  for (const event of reads) {
    const verified = event.meta?.read === true;
    if (!verified) legacy += 1;
    const book = String(event.meta?.bookId ?? "").toUpperCase();
    const chapter = Number.parseInt(String(event.meta?.chapterId ?? ""), 10);
    if (book && Number.isFinite(chapter) && chapter > 0) {
      (books[book] ??= new Set()).add(chapter);
      ((verified ? verifiedBooks : legacyBooks)[book] ??= new Set()).add(chapter);
    }
    slots[slotOfHour(new Date(event.at).getHours())] += 1;
  }
  /* Capítulos só abertos (antigos) neste dia medido: fora da cobertura verificada. */
  const onlyLegacy: Record<string, Set<number>> = {};
  for (const [book, set] of Object.entries(legacyBooks)) {
    const rest = [...set].filter((c) => !verifiedBooks[book]?.has(c));
    if (rest.length) onlyLegacy[book] = new Set(rest);
  }
  return {
    n: reads.length,
    b: sortedBooks(books),
    s: slots,
    at,
    ...(measured
      ? {
          m: Math.round(activeSec / 60),
          q: 1 as const,
          ...(legacy ? { u: legacy } : {}),
          ...(Object.keys(onlyLegacy).length ? { o: sortedBooks(onlyLegacy) } : {}),
        }
      : {}),
  };
}

/** Lido: qualificado (`read: true`) ou anterior à medição (sem `read`). */
function countsAsRead(event: ReadEvent): boolean {
  return event.meta?.read !== false;
}

/** Um registo é « maior » (mais leituras, ou o mesmo com mais minutos). */
export function habitGrows(next: DayHabit, prev: DayHabit | undefined): boolean {
  return !prev || next.n > prev.n || (next.n === prev.n && (next.m ?? 0) > (prev.m ?? 0));
}

/** Sync: o mesmo dia escrito em dois aparelhos → fica o maior (nunca diminui). */
export function combineDayHabits(winner: unknown, loser: unknown): unknown {
  return isDayHabit(winner) && isDayHabit(loser) && habitGrows(loser, winner) ? loser : winner;
}

/**
 * Migração única (viragem do dia às 4h): os dias que o journal cobre por
 * inteiro são recalculados exatamente (uma leitura da 1h passa para o dia
 * anterior e o registo antigo desse dia sai). Depois disso vale a regra de
 * nunca diminuir.
 */
const REBUILD_KEY = "biblos-reading-habits-rebuild";
const REBUILD_VERSION = "day4h-v1";

function needsRebuild(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(REBUILD_KEY) !== REBUILD_VERSION;
  } catch {
    return false;
  }
}

/**
 * Junta ao resumo diário as leituras do journal. Um dia só é reescrito quando
 * o journal tem mais leituras desse dia do que o resumo: dias que já saíram
 * do journal (ou eventos apagados) não diminuem a memória.
 * @returns true se algum dia mudou.
 */
export function foldReadingHabits(
  events: readonly ReadEvent[],
  now = new Date(),
): boolean {
  const byDay = new Map<string, ReadEvent[]>();
  let oldest: string | null = null;
  for (const event of events) {
    if (event.type !== "bible.read") continue;
    const date = new Date(event.at);
    if (Number.isNaN(date.getTime())) continue;
    if (date.getTime() > now.getTime() + FUTURE_SKEW_MS) continue;
    const day = readingDay(date);
    if (!oldest || day < oldest) oldest = day;
    const list = byDay.get(day);
    if (list) list.push(event);
    else byDay.set(day, [event]);
  }
  const rebuild = needsRebuild();
  if (!byDay.size && !rebuild) return false;
  const store = readStore();
  let changed = false;
  if (rebuild && oldest) {
    /* Dias depois do mais antigo do journal estão completos nele. */
    for (const day of Object.keys(store)) {
      if (day > oldest && !byDay.has(day)) {
        delete store[day];
        changed = true;
      }
    }
  }
  for (const [day, list] of byDay) {
    const next = dayFromEvents(list, now.toISOString());
    const prev = store[day];
    const exact = rebuild && oldest !== null && day > oldest;
    if (exact) {
      if (next.n === 0) {
        if (prev) {
          delete store[day];
          changed = true;
        }
      } else if (JSON.stringify({ ...next, at: "" }) !== JSON.stringify({ ...prev, at: "" })) {
        store[day] = next;
        changed = true;
      }
      continue;
    }
    /* Nunca diminuir: dias que saíram do journal ou eventos apagados. */
    if (!habitGrows(next, prev) || next.n === 0) continue;
    store[day] = next;
    changed = true;
  }
  if (changed) writeStore(store);
  if (rebuild) {
    try {
      localStorage.setItem(REBUILD_KEY, REBUILD_VERSION);
    } catch {
      /* sem armazenamento: tenta de novo na próxima vez */
    }
  }
  return changed;
}

export function readReadingHabits(): HabitStore {
  return readStore();
}

/** Esquecer: apaga a memória dos hábitos (também nos outros aparelhos). */
export function clearReadingHabits(): void {
  writeStore({});
}

/* ——— Sync entre aparelhos (motor em features/user-sync) ——— */

export function exportReadingHabits(): HabitStore {
  return readStore();
}

/** Substitui pelo resultado da fusão (entradas inválidas são ignoradas). */
export function replaceReadingHabits(entries: Record<string, unknown>): void {
  writeStore(cleanStore(entries));
}

/** Logout: limpa só este aparelho. */
export function clearReadingHabitsLocal(): void {
  removePersistedString(READING_HABITS_KEY);
  emit();
}

export function subscribeReadingHabits(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key === READING_HABITS_KEY) onChange();
  };
  window.addEventListener(HABITS_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(HABITS_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
