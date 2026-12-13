import { extractPassageRefs } from "./planPassageRefs";
import type { ReadingPlan } from "./types";

export type PlanDayStep = {
  jour: number;
  passage: string;
  etapeName: string;
  etapeOrder: number;
};

/** Jours triés par `numero` (ordre canonique du plan). */
export function flattenPlanSteps(plan: ReadingPlan): PlanDayStep[] {
  const steps: PlanDayStep[] = [];
  for (const etape of [...plan.etapes].sort((a, b) => a.order - b.order)) {
    for (const jour of [...etape.jours].sort((a, b) => a.numero - b.numero)) {
      const passage = String(jour.passage || "").trim();
      if (!passage) continue;
      steps.push({
        jour: jour.numero,
        passage,
        etapeName: etape.name,
        etapeOrder: etape.order,
      });
    }
  }
  return steps.sort((a, b) => a.jour - b.jour);
}

/** Index du jour à ouvrir : 1er jour non terminé, sinon dernier jour. */
export function resolveResumeStepIndex(
  plan: ReadingPlan,
  completedJours: ReadonlySet<number> | number[],
): number {
  const steps = flattenPlanSteps(plan);
  if (!steps.length) return 0;
  const done =
    completedJours instanceof Set
      ? completedJours
      : new Set(completedJours);
  const pending = steps.findIndex((s) => !done.has(s.jour));
  return pending >= 0 ? pending : steps.length - 1;
}

/** Passagens de um dia (« Jean 16:33; Romains 8:35-37 » → duas); nunca vazio. */
export function dayPassageRefs(passage: string): string[] {
  const refs = extractPassageRefs(passage);
  return refs.length ? refs : [passage.trim()];
}

export type PlanPassagePos = { stepIndex: number; ref: string };

export type PlanPassageCursor = {
  /** Passagem actual no dia (0-based) e quantas há. */
  refIndex: number;
  refCount: number;
  /** ‹: passagem anterior do dia ou ÚLTIMA do dia anterior. */
  prev: PlanPassagePos | null;
  /** ›: passagem seguinte do MESMO dia (null = última → fecha o dia). */
  nextInDay: string | null;
};

const normRef = (ref: string) => ref.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Skips da leitura de plano: percorrem as passagens do dia antes de mudar de
 * dia. `focus` = passagem aberta (null → a primeira do dia).
 */
export function planPassageCursor(
  steps: readonly PlanDayStep[],
  stepIndex: number,
  focus: string | null,
): PlanPassageCursor {
  const step = steps[stepIndex];
  if (!step) return { refIndex: 0, refCount: 0, prev: null, nextInDay: null };
  const refs = dayPassageRefs(step.passage);
  const at = focus ? refs.findIndex((r) => normRef(r) === normRef(focus)) : 0;
  const refIndex = Math.max(0, at);
  const prevDay = steps[stepIndex - 1];
  const prevDayRefs = prevDay ? dayPassageRefs(prevDay.passage) : [];
  return {
    refIndex,
    refCount: refs.length,
    prev:
      refIndex > 0
        ? { stepIndex, ref: refs[refIndex - 1]! }
        : prevDay
          ? { stepIndex: stepIndex - 1, ref: prevDayRefs[prevDayRefs.length - 1]! }
          : null,
    nextInDay: refIndex < refs.length - 1 ? refs[refIndex + 1]! : null,
  };
}
