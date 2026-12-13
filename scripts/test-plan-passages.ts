/** Skips da leitura de plano em dias com várias passagens. Uso: `npm run test:plan-passages`. */
import {
  dayPassageRefs,
  planPassageCursor,
  type PlanDayStep,
} from "../src/features/reading-plans/domain/planSteps";

let fails = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) fails += 1;
}
const step = (jour: number, passage: string): PlanDayStep => ({
  jour,
  passage,
  etapeName: "Étape",
  etapeOrder: 1,
});
const steps = [
  step(1, "Jean 15:1-5"),
  step(2, "Jean 16:33; Romains 8:35-37"),
  step(3, "Psaume 23"),
];

check(
  "dia com duas passagens: separa as duas",
  JSON.stringify(dayPassageRefs(steps[1]!.passage)) ===
    JSON.stringify(["Jean 16:33", "Romains 8:35-37"]),
);

let c = planPassageCursor(steps, 1, null);
check("abre na 1.ª passagem do dia", c.refIndex === 0 && c.refCount === 2);
check("› na 1.ª: vai para a 2.ª do MESMO dia", c.nextInDay === "Romains 8:35-37");
check(
  "‹ na 1.ª: última passagem do dia anterior",
  c.prev?.stepIndex === 0 && c.prev.ref === "Jean 15:1-5",
);

c = planPassageCursor(steps, 1, "Romains 8:35-37");
check("› na última passagem: fecha o dia (sem seguinte no dia)", c.nextInDay === null);
check("‹ na 2.ª: volta à 1.ª do mesmo dia", c.prev?.stepIndex === 1 && c.prev.ref === "Jean 16:33");

c = planPassageCursor(steps, 2, null);
check(
  "‹ no dia seguinte: entra pela ÚLTIMA passagem do dia multi-passagem",
  c.prev?.stepIndex === 1 && c.prev.ref === "Romains 8:35-37",
);
check("dia de uma passagem: sem seguinte no dia", c.nextInDay === null && c.refCount === 1);

c = planPassageCursor(steps, 0, null);
check("1.ª passagem do plano: sem ‹", c.prev === null);
check("foco desconhecido: cai na 1.ª", planPassageCursor(steps, 1, "Marc 1").refIndex === 0);

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
