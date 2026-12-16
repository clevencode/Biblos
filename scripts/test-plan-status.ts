/**
 * Planos: atraso, pausa, abandono e o cartão « Rattraper » (plano §4.3).
 * Uso: `npm run test:plan-status`.
 */
let fails = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) fails += 1;
}

const memory = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
  key: () => null,
  length: 0,
};

const { planStatus, lastPlanActivity } = await import("../src/features/reading-plans/domain/planStatus");
const nudges = await import("../src/features/reading-plans/domain/planNudges");
const progressApi = await import("../src/features/reading-plans/domain/planProgress");
const { planStartDay } = await import("../src/features/reading-plans/domain/planCalendar");
const { readingDay } = await import("../src/readingHabits");

const jours = Array.from({ length: 40 }, (_, i) => i + 1);
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const P = (p: Partial<import("../src/features/reading-plans/domain/planProgress").PlanProgress>) => ({
  startedAt: "2026-12-01",
  completedJours: [] as number[],
  ...p,
});

/* ——— Estado ——— */
{
  const s = planStatus(jours, P({ completedJours: range(1, 14), seen: "2026-12-15" }), "2026-12-15");
  check("em dia: dia 15 previsto, 14 feitos → sem atraso", s.state === "on_track" && s.expected === 15 && s.lag === 0);
  const ahead = planStatus(jours, P({ completedJours: range(1, 36), seen: "2026-12-15" }), "2026-12-15");
  check("adiantado (36 feitos no dia 15) → em dia", ahead.state === "on_track" && ahead.lag === 0 && ahead.doneThrough === 36);
  const behind = planStatus(jours, P({ completedJours: range(1, 10), seen: "2026-12-14" }), "2026-12-15");
  check("atraso de 4 dias → « behind »", behind.state === "behind" && behind.lag === 4, JSON.stringify(behind));
  const two = planStatus(jours, P({ completedJours: range(1, 12), seen: "2026-12-15" }), "2026-12-15");
  check("2 dias de atraso ainda não avisa", two.state === "on_track" && two.lag === 2);
  const hole = planStatus(jours, P({ completedJours: [...range(1, 5), ...range(7, 14)], seen: "2026-12-15" }), "2026-12-15");
  check("buraco no meio: conta só os seguidos desde o 1.º", hole.doneThrough === 5 && hole.lag === 9);
  const paused = planStatus(jours, P({ completedJours: range(1, 5), done: { 5: "2026-12-01" } }), "2026-12-16");
  check("15 dias sem atividade datada → « paused »", paused.state === "paused" && paused.idleDays === 15);
  const abandoned = planStatus(jours, P({ completedJours: [1], done: { 1: "2026-11-01" }, startedAt: "2026-11-01" }), "2026-12-05");
  check("34 dias sem atividade → « abandoned »", abandoned.state === "abandoned");
  const undated = planStatus(jours, P({ completedJours: [1, 2], startedAt: "2026-10-01" }), "2026-12-15");
  check("sem datas (progresso antigo): nunca « pausado/abandonado » por suposição", undated.idleDays === null && undated.state === "behind");
  const done = planStatus(jours, P({ completedJours: jours, done: { 40: "2026-11-01" } }), "2026-12-30");
  check("plano concluído → « done » (mesmo sem atividade recente)", done.state === "done");
  const future = planStatus(jours, P({ startedAt: "2026-12-20" }), "2026-12-15");
  check("início no futuro → dia 1, sem atraso", future.expected === 1 && future.lag === 0);
  check("última atividade = maior data (feitos ou aberto)", lastPlanActivity(P({ done: { 1: "2026-12-02", 2: "2026-12-05" }, seen: "2026-12-04" })) === "2026-12-05");
}

/* ——— Dia de início local (antes: dia UTC do ISO) ——— */
{
  const evening = new Date("2026-12-15T20:30:00"); // local
  check("início às 20h30 = esse dia local (não o dia UTC)", planStartDay(evening.toISOString()) === readingDay(evening) && readingDay(evening) === "2026-12-15");
  check("início à 1h conta para o dia anterior (viragem às 4h)", planStartDay(new Date("2026-12-16T01:00:00").toISOString()) === "2026-12-15");
  check("dia puro fica como está", planStartDay("2026-12-03") === "2026-12-03");
}

