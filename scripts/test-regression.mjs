#!/usr/bin/env node
/**
 * Portão de não-regressão: tipos + todos os testes automáticos, em sequência.
 * Uso: `npm run test:regression` (skill `regression-test`).
 *
 * Corre tudo mesmo que um passo falhe (relatório completo) e sai com código 1
 * se algum falhar. Novos testes: acrescentar a `STEPS`.
 */
import { spawnSync } from "node:child_process";

const STEPS = [
  ["tipos (tsc)", "npx tsc -p tsconfig.json --noEmit"],
  ["passage-viewstate", "npm run -s test:passage-viewstate"],
  ["study-nav", "npm run -s test:study-nav"],
  ["bible-overlay", "npm run -s test:bible-overlay"],
  ["version-switch", "npm run -s test:version-switch"],
  ["verse-colors-theme", "npm run -s test:verse-colors-theme"],
  ["s21-search", "npm run -s test:s21-search"],
  ["share-card-layout", "npm run -s test:share-card-layout"],
  ["user-sync", "npm run -s test:user-sync"],
  ["dict-rebuild", "npm run -s test:dict-rebuild"],
  ["henoch-import", "npm run -s test:henoch-import"],
  ["henoch-integrity", "npm run -s test:henoch-integrity"],
  ["bible-audio", "npm run -s test:bible-audio"],
  ["mark-skip", "npm run -s test:mark-skip"],
  ["reader-bottom-scope", "npm run -s test:reader-bottom-scope"],
  ["reader-nav", "npm run -s test:reader-nav"],
  ["plan-passages", "npm run -s test:plan-passages"],
  ["ai-study", "npm run -s test:ai-study"],
  ["bible-study-api", "npm run -s test:bible-study-api"],
  ["bible-study-api", "npm run -s test:bible-study-api"],
];

const results = [];
for (const [name, command] of STEPS) {
  const started = Date.now();
  const run = spawnSync(command, { shell: true, encoding: "utf8" });
  const ok = run.status === 0;
  const ms = Date.now() - started;
  results.push({ name, ok, ms });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  (${(ms / 1000).toFixed(1)} s)`);
  if (!ok) {
    const output = `${run.stdout ?? ""}${run.stderr ?? ""}`.trim().split("\n");
    console.log(output.slice(-25).map((line) => `      ${line}`).join("\n"));
  }
}

const failed = results.filter((r) => !r.ok);
console.log(
  failed.length
    ? `\nREGRESSÃO: ${failed.length}/${results.length} falharam — ${failed.map((r) => r.name).join(", ")}`
    : `\nSEM REGRESSÃO: ${results.length}/${results.length} passaram`,
);
process.exit(failed.length ? 1 : 0);
