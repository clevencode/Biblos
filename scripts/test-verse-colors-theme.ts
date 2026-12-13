/**
 * Résolution de couleur de marquage selon le thème.
 * Usage: npx tsx scripts/test-verse-colors-theme.ts
 */
import assert from "node:assert/strict";
import {
  VERSE_COLORS,
  contrastRatio,
  hexToHsv,
  verseActionTone,
  verseColorHue,
  resolveVerseMarkColor,
  TONAL_INK_MIN_CONTRAST,
  themeMaxSaturation,
  themeTargetValue,
} from "../src/verseColors.ts";

const vividPink = "#d1007f";

/** Tolérance RGB↔HSV (quantification 8 bits). */
const EPS = 0.02;

{
  const dark = resolveVerseMarkColor(vividPink, "dark");
  const { s, v } = hexToHsv(dark);
  assert.ok(
    s <= themeMaxSaturation("dark") + EPS,
    `dark S ${s} should be ≤ ${themeMaxSaturation("dark")}`,
  );
  assert.ok(
    Math.abs(v - themeTargetValue("dark")) < EPS,
    `dark V ${v} should ≈ ${themeTargetValue("dark")}`,
  );
  assert.notEqual(dark.toLowerCase(), vividPink.toLowerCase());
}

{
  const light = resolveVerseMarkColor(vividPink, "light");
  const { s, v } = hexToHsv(light);
  assert.ok(s <= themeMaxSaturation("light") + EPS);
  assert.ok(Math.abs(v - themeTargetValue("light")) < EPS);
  assert.ok(
    v < hexToHsv(resolveVerseMarkColor(vividPink, "dark")).v,
    "light target V should be lower than dark",
  );
}

{
  const once = resolveVerseMarkColor(vividPink, "dark");
  const twice = resolveVerseMarkColor(once, "dark");
  assert.equal(twice, once, "resolve must be idempotent for a theme");
}

{
  const once = resolveVerseMarkColor("#2563eb", "light");
  assert.equal(resolveVerseMarkColor(once, "light"), once);
}

// Ida e volta entre temas: a saturação relativa não se perde (marca feita no
// escuro e vista no claro recupera a saturação do claro, e vice-versa).
for (const hex of ["#d1007f", "#2563eb", "#4066b8", "#90a6d6", "#e8b923"]) {
  const dark = resolveVerseMarkColor(hex, "dark");
  const light = resolveVerseMarkColor(dark, "light");
  const back = resolveVerseMarkColor(light, "dark");
  const rel = (c: string, t: "light" | "dark") => hexToHsv(c).s / themeMaxSaturation(t);
  assert.ok(Math.abs(rel(dark, "dark") - rel(light, "light")) < EPS, `${hex}: relativa escuro → claro`);
  assert.ok(Math.abs(hexToHsv(back).s - hexToHsv(dark).s) < EPS, `${hex}: escuro → claro → escuro`);
  assert.ok(Math.abs(hexToHsv(back).h - hexToHsv(dark).h) < 1.5, `${hex}: matiz preservada`);
}

// Roda (V = 1, S relativa): o bordo dá o máximo do tema; o meio, metade.
for (const theme of ["light", "dark"] as const) {
  const edge = hexToHsv(resolveVerseMarkColor("#ff0000", theme)).s;
  const mid = hexToHsv(resolveVerseMarkColor("#ff8080", theme)).s;
  assert.ok(Math.abs(edge - themeMaxSaturation(theme)) < EPS, `${theme}: bordo da roda`);
  assert.ok(Math.abs(mid - themeMaxSaturation(theme) * 0.498) < EPS, `${theme}: meio da roda`);
}

// Marcador tonal: tinta da MESMA matiz do fundo, escura, nunca abaixo de AA.
for (const theme of ["light", "dark"] as const) {
  for (const hex of [...VERSE_COLORS.map((c) => c.hex), "#4066b8", "#90a6d6", "#d1007f", "#2563eb", "#ffd400"]) {
    const tone = verseActionTone(hex, theme);
    const r = contrastRatio(tone.fill, tone.ink);
    assert.ok(r >= TONAL_INK_MIN_CONTRAST, `${theme} ${hex}: tinta ${tone.ink} sur ${tone.fill} = ${r.toFixed(2)}:1`);
    const fillHsv = hexToHsv(tone.fill);
    const inkHsv = hexToHsv(tone.ink);
    const dh = Math.abs(((fillHsv.h - inkHsv.h + 540) % 360) - 180);
    assert.ok(dh < 6, `${theme} ${hex}: matiz da tinta ${inkHsv.h.toFixed(0)} ≠ fundo ${fillHsv.h.toFixed(0)}`);
    assert.ok(inkHsv.v < 0.45, `${theme} ${hex}: tinta tonal deve ser escura (V ${inkHsv.v.toFixed(2)})`);
  }
}

// Nome da família (a11y): estável entre temas — a matiz é preservada.
for (const theme of ["light", "dark"] as const) {
  assert.equal(verseColorHue(resolveVerseMarkColor("#2563eb", theme)), "blue", `${theme} azul`);
  assert.equal(verseColorHue(resolveVerseMarkColor("#2e9e3a", theme)), "green", `${theme} verde`);
}

console.log("test-verse-colors-theme: ok");
