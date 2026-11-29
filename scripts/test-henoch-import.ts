/**
 * Importação do Livre d'Hénoch (Martin, 1906): só o texto de leitura.
 * Fixture: páginas reais do texto digital — cap. I (notas etíopes, gregas e
 * comentário), XCI–XCIV (XCI, 12-17 impresso depois de XCIII) e CVI (coluna
 * latina intercalada).
 * Usage: npx tsx scripts/test-henoch-import.ts  (npm run test:henoch-import)
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  buildWordBook,
  joinLines,
  looksLatin,
  parseHenoch,
  readScanPages,
  stripNoteCalls,
} from "./import-henoch.ts";

const FIX = join(dirname(fileURLToPath(import.meta.url)), "fixtures/henoch/pages.txt");
const { book } = parseHenoch(readScanPages(readFileSync(FIX, "utf8")));
const ch = (n: number) => book.chapters.find((c) => c.chapter === n)!;
const nums = (n: number) => ch(n).verses.map((v) => v.number);
const contiguous = (n: number) => nums(n).every((v, i) => v === i + 1);
const allText = book.chapters.flatMap((c) => c.verses.map((v) => v.text)).join("\n");

// --- Cap. I: texto sem aparato ---
assert.equal(ch(1).heading, "Prédiction du jugement dernier.");
assert.ok(contiguous(1), `cap. I contínuo: ${nums(1)}`);
assert.match(ch(1).verses[0]!.text, /^Parole de bénédiction d'Hénoch, comment il bénit les élus/);
assert.match(ch(1).verses[0]!.text, /tandis que les justes seront sauvés\.$/, "restituição < > sem os sinais");
assert.match(ch(1).verses[2]!.text, /^C'est au sujet des élus que je parle/);
assert.ok(!/« Hénoch le sauveur|Début assez semblable|Deut\./.test(allText), "sem variantes nem comentário");

// --- XCI, 12-17 volta ao cap. XCI; XCIII contínuo ---
assert.deepEqual(nums(91), Array.from({ length: 19 }, (_, i) => i + 1), "XCI 1–19 com o bloco 12–17 no lugar");
assert.match(ch(91).verses[11]!.text, /^Et ensuite, il y aura une autre semaine/);
assert.match(ch(91).verses[17]!.text, /^Et maintenant je vais vous dire, ô mes enfants/);
assert.ok(contiguous(93), `cap. XCIII contínuo: ${nums(93)}`);
assert.ok(!/\|/.test(allText), "sem traços de coluna do OCR");
assert.ok(!/I G : «/.test(allText), "nota com « 1 » lido como « I » fora do texto");

// --- CVI: só a coluna francesa ---
assert.ok(contiguous(106), `cap. CVI contínuo: ${nums(106)}`);
assert.ok(nums(106).length >= 15);
assert.ok(!/\b(autem|ejus|quia|sicut|interpretatur|potest)\b/.test(ch(106).verses.map((v) => v.text).join(" ")), "sem latim");
assert.match(ch(106).verses[7]!.text, /il vint vers moi aux confins de la terre/);
assert.deepEqual(book.sections.map((s) => s.startChapter), [1, 91, 106]);

// --- Peças ---
const words = buildWordBook(["engendrons-nous", "peut-être", "pyebwa", "multiplies"]);
assert.equal(joinLines("se furent multi-", "pliés, il", words), "se furent multipliés, il", "palavra partida");
assert.equal(joinLines("et engendrons-", "nous des enfants", words), "et engendrons-nous des enfants", "composto pronominal");
assert.equal(joinLines("Moriso-", "Lewa", words), "Moriso-Lewa", "composto com maiúscula");
const ids = { digits: new Set(["1", "2"]), letters: new Set(["a", "h"]) };
assert.equal(stripNoteCalls("d'Hénoch 1, comment il bénit", ids), "d'Hénoch, comment il bénit");
assert.equal(stripNoteCalls("Il2 sortira de sa demeure", ids), "Il sortira de sa demeure");
assert.equal(stripNoteCalls("tous les méchants a et les impies", ids), "tous les méchants et les impies");
assert.equal(stripNoteCalls("le Dieu du monde marchera h de là", ids), "le Dieu du monde marchera de là");
assert.equal(stripNoteCalls("et il a vu la vision", ids), "et il a vu la vision", "« a » verbo fica");
assert.equal(stripNoteCalls("multipliés ; 2. et les anges", ids), "multipliés ; 2. et les anges", "versículo depois de pontuação fica");
assert.ok(looksLatin("Noe, qui interpretatur re-"));
assert.ok(!looksLatin("il me semble qu'il n'est pas"));

console.log(`test-henoch-import: ok (${book.chapters.length} capítulos no fixture, ${book.chapters.reduce((n, c) => n + c.verses.length, 0)} versículos)`);
