import type { ReadingPlan } from "./types";
import { readingDay } from "../../../readingHabits";
import { shiftDay } from "./planCalendar";
import { flattenPlanSteps, resolveResumeStepIndex } from "./planSteps";

import {
  persistLocalString,
  removePersistedString,
} from "../../../services/storage/StorageAdapter";

const STORAGE_KEY = "biblos-plan-progress-v1";

export type PlanProgress = {
  /** ISO do início, ou dia AAAA-MM-DD (« Reprendre ici » desloca-o). */
  startedAt: string;
  completedJours: number[];
  lastJour?: number;
  /**
   * Dia de leitura (AAAA-MM-DD, vira às 4h) em que cada dia do plano foi
   * concluído. Ausente nos dias concluídos antes desta medição: o atraso e o
   * abandono só usam datas reais, nunca as inventam.
   */
  done?: Record<number, string>;
  /** Último dia de leitura com atividade no plano (abrir ou concluir um dia). */
  seen?: string;
  /** Rattrapage « Répartir » ativo: desde o dia `d`, com `lag` dias de atraso. */
  cu?: { d: string; lag: number };
};

type ProgressStore = Record<string, PlanProgress>;

function readStore(): ProgressStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== "object") return {};
    return data as ProgressStore;
  } catch {
    return {};
  }
}

function writeStore(store: ProgressStore) {
  try {
    persistLocalString(STORAGE_KEY, JSON.stringify(store));
    window.dispatchEvent(new CustomEvent("biblos-plan-progress"));
  } catch {
    /* quota */
  }
}

export function loadPlanProgress(planId: string): PlanProgress | null {
  if (!planId.trim()) return null;
  return readStore()[planId] ?? null;
}

export function ensurePlanStart(planId: string): PlanProgress {
  const existing = loadPlanProgress(planId);
  if (existing) return existing;
  const created: PlanProgress = {
    startedAt: new Date().toISOString(),
    completedJours: [],
  };
  const store = readStore();
  store[planId] = created;
  writeStore(store);
  return created;
}

export function touchPlanJour(planId: string, jour: number): PlanProgress {
  const base = ensurePlanStart(planId);
  const next = { ...base, lastJour: jour, seen: readingDay(new Date()) };
  const store = readStore();
  store[planId] = next;
  writeStore(store);
  return next;
}

export function markJourComplete(planId: string, jour: number): PlanProgress {
  const base = ensurePlanStart(planId);
  const set = new Set(base.completedJours);
  set.add(jour);
  const today = readingDay(new Date());
  const next: PlanProgress = {
    ...base,
    completedJours: [...set].sort((a, b) => a - b),
    lastJour: jour,
    done: { ...base.done, [jour]: base.done?.[jour] ?? today },
    seen: today,
  };
  const store = readStore();
  store[planId] = next;
  writeStore(store);
  return next;
}

export function progressCounts(
  plan: ReadingPlan,
  progress: PlanProgress | null,
): { done: number; total: number } {
  const total = flattenPlanSteps(plan).length || Math.max(0, plan.totalDays);
  const done = progress?.completedJours.length ?? 0;
  return { done: Math.min(done, total), total };
}

export function isPlanComplete(plan: ReadingPlan, progress: PlanProgress | null): boolean {
  const { done, total } = progressCounts(plan, progress);
  return total > 0 && done >= total;
}

export function resumeStepIndex(plan: ReadingPlan): number {
  const progress = loadPlanProgress(plan.id);
  const completed = new Set(progress?.completedJours ?? []);
  return resolveResumeStepIndex(plan, completed);
}

export function resetPlanProgress(planId: string): PlanProgress {
  const created: PlanProgress = {
    startedAt: new Date().toISOString(),
    completedJours: [],
  };
  const store = readStore();
  store[planId] = created;
  writeStore(store);
  return created;
}

/** Plano apagado (plano do leitor): o progresso sai com ele. */
export function removePlanProgress(planId: string): void {
  const store = readStore();
  if (!(planId in store)) return;
  delete store[planId];
  writeStore(store);
}

/**
 * « Reprendre ici » (padrão « Catch Me Up » do YouVersion): o calendário
 * passa a começar de modo que hoje seja o dia seguinte ao último concluído
 * em sequência. Não apaga nenhum dia concluído.
 */
export function reschedulePlanFrom(planId: string, doneThrough: number, today: string): PlanProgress {
  const base = ensurePlanStart(planId);
  const { cu: _cu, ...rest } = base;
  const next: PlanProgress = { ...rest, startedAt: shiftDay(today, -Math.max(0, doneThrough)), seen: today };
  const store = readStore();
  store[planId] = next;
  writeStore(store);
  return next;
}

/** « Répartir »: rattrapage com uma leitura a mais por dia até ficar em dia. */
export function startPlanCatchUp(planId: string, lag: number, today: string): PlanProgress {
  const base = ensurePlanStart(planId);
  const next: PlanProgress = { ...base, cu: { d: today, lag }, seen: today };
  const store = readStore();
  store[planId] = next;
  writeStore(store);
  return next;
}

/** Fim do rattrapage (em dia, ou o leitor desiste). */
export function endPlanCatchUp(planId: string): void {
  const base = loadPlanProgress(planId);
  if (!base?.cu) return;
  const { cu: _cu, ...rest } = base;
  const store = readStore();
  store[planId] = rest;
  writeStore(store);
}

export function isJourComplete(
  progress: PlanProgress | null,
  jour: number,
): boolean {
  return Boolean(progress?.completedJours.includes(jour));
}

export type PlanProgressStore = ProgressStore;

export function exportPlanProgressStore(): PlanProgressStore {
  return readStore();
}

/** Substitui todo o progresso (fusão feita pelo user-sync). */
export function replacePlanProgressStore(store: PlanProgressStore): void {
  writeStore(store ?? {});
}

export function clearPlanProgressStore(): void {
  removePersistedString(STORAGE_KEY);
  try {
    window.dispatchEvent(new CustomEvent("biblos-plan-progress"));
  } catch {
    /* ignore */
  }
}

export function subscribePlanProgress(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handler = () => onChange();
  window.addEventListener("biblos-plan-progress", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("biblos-plan-progress", handler);
    window.removeEventListener("storage", handler);
  };
}
