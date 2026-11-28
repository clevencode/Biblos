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
  verseSwatchCheckInk,
  resolveVerseMarkColor,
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

// CTA « Marquer » / ✓ du swatch : encre lisible (WCAG AA 4.5:1) pour toute couleur.
for (const theme of ["light", "dark"] as const) {
  for (const hex of [...VERSE_COLORS.map((c) => c.hex), "#4066b8", "#90a6d6", "#d1007f", "#2563eb", "#ffd400"]) {
    const tone = verseActionTone(hex, theme);
    const r = contrastRatio(tone.fill, tone.ink);
    assert.ok(r >= 4.5, `${theme} ${hex}: CTA ${tone.ink} sur ${tone.fill} = ${r.toFixed(2)}:1`);
  }
}
assert.equal(verseActionTone("#4066b8", "light").ink, "#1c1c1c", "bleu moyen → encre sombre (avant : blanc à 2.5:1)");
assert.equal(verseSwatchCheckInk("#0d1117"), "#ffffff");
assert.equal(verseSwatchCheckInk("#ffd400"), "#0d1117");

console.log("test-verse-colors-theme: ok");
