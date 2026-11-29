/**
 * Copia os textos bíblicos de data/bible → public/bible para o Vite embutir
 * no dist/APK. Fonte única: data/bible (não duplicar no git).
 *  - s21: obrigatório;
 *  - apocrypha: só os .json de leitura (versão « Apocryphes »).
 */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "data", "bible", "s21");
const DEST = join(ROOT, "public", "bible", "s21");

if (!existsSync(SRC)) {
  console.error("stage-bible-assets: missing", SRC);
  process.exit(1);
}

if (existsSync(DEST)) {
  rmSync(DEST, { recursive: true, force: true });
}
mkdirSync(dirname(DEST), { recursive: true });
cpSync(SRC, DEST, { recursive: true });
console.log("OK: staged S21 bible assets → public/bible/s21");

const APOC_SRC = join(ROOT, "data", "bible", "apocrypha");
const APOC_DEST = join(ROOT, "public", "bible", "apocrypha");
if (existsSync(APOC_DEST)) rmSync(APOC_DEST, { recursive: true, force: true });
if (existsSync(APOC_SRC)) {
  mkdirSync(APOC_DEST, { recursive: true });
  const files = readdirSync(APOC_SRC).filter((name) => name.endsWith(".json") && !name.endsWith(".manifest.json"));
  for (const name of files) cpSync(join(APOC_SRC, name), join(APOC_DEST, name));
  console.log(`OK: staged apocrypha → public/bible/apocrypha (${files.length})`);
}