/* ——— Gatilhos ——— */
{
  const behind = planStatus(jours, P({ completedJours: range(1, 10), seen: "2026-12-14" }), "2026-12-15");
  const n = nudges.evaluatePlanNudge("p", behind, null, "2026-12-15", {});
  check("atraso ≥ 3 → cartão « behind » com o dia de retomada", n?.kind === "behind" && n.lag === 4 && n.doneThrough === 10);
  check("fechado hoje → não volta antes de 3 dias", nudges.evaluatePlanNudge("p", behind, null, "2026-12-17", { "p:behind": "2026-12-15" }) === null);
  check("…e volta ao 3.º dia", nudges.evaluatePlanNudge("p", behind, null, "2026-12-18", { "p:behind": "2026-12-15" })?.kind === "behind");
  check("cooldown é por plano", nudges.evaluatePlanNudge("q", behind, null, "2026-12-16", { "p:behind": "2026-12-15" }) !== null);
  const catching = { ...behind, catchingUp: true };
  check("rattrapage ativo → sem cartão", nudges.evaluatePlanNudge("p", catching, 4, "2026-12-15", {}) === null);
  check("rattrapage mas atraso piorou 2+ dias → avisa de novo", nudges.evaluatePlanNudge("p", { ...catching, lag: 6 }, 4, "2026-12-15", {})?.kind === "behind");
  const paused = planStatus(jours, P({ completedJours: range(1, 5), done: { 5: "2026-12-01" } }), "2026-12-16");
  const r = nudges.evaluatePlanNudge("p", paused, null, "2026-12-16", {});
  check("parado → cartão « Reprendre » com dias sem ler", r?.kind === "resume" && r.idleDays === 15);
  check("« Reprendre » fechado → 7 dias de espera", nudges.evaluatePlanNudge("p", paused, null, "2026-12-22", { "p:resume": "2026-12-16" }) === null);
  check("em dia → nada", nudges.evaluatePlanNudge("p", planStatus(jours, P({ completedJours: range(1, 14) }), "2026-12-15"), null, "2026-12-15", {}) === null);
  nudges.recordNudgeDecision("p", "behind", "2026-12-15");
  check("decisão gravada no histórico local", nudges.loadNudgeHistory()["p:behind"] === "2026-12-15");
}

/* ——— Ações sobre o progresso (nunca apagam dias concluídos) ——— */
{
  const today = readingDay(new Date());
  for (const j of range(1, 3)) progressApi.markJourComplete("plan-x", j);
  const after = progressApi.loadPlanProgress("plan-x")!;
  check("concluir grava a data do dia e a última atividade", after.done?.[3] === today && after.seen === today);
  progressApi.markJourComplete("plan-x", 3);
  check("reconcluir não muda a data original", progressApi.loadPlanProgress("plan-x")!.done?.[3] === today);

  const resumed = progressApi.reschedulePlanFrom("plan-x", 3, "2026-12-15");
  check("« Reprendre ici »: início deslocado → hoje = dia 4", resumed.startedAt === "2026-12-12" && planStatus(range(1, 10), resumed, "2026-12-15").expected === 4);
  check("« Reprendre ici » não apaga dias feitos", resumed.completedJours.join() === "1,2,3" && resumed.done?.[1] === today);

  progressApi.startPlanCatchUp("plan-x", 4, "2026-12-15");
  check("« Répartir » grava o rattrapage", progressApi.loadPlanProgress("plan-x")?.cu?.lag === 4);
  progressApi.endPlanCatchUp("plan-x");
  check("fim do rattrapage limpa o estado", !progressApi.loadPlanProgress("plan-x")?.cu && progressApi.loadPlanProgress("plan-x")!.completedJours.length === 3);
}

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
