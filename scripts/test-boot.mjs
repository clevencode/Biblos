/**
 * Smoke test do arranque (o pior erro possível é um ecrã branco).
 * Servidor de dev do Vite + Chromium headless, a 360px:
 *   1. 1.º arranque (sem dados), claro: o logo sai, o capítulo aparece,
 *      sem erros na página/consola nem overflow horizontal;
 *   2. o mesmo em escuro;
 *   3. retoma o lugar: capítulo seguinte → recarregar → mesmo capítulo;
 *   4. dados locais corrompidos: TODAS as chaves que o app gravou em 1–3
 *      (descobertas, não listadas à mão) passam a lixo → o app arranca na
 *      mesma, sem exceções.
 * Uso: npm run test:boot
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("FALHA: o Playwright não está disponível — o smoke test do arranque não pode correr.");
  process.exit(1);
}

const BOOT_MS = 20_000;
const SPLASH_AFTER_CONTENT_MS = 4_000;
const failures = [];
let passed = 0;
const check = (name, ok, detail = "") => {
  if (ok) {
    passed++;
    console.log(`PASS ${name}`);
  } else {
    failures.push(name);
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
};

const server = await createServer({
  root: ROOT,
  logLevel: "silent",
  server: { port: 0, strictPort: false, hmr: false },
});
await server.listen();
const { port } = server.httpServer.address();
const URL_ROOT = `http://localhost:${port}/`;
const browser = await chromium.launch();

/** Abre o app num contexto e recolhe erros; `storage` pré-carrega localStorage. */
async function boot(context, label) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto(URL_ROOT, { waitUntil: "load" });
  const verses = await page
    .waitForSelector("[data-verse]", { timeout: BOOT_MS })
    .then(() => page.locator("[data-verse]").count())
    .catch(() => 0);
  const splashGone = await page
    /* Regra validada: o logo sai com o 1.º conteúdo (não pelo teto de 10 s). */
    .waitForFunction(() => !document.getElementById("boot-splash"), null, { timeout: SPLASH_AFTER_CONTENT_MS })
    .then(() => true)
    .catch(() => false);
  await page.waitForTimeout(800); /* efeitos pós-arranque (sync, índice, áudio) */
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  return { page, label, verses, splashGone, overflow, errors };
}

function expectHealthy(r) {
  check(`${r.label}: capítulo visível`, r.verses > 0, `${r.verses} versículos`);
  check(`${r.label}: logo sai com o 1.º conteúdo`, r.splashGone);
  check(`${r.label}: sem erros`, r.errors.length === 0, r.errors.slice(0, 3).join(" | "));
  check(`${r.label}: sem overflow horizontal a 360px`, !r.overflow);
}

const chapterLabel = (page) =>
  page.locator("button[aria-label^='Chapitre suivant']").first().getAttribute("aria-label").catch(() => null);

try {
  const viewport = { width: 360, height: 760 };

  /* 1 + 3 + recolha das chaves gravadas */
  const ctx = await browser.newContext({ viewport, colorScheme: "light" });
  const first = await boot(ctx, "1.º arranque (claro)");
  expectHealthy(first);

  try {
    const before = await chapterLabel(first.page);
    /* Um logo preso por cima bloqueia o toque: falha em 5 s com motivo. */
    await first.page.locator("button[aria-label^='Chapitre suivant']").last().click({ timeout: 5_000 });
    await first.page.waitForFunction(
      (prev) => document.querySelector("button[aria-label^='Chapitre suivant']")?.getAttribute("aria-label") !== prev,
      before,
      { timeout: 10_000 },
    ).catch(() => {});
    const moved = await chapterLabel(first.page);
    await first.page.waitForTimeout(600); /* prefs gravadas */
    await first.page.reload({ waitUntil: "load" });
    await first.page.waitForSelector("[data-verse]", { timeout: BOOT_MS }).catch(() => {});
    const resumed = await chapterLabel(first.page);
    check("retoma o lugar após recarregar", Boolean(moved) && moved !== before && resumed === moved, `${before} → ${moved} → ${resumed}`);
  } catch (err) {
    check("retoma o lugar após recarregar", false, String(err?.message ?? err).split("\n")[0]);
  }

  const keys = await first.page.evaluate(() => Object.keys(localStorage));
  await ctx.close();

  /* 2 */
  const dark = await browser.newContext({ viewport, colorScheme: "dark" });
  expectHealthy(await boot(dark, "1.º arranque (escuro)"));
  await dark.close();

  /* 4 */
  check("chaves locais descobertas para corromper", keys.length >= 3, `${keys.length}`);
  const corrupt = await browser.newContext({ viewport, colorScheme: "light" });
  await corrupt.addInitScript((list) => {
    if (sessionStorage.getItem("biblos-boot-test-seeded")) return;
    sessionStorage.setItem("biblos-boot-test-seeded", "1");
    for (const key of list) localStorage.setItem(key, "{corrompido");
  }, keys);
  const broken = await boot(corrupt, `dados corrompidos (${keys.length} chaves)`);
  check(`${broken.label}: capítulo visível`, broken.verses > 0);
  check(`${broken.label}: logo sai com o 1.º conteúdo`, broken.splashGone);
  check(
    `${broken.label}: sem exceções`,
    !broken.errors.some((e) => e.startsWith("pageerror")),
    broken.errors.slice(0, 3).join(" | "),
  );
  await corrupt.close();
} catch (err) {
  check("cenários do arranque sem exceção", false, String(err?.message ?? err).split("\n")[0]);
} finally {
  await browser.close();
  await server.close();
}

console.log(failures.length ? `\nFALHOU: ${failures.length} (${failures.join("; ")})` : `\n${passed} verificações do arranque passaram`);
process.exit(failures.length ? 1 : 0);
