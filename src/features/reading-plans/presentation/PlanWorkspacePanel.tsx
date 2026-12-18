import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { ShellPageTopbar } from "../../../components/ShellPageTopbar";
import { YvIcon } from "../../../components/YvIcon";
import { isPassageRef } from "../../../youversion/usfm";
import { calendarPlanJour, latestPlanJour } from "../domain/planCalendar";
import { loadDayNote } from "../domain/planDayNote";
import { PlanPersonalNotePanel } from "./PlanStageNotePanel";
import {
  extractPassageRef,
  extractPassageRefs,
} from "../domain/planPassageRefs";
import {
  formatReadingTimeLabel,
  passageHasDefinedChapter,
} from "../domain/planReadingEstimates";
import {
  endPlanCatchUp,
  isPlanComplete,
  loadPlanProgress,
  markJourComplete,
  reschedulePlanFrom,
  startPlanCatchUp,
  progressCounts,
  resetPlanProgress,
  resumeStepIndex,
  type PlanProgress,
} from "../domain/planProgress";
import {
  planDaysFromReadingPlan,
  stageForJour,
  stagesFromReadingPlan,
} from "../domain/planUiStages";
import type { ReadingPlan } from "../domain/types";
import { planStatus } from "../domain/planStatus";
import {
  evaluatePlanNudge,
  loadNudgeHistory,
  recordNudgeDecision,
  type PlanNudgeKind,
} from "../domain/planNudges";
import { readingDay } from "../../../readingHabits";
import { PlanDescription } from "./PlanDescription";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { deleteUserPlan } from "../data/userPlanStore";

type PlanWorkspacePanelProps = {
  plan: ReadingPlan;
  progress?: PlanProgress | null;
  focusJour?: number;
  resumeSeq?: number;
  onLeave?: () => void;
  onMarkRead?: (jour: number) => void;
  onStartPlanReading?: (jour: number, passage?: string) => void;
  onRestartPlan?: () => void;
};

type PlanScreen = "timeline" | "intro" | "dayNote";

/** No máximo um cartão de plano por sessão (plano §4.3): o 1.º plano que o mostrou. */
let sessionNudgePlanId: string | null = null;

/** Leituras por dia durante o rattrapage « Répartir » (a do dia + 1). */
const CATCH_UP_DAILY = 2;

/** Scroll só na faixa — evita scrollIntoView a deslocar `.plan-yv-main`. */
function scrollStripChildIntoView(
  strip: HTMLElement,
  child: HTMLElement,
  behavior: ScrollBehavior = "smooth",
) {
  const nextLeft =
    strip.scrollLeft +
    (child.offsetLeft - strip.clientWidth / 2 + child.offsetWidth / 2);
  const max = Math.max(0, strip.scrollWidth - strip.clientWidth);
  strip.scrollTo({
    left: Math.max(0, Math.min(max, nextLeft)),
    behavior,
  });
}

