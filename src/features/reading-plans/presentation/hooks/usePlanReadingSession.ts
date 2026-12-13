import { useCallback, useEffect, useMemo, useState } from "react";
import { parseUsfmParts } from "../../../../youversion/client";
import {
  dayPassageRefs,
  flattenPlanSteps,
  planPassageCursor,
  type PlanDayStep,
} from "../../domain/planSteps";
import {
  loadPlanProgress,
  markJourComplete,
  progressCounts,
  resumeStepIndex,
  subscribePlanProgress,
  touchPlanJour,
  ensurePlanStart,
} from "../../domain/planProgress";
import { parsePassageVerseRange, passageFocusRef } from "../../domain/passageFocus";
import type { ReadingPlan } from "../../domain/types";

export type PlanReadingChrome = {
  planId: string;
  planName: string;
  planShareTitle?: string;
  planDescription?: string;
  planShareId?: string | null;
  planMeta?: string;
  label: string;
  jour: number;
  focusRef: string;
  /** 1.ª passagem do 1.º dia (sem ‹). */
  isFirst: boolean;
  /** Última passagem do último dia. */
  isLast: boolean;
  /** Última passagem do último dia da etapa — o skip › devient ✓. */
  isStageLast: boolean;
  /** › com mais passagens no dia: abre a seguinte (sem marcar o dia). */
  onNextPassage: (() => void) | null;
  stageName?: string;
  /** Index 1-based de l’étape parmi les étapes avec jours. */
  stageIndex: number;
  stageCount: number;
  /** Jour 1-based dans l’étape courante. */
  stageDayIndex: number;
  stageDayCount: number;
  stepIndex: number;
  stepCount: number;
  /** Progresso do plano inteiro (dias lidos / total), 0–1. */
  planProgress: number;
  verseStart?: number | null;
  verseEnd?: number | null;
  onPrev: () => void;
  /** Marque le jour lu. */
  onAdvance: () => void;
  /** Passe au jour suivant s’il existe (après onAdvance). */
  onAdvanceAfterNote: () => void;
};

type UsePlanReadingSessionOptions = {
  onNavigate: (ref: string) => void;
};

export function usePlanReadingSession({ onNavigate }: UsePlanReadingSessionOptions) {
  const [activePlan, setActivePlan] = useState<ReadingPlan | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  /** Passagem aberta num dia multi-passagem (hero ou skips); null = a 1.ª. */
  const [focusOverride, setFocusOverride] = useState<string | null>(null);

  const steps = useMemo(
    () => (activePlan ? flattenPlanSteps(activePlan) : []),
    [activePlan],
  );
  /* Dias marcados como lidos mudam o progresso do plano (barra do navbar). */
  const [progressTick, setProgressTick] = useState(0);
  useEffect(
    () => subscribePlanProgress(() => setProgressTick((n) => n + 1)),
    [],
  );

  const goToStep = useCallback(
    (
      plan: ReadingPlan,
      idx: number,
      stepsList: PlanDayStep[],
      passageOverride?: string | null,
    ) => {
      const clamped = Math.max(0, Math.min(idx, stepsList.length - 1));
      const step = stepsList[clamped];
      if (!step) return;
      setStepIndex(clamped);
      const override = passageOverride?.trim() || null;
      setFocusOverride(override);
      touchPlanJour(plan.id, step.jour);
      onNavigate(passageFocusRef(override ?? dayPassageRefs(step.passage)[0]!));
    },
    [onNavigate],
  );

  const openPlanAtJour = useCallback(
    (plan: ReadingPlan, jour: number, passage?: string) => {
      const flat = flattenPlanSteps(plan);
      if (!flat.length) return;
      const idx = flat.findIndex((s) => s.jour === jour);
      const target = idx >= 0 ? idx : resumeStepIndex(plan);
      ensurePlanStart(plan.id);
      setActivePlan(plan);
      goToStep(plan, target, flat, passage ?? null);
    },
    [goToStep],
  );

  const clearPlan = useCallback(() => {
    const jour = activePlan ? steps[stepIndex]?.jour : undefined;
    setActivePlan(null);
    setStepIndex(0);
    setFocusOverride(null);
    return jour;
  }, [activePlan, stepIndex, steps]);

  const planReading: PlanReadingChrome | null = useMemo(() => {
    if (!activePlan || !steps.length) return null;
    const step = steps[stepIndex];
    if (!step) return null;
    const cursor = planPassageCursor(steps, stepIndex, focusOverride);
    const focusPassage =
      focusOverride?.trim() || dayPassageRefs(step.passage)[0]!;
    const lastInDay = cursor.nextInDay == null;
    const parts = parseUsfmParts(focusPassage);
    const range = parsePassageVerseRange(focusPassage);
    const stageOrders = [
      ...new Set(steps.map((s) => s.etapeOrder)),
    ].sort((a, b) => a - b);
    const stageCount = stageOrders.length;
    const dayCount = steps.length || activePlan.totalDays;
    const metaParts: string[] = [];
    if (dayCount > 0) {
      metaParts.push(`${dayCount} jour${dayCount > 1 ? "s" : ""}`);
    }
    if (stageCount > 0) {
      metaParts.push(`${stageCount} étape${stageCount > 1 ? "s" : ""}`);
    }
    const meta = metaParts.join(" · ");
    const nextStep = steps[stepIndex + 1];
    const isStageLast =
      lastInDay && (!nextStep || nextStep.etapeOrder !== step.etapeOrder);
    const stageIndex = Math.max(1, stageOrders.indexOf(step.etapeOrder) + 1);
    const stageSteps = steps.filter((s) => s.etapeOrder === step.etapeOrder);
    const stageDayIndex = Math.max(
      1,
      stageSteps.findIndex((s) => s.jour === step.jour) + 1,
    );
    const stageDayCount = stageSteps.length;
    const counts = progressCounts(activePlan, loadPlanProgress(activePlan.id));

    return {
      planId: activePlan.id,
      planName: activePlan.title,
      planShareTitle: activePlan.title,
      planDescription: activePlan.description,
      planShareId: activePlan.id,
      planMeta: meta,
      label: `Jour ${step.jour} · ${focusPassage}`,
      jour: step.jour,
      focusRef: passageFocusRef(focusPassage),
      isFirst: cursor.prev == null,
      isLast: lastInDay && stepIndex >= steps.length - 1,
      isStageLast,
      stageName: step.etapeName || undefined,
      stageIndex,
      stageCount,
      stageDayIndex,
      stageDayCount,
      stepIndex,
      stepCount: steps.length,
      planProgress: counts.total > 0 ? counts.done / counts.total : 0,
      verseStart: range.verseStart ?? parts.verse ?? null,
      verseEnd: range.verseEnd ?? range.verseStart ?? parts.verse ?? null,
      onNextPassage: cursor.nextInDay
        ? () => goToStep(activePlan, stepIndex, steps, cursor.nextInDay)
        : null,
      onPrev: () => {
        if (!cursor.prev) return;
        goToStep(activePlan, cursor.prev.stepIndex, steps, cursor.prev.ref);
      },
      onAdvance: () => {
        markJourComplete(activePlan.id, step.jour);
      },
      onAdvanceAfterNote: () => {
        if (stepIndex < steps.length - 1) {
          goToStep(activePlan, stepIndex + 1, steps, null);
        }
      },
    };
    // progressTick: relê o progresso guardado quando um dia é marcado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlan, focusOverride, goToStep, stepIndex, steps, progressTick]);

  return { openPlanAtJour, planReading, clearPlan, activePlan };
}
