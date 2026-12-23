/**
 * Texto em estatuto: estilo e layout puros (sem canvas).
 * Usage: npm run test:share-status
 */
import assert from "node:assert/strict";
import {
  contrastRatio,
  DEFAULT_STATUS_STYLE,
  layoutStatusText,
  nextOf,
  parseStatusStyle,
  STATUS_ALIGNS,
  STATUS_COLORS,
  STATUS_FIT_MIN,
  STATUS_FONTS,
  STATUS_INNER_W,
  STATUS_MAX_TEXT_H,
  STATUS_SIZE_MAX,
  STATUS_SIZE_MIN,
  statusTextColor,
  statusTextFromVerses,
  wrapStatusText,
} from "../src/shareStatusLayout.ts";

/** Medidor falso: cada carácter = 0,5 × px. */
const measure = (text: string, px: number) => Array.from(text).length * px * 0.5;

// Quebra: respeita mudanças de linha e linhas vazias; nunca passa da largura.
{
  const lines = wrapStatusText("a b\n\nc", measure, 100, STATUS_INNER_W);
  assert.deepEqual(lines, ["a b", "", "c"]);
  const long = "mot ".repeat(60).trim();
  const wrapped = wrapStatusText(long, measure, 80, STATUS_INNER_W);
  assert.ok(wrapped.length > 1);
  for (const l of wrapped) assert.ok(measure(l, 80) <= STATUS_INNER_W, `linha larga: ${l}`);
  assert.equal(wrapped.join(" "), long, "nenhuma palavra perdida");
  // Palavra maior que a caixa parte-se por letras.
  const huge = "x".repeat(80);
  const parts = wrapStatusText(huge, measure, 80, STATUS_INNER_W);
  assert.equal(parts.join(""), huge);
  for (const l of parts) assert.ok(measure(l, 80) <= STATUS_INNER_W);
}

// Ajuste: texto curto fica no tamanho escolhido; longo encolhe até caber.
{
  const short = layoutStatusText("Dieu est amour.", measure, 90, 1.3);
  assert.equal(short.px, 90);
  assert.ok(short.fits);
  const text = "Car Dieu a tant aimé le monde qu’il a donné son Fils unique. ".repeat(6);
  const fit = layoutStatusText(text, measure, 120, 1.3);
  assert.ok(fit.px < 120, "encolheu");
  assert.ok(fit.fits);
  assert.ok(fit.height <= STATUS_MAX_TEXT_H);
  const tooLong = layoutStatusText("palavra ".repeat(800), measure, 80, 1.3);
  assert.equal(tooLong.px, STATUS_FIT_MIN);
  assert.equal(tooLong.fits, false);
}

// Cor do texto: o melhor contraste, sempre ≥ 4,5 (legível) com a paleta.
for (const c of STATUS_COLORS) {
  const fg = statusTextColor(c.bg);
  assert.ok(contrastRatio(c.bg, fg) >= 4.5, `${c.id}: contraste ${contrastRatio(c.bg, fg).toFixed(2)}`);
}
assert.equal(statusTextColor("#F8F5EE"), "#141413");
assert.equal(statusTextColor("#141413"), "#FFFFFF");

// Estilo guardado: válido passa, estranho volta ao padrão, tamanho limitado.
assert.deepEqual(parseStatusStyle(null), DEFAULT_STATUS_STYLE);
assert.deepEqual(parseStatusStyle({ color: "nope", font: "comic", align: "justify", size: "x" }), DEFAULT_STATUS_STYLE);
assert.deepEqual(parseStatusStyle({ color: "wine", font: "display", align: "left", size: 999 }), {
  color: "wine",
  font: "display",
  align: "left",
  size: STATUS_SIZE_MAX,
});
assert.equal(parseStatusStyle({ size: 1 }).size, STATUS_SIZE_MIN);

// Toques cíclicos (fonte, alinhamento).
assert.equal(nextOf(STATUS_ALIGNS, "center"), "left");
assert.equal(nextOf(STATUS_ALIGNS, "right"), "center");
assert.equal(nextOf(STATUS_FONTS, STATUS_FONTS.at(-1)!), STATUS_FONTS[0]);
assert.equal(new Set(STATUS_FONTS.map((f) => f.id)).size, STATUS_FONTS.length);

// Texto inicial: versículos corridos + referência; vazio sem versículos.
assert.equal(
  statusTextFromVerses([{ text: " Car Dieu  a tant aimé\n le monde " }, { text: "afin que" }], "Jean 3.16-17"),
  "Car Dieu a tant aimé le monde afin que\n\nJean 3.16-17",
);
assert.equal(statusTextFromVerses([], ""), "");

console.log("TODOS OK");
