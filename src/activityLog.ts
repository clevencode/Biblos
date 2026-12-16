/** Journal d’activité local (lecture, marques, thème) — sync via user-sync. */

import { foldReadingHabits } from "./readingHabits";
import {
  isWellFormedActivityType,
  type ActivityMetaByType,
  type KnownActivityType,
} from "./activity/events";
import { scheduleIdleTask } from "./bible/power-governor/scheduler/idle.scheduler";
import { loadOrCreateProfile } from "./userProfile";
import {
  persistLocalString,
  removePersistedString,
} from "./services/storage/StorageAdapter";

export const ACTIVITY_KEY = "biblos-activity-v1";
export const MAX_EVENTS = 300;
const ACTIVITY_EVENT = "biblos-activity";

export const ACTIVITY_TRACKING_ENABLED = true;
export const ACTIVITY_UI_ENABLED = true;

export type ActivityEvent = {
  id: string;
  userId: string;
  /** Tipo do catálogo (`activity/events`) ou futuro (guardado, ignorado). */
  type: string;
  at: string;
  meta?: Record<string, string | number | boolean | null>;
};

export type ActivityStore = {
  events: ActivityEvent[];
};

function newEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeStore(raw: unknown): ActivityStore {
  if (!raw || typeof raw !== "object") return { events: [] };
  const events = (raw as ActivityStore).events;
  if (!Array.isArray(events)) return { events: [] };
  const cleaned: ActivityEvent[] = [];
  for (const item of events) {
    if (!item || typeof item !== "object") continue;
    const id = String((item as ActivityEvent).id || "").trim();
    const userId = String((item as ActivityEvent).userId || "").trim();
    const type = (item as ActivityEvent).type;
    const at = String((item as ActivityEvent).at || "").trim();
    if (!id || !userId || !at) continue;
    if (!isWellFormedActivityType(type)) continue;
    cleaned.push({
      id,
      userId,
      type,
      at,
      ...((item as ActivityEvent).meta
        ? { meta: (item as ActivityEvent).meta }
        : {}),
    });
  }
  return { events: cleaned };
}

/* ——— Fila de escrita (track): sem I/O síncrono por gesto ——— */

/** Eventos ainda não gravados, mais recentes primeiro. */
let pending: ActivityEvent[] = [];
let flushScheduled = false;
/** Gesto repetido (duplo toque) dentro desta janela = um só evento. */
const DEDUPE_MS = 2_000;
let lastTracked: { signature: string; at: number } | null = null;

/**
 * Grava os eventos em fila (uma escrita + uma dobra dos hábitos por lote).
 * Corre em idle, ao esconder a página e antes de qualquer leitura do journal.
 */
export function flushActivity(): void {
  flushScheduled = false;
  if (!pending.length) return;
  const batch = pending;
  pending = [];
  const store = readStoredEvents();
  writeStore({ events: [...batch, ...store.events] });
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  /* O Android mata a WebView sem aviso: gravar sempre ao sair do ecrã. */
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushActivity();
  });
  window.addEventListener("pagehide", flushActivity);
}

function readStoredEvents(): ActivityStore {
  try {
    const raw = localStorage.getItem(ACTIVITY_KEY);
    if (!raw) return { events: [] };
    return normalizeStore(JSON.parse(raw) as unknown);
  } catch {
    return { events: [] };
  }
}

/** Journal gravado + fila (a fila é gravada primeiro: leitura sempre completa). */
function readStore(): ActivityStore {
  flushActivity();
  return readStoredEvents();
}

function writeStore(store: ActivityStore): void {
  /* Antes do corte: as leituras que saem do journal ficam no resumo diário. */
  try {
    foldReadingHabits(store.events);
  } catch {
    /* a memória dos hábitos é um extra: nunca trava o journal */
  }
  try {
    const capped: ActivityStore = {
      events: store.events.slice(0, MAX_EVENTS),
    };
    persistLocalString(ACTIVITY_KEY, JSON.stringify(capped));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(ACTIVITY_EVENT));
    }
  } catch {
    /* quota / private mode */
  }
}

export function resolveActivityUserId(userId?: string): string {
  const profile = loadOrCreateProfile();
  const uid = String(userId || profile.id || "").trim();
  return uid || profile.id;
}

