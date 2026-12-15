#!/usr/bin/env node
/**
 * Portão de não-regressão, proporcional à criticidade da mudança.
 *
 *   npm run test:regression           → portão completo (tsc + todos os testes)
 *   npm run test:changed              → só o que a mudança toca (ver abaixo)
 *   npm run test:changed -- --base origin/master
 *                                     → mudanças desde a master (antes do push)
 *   npm run test:changed -- --files src/a.ts,src/b.css
 *                                     → lista explícita (simular uma mudança)
 *
 * Modo seletivo (`--changed`), por nível de criticidade (skill
 * `regression-test`):
 *   - Crítica (servidor `api/`, sync/Firestore, auth, armazenamento, build,
 *     dependências, este runner) → portão completo.
 *   - Código (`.ts/.tsx/.mjs`) → tsc + os testes cujo grafo de imports chega a
 *     um ficheiro mudado (calculado a partir dos imports, sem mapa à mão) +
 *     testes ligados a dados mudados (`data/`, `public/bible*`, fixtures).
 *   - Só CSS / texto / docs → nenhum teste automático (dito no relatório).
 *
 * Os passos correm em paralelo (processos separados). Corre tudo mesmo que um
 * passo falhe (relatório completo) e sai com código 1 se algum falhar.
 * Novo teste: acrescentar a `STEPS` (entrada = ficheiro do teste).
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { cpus } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rel = (file) => path.relative(ROOT, file).split(path.sep).join("/");

/**
 * name · comando · ficheiro de entrada (para o grafo) · dados lidos em runtime
 * (regex de caminhos que, mudados, obrigam a correr o teste).
 */
