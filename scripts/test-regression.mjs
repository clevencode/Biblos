#!/usr/bin/env node
/**
 * Portão de não-regressão, orientado às áreas de negócio do app e proporcional
 * à criticidade (skill `regression-test` §3.1). Lógica pura em
 * `regression-plan.mjs` (testada); aqui só IO e execução.
 *
 *   npm run test:regression           → portão completo (tsc + todos os testes)
 *   npm run test:changed              → o que a mudança exige (ver abaixo)
 *   npm run test:changed -- --base origin/master
 *                                     → mudanças desde a master (antes do push)
 *   npm run test:changed -- --files src/a.ts,src/b.css --dry
 *                                     → simular uma mudança (sem correr)
 *   npm run test:coverage             → mapa de cobertura por área de negócio
 *
 * Modo seletivo (`--changed`):
 *   - Cada ficheiro → área de negócio (IA, sync, auth, leitor, planos…) e a sua
 *     criticidade; módulo com formato sincronizado → Crítica.
 *   - Crítica / Alta → portão completo. Média / Baixa → tsc + os testes cujo
 *     grafo de imports chega ao código mudado (+ testes ligados a dados).
 *   - Relatório: áreas tocadas, regras validadas em jogo (validated.md),
 *     sinais obrigatórios por nível, código sem cobertura por área.
 *
 * Testes novos entram sozinhos: basta o script `test:<nome>` no package.json
 * (ficheiro de teste sem script → aviso). Passos correm em paralelo; corre
 * tudo mesmo que um falhe e sai com código 1 se algum falhar.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { cpus } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SIGNALS,
  coverageByArea,
  discoverSteps,
  orphanTests,
  parseValidated,
  planChange,
  rulesFor,
} from "./regression-plan.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rel = (file) => path.relative(ROOT, file).split(path.sep).join("/");

const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
const discovered = discoverSteps(pkg.scripts);
const STEPS = discovered.steps;

const TSC = { name: "tipos (tsc)", command: "npx tsc -p tsconfig.json --noEmit" };
const SYNCED_REGISTRY = "src/features/user-sync/data/syncedStores.ts";
const VALIDATED = ".cursor/skills/regression-test/validated.md";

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

/** Módulos importados diretamente pelo registo da sync = formato sincronizado. */
function syncedModules() {
  const file = path.join(ROOT, SYNCED_REGISTRY);
  const out = new Set();
  let source = "";
  try {
    source = readFileSync(file, "utf8");
  } catch {
    return out;
  }
  for (const match of source.matchAll(IMPORT_RE)) {
    const target = resolveImport(file, match[1] ?? match[2] ?? match[3]);
    if (target && !rel(target).startsWith("src/features/user-sync/")) out.add(rel(target));
  }
  return out;
}

const reachCache = new Map();
const reachOf = (entry) => {
  if (!reachCache.has(entry)) reachCache.set(entry, closure(entry));
  return reachCache.get(entry);
};

function plan(args) {
  if (!args.includes("--changed")) {
    return { level: "completo (pedido)", full: true, tsc: true, steps: STEPS, files: [], areas: [], uncovered: [] };
  }
  const baseIdx = args.indexOf("--base");
  const base = baseIdx >= 0 ? args[baseIdx + 1] : null;
  const filesIdx = args.indexOf("--files");
  const files =
    filesIdx >= 0
      ? String(args[filesIdx + 1] ?? "").split(",").map((f) => f.trim()).filter(Boolean)
      : changedFiles(base);
  return planChange({ files, steps: STEPS, reachOf, synced: syncedModules() });
}

/* ------------------------------------------------------------ relatório */

const short = (text, n = 96) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