/** Ids de utilizador a incluir no Historique (uid actual + legado pré-login). */
export function activityUserIdAliases(userId?: string): Set<string> {
  const profile = loadOrCreateProfile();
  const primary = resolveActivityUserId(userId);
  const aliases = new Set<string>([primary]);
  const legacy = profile.legacyLocalId?.trim();
  if (legacy) aliases.add(legacy);
  if (profile.id?.trim()) aliases.add(profile.id.trim());
  return aliases;
}

/**
 * Porta única de entrada dos eventos: tipo e propriedades do catálogo
 * (`activity/events`), id/data/utilizador preenchidos aqui, gesto repetido
 * em ≤ 2 s descartado, gravação em lote (idle / página escondida / leitura).
 */
export function track<T extends KnownActivityType>(
  type: T,
  meta: ActivityMetaByType[T],
  userId?: string,
): ActivityEvent | null {
  if (!ACTIVITY_TRACKING_ENABLED) return null;
  const uid = resolveActivityUserId(userId);
  const now = Date.now();
  const signature = `${uid}|${type}|${JSON.stringify(meta)}`;
  if (lastTracked && lastTracked.signature === signature && now - lastTracked.at < DEDUPE_MS) {
    return null;
  }
  lastTracked = { signature, at: now };
  const event: ActivityEvent = {
    id: newEventId(),
    userId: uid,
    type,
    at: new Date(now).toISOString(),
    meta: meta as ActivityEvent["meta"],
  };
  pending = [event, ...pending];
  if (!flushScheduled) {
    flushScheduled = true;
    scheduleIdleTask(flushActivity, { timeoutMs: 1_000 });
  }
  return event;
}

/**
 * Leituras do utilizador, mais recentes primeiro. Sem `limit`: todas as que o
 * registo guarda (até MAX_EVENTS eventos de atividade).
 */
export function listBibleReadingHistory(
  userId?: string,
  limit?: number,
): ActivityEvent[] {
  if (!ACTIVITY_TRACKING_ENABLED) return [];
  const aliases = activityUserIdAliases(userId);
  return readStore()
    .events.filter(
      (event) => aliases.has(event.userId) && event.type === "bible.read",
    )
    .sort((a, b) => {
      const ta = Date.parse(a.at) || 0;
      const tb = Date.parse(b.at) || 0;
      return tb - ta;
    })
    .slice(0, limit == null ? undefined : Math.max(1, limit));
}

export function removeActivityById(id: string, userId?: string): boolean {
  if (!ACTIVITY_TRACKING_ENABLED) return false;
  const target = String(id || "").trim();
  if (!target) return false;
  const aliases = activityUserIdAliases(userId);
  const store = readStore();
  const next = store.events.filter(
    (event) => !(event.id === target && aliases.has(event.userId)),
  );
  if (next.length === store.events.length) return false;
  writeStore({ events: next });
  return true;
}

export function clearBibleReadingHistory(userId?: string): number {
  if (!ACTIVITY_TRACKING_ENABLED) return 0;
  const aliases = activityUserIdAliases(userId);
  const store = readStore();
  const next = store.events.filter(
    (event) =>
      !(aliases.has(event.userId) && event.type === "bible.read"),
  );
  const removed = store.events.length - next.length;
  if (removed > 0) writeStore({ events: next });
  return removed;
}

export function recordBibleRead(input: {
  bookId: string;
  chapterId: string;
  verse?: number | null;
  label?: string;
  userId?: string;
  /** Isolamento de escopo — obrigatório para novas leituras. */
  versionId?: string;
  language?: string;
  versionBadge?: string;
  localizedBookName?: string;
}): ActivityEvent | null {
  if (!ACTIVITY_TRACKING_ENABLED) return null;
  const bookId = String(input.bookId || "").trim().toUpperCase();
  const chapterId = String(input.chapterId || "").trim();
  if (!bookId || !chapterId) return null;
  const versionId = String(input.versionId || "s21").trim() || "s21";
  const usfm = `${bookId}.${chapterId}`;
  const uid = input.userId ?? loadOrCreateProfile().id;
  const recent = listBibleReadingHistory(uid, 1)[0];
  const recentVersion = String(recent?.meta?.versionId || "s21");
  if (
    recent?.meta?.usfm === usfm &&
    recentVersion === versionId &&
    Date.now() - new Date(recent.at).getTime() < 90_000
  ) {
    return null;
  }
  const verse =
    input.verse != null && Number.isFinite(input.verse) ? Number(input.verse) : null;
  const localizedBookName = String(input.localizedBookName || "").trim();
  const label =
    String(input.label || "").trim() ||
    (verse
      ? `${localizedBookName || bookId} ${chapterId}.${verse}`
      : `${localizedBookName || bookId} ${chapterId}`);
  return track(
    "bible.read",
    {
      usfm,
      bookId,
      chapterId,
      verse,
      label,
      versionId,
      language: String(input.language || "").trim() || null,
      versionBadge: String(input.versionBadge || "").trim() || null,
      localizedBookName: localizedBookName || null,
      /* Aberto ≠ lido: só `recordReadingEngagement` o promove a lido. */
      read: false,
      activeSec: 0,
    },
    uid,
  );
}

