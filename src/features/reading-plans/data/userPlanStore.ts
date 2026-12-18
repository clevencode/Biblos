/**
 * Planos de leitura do próprio leitor, criados pela IA a pedido (« crée-moi
 * un plan… »). Mesmo formato dos planos publicados (etapas + passagens
 * numeradas), com a unidade « Passage » e `owner: "ai"`. Guardados no
 * aparelho e sincronizados pelo `user-sync` (store « userPlans »: uma
 * entrada por plano, última alteração ganha, remoções incluídas). Só
 * referências bíblicas, nunca textos.
 */
import { useSyncExternalStore } from "react";
import {
  persistLocalString,
  removePersistedString,
  STORAGE_PREF_KEYS,
} from "../../../services/storage/StorageAdapter";
import { normalizeReadingPlanDocument } from "../domain/normalizeReadingPlan";
import { removePlanProgress } from "../domain/planProgress";
import type { ReadingPlan, ReadingPlanEtape } from "../domain/types";

const STORAGE_KEY = STORAGE_PREF_KEYS.userPlans;
const PLANS_EVENT = "biblos-user-plans";
/** Teto (documento sincronizado pequeno). */
export const MAX_USER_PLANS = 50;

export type UserPlanDraft = {
  title: string;
  description: string;
  etapes: ReadingPlanEtape[];
  totalDays: number;
};

type Store = Record<string, ReadingPlan>;

const ISO = (value: unknown): value is string =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));

/** Valor guardado / vindo da sync → plano válido (ou null). */
function cleanPlan(id: string, value: unknown): ReadingPlan | null {
  if (!id.startsWith("ai-") || !value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const plan = normalizeReadingPlanDocument(id, raw);
  if (!plan || !ISO(raw.createdAt)) return null;
  return { ...plan, isPublished: false, unit: "passage", owner: "ai", createdAt: raw.createdAt };
}

function clean(raw: unknown): Store {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Store = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const plan = cleanPlan(id, value);
    if (plan) out[id] = plan;
  }
  return out;
}

let cache: { raw: string | null; store: Store } | null = null;

function readStore(): Store {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (cache && cache.raw === raw) return cache.store;
    const store = clean(raw ? JSON.parse(raw) : {});
    cache = { raw, store };
    return store;
  } catch {
    return {};
  }
}

function emit() {
  try {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(PLANS_EVENT));
  } catch {
    /* ignore */
  }
}

function writeStore(store: Store) {
  const kept = Object.values(store)
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
    .slice(0, MAX_USER_PLANS);
  if (kept.length) {
    persistLocalString(STORAGE_KEY, JSON.stringify(Object.fromEntries(kept.map((p) => [p.id, p]))));
  } else {
    removePersistedString(STORAGE_KEY);
  }
  emit();
}

let listCache: { store: Store; list: ReadingPlan[] } | null = null;

/** Planos do leitor, mais recentes primeiro (referência estável). */
export function listUserPlans(): ReadingPlan[] {
  const store = readStore();
  if (listCache?.store === store) return listCache.list;
  const list = Object.values(store).sort((a, b) =>
    (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
  );
  listCache = { store, list };
  return list;
}

export function getUserPlan(id: string): ReadingPlan | null {
  return readStore()[id] ?? null;
}

/** Novo plano do leitor (id próprio, prefixo « ai- »). */
export function createUserPlan(draft: UserPlanDraft, now = new Date()): ReadingPlan {
  const id = `ai-${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const plan: ReadingPlan = {
    id,
    title: draft.title,
    description: draft.description,
    isPublished: false,
    totalDays: draft.totalDays,
    etapes: draft.etapes,
    unit: "passage",
    owner: "ai",
    createdAt: now.toISOString(),
  };
  writeStore({ ...readStore(), [id]: plan });
  return plan;
}

/** Apaga o plano e o seu progresso. */
export function deleteUserPlan(id: string): void {
  const store = readStore();
  if (!(id in store)) return;
  const next = { ...store };
  delete next[id];
  writeStore(next);
  removePlanProgress(id);
}

export function useUserPlans(): ReadingPlan[] {
  return useSyncExternalStore(subscribeUserPlans, listUserPlans, listUserPlans);
}

/* ——— Sync entre aparelhos (motor em features/user-sync) ——— */

export function exportUserPlans(): Record<string, ReadingPlan> {
  return readStore();
}

export function replaceUserPlans(entries: Record<string, unknown>): void {
  writeStore(clean(entries));
}

/** Logout: limpa só este aparelho. */
export function clearUserPlansLocal(): void {
  removePersistedString(STORAGE_KEY);
  emit();
}

export function subscribeUserPlans(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener(PLANS_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(PLANS_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
