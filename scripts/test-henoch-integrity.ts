/**
 * Integridade do Livre d'Hénoch publicado (data/bible/apocrypha/eno-martin1906.json):
 * o ficheiro é exactamente o que a importação gravou (sha256 do manifesto),
 * a numeração é contínua e o texto não tem restos de OCR, aparato ou marcação.
 *
 *   npm run test:henoch-integrity
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { HenochBook } from "./import-henoch.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "data/bible/apocrypha/eno-martin1906.json");
const MANIFEST = join(ROOT, "data/bible/apocrypha/eno-martin1906.manifest.json");
const PUBLIC = join(ROOT, "public/bible/apocrypha/eno-martin1906.json");

type Manifest = {
  sha256: string;
  chapters: number;
  verses: number;
  versesPerChapter: Record<string, number>;
  reviewedExceptions: Record<string, string>;
};

const failures: string[] = [];
const fail = (msg: string) => failures.push(msg);

// Git em Windows (autocrlf) pode reescrever as quebras de linha: o hash é do texto com LF.
const lf = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const raw = lf(DATA);
const manifest = JSON.parse(readFileSync(MANIFEST, "utf8")) as Manifest;
const book = JSON.parse(raw) as HenochBook;

// 1. O ficheiro é o que a importação gravou.
const sha = createHash("sha256").update(raw, "utf8").digest("hex");
if (sha !== manifest.sha256) fail(`sha256 ${sha} ≠ manifesto ${manifest.sha256} (ficheiro editado à mão? correr henoch:import --write)`);
if (existsSync(PUBLIC) && lf(PUBLIC) !== raw) fail("public/bible/apocrypha/eno-martin1906.json desactualizado (correr stage-bible-assets)");

// 2. Estrutura: 108 capítulos 1..108, versículos 1..n sem falhas.
if (book.chapters.length !== manifest.chapters) fail(`capítulos ${book.chapters.length} ≠ ${manifest.chapters}`);
let verses = 0;
book.chapters.forEach((c, i) => {
  if (c.chapter !== i + 1) fail(`capítulo na posição ${i + 1} é ${c.chapter}`);
  if (!c.heading?.trim()) fail(`${c.chapter}: sem título`);
  c.verses.forEach((v, k) => {
    if (v.number !== k + 1) fail(`${c.chapter}: versículo na posição ${k + 1} é ${v.number}`);
    if (!v.text.trim()) fail(`${c.chapter}:${v.number}: vazio`);
  });
  verses += c.verses.length;
  const expected = manifest.versesPerChapter[String(c.chapter)];
  if (c.verses.length !== expected) fail(`${c.chapter}: ${c.verses.length} versículos ≠ manifesto ${expected}`);
});
if (verses !== manifest.verses) fail(`versículos ${verses} ≠ ${manifest.verses}`);

// 3. Texto limpo.
const BANNED: Record<string, RegExp> = {
  aparato: /\bmss?\.|manque dans|Dillmann|\bCharles\b|Flemming|éthiopien porte|le grec porte|\bcf\.|Cf\./u,
  marcação: /\{\{|\}\}|\[\[|<ref|'''|@@|<\/?\w+/,
  "título de capítulo": /\bCHAPITRE\b/,
  latim: /\b(autem|ejus|quia|sicut|interpretatur|potest|filius|enim|dixit|natus)\b/,
  "pontuação colada": /[,;:!?][\p{L}]|\.(?=\p{Ll})/u,
  "letra solta": /\s[b-km-xz]\s/,
};
// Algarismos no texto: só nas excepções revistas do manifesto.
const DIGITS: Record<string, RegExp> = {
  "algarismo na palavra": /\p{L}\d|\d\p{L}/u,
  "número solto": /(^|\s)\d{1,2}(?=[\s,;:.!?»)]|$)/u,
};
for (const c of book.chapters) {
  for (const v of c.verses) {
    const ref = `${c.chapter}:${v.number}`;
    for (const [name, re] of Object.entries(BANNED)) {
      const m = v.text.match(re);
      if (m) fail(`${ref}: ${name} « ${m[0]} »`);
    }
    if (ref in manifest.reviewedExceptions) continue;
    for (const [name, re] of Object.entries(DIGITS)) {
      const m = v.text.match(re);
      if (m) fail(`${ref}: ${name} « ${m[0].trim()} »`);
    }
  }
}

if (failures.length) {
  console.error(`✗ Hénoch: ${failures.length} problema(s)`);
  for (const f of failures.slice(0, 40)) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ Hénoch íntegro: ${book.chapters.length} capítulos, ${verses} versículos, sha256 ${sha.slice(0, 12)}…`);