function reportPlan(chosen) {
  if (!chosen.areas?.length) {
    console.log(`Criticidade: ${chosen.level}`);
    return;
  }
  const rules = parseValidated(existsSync(path.join(ROOT, VALIDATED)) ? readFileSync(path.join(ROOT, VALIDATED), "utf8") : "");
  console.log(`Criticidade: ${chosen.level} → ${chosen.full ? "portão completo" : chosen.tsc ? "tsc + testes alcançados" : "só testes ligados"}`);
  console.log(`Mudanças: ${chosen.files.length} ficheiro(s) em ${chosen.areas.length} área(s) de negócio`);
  for (const { area, level, files, reasons } of chosen.areas) {
    const why = reasons.size ? ` — ${[...reasons].join(", ")}` : "";
    console.log(`  • ${area.label} [${level}${why}] · ${files.length} ficheiro(s)`);
    const atRisk = rulesFor(area, rules);
    if (atRisk.length) {
      console.log(`      regras validadas em jogo: ${atRisk.length} (validated.md · ${area.tags.join("/")}); últimas:`);
      for (const r of atRisk.slice(-3)) console.log(`        - ${r.date} · ${short(r.text)}`);
    }
  }
  console.log(`Sinais obrigatórios (${chosen.level}): ${SIGNALS[chosen.level] ?? "—"}`);
  if (chosen.full && chosen.reached) {
    console.log(`Testes que alcançam a mudança: ${chosen.reached.map((s) => s.name).join(", ") || "nenhum"}`);
  }
  if (chosen.uncovered?.length) {
    console.log("\nSEM COBERTURA AUTOMÁTICA (verificar pelo diff / à mão e dizer na resposta):");
    for (const { area } of chosen.areas) {
      const mine = chosen.uncovered.filter((f) => chosen.areas.find((a) => a.area === area).files.includes(f));
      if (mine.length) console.log(`  ${area.label}: ${mine.join(", ")}`);
    }
  }
}

function reportHealth() {
  const testFiles = readdirSync(path.join(ROOT, "scripts")).map((f) => `scripts/${f}`);
  const orphans = orphanTests(testFiles, STEPS);
  if (orphans.length) console.log(`AVISO: teste sem script test:* (não corre no portão): ${orphans.join(", ")}`);
  for (const d of discovered.duplicates) console.log(`AVISO: ${d.script} corre o mesmo ficheiro que ${d.same} (contado uma vez)`);
  for (const u of discovered.unparsed) console.log(`AVISO: ${u} sem ficheiro de entrada reconhecível (acrescentar a STEP_OVERRIDES)`);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mjs)$/.test(name) && !/\.d\.ts$/.test(name)) out.push(rel(p));
  }
  return out;
}

function reportCoverage() {
  const reached = new Set(STEPS.flatMap((s) => [...reachOf(s.entry)]));
  const code = ["src", "api"].flatMap((d) => walk(path.join(ROOT, d)));
  console.log(`Cobertura por área de negócio (${STEPS.length} testes):\n`);
  for (const row of coverageByArea(code, reached)) {
    const pct = Math.round((100 * row.covered) / row.total);
    console.log(`${row.area.label.padEnd(36)} ${String(row.covered).padStart(3)}/${String(row.total).padEnd(3)} ${String(pct).padStart(3)}%  [${row.area.level}]`);
    const names = row.logic.map((f) => f.replace(/^.*\//, ""));
    const more = names.length > 12 ? ` … (+${names.length - 12})` : "";
    if (names.length) console.log(`    lógica sem teste: ${names.slice(0, 12).join(", ")}${more}`);
  }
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
reportHealth();
if (args.includes("--coverage")) {
  reportCoverage();
  process.exit(0);
}
const chosen = plan(args);
reportPlan(chosen);
if (args.includes("--dry")) {
  console.log(`Passos: ${[...(chosen.tsc ? ["tsc"] : []), ...chosen.steps.map((s) => s.name)].join(", ") || "nenhum"}`);
  process.exit(0);
}

const jobs = [
  ...(chosen.tsc ? [TSC] : []),
  ...chosen.steps.map((step) => ({ name: step.name, command: `npm run -s ${step.run}` })),
];
if (!jobs.length) {
  console.log("\nSEM TESTES APLICÁVEIS: verificar pelo diff (CSS/texto) e dizer o que testar à mão.");
  process.exit(0);
}

console.log("");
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
