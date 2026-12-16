/**
 * Estado de um plano em curso, derivado (puro, testável) — plano:
 * `docs/activity-tracking-plan.md` §4.3. Datas = dias de leitura locais
 * (AAAA-MM-DD, viram às 4h).
 *
 *   esperado = min(total, dias desde o início + 1)
 *   feitoAté = dias concluídos seguidos desde o 1.º (na ordem do plano)
 *   atraso   = max(0, esperado − feitoAté − 1)   // hoje ainda não conta
 *   inativo  = dias desde a última atividade REAL datada (concluir/abrir)
 *
 * Autenticidade: sem nenhuma data de atividade (progresso de antes desta
 * medição) a inatividade é desconhecida — o plano nunca é dado como pausado
 * ou abandonado por suposição.
 */
import type { PlanProgress } from "./planProgress";
import { planStartDay } from "./planCalendar";

export const BEHIND_MIN_DAYS = 3;
export const PAUSED_AFTER_DAYS = 14;
export const ABANDONED_AFTER_DAYS = 30;

export type PlanState = "done" | "abandoned" | "paused" | "behind" | "on_track";

export type PlanStatus = {
  state: PlanState;
  /** Dia do plano previsto para hoje (índice 1-based na ordem do plano). */
  expected: number;
  /** Quantos dias seguidos, desde o 1.º, estão concluídos. */
  doneThrough: number;
  total: number;
  lag: number;
  /** Dias sem atividade datada; null = desconhecido (sem datas). */
  idleDays: number | null;
  /** Rattrapage « Répartir » ativo e ainda útil. */
  catchingUp: boolean;
};

const DAY_MS = 86_400_000;
const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Última atividade datada: dias concluídos com data, ou o último dia aberto. */
export function lastPlanActivity(progress: PlanProgress): string | null {
  let last: string | null = null;
  const consider = (day: unknown) => {
    if (typeof day === "string" && DAY_RE.test(day) && (!last || day > last)) last = day;
  };
  Object.values(progress.done ?? {}).forEach(consider);
  consider(progress.seen);
  return last;
}

/**
 * @param jours os dias do plano, na ordem (ex. `planDaysFromReadingPlan`)
 * @param today dia de leitura de hoje
 */
export function planStatus(
  jours: readonly number[],
  progress: PlanProgress,
  today: string,
): PlanStatus {
  const total = jours.length;
  const completed = new Set(progress.completedJours);
  let doneThrough = 0;
  while (doneThrough < total && completed.has(jours[doneThrough]!)) doneThrough += 1;
  const sinceStart = dayNumber(today) - dayNumber(planStartDay(progress.startedAt));
  const expected = Math.min(total, Math.max(1, sinceStart + 1));
  const lag = Math.max(0, expected - doneThrough - 1);
  const last = lastPlanActivity(progress);
  const idleDays = last ? Math.max(0, dayNumber(today) - dayNumber(last)) : null;
  const allDone = total > 0 && jours.every((jour) => completed.has(jour));
  const catchingUp = Boolean(progress.cu) && lag > 0;

  let state: PlanState = "on_track";
  if (allDone) state = "done";
  else if (idleDays !== null && idleDays >= ABANDONED_AFTER_DAYS) state = "abandoned";
  else if (idleDays !== null && idleDays >= PAUSED_AFTER_DAYS) state = "paused";
  else if (lag >= BEHIND_MIN_DAYS) state = "behind";

  return { state, expected, doneThrough, total, lag, idleDays, catchingUp };
}