/** Janela em que um envolvimento ainda pertence à abertura registada. */
const ENGAGEMENT_WINDOW_MS = 6 * 60 * 60 * 1000;

/**
 * Envolvimento real com o capítulo aberto (ver `bible/readingEngagement`):
 * atualiza a abertura mais recente desse capítulo/versão — tempo ativo
 * (nunca diminui) e, uma vez qualificada, `read: true` (nunca volta atrás).
 * @returns true se o evento mudou.
 */
export function recordReadingEngagement(input: {
  usfm: string;
  versionId: string;
  activeSec: number;
  read: boolean;
  via: "read" | "listen";
  userId?: string;
}): boolean {
  if (!ACTIVITY_TRACKING_ENABLED) return false;
  const usfm = String(input.usfm || "").trim().toUpperCase();
  const versionId = String(input.versionId || "s21").trim() || "s21";
  if (!usfm) return false;
  const aliases = activityUserIdAliases(input.userId);
  const store = readStore();
  const now = Date.now();
  const index = store.events.findIndex(
    (event) =>
      event.type === "bible.read" &&
      aliases.has(event.userId) &&
      String(event.meta?.usfm ?? "").toUpperCase() === usfm &&
      String(event.meta?.versionId || "s21") === versionId &&
      now - new Date(event.at).getTime() < ENGAGEMENT_WINDOW_MS,
  );
  if (index < 0) return false;
  const event = store.events[index]!;
  const meta = event.meta ?? {};
  const activeSec = Math.max(Number(meta.activeSec) || 0, Math.round(Math.max(0, input.activeSec)));
  const read = meta.read === true || input.read;
  const via = read && meta.read !== true ? input.via : (meta.via as string | undefined) ?? input.via;
  if (activeSec === meta.activeSec && read === meta.read && via === meta.via) return false;
  store.events[index] = { ...event, meta: { ...meta, activeSec, read, via } };
  writeStore(store);
  return true;
}

export function formatActivityWhen(iso: string, localeTag = "fr-FR"): string {
  try {
    return new Intl.DateTimeFormat(localeTag, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16);
  }
}

export function exportActivityStore(): ActivityStore {
  return readStore();
}

/** Substitui o journal (fusão feita pelo user-sync); mais recente primeiro. */
export function replaceActivityStore(incoming: ActivityStore): void {
  const { events } = normalizeStore(incoming);
  events.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  writeStore({ events });
}

export function clearActivityStore(): void {
  /* Logout: a fila em memória pertence à conta que sai. */
  pending = [];
  lastTracked = null;
  removePersistedString(ACTIVITY_KEY);
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(ACTIVITY_EVENT));
    }
  } catch {
    /* ignore */
  }
}

export function subscribeActivity(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handler = () => onChange();
  window.addEventListener(ACTIVITY_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(ACTIVITY_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

/**
 * Reescreve userId legado → uid Firebase (antes do flush sync).
 * @returns true se algum evento mudou.
 */
export function reassignActivityUserIds(
  fromUserIds: Iterable<string>,
  toUserId: string,
): boolean {
  const target = String(toUserId || "").trim();
  if (!target) return false;
  const from = new Set(
    [...fromUserIds].map((id) => String(id || "").trim()).filter(Boolean),
  );
  from.delete(target);
  if (!from.size) return false;
  const store = readStore();
  let changed = false;
  const events = store.events.map((event) => {
    if (!from.has(event.userId)) return event;
    changed = true;
    return { ...event, userId: target };
  });
  if (!changed) return false;
  writeStore({ events });
  return true;
}
