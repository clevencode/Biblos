/**
 * Portão de não-regressão orientado ao negócio (`regression-plan.mjs`):
 * descoberta de testes, áreas, criticidade (incl. dado sincronizado), regras
 * validadas em jogo — e invariantes do próprio repositório (nenhum teste fica
 * fora do portão, nenhuma regra validada fica sem área).
 * Uso: npm run test:regression-plan
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AREAS,
  areaOf,
  coverageByArea,
  discoverSteps,
  fileLevel,
  maxLevel,
  orphanTests,
  parseValidated,
  planChange,
  rulesFor,
} from "./regression-plan.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let n = 0;
const test = (name, fn) => {
  fn();
  n++;
  console.log(`ok  ${name}`);
};

/* ------------------------------------------------------------ descoberta */

test("descoberta: test:* do package.json viram passos (portão e mapa excluídos)", () => {
  const { steps, duplicates, unparsed } = discoverSteps({
    dev: "vite",
    "test:regression": "node scripts/test-regression.mjs",
    "test:changed": "node scripts/test-regression.mjs --changed",
    "test:coverage": "node scripts/test-regression.mjs --coverage",
    "test:novo": "tsx scripts/test-novo.ts",
    "test:api": "node scripts/test-api.mjs --flag",
    "test:alias": "tsx scripts/test-novo.ts",
    "test:estranho": "bash run.sh",
  });
  assert.deepEqual(steps.map((s) => [s.name, s.entry]), [
    ["novo", "scripts/test-novo.ts"],
    ["api", "scripts/test-api.mjs"],
  ]);
  assert.deepEqual(duplicates, [{ script: "test:alias", same: "test:novo" }]);
  assert.deepEqual(unparsed, ["test:estranho"]);
});

test("descoberta: exceções (entrada real da user-sync, dados lidos em runtime)", () => {
  const { steps } = discoverSteps({
    "test:user-sync": "node scripts/test-user-sync/run.mjs",
    "test:henoch-import": "tsx scripts/test-henoch-import.ts",
  });
  assert.equal(steps[0].entry, "scripts/test-user-sync/test.ts");
  assert.ok(steps[0].also.some((re) => re.test("scripts/test-user-sync/mock-firestore.ts")));
  assert.ok(steps[1].data.some((re) => re.test("data/bible/apocrypha/henoch.json")));
});

test("smoke test do arranque ligado a qualquer mudança no app ou no build", () => {
  const { steps } = discoverSteps({ "test:boot": "node scripts/test-boot.mjs" });
  const boot = steps[0];
  const p = planChange({ files: ["src/components/Topbar.tsx", "src/index.css"], steps, reachOf: () => new Set() });
  assert.deepEqual(p.steps.map((s) => s.name), ["boot"]);
  for (const f of ["index.html", "public/bible/s21/books/Gen.json", "vite.config.ts", "src/main.tsx"]) {
    assert.ok(boot.also.some((re) => re.test(f)), f);
  }
  assert.ok(!boot.also.some((re) => re.test("docs/x.md")));
});

test("órfãos: ficheiro de teste sem script é apanhado", () => {
  const { steps } = discoverSteps({ "test:a": "tsx scripts/test-a.ts", "test:user-sync": "node scripts/test-user-sync/run.mjs" });
  assert.deepEqual(
    orphanTests(["scripts/test-a.ts", "scripts/test-b.ts", "scripts/test-regression.mjs", "scripts/test-user-sync/test.ts", "scripts/build.mjs"], steps),
    ["scripts/test-b.ts"],
  );
});

/* ------------------------------------------------------ áreas de negócio */

test("áreas: cada ficheiro cai na área de negócio certa", () => {
  const cases = {
    "api/bible-study.mjs": "servidor",
    "src/features/user-sync/data/userDataSync.ts": "sync",
    "firestore.rules": "sync",
    "src/features/consumer-auth/data/lastAccount.ts": "auth",
    "src/services/storage/StorageAdapter.ts": "armazenamento",
    "package.json": "build",
    "scripts/regression-plan.mjs": "build",
    "src/features/ai-study/presentation/StudyThread.tsx": "ia",
    "src/features/flashcards/domain/fsrs.ts": "cartoes",
    "src/features/reading-plans/domain/planProgress.ts": "planos",
    "src/bibleAudioControls.ts": "audio",
    "src/verseMarks.ts": "marcas",
    "src/bible/verseNotes.ts": "marcas",
    "src/bible/verseSearchEngine.ts": "pesquisa",
    "src/shareVerseCard.ts": "partilha",
    "src/boot/hideSplash.ts": "arranque",
    "src/bible/passageRepository.ts": "leitor",
    "src/hooks/useReaderFullscreen.ts": "leitor",
    "public/bibles/s21/gen.json": "dados-biblicos",
    "src/i18n/uiCopy.ts": "textos",
    ".cursor/skills/regression-test/validated.md": "docs",
    "scripts/test-ai-study.ts": "docs",
    "src/index.css": "ui",
    "src/components/ShellPageTopbar.tsx": "ui",
    "README": "outro",
  };
  for (const [file, id] of Object.entries(cases)) assert.equal(areaOf(file).id, id, file);
});

test("criticidade: dado sincronizado é Crítica fora da pasta da sync", () => {
  const synced = new Set(["src/features/ai-study/data/conversationStore.ts"]);
  assert.equal(fileLevel("src/features/ai-study/data/conversationStore.ts", synced).level, "Crítica");
  assert.equal(fileLevel("src/features/ai-study/data/revealLatest.ts", synced).level, "Alta");
  assert.equal(fileLevel("src/i18n/uiCopy.ts", synced).level, "Baixa");
  assert.equal(maxLevel(["Baixa", "Alta", "Média"]), "Alta");
});

