/**
 * Layout puro do cartão de partilha (sem canvas).
 * Usage: npm run test:share-card-layout
 */
import assert from "node:assert/strict";
import {
  hiddenRange,
  planShareCard,
  SHARE_TEXT_BASE_PX,
  SHARE_TEXT_MIN_PX,
  shareCardTitle,
  verseRanges,
  type ShareCardFormat,
  type ShareCardVerse,
} from "../src/shareVerseImage.ts";

assert.equal(verseRanges([16]), "16");
assert.equal(verseRanges([16, 17, 18]), "16-18");
assert.equal(verseRanges([16, 18]), "16, 18");
assert.equal(verseRanges([1, 2, 3, 5, 7, 8]), "1-3, 5, 7-8");
assert.equal(verseRanges([18, 16]), "16, 18");

assert.equal(shareCardTitle("Jean", 3, [16]), "Jean 3.16");
assert.equal(shareCardTitle("Jean", 3, [16, 17, 18]), "Jean 3.16-18");
assert.equal(shareCardTitle("Jean", 3, [16, 18]), "Jean 3.16, 18");
assert.equal(shareCardTitle("Jan", "1", [1]), "Jan 1.1");

/** heightAt(px, n) = n * px * 4 — medidor linear falso. */
const heightAt = (px: number, n: number) => n * px * 4;

function rooms(map: Partial<Record<ShareCardFormat, number>>) {
  return (f: ShareCardFormat) => map[f] ?? 0;
}

{
  const plan = planShareCard(1, heightAt, rooms({ square: 300, portrait: 800, story: 1600 }));
  assert.equal(plan.format, "square");
  assert.equal(plan.size, SHARE_TEXT_BASE_PX);
  assert.equal(plan.shown, 1);
}

{
  const plan = planShareCard(3, heightAt, rooms({ square: 300, portrait: 800, story: 1600 }));
  assert.equal(plan.format, "portrait");
  assert.equal(plan.size, SHARE_TEXT_BASE_PX);
  assert.equal(plan.shown, 3);
}

{
  const plan = planShareCard(13, heightAt, rooms({ square: 300, portrait: 800, story: 1600 }));
  assert.equal(plan.format, "story");
  assert.equal(plan.size, SHARE_TEXT_MIN_PX);
  // 13 * 39 * 4 = 2028 > 1600; 10 * 39 * 4 = 1560 ≤ 1600
  assert.equal(plan.shown, 10);
}

{
  // Cabe no story a 63 sem encolher.
  const plan = planShareCard(5, heightAt, rooms({ square: 100, portrait: 100, story: 2000 }));
  assert.equal(plan.format, "story");
  assert.equal(plan.size, SHARE_TEXT_BASE_PX);
  assert.equal(plan.shown, 5);
}

{
  // Encolhe só o necessário: 4*63*4=1008 > 700; cabe a 43.5 (4*43.5*4=696).
  const plan = planShareCard(4, heightAt, rooms({ square: 0, portrait: 0, story: 700 }));
  assert.equal(plan.format, "story");
  assert.equal(plan.size, 43.5);
  assert.equal(plan.shown, 4);
  assert.ok(plan.size < SHARE_TEXT_BASE_PX);
  assert.ok(plan.size > SHARE_TEXT_MIN_PX);
}

const verses: ShareCardVerse[] = Array.from({ length: 13 }, (_, i) => ({
  number: i + 1,
  text: `v${i + 1}`,
}));
assert.equal(hiddenRange(verses, 6), "7-13");
assert.equal(hiddenRange(verses, 12), "13");
assert.equal(hiddenRange(verses, 13), "");
assert.equal(hiddenRange(verses.slice(0, 3), 1), "2-3");

console.log("test-share-card-layout: ok");