const STEPS = [
  { name: "passage-viewstate", run: "test:passage-viewstate", entry: "scripts/test-passage-viewstate.ts" },
  { name: "study-nav", run: "test:study-nav", entry: "scripts/test-study-nav.ts" },
  { name: "bible-overlay", run: "test:bible-overlay", entry: "scripts/test-bible-overlay-controller.ts" },
  { name: "version-switch", run: "test:version-switch", entry: "scripts/test-version-switch.ts", data: [/^public\/bibles\//] },
  { name: "verse-colors-theme", run: "test:verse-colors-theme", entry: "scripts/test-verse-colors-theme.ts" },
  { name: "s21-search", run: "test:s21-search", entry: "scripts/test-s21-search-engine.ts" },
  { name: "share-card-layout", run: "test:share-card-layout", entry: "scripts/test-share-card-layout.ts" },
  { name: "user-sync", run: "test:user-sync", entry: "scripts/test-user-sync/test.ts", also: [/^scripts\/test-user-sync\//] },
  { name: "dict-rebuild", run: "test:dict-rebuild", entry: "scripts/test-dict-rebuild.ts", data: [/^public\/bibles\//, /^scripts\/fixtures\/dict-ocr\//] },
  { name: "henoch-import", run: "test:henoch-import", entry: "scripts/test-henoch-import.ts", data: [/^data\/bible\/apocrypha\//] },
  { name: "henoch-integrity", run: "test:henoch-integrity", entry: "scripts/test-henoch-integrity.ts", data: [/^data\/bible\/apocrypha\//, /^public\/bible\/apocrypha\//] },
  { name: "bible-audio", run: "test:bible-audio", entry: "scripts/test-bible-audio-catalog.ts" },
  { name: "mark-skip", run: "test:mark-skip", entry: "scripts/test-mark-skip.ts" },
  { name: "reader-bottom-scope", run: "test:reader-bottom-scope", entry: "scripts/test-reader-bottom-scope.ts" },
  { name: "reader-nav", run: "test:reader-nav", entry: "scripts/test-reader-nav.ts" },
  { name: "plan-passages", run: "test:plan-passages", entry: "scripts/test-plan-passages.ts" },
  { name: "ai-study", run: "test:ai-study", entry: "scripts/test-ai-study.ts" },
  { name: "flashcards", run: "test:flashcards", entry: "scripts/test-flashcards.ts" },
  { name: "bible-study-api", run: "test:bible-study-api", entry: "scripts/test-bible-study-api.mjs" },
  { name: "last-account", run: "test:last-account", entry: "scripts/test-last-account.ts" },
];

const TSC = { name: "tipos (tsc)", command: "npx tsc -p tsconfig.json --noEmit" };

/** Criticidade « Crítica »: mudança aqui → portão completo. */
const CRITICAL = [
  /^api\//,
  /^src\/features\/user-sync\//,
  /^src\/features\/(consumer|editorial)-auth\//,
  /^src\/lib\/firebase/,
  /^src\/services\/storage\//,
  /^firestore\.rules$/,
  /^package(-lock)?\.json$/,
  /^(vite|vitest)\.config\./,
  /^tsconfig/,
  /^vercel\.json$/,
  /^capacitor\.config\./,
  /^scripts\/test-regression\.mjs$/,
];

const CODE = /\.(ts|tsx|mjs|js|cjs)$/;

/* ------------------------------------------------------------ mudanças */

function git(args) {
  const out = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  return out.status === 0 ? out.stdout.split("\n").map((l) => l.trim()).filter(Boolean) : [];
}

/** Ficheiros mudados: trabalho por gravar (+ novos) ou, com --base, desde essa base. */
function changedFiles(base) {
  const files = base
    ? [...git(["diff", "--name-only", `${base}...HEAD`]), ...git(["diff", "--name-only", "HEAD"])]
    : [...git(["diff", "--name-only", "HEAD"])];
  files.push(...git(["ls-files", "--others", "--exclude-standard"]));
  return [...new Set(files)];
}

/* ------------------------------------------------------ grafo de imports */

const IMPORT_RE =
  /(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']/g;
const EXTS = ["", ".ts", ".tsx", ".mts", ".mjs", ".js", "/index.ts", "/index.tsx", "/index.mjs"];

function resolveImport(fromFile, spec) {
  if (!spec.startsWith(".")) return null;
  const base = path.resolve(path.dirname(fromFile), spec.replace(/^file:\/\//, ""));
  for (const ext of EXTS) {
    const candidate = base + ext;
    if (existsSync(candidate) && !candidate.endsWith(path.sep)) {
      try {
        readFileSync(candidate);
        return candidate;
      } catch {
        /* diretório */
      }
    }
  }
  return null;
}

/** Ficheiros (relativos à raiz) alcançáveis a partir da entrada do teste. */
function closure(entry) {
  const seen = new Set();
  const stack = [path.join(ROOT, entry)];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    let source = "";
    try {
      source = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    for (const match of source.matchAll(IMPORT_RE)) {
      const target = resolveImport(file, match[1] ?? match[2] ?? match[3]);
      if (target && !seen.has(target)) stack.push(target);
    }
  }
  return new Set([...seen].map(rel));
}

/* -------------------------------------------------------------- plano */

function plan(args) {
  if (!args.includes("--changed")) {
    return { level: "completo (pedido)", tsc: true, steps: STEPS, files: [] };
  }
  const baseIdx = args.indexOf("--base");
  const base = baseIdx >= 0 ? args[baseIdx + 1] : null;
  /* --files a,b: lista explícita (simular / pedir uma área). */
  const filesIdx = args.indexOf("--files");
  const files =
    filesIdx >= 0
      ? String(args[filesIdx + 1] ?? "").split(",").map((f) => f.trim()).filter(Boolean)
      : changedFiles(base);
  if (!files.length) return { level: "nada mudou", tsc: false, steps: [], files };

  const critical = files.filter((f) => CRITICAL.some((re) => re.test(f)));
  if (critical.length) {
    return {
      level: `crítica (${critical.slice(0, 3).join(", ")}${critical.length > 3 ? "…" : ""}) → portão completo`,
      tsc: true,
      steps: STEPS,
      files,
    };
  }

  const code = files.filter((f) => CODE.test(f) && !f.startsWith("scripts/test-"));
  const covered = new Set();
  const steps = STEPS.filter((step) => {
    const linked = files.some(
      (f) => f === step.entry || step.data?.some((re) => re.test(f)) || step.also?.some((re) => re.test(f)),
    );
    const reach = code.length ? closure(step.entry) : new Set();
    const hits = code.filter((f) => reach.has(f));
    hits.forEach((f) => covered.add(f));
    return linked || hits.length > 0;
  });
  const anyCode = code.length > 0 || files.some((f) => f.startsWith("scripts/test-"));
  return {
    level: anyCode ? "código → tsc + testes alcançados" : "sem código (CSS/texto/dados) → só testes ligados",
    tsc: anyCode,
    steps,
    files,
    /* Rastreio: código mudado que nenhum teste automático exercita. */
    uncovered: code.filter((f) => !covered.has(f)),
  };
}

/* ------------------------------------------------------------- execução */

function runStep(name, command) {
  return new Promise((resolve) => {
    const started = Date.now();
    let output = "";
    const child = spawn(command, { cwd: ROOT, shell: true });
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    child.on("close", (code) => {
      const ms = Date.now() - started;
      const ok = code === 0;
      console.log(`${ok ? "PASS" : "FAIL"}  ${name}  (${(ms / 1000).toFixed(1)} s)`);
      if (!ok) {
        console.log(output.trim().split("\n").slice(-25).map((l) => `      ${l}`).join("\n"));
      }
      resolve({ name, ok, ms });
    });
  });
}

async function runAll(jobs, concurrency) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      results.push(await runStep(job.name, job.command));
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  return results;
}

const args = process.argv.slice(2);
const chosen = plan(args);
const reportUncovered = () => {
  if (!chosen.uncovered?.length) return;
  console.log(
    `\nSEM COBERTURA AUTOMÁTICA (verificar pelo diff / à mão): ${chosen.uncovered.join(", ")}`,
  );
};
if (args.includes("--dry")) {
  console.log(`Criticidade: ${chosen.level}`);
  console.log(`Passos: ${[...(chosen.tsc ? ["tsc"] : []), ...chosen.steps.map((s) => s.name)].join(", ") || "nenhum"}`);
  reportUncovered();
  process.exit(0);
}
console.log(`Criticidade: ${chosen.level}`);
if (chosen.files.length) console.log(`Mudanças: ${chosen.files.length} ficheiro(s)`);

const jobs = [
  ...(chosen.tsc ? [TSC] : []),
  ...chosen.steps.map((step) => ({ name: step.name, command: `npm run -s ${step.run}` })),
];
if (!jobs.length) {
  console.log("\nSEM TESTES APLICÁVEIS: verificar pelo diff (CSS/texto) e dizer o que testar à mão.");
  process.exit(0);
}

reportUncovered();
const started = Date.now();
const concurrency = Math.max(2, cpus().length - 1);
const results = await runAll(jobs, concurrency);
const failed = results.filter((r) => !r.ok);
const total = ((Date.now() - started) / 1000).toFixed(1);
console.log(
  failed.length
    ? `\nREGRESSÃO: ${failed.length}/${results.length} falharam — ${failed.map((r) => r.name).join(", ")} (${total} s)`
    : `\nSEM REGRESSÃO: ${results.length}/${results.length} passaram (${total} s)`,
);
process.exit(failed.length ? 1 : 0);