/* ---------------------------------------------------------------- plano */

const STEPS = [
  { name: "ia", entry: "scripts/test-ia.ts" },
  { name: "leitor", entry: "scripts/test-leitor.ts" },
  { name: "dados", entry: "scripts/test-dados.ts", data: [/^public\/bibles\//] },
];
const REACH = {
  "scripts/test-ia.ts": new Set(["scripts/test-ia.ts", "src/features/ai-study/data/store.ts", "src/i18n/uiCopy.ts"]),
  "scripts/test-leitor.ts": new Set(["scripts/test-leitor.ts", "src/components/Topbar.tsx"]),
  "scripts/test-dados.ts": new Set(["scripts/test-dados.ts"]),
};
const reachOf = (e) => REACH[e] ?? new Set();

test("plano: Média → tsc + só os testes alcançados; sem cobertura listado por área", () => {
  const p = planChange({ files: ["src/components/Topbar.tsx", "src/components/Outro.tsx", "src/index.css"], steps: STEPS, reachOf });
  assert.equal(p.level, "Média");
  assert.equal(p.full, false);
  assert.equal(p.tsc, true);
  assert.deepEqual(p.steps.map((s) => s.name), ["leitor"]);
  assert.deepEqual(p.uncovered, ["src/components/Outro.tsx"]);
  assert.deepEqual(p.areas.map((a) => a.area.id), ["ui"]);
});

test("plano: Alta (fluxo IA) → portão completo, mas diz que testes alcançam", () => {
  const p = planChange({ files: ["src/features/ai-study/data/store.ts"], steps: STEPS, reachOf });
  assert.equal(p.level, "Alta");
  assert.equal(p.full, true);
  assert.equal(p.steps.length, 3);
  assert.deepEqual(p.reached.map((s) => s.name), ["ia"]);
});

test("plano: módulo sincronizado → Crítica com o motivo", () => {
  const synced = new Set(["src/features/ai-study/data/store.ts"]);
  const p = planChange({ files: ["src/features/ai-study/data/store.ts", "src/i18n/uiCopy.ts"], steps: STEPS, reachOf, synced });
  assert.equal(p.level, "Crítica");
  assert.equal(p.areas[0].level, "Crítica");
  assert.ok([...p.areas[0].reasons][0].includes("sincronizado"));
  assert.equal(p.areas.at(-1).area.id, "textos");
});

test("plano: só texto/i18n → Baixa; só dados → testes ligados aos dados", () => {
  const texto = planChange({ files: ["src/i18n/uiCopy.ts"], steps: STEPS, reachOf });
  assert.equal(texto.level, "Baixa");
  assert.deepEqual(texto.steps.map((s) => s.name), ["ia"]);
  const docs = planChange({ files: ["docs/x.md"], steps: STEPS, reachOf });
  assert.equal(docs.tsc, false);
  assert.deepEqual(docs.steps, []);
  const dados = planChange({ files: ["public/bibles/s21/gen.json"], steps: STEPS, reachOf });
  assert.equal(dados.full, true); /* texto bíblico = Alta */
  assert.deepEqual(dados.reached.map((s) => s.name), ["dados"]);
  assert.equal(planChange({ files: [], steps: STEPS, reachOf }).level, "nada mudou");
});

test("regras validadas: parse e regras em jogo pela etiqueta da área", () => {
  const rules = parseValidated(
    "# t\n- 2026-12-01 · IA · a · abc\n  - 2026-12-02 · alterado a pedido: x\n- 2026-12-03 · auth · b\n- 2026-12-04 · IA · c\n",
  );
  assert.equal(rules.length, 3);
  assert.deepEqual(rulesFor(areaOf("api/x.mjs"), rules).map((r) => r.text), ["a · abc", "c"]);
  assert.deepEqual(rulesFor(areaOf("src/features/consumer-auth/x.ts"), rules).map((r) => r.text), ["b"]);
});

test("cobertura por área: separa lógica sem teste de UI sem teste", () => {
  const rows = coverageByArea(
    ["src/features/ai-study/data/a.ts", "src/features/ai-study/data/b.ts", "src/features/ai-study/presentation/C.tsx"],
    new Set(["src/features/ai-study/data/a.ts"]),
  );
  assert.equal(rows[0].covered, 1);
  assert.deepEqual(rows[0].logic, ["src/features/ai-study/data/b.ts"]);
  assert.deepEqual(rows[0].ui, ["src/features/ai-study/presentation/C.tsx"]);
});

/* ------------------------------------------- invariantes do repositório */

test("repositório: todo teste tem script e corre no portão; sem duplicados", () => {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const { steps, duplicates, unparsed } = discoverSteps(pkg.scripts);
  assert.deepEqual(unparsed, []);
  assert.deepEqual(duplicates, []);
  for (const s of steps) assert.ok(existsSync(path.join(ROOT, s.entry)), `entrada em falta: ${s.entry}`);
  const files = readdirSync(path.join(ROOT, "scripts")).map((f) => `scripts/${f}`);
  assert.deepEqual(orphanTests(files, steps), []);
  assert.ok(steps.some((s) => s.name === "regression-plan"), "este teste está no portão");
});

test("repositório: cada etiqueta de validated.md pertence a uma área de negócio", () => {
  const rules = parseValidated(readFileSync(path.join(ROOT, ".cursor/skills/regression-test/validated.md"), "utf8"));
  assert.ok(rules.length > 30);
  const tags = new Set(AREAS.flatMap((a) => a.tags));
  const orphanTags = [...new Set(rules.map((r) => r.tag))].filter((t) => !tags.has(t));
  assert.deepEqual(orphanTags, [], "etiqueta sem área: acrescentar a AREAS[].tags");
});

console.log(`\n${n} testes do plano de regressão passaram`);
