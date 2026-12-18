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

/* Conjuntos de versículos (« 16, 18, 21 »): um só passo, todos os versículos. */
{
  const { passageVerses } = await import("../src/features/reading-plans/domain/passageFocus");
  const { formatReadingTimeLabel } = await import("../src/features/reading-plans/domain/planReadingEstimates");
  const { isPassageRef } = await import("../src/youversion/usfm");
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  check(
    "conjunto do mesmo capítulo fica UMA passagem (não só o 1.º versículo)",
    same(dayPassageRefs("Jean 3:16, 18, 21"), ["Jean 3:16, 18, 21"]) &&
      same(dayPassageRefs("Romains 8:28, 31-39"), ["Romains 8:28, 31-39"]) &&
      same(dayPassageRefs("Matthieu 5:3-12, 14; Psaume 23"), ["Matthieu 5:3-12, 14", "Psaume 23"]),
  );
  check(
    "« ; » e outro capítulo continuam a separar passagens",
    same(dayPassageRefs("Jean 3:16; 3:18"), ["Jean 3:16", "Jean 3:18"]) &&
      same(dayPassageRefs("Jean 3:16, 4:2"), ["Jean 3:16", "Jean 4:2"]),
  );
  check(
    "versículos a destacar: plage com « : », conjunto, capítulo inteiro",
    same(passageVerses("Jean 3:16-18")?.verses, [16, 17, 18]) &&
      same(passageVerses("Jean 3:16, 18, 21")?.verses, [16, 18, 21]) &&
      same(passageVerses("Romains 8:28, 31-33")?.verses, [28, 31, 32, 33]) &&
      passageVerses("Romains 8:28, 31-33")?.start === 28 &&
      passageVerses("Romains 8:28, 31-33")?.end === 33 &&
      passageVerses("Psaume 23")?.verses === null &&
      passageVerses("texte libre") === null,
  );
  check(
    "conjunto é referência válida (abre no leitor) e conta todos os versículos",
    isPassageRef("Jean 3:16, 18, 21") &&
      isPassageRef("Romains 8:28, 31-39") &&
      formatReadingTimeLabel(["Jean 3:16, 18, 21"]) === formatReadingTimeLabel(["Jean 3:16-18"]),
  );
}

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
