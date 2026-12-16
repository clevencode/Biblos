/**
 * Gatilhos de UX dos planos (plano §4.3): quando mostrar o cartão
 * « Rattraper » / « Reprendre », com tempo de espera após recusa e no máximo
 * um cartão por sessão. Avaliador puro + histórico local (não sincronizado:
 * a recusa é uma preferência deste aparelho, como no plano).
 */
import type { PlanStatus } from "./planStatus";

export type PlanNudgeKind = "behind" | "resume";

export type PlanNudge = {
  kind: PlanNudgeKind;
  planId: string;
  lag: number;
  doneThrough: number;
  idleDays: number | null;
};

/** `planId:kind` → último dia (AAAA-MM-DD) em que o leitor fechou o cartão. */
export type NudgeHistory = Record<string, string>;

export const BEHIND_COOLDOWN_DAYS = 3;
export const RESUME_COOLDOWN_DAYS = 7;
/** Rattrapage ativo: só volta a avisar se o atraso piorar este tanto. */
const CATCH_UP_SLACK = 2;

const DAY_MS = 86_400_000;
const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);

export function evaluatePlanNudge(
  planId: string,
  status: PlanStatus,
  catchUpLag: number | null,
  today: string,
  history: NudgeHistory,
): PlanNudge | null {
  let kind: PlanNudgeKind | null = null;
  if (status.state === "paused" || status.state === "abandoned") kind = "resume";
  else if (status.state === "behind") {
    const worse = catchUpLag === null || status.lag >= catchUpLag + CATCH_UP_SLACK;
    if (!status.catchingUp || worse) kind = "behind";
  }
  if (!kind) return null;
  const dismissed = history[`${planId}:${kind}`];
  const cooldown = kind === "behind" ? BEHIND_COOLDOWN_DAYS : RESUME_COOLDOWN_DAYS;
  if (dismissed && dayNumber(today) - dayNumber(dismissed) < cooldown) return null;
  return { kind, planId, lag: status.lag, doneThrough: status.doneThrough, idleDays: status.idleDays };
}

const HISTORY_KEY = "biblos-plan-nudges";

export function loadNudgeHistory(): NudgeHistory {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "{}") as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    return Object.fromEntries(
      Object.entries(raw as Record<string, unknown>).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  } catch {
    return {};
  }
}

/** Grava a decisão do leitor (fechar, reprendre, répartir) → começa o cooldown. */
export function recordNudgeDecision(planId: string, kind: PlanNudgeKind, today: string): void {
  try {
    const history = loadNudgeHistory();
    history[`${planId}:${kind}`] = today;
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    /* sem armazenamento: o cartão pode voltar na próxima sessão */
  }
}