function PassageRefsList({
  refs,
  fallback,
  passageUnit = false,
  className,
  done = false,
  onToggleDone,
  onOpenRef,
}: {
  refs: string[];
  fallback?: string;
  /** Plano por passagens (criado pela IA): « passage » no lugar de « jour ». */
  passageUnit?: boolean;
  className?: string;
  done?: boolean;
  onToggleDone?: () => void;
  onOpenRef?: (ref: string) => void;
}) {
  const { t } = useUiLocale();
  const items = refs.length ? refs : fallback ? [fallback] : [];
  if (!items.length) return null;

  if (!onToggleDone && !onOpenRef && items.length === 1) {
    return <p className={className}>{items[0]}</p>;
  }

  return (
    <ul
      className={`plan-yv-ref-list${className ? ` ${className}` : ""}`}
      aria-label={
        onToggleDone || onOpenRef
          ? passageUnit
            ? t("plan.passagesToRead")
            : "Passages du jour"
          : undefined
      }
    >
      {items.map((ref, index) => (
        <li
          key={ref}
          className={onToggleDone || onOpenRef ? "plan-yv-ref-row" : undefined}
        >
          {onOpenRef ? (
            <button
              type="button"
              className="plan-yv-ref-text plan-yv-ref-link"
              onClick={() => onOpenRef(ref)}
            >
              {ref}
            </button>
          ) : (
            <span className="plan-yv-ref-text">{ref}</span>
          )}
          {onToggleDone && index === 0 ? (
            <button
              type="button"
              className={`plan-yv-ref-mark${done ? " is-done" : ""}`}
              onClick={onToggleDone}
              aria-pressed={done}
              aria-label={
                done
                  ? passageUnit
                    ? t("plan.passageMarked")
                    : "Jour marqué comme lu"
                  : passageUnit
                    ? t("plan.passageMarkDone")
                    : "Marquer le jour comme lu"
              }
              disabled={done}
            >
              {done ? (
                <YvIcon name="check" opsz={20} className="plan-yv-ref-mark-icon" />
              ) : null}
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function introKey(planId: string) {
  return `biblos-plan-intro-seen:${planId}`;
}

function loadIntroSeen(planId: string): boolean {
  try {
    return localStorage.getItem(introKey(planId)) === "1";
  } catch {
    return false;
  }
}

function saveIntroSeen(planId: string, seen: boolean) {
  try {
    if (seen) localStorage.setItem(introKey(planId), "1");
    else localStorage.removeItem(introKey(planId));
  } catch {
    /* private mode */
  }
}

export function PlanWorkspacePanel({
  plan,
  progress: progressProp = null,
  focusJour,
  resumeSeq = 0,
  onLeave,
  onMarkRead,
  onStartPlanReading,
  onRestartPlan,
}: PlanWorkspacePanelProps) {
  const { t } = useUiLocale();
  const [progressTick, setProgressTick] = useState(0);
  useEffect(() => {
    const onChange = () => {
      startTransition(() => setProgressTick((n) => n + 1));
    };
    window.addEventListener("biblos-plan-progress", onChange);
    return () => window.removeEventListener("biblos-plan-progress", onChange);
  }, []);

  const progress = useMemo(
    () => progressProp ?? loadPlanProgress(plan.id),
    [plan.id, progressProp, progressTick],
  );
  /** Set O(1) para tiles/etapas — evita `.includes` repetido no render. */
  const completedJours = useMemo(
    () => new Set(progress?.completedJours ?? []),
    [progress?.completedJours],
  );
  /* Plano por passagens (criado pela IA): lê-se ao ritmo do leitor — sem
     « Aujourd’hui » nem « N jours à rattraper » do calendário. */
  const passageUnit = plan.unit === "passage";
  const planJour = passageUnit ? -1 : calendarPlanJour(plan, progress);
  const resumeJour = useMemo(() => {
    const steps = planDaysFromReadingPlan(plan);
    const idx = resumeStepIndex(plan);
    return steps[idx]?.jour ?? latestPlanJour(plan, progress);
  }, [plan, progress]);
  const jumpJour = focusJour ?? resumeJour;

  const [screen, setScreen] = useState<PlanScreen>("timeline");
  const [selectedJour, setSelectedJour] = useState(jumpJour);
  const [introSeen, setIntroSeen] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const daysStripRef = useRef<HTMLDivElement>(null);
  const stagesStripRef = useRef<HTMLDivElement>(null);
  /** `smooth` só após gesto; resume/mount/sync usam `auto`. */
  const stripScrollBehaviorRef = useRef<ScrollBehavior>("auto");

  const days = useMemo(() => planDaysFromReadingPlan(plan), [plan]);

  /* ——— Estado do plano e cartão « Rattraper » / « Reprendre » ——— */
  const today = readingDay(new Date());
  const status = useMemo(
    () => (progress ? planStatus(days.map((day) => day.jour), progress, today) : null),
    [days, progress, today],
  );
  const [nudgeDecisionTick, setNudgeDecisionTick] = useState(0);
  const nudge = useMemo(() => {
    if (!status || !progress) return null;
    if (sessionNudgePlanId && sessionNudgePlanId !== plan.id) return null;
    const found = evaluatePlanNudge(plan.id, status, progress.cu?.lag ?? null, today, loadNudgeHistory());
    return passageUnit && found?.kind === "behind" ? null : found;
    // nudgeDecisionTick: relê o histórico depois de uma decisão
  }, [plan.id, status, progress, today, nudgeDecisionTick, passageUnit]);
  useEffect(() => {
    if (nudge) sessionNudgePlanId = plan.id;
  }, [nudge, plan.id]);
  /* Em dia outra vez: o rattrapage termina sozinho. */
  useEffect(() => {
    if (progress?.cu && status && status.lag === 0) endPlanCatchUp(plan.id);
  }, [plan.id, progress?.cu, status]);
  const decideNudge = (kind: PlanNudgeKind, action: "resume" | "spread" | "dismiss") => {
    if (!status) return;
    if (action === "resume") reschedulePlanFrom(plan.id, status.doneThrough, today);
    else if (action === "spread") startPlanCatchUp(plan.id, status.lag, today);
    recordNudgeDecision(plan.id, kind, today);
    setNudgeDecisionTick((n) => n + 1);
  };
  const catchUpToday = status?.catchingUp
    ? Math.max(
        0,
        CATCH_UP_DAILY - Object.values(progress?.done ?? {}).filter((day) => day === today).length,
      )
    : null;
  const stages = useMemo(() => stagesFromReadingPlan(plan), [plan]);
  const scheduleTotal = days.length;
  /** Progresso global do plano (todas as etapas) — barra sob o título. */
  const planDoneCount = useMemo(
    () => days.reduce((n, day) => n + (completedJours.has(day.jour) ? 1 : 0), 0),
    [days, completedJours],
  );
  const planDonePct = scheduleTotal
    ? Math.round((planDoneCount / scheduleTotal) * 100)
    : 0;
  const planComplete = isPlanComplete(plan, progress);
  const hasDescription = Boolean(plan.description?.trim());
  const hasStages = stages.length > 0;
  const selectedStage =
    stageForJour(stages, selectedJour) ?? (hasStages ? stages[0]! : undefined);
  const stageDays = useMemo(() => {
    if (!hasStages) return days;
    if (!selectedStage) return [];
    return days.filter(
      (day) => day.jour >= selectedStage.fromJour && day.jour <= selectedStage.toJour,
    );
  }, [days, hasStages, selectedStage]);
  /** Progresso por etapa pré-calculado (done/total → ✓ e rótulo da etapa). */
  const stageProgressById = useMemo(() => {
    const map = new Map<
      number,
      { done: number; total: number; complete: boolean }
    >();
    for (const stage of stages) {
      let done = 0;
      let total = 0;
      for (const day of days) {
        if (day.jour < stage.fromJour || day.jour > stage.toJour) continue;
        total += 1;
        if (completedJours.has(day.jour)) done += 1;
      }
      map.set(stage.id, {
        done,
        total,
        complete: total > 0 && done === total,
      });
    }
    return map;
  }, [stages, days, completedJours]);
  const stageDayTotal = stageDays.length;
  const stageDayIndex = hasStages
    ? Math.max(0, stageDays.findIndex((day) => day.jour === selectedJour) + 1)
    : 0;

  useEffect(() => {
    if (!days.length) return;
    const preferred =
      days.find((day) => day.jour === jumpJour)?.jour ?? days[0]!.jour;
    setSelectedJour(preferred);
  }, [plan.id, jumpJour, days]);

  useEffect(() => {
    setIntroSeen(loadIntroSeen(plan.id));
    setScreen("timeline");
  }, [plan.id]);

  useEffect(() => {
    if (!resumeSeq) return;
    setScreen("timeline");
    if (!days.length) return;
    const preferred =
      days.find((day) => day.jour === jumpJour)?.jour ?? days[0]!.jour;
    setSelectedJour(preferred);
  }, [resumeSeq, jumpJour, days]);

  useEffect(() => {
    if (screen !== "dayNote") return;
    const local = loadDayNote(plan.id, selectedJour);
    setNoteSaved(Boolean(local?.text?.trim()));
  }, [screen, plan.id, selectedJour]);

  useEffect(() => {
    if (screen !== "timeline") return;
    const behavior = stripScrollBehaviorRef.current;
    stripScrollBehaviorRef.current = "auto";
    const frame = requestAnimationFrame(() => {
      const daysRoot = daysStripRef.current;
      const selected = daysRoot?.querySelector<HTMLElement>(
        ".plan-yv-day.is-selected",
      );
      if (daysRoot && selected) {
        scrollStripChildIntoView(daysRoot, selected, behavior);
      }
      if (!hasStages || !selectedStage) return;
      const stagesRoot = stagesStripRef.current;
      const active = stagesRoot?.querySelector<HTMLElement>(
        `[data-stage="${selectedStage.id}"]`,
      );
      if (stagesRoot && active) {
        scrollStripChildIntoView(stagesRoot, active, behavior);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [screen, selectedJour, stageDays.length, hasStages, selectedStage?.id]);

  useEffect(() => {
    if (!hasStages || !selectedStage || !stageDays.length) return;
    if (stageDays.some((day) => day.jour === selectedJour)) return;
    const unread = stageDays.find((day) => !completedJours.has(day.jour));
    stripScrollBehaviorRef.current = "auto";
    setSelectedJour(unread?.jour ?? stageDays[0]!.jour);
  }, [hasStages, selectedStage?.id, selectedJour, stageDays, completedJours]);

  const planTitle = plan.title.trim() || "Plan de lecture";

  const selectedDay =
    days.find((day) => day.jour === selectedJour) ?? days[0] ?? null;
  const passage = selectedDay?.passage ?? "";
  const passageRefs = useMemo(
    () => extractPassageRefs(passage),
    [passage],
  );
  const passageLabel =
    passageRefs.length > 1 ? passageRefs.join("; ") : (passageRefs[0] ?? passage);
  const firstPassage = passageRefs[0] ?? extractPassageRef(passage);
  const passageRead = selectedDay
    ? completedJours.has(selectedDay.jour)
    : false;
  const canOpenPassage = Boolean(
    firstPassage && onStartPlanReading && isPassageRef(firstPassage),
  );
  const hasDefinedChapter = passageHasDefinedChapter(selectedDay?.passage);
  const selectedIndex = selectedDay
    ? days.findIndex((day) => day.jour === selectedDay.jour) + 1
    : 0;
  const dayNoteLocal = loadDayNote(plan.id, selectedJour);
  const dayNoteDone = Boolean(dayNoteLocal?.text?.trim());
  const readingMinutes =
    passageRefs.length > 0 ? formatReadingTimeLabel(passageRefs) : null;
  const displayProgressTotal = hasStages ? stageDayTotal : scheduleTotal;
  const displayJourIndex = hasStages ? stageDayIndex : selectedIndex;
  const { done: progressDone } = progressCounts(plan, progress);
  const hasStartedPlan = progressDone > 0 || progress?.lastJour != null;

  const nextUnreadDay = useMemo(() => {
    if (!days.length) return null;
    const after = days.find(
      (day) => day.jour > selectedJour && !completedJours.has(day.jour),
    );
    if (after) return after;
    const any = days.find((day) => !completedJours.has(day.jour));
    if (any && any.jour !== selectedJour) return any;
    return null;
  }, [days, selectedJour, completedJours]);

  function pickStageJour(stage: { fromJour: number; toJour: number }) {
    const inStage = days.filter(
      (day) => day.jour >= stage.fromJour && day.jour <= stage.toJour,
    );
    const unread = inStage.find((day) => !completedJours.has(day.jour));
    return unread?.jour ?? inStage[0]?.jour ?? stage.fromJour;
  }

  function selectStage(stage: { fromJour: number; toJour: number }) {
    stripScrollBehaviorRef.current = "smooth";
    setSelectedJour(pickStageJour(stage));
  }

  function openPassageAt(ref?: string) {
    const target = (ref ?? firstPassage ?? "").trim();
    if (!selectedDay || !target || !isPassageRef(target) || !onStartPlanReading) {
      return;
    }
    onStartPlanReading(selectedDay.jour, target);
  }

  function openPassage() {
    openPassageAt();
  }

  function leaveDayNote() {
    setScreen("timeline");
  }

  function openDayNote() {
    if (!hasDefinedChapter) return;
    setScreen("dayNote");
  }

  function markIntroSeen() {
    setIntroSeen(true);
    saveIntroSeen(plan.id, true);
  }

  function openNextJour() {
    if (!nextUnreadDay || !onStartPlanReading) return;
    setSelectedJour(nextUnreadDay.jour);
    const refs = extractPassageRefs(nextUnreadDay.passage);
    const target = refs[0] ?? extractPassageRef(nextUnreadDay.passage);
    if (!target || !isPassageRef(target)) return;
    onStartPlanReading(nextUnreadDay.jour, target);
  }

  function startReading() {
    if (planComplete) {
      resetPlanProgress(plan.id);
      onRestartPlan?.();
      setIntroSeen(false);
      saveIntroSeen(plan.id, false);
      const first = days[0];
      if (first) setSelectedJour(first.jour);
      if (hasDescription) {
        setScreen("intro");
        return;
      }
      return;
    }
    if (passageRead && nextUnreadDay) {
      openNextJour();
      return;
    }
    if (hasDescription && !introSeen) {
      setScreen("intro");
      return;
    }
    openPassage();
  }

  function markJourDone() {
    if (!selectedDay || passageRead) return;
    markJourComplete(plan.id, selectedDay.jour);
    onMarkRead?.(selectedDay.jour);
  }

  const primaryCtaLabel = planComplete
    ? "Recommencer la lecture"
    : passageRead && nextUnreadDay
      ? passageUnit
        ? t("plan.nextPassage")
        : "Jour suivant"
      : passageRead
        ? "Relire"
        : hasStartedPlan
          ? "Continuer la lecture"
          : "Commencer la lecture";

  if (screen === "intro") {
    return (
      <div className="today-view panel-nota-content plan-yv plan-yv-devo">
        <header className="plan-yv-devo-head">
          <button
            type="button"
            className="flash-list-back"
            onClick={() => {
              setScreen("timeline");
            }}
            aria-label="Retour au plan"
          >
            <YvIcon name="chevron_left" className="flash-list-back-icon" />
            Retour
          </button>
          <p className="plan-yv-devo-eyebrow">{t("shell.plan")}</p>
          <h2 className="plan-yv-devo-title">{planTitle}</h2>
        </header>

        <div className="plan-yv-devo-scroll">
          <PlanDescription description={plan.description} title="Description" showTitle={false} />
          {canOpenPassage && passageLabel ? (
            <aside className="plan-yv-devo-next" aria-label="Lecture du jour">
              <p className="plan-yv-devo-next-kicker">Ensuite</p>
              <PassageRefsList
                passageUnit={passageUnit}
                refs={passageRefs}
                fallback={passageLabel}
                className="plan-yv-devo-next-ref"
              />
            </aside>
          ) : null}
        </div>

        <footer className="plan-yv-devo-actions">
          <button
            type="button"
            className="plan-yv-devo-continue"
            style={{ gridColumn: "1 / -1" }}
            onClick={() => {
              markIntroSeen();
              if (canOpenPassage) {
                openPassage();
                return;
              }
              setScreen("timeline");
            }}
          >
            {canOpenPassage ? "Commencer la lecture" : "Retour au plan"}
          </button>
        </footer>
      </div>
    );
  }

  if (screen === "dayNote" && hasDefinedChapter) {
    return (
      <PlanPersonalNotePanel
        planId={plan.id}
        planTitle={planTitle}
        jour={selectedJour}
        lead={t("plan.personalNoteLead")}
        saveLabel={t("plan.personalNoteSave")}
        inputId="plan-day-note"
        onDismiss={() => {
          setNoteSaved(
            Boolean(loadDayNote(plan.id, selectedJour)?.text?.trim()),
          );
          leaveDayNote();
        }}
      />
    );
  }

  return (
    <div className="today-view panel-nota-content plan-yv plan-yv--workspace">
      {/* Topo: nome do plano à esquerda (texto, sem pill) · ✕ à direita. */}
      <ShellPageTopbar
        className="plan-yv-topbar"
        title={planTitle}
        actions={
          <>
            {plan.owner === "ai" ? (
              /* Plano do leitor (criado pela IA): pode apagá-lo. */
              <button
                type="button"
                className="plan-yv-topbar-close"
                onClick={() => {
                  if (!window.confirm(t("plan.deleteConfirm", { title: plan.title }))) return;
                  deleteUserPlan(plan.id);
                  onLeave?.();
                }}
                aria-label={t("plan.delete")}
                title={t("plan.delete")}
              >
                <YvIcon name="delete" className="plan-yv-topbar-close-icon" />
              </button>
            ) : null}
            {onLeave ? (
              <button
                type="button"
                className="plan-yv-topbar-close"
                onClick={() => onLeave?.()}
                aria-label={t("common.close")}
                title={t("common.close")}
              >
                <YvIcon name="close" className="plan-yv-topbar-close-icon" />
              </button>
            ) : null}
          </>
        }
      />
      <div className="plan-yv-main">
      {/* Progresso: só a barra (o valor fica no aria-valuetext). */}
      {days.length ? (
        <div
          className="plan-yv-progress"
          role="progressbar"
          aria-label={t("plan.progressLabel")}
          aria-valuemin={0}
          aria-valuemax={scheduleTotal}
          aria-valuenow={planDoneCount}
          aria-valuetext={`${planDoneCount}/${scheduleTotal} · ${planDonePct} %`}
        >
          <span className="plan-yv-progress-track" aria-hidden>
            <span
              className="plan-yv-progress-fill"
              style={{ ["--plan-pct" as string]: String(planDonePct / 100) }}
            />
          </span>
        </div>
      ) : null}
      {nudge ? (
        <section className="plan-yv-nudge" role="status" aria-live="polite">
          <p className="plan-yv-nudge-title">
            {nudge.kind === "behind"
              ? t("plan.nudge.behindTitle", { n: nudge.lag })
              : t("plan.nudge.resumeTitle")}
          </p>
          <p className="plan-yv-nudge-lead">
            {nudge.kind === "behind"
              ? t("plan.nudge.behindLead", { jour: nudge.doneThrough + 1 })
              : t("plan.nudge.resumeLead", { n: nudge.idleDays ?? 0, jour: nudge.doneThrough + 1 })}
          </p>
          <div className="plan-yv-nudge-actions">
            <button
              type="button"
              className="plan-yv-nudge-btn is-primary"
              onClick={() => decideNudge(nudge.kind, "resume")}
            >
              {t("plan.nudge.resume")}
            </button>
            {nudge.kind === "behind" ? (
              <button
                type="button"
                className="plan-yv-nudge-btn"
                onClick={() => decideNudge(nudge.kind, "spread")}
              >
                {t("plan.nudge.spread")}
              </button>
            ) : null}
            <button
              type="button"
              className="plan-yv-nudge-btn is-quiet"
              onClick={() => decideNudge(nudge.kind, "dismiss")}
            >
              {t("plan.nudge.dismiss")}
            </button>
          </div>
        </section>
      ) : null}
      {days.length ? (
        <section
          className={`plan-yv-timeline${hasStages ? " has-stages" : ""}`}
          aria-label={hasStages ? t("plan.stages") : t(passageUnit ? "plan.passages" : "plan.days")}
        >
          {hasStages && selectedStage ? (
            <div className="plan-yv-stage-catalog">
              <div
                ref={stagesStripRef}
                className="plan-yv-stages"
                role="tablist"
                aria-label={t("plan.stages")}
              >
                {stages.map((stage) => {
                  const active = selectedStage.id === stage.id;
                  const stats = stageProgressById.get(stage.id);
                  const stageDoneCountLocal = stats?.done ?? 0;
                  const stageTotalLocal = stats?.total ?? 0;
                  const stageDone = Boolean(stats?.complete);
                  const stageLabel = t("bible.planStage", { n: stage.id });
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      role="tab"
                      data-stage={stage.id}
                      aria-selected={active}
                      className={[
                        "plan-yv-stage",
                        active ? "is-active" : "",
                        stageDone ? "is-done" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => selectStage(stage)}
                      title={`${stage.title} · ${stageDoneCountLocal}/${stageTotalLocal}`}
                      aria-label={`${stageLabel} · ${stage.title} · ${stageDoneCountLocal}/${stageTotalLocal}`}
                    >
                      <span className="plan-yv-stage-face">
                        <span
                          className={`plan-yv-stage-check-slot${
                            stageDone ? " is-on" : ""
                          }`}
                          aria-hidden
                        >
                          {stageDone ? (
                            <YvIcon
                              name="check"
                              opsz={20}
                              className="plan-yv-stage-check"
                            />
                          ) : null}
                        </span>
                        <span className="plan-yv-stage-label">{stageLabel}</span>
                      </span>
                      <span className="sr-only">{stage.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="plan-yv-days-block">
            <div className="plan-yv-days-head">
              <p className="plan-yv-section-label" id="plan-yv-days-label">
                {hasStages && selectedStage?.title
                  ? selectedStage.title
                  : t(passageUnit ? "plan.passages" : "plan.days")}
              </p>
              {selectedDay?.jour === planJour ? (
                <span className="plan-yv-days-today">{t("plan.today")}</span>
              ) : null}
            </div>
            <div
              ref={daysStripRef}
              className={`plan-yv-days${stageDays.length <= 8 ? " is-fit" : ""}`}
              role="listbox"
              aria-labelledby="plan-yv-days-label"
            >
              {stageDays.map((day, idx) => {
                const selected = day.jour === selectedDay?.jour;
                const read = completedJours.has(day.jour);
                const isCurrent = day.jour === planJour;
                const tileNum = hasStages ? idx + 1 : day.jour;
                return (
                  <button
                    key={day.jour}
                    type="button"
                    role="option"
                    data-jour={day.jour}
                    aria-selected={selected}
                    className={[
                      "plan-yv-day",
                      selected ? "is-selected" : "",
                      read ? "is-read" : "",
                      isCurrent && !read ? "is-today" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => {
                      stripScrollBehaviorRef.current = "smooth";
                      setSelectedJour(day.jour);
                    }}
                    aria-label={[
                      hasStages && selectedStage
                        ? `${t("bible.planStage", { n: selectedStage.id })}, ${t(passageUnit ? "bible.planPassage" : "bible.planDay", { n: tileNum })}`
                        : t(passageUnit ? "bible.planPassage" : "bible.planDay", { n: day.jour }),
                      selected ? "sélectionné" : null,
                      isCurrent ? t("plan.today") : null,
                      read ? "terminé" : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  >
                    {/* Lido = ✓ no lugar do número (o número fica no aria-label). */}
                    {read ? (
                      <YvIcon
                        name="check"
                        opsz={20}
                        className="plan-yv-day-check-icon"
                      />
                    ) : (
                      <span className="plan-yv-day-num">{tileNum}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      {planComplete ? (
        <section className="plan-yv-complete" aria-live="polite">
          <h3 className="plan-yv-complete-title">{t("plan.completeTitle")}</h3>
          <p className="plan-yv-complete-lead">{t("plan.completeLead")}</p>
        </section>
      ) : null}

      {selectedDay ? (
        <section
          className={`plan-yv-hero${passageRead ? " is-done" : ""}`}
          aria-label="Lecture du jour"
        >
          <div className="plan-yv-hero-top">
            <p className="plan-yv-hero-eyebrow">
              {displayJourIndex > 0
                ? t(passageUnit ? "plan.passageOf" : "plan.dayOf", {
                    done: displayJourIndex,
                    total: Math.max(displayProgressTotal, displayJourIndex),
                  })
                : t(passageUnit ? "plan.passagesToRead" : "plan.dayReading")}
              {selectedDay.jour === planJour
                ? ` · ${t("plan.today")}`
                : null}
            </p>
          </div>
          {catchUpToday !== null ? (
            <p className="plan-yv-catchup">
              {catchUpToday > 0
                ? t("plan.catchUp.left", { n: catchUpToday })
                : t("plan.catchUp.done")}
            </p>
          ) : null}
          {passageRefs.length > 0 || passageLabel ? (
            <PassageRefsList
                passageUnit={passageUnit}
              refs={
                passageRefs.length
                  ? passageRefs
                  : [passageLabel || t(passageUnit ? "plan.passagesToRead" : "plan.dayPassage")]
              }
              className="plan-yv-hero-title"
              done={passageRead}
              onToggleDone={
                selectedDay && (passageRead || hasStartedPlan)
                  ? markJourDone
                  : undefined
              }
              onOpenRef={canOpenPassage ? openPassageAt : undefined}
            />
          ) : (
            <h3 className="plan-yv-hero-title">{t(passageUnit ? "plan.passagesToRead" : "plan.dayPassage")}</h3>
          )}
          {readingMinutes ? (
            <p className="plan-yv-hero-meta">{readingMinutes}</p>
          ) : null}
          <div className="plan-yv-hero-actions">
            <button
              type="button"
              className="plan-yv-start"
              disabled={
                !planComplete &&
                !(passageRead && nextUnreadDay) &&
                !canOpenPassage &&
                !hasDescription
              }
              onClick={startReading}
            >
              <span className="plan-yv-start-label">{primaryCtaLabel}</span>
              <YvIcon name="arrow_forward" className="plan-yv-start-icon" />
            </button>
            {hasDefinedChapter ? (
              <button
                type="button"
                className={`plan-yv-note-btn${
                  dayNoteDone || noteSaved ? " is-done" : ""
                }`}
                onClick={openDayNote}
                aria-label={
                  dayNoteDone || noteSaved
                    ? t("plan.personalNoteDone")
                    : t("plan.personalNote")
                }
                title={t("plan.personalNote")}
              >
                <YvIcon name="bookmark" className="plan-yv-note-btn-icon" />
              </button>
            ) : null}
          </div>
          {passageRead && nextUnreadDay && canOpenPassage ? (
            <button
              type="button"
              className="plan-yv-start-secondary"
              onClick={openPassage}
            >
              Relire ce jour
            </button>
          ) : null}
        </section>
      ) : (
        <p className="muted plan-yv-empty">
          Aucun verset pour ce jour — le plan n’affiche que les références bibliques.
        </p>
      )}
      </div>
    </div>
  );
}
