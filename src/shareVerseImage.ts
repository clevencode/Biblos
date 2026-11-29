/**
 * Imagem de partilha do versículo (PNG, canvas) = o leitor em miniatura.
 * Especificação e decisões: docs/plans/share-verse-image.md.
 *
 *  - Título da seleção na fonte de leitura (sem legenda), traço fino.
 *  - Versículos na fonte de leitura, com o estilo da seleção: realce da cor de
 *    cada versículo (todos marcados) ou sublinhado do leitor.
 *  - Tema, alinhamento e exibição (versets / paragraphes) do leitor.
 *  - Formato automático 1:1 → 4:5 → 9:16 (máximo); no story a letra encolhe e,
 *    no limite, ficam só versículos inteiros (sem esbatido).
 *  - Marca BIBLOS em Unbounded 900.
 * As funções de layout são puras (testáveis em Node); o desenho usa canvas.
 */
import type { BibleDisplayMode, BibleTextAlign } from "./typography/bibleLayout";
import { adaptVerseColorForTheme } from "./verseColors";

export type ShareCardTheme = "light" | "dark";
export type ShareCardFormat = "square" | "portrait" | "story";

export type ShareCardVerse = {
  number: number;
  text: string;
  /** Cor da marca guardada (bruta); sem marca → null. */
  markHex?: string | null;
};

export type VerseShareImageInput = {
  /** Título do livro como no leitor (ex.: « Jean », « Jan »). */
  bookTitle: string;
  chapter: string | number;
  verses: readonly ShareCardVerse[];
  theme: ShareCardTheme;
  /** `font-family` CSS da fonte de leitura (bibleFontOption(id).cssFamily). */
  fontFamily: string;
  lineHeight: number;
  align: BibleTextAlign;
  display: BibleDisplayMode;
  /** Língua do texto (hifenização não se aplica no canvas; só metadado). */
  lang?: string;
  /** Texto do rodapé quando ficam versículos de fora (i18n do chamador). */
  moreLabel: (hidden: number, range: string) => string;
};

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHTS: Readonly<Record<ShareCardFormat, number>> = {
  square: 1080,
  portrait: 1350,
  story: 1920,
};
export const SHARE_FORMAT_ORDER: readonly ShareCardFormat[] = ["square", "portrait", "story"];

/** Texto: 63 px a 1080 (21 px no ecrã de 360); mínimo legível 39 px (13 px). */
export const SHARE_TEXT_BASE_PX = 63;
export const SHARE_TEXT_MIN_PX = 39;
const SHARE_TEXT_STEP_PX = 1.5;

/* Medidas a 1080 (= laboratório × 3). */
const PAD_TOP = 84;
const PAD_X = 66;
const PAD_BOTTOM = 60;
const HEADER_PAD_Y = 54;
const TITLE_PX = 84;
const TITLE_LINE = 1.15;
const RULE_PX = 3;
const BODY_PAD_Y = 54;
const FOOTER_PAD_TOP = 36;
const BRAND_PX = 45;
const NOTE_PX = 33;
const VERSE_GAP_EM = 0.45;
const NUM_SCALE = 0.62;
const NUM_GAP_EM = 0.25;
const UI_FONT = '"Outfit Variable", Outfit, "Segoe UI", system-ui, sans-serif';
const BRAND_FONT = 'Unbounded, "Archivo Black", "Arial Black", sans-serif';

// ---------------------------------------------------------------------------
// Puras (sem DOM)
// ---------------------------------------------------------------------------

/** « 16 », « 16-18 », « 16, 18 », « 1-3, 5 » — intervalos contíguos. */
export function verseRanges(numbers: readonly number[]): string {
  const sorted = [...numbers].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j++;
    parts.push(i === j ? `${sorted[i]}` : `${sorted[i]}-${sorted[j]}`);
    i = j + 1;
  }
  return parts.join(", ");
}

/** Título do cartão: « Jean 3.16-18 ». */
export function shareCardTitle(
  bookTitle: string,
  chapter: string | number,
  numbers: readonly number[],
): string {
  return `${bookTitle} ${chapter}.${verseRanges(numbers)}`;
}

export type ShareCardPlan = {
  format: ShareCardFormat;
  /** Tamanho do texto (px a 1080). */
  size: number;
  /** Quantos versículos (a partir do primeiro) cabem inteiros. */
  shown: number;
};

/**
 * Formato, tamanho e versículos visíveis.
 * `heightAt(px, n)` = altura do texto com os n primeiros versículos a px.
 * `roomFor(f)` = espaço útil para o texto no formato f.
 */
export function planShareCard(
  verseCount: number,
  heightAt: (px: number, count: number) => number,
  roomFor: (format: ShareCardFormat) => number,
): ShareCardPlan {
  const all = Math.max(1, verseCount);
  const format =
    SHARE_FORMAT_ORDER.find((f) => heightAt(SHARE_TEXT_BASE_PX, all) <= roomFor(f)) ?? "story";
  const room = roomFor(format);
  let size = SHARE_TEXT_BASE_PX;
  while (size > SHARE_TEXT_MIN_PX && heightAt(size, all) > room) {
    size = Math.max(SHARE_TEXT_MIN_PX, size - SHARE_TEXT_STEP_PX);
  }
  let shown = all;
  while (shown > 1 && heightAt(size, shown) > room) shown--;
  return { format, size, shown };
}

/** Rodapé: intervalo dos versículos que ficaram de fora (« 7-13 », « 21 »). */
export function hiddenRange(verses: readonly ShareCardVerse[], shown: number): string {
  return verseRanges(verses.slice(shown).map((v) => v.number));
}

// ---------------------------------------------------------------------------
// Cores do tema (tokens de src/index.css)
// ---------------------------------------------------------------------------

type Palette = { bg: string; text: string; title: string; meta: string; rule: string; underline: string };

function parseColor(value: string): [number, number, number] | null {
  const v = value.trim();
  let m = v.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const n = parseInt(m[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = v.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  m = v.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
  if (m) return [Number(m[1]) * 255, Number(m[2]) * 255, Number(m[3]) * 255];
  return null;
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("")}`;
}

/** color-mix(in srgb, a p%, b). */
function mix(a: string, b: string, p: number): string {
  const ca = parseColor(a);
  const cb = parseColor(b);
  if (!ca || !cb) return a;
  return toHex([0, 1, 2].map((i) => ca[i]! * p + cb[i]! * (1 - p)) as [number, number, number]);
}

/** Cor resolvida de uma variável CSS do tema (ex.: --accent é um color-mix). */
function resolveCssColor(varName: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const probe = document.createElement("span");
  probe.style.color = `var(${varName}, ${fallback})`;
  probe.style.display = "none";
  document.body.appendChild(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  const rgb = parseColor(resolved);
  return rgb ? toHex(rgb) : fallback;
}

function paletteFor(theme: ShareCardTheme): Palette {
  const ink = "#0d1117";
  const paper = "#ffffff";
  const accent = resolveCssColor("--accent", theme === "dark" ? "#8b949e" : "#57606a");
  if (theme === "dark") {
    const text = "#f0f6fc";
    return { bg: ink, text, title: "#eaeaea", meta: "#8e929b", rule: "#2a2d35", underline: mix(accent, text, 0.55) };
  }
  return {
    bg: paper,
    text: ink,
    title: ink,
    meta: mix(ink, paper, 0.55),
    rule: mix(ink, paper, 0.14),
    underline: mix(accent, ink, 0.55),
  };
}

function rgba(hex: string, alpha: number): string {
  const c = parseColor(hex) ?? [196, 165, 116];
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${alpha})`;
}

// ---------------------------------------------------------------------------
// Layout de texto (canvas measureText)
// ---------------------------------------------------------------------------

type Token = { kind: "num" | "word"; text: string; verse: number; width: number };
type Line = {
  tokens: Token[];
  /** Largura natural (sem justificação). */
  width: number;
  /** Última linha do parágrafo (não se justifica). */
  last: boolean;
  /** Fim de versículo no modo « versets » (espaço antes da linha seguinte). */
  paraEnd: boolean;
};

function fontSpec(weight: number, px: number, family: string): string {
  return `${weight} ${px}px ${family}`;
}

/** Espaço antes de `t` na mesma linha. */
function gapBetween(prev: Token | undefined, t: Token, space: number, numGap: number): number {
  if (!prev) return 0;
  if (prev.kind === "num") return numGap;
  return t.kind === "num" ? space * 1.4 : space;
}

/** Quebra os versículos em linhas a `px` (parágrafo = versículo ou texto todo). */
function layoutText(
  ctx: CanvasRenderingContext2D,
  verses: readonly ShareCardVerse[],
  px: number,
  input: Pick<VerseShareImageInput, "fontFamily" | "display">,
  maxWidth: number,
): { lines: Line[]; space: number; numGap: number } {
  ctx.font = fontSpec(400, px, input.fontFamily);
  const space = ctx.measureText(" ").width;
  const numGap = px * NUM_GAP_EM;
  const paragraphs: ShareCardVerse[][] =
    input.display === "verses" ? verses.map((v) => [v]) : [verses.slice()];

  const lines: Line[] = [];
  paragraphs.forEach((para, pi) => {
    const tokens: Token[] = [];
    for (const v of para) {
      ctx.font = fontSpec(600, px * NUM_SCALE, input.fontFamily);
      tokens.push({ kind: "num", text: String(v.number), verse: v.number, width: ctx.measureText(String(v.number)).width });
      ctx.font = fontSpec(400, px, input.fontFamily);
      for (const word of v.text.split(/\s+/).filter(Boolean)) {
        tokens.push({ kind: "word", text: word, verse: v.number, width: ctx.measureText(word).width });
      }
    }
    let cur: Token[] = [];
    let width = 0;
    const push = (last: boolean) => {
      if (cur.length) lines.push({ tokens: cur, width, last, paraEnd: false });
      cur = [];
      width = 0;
    };
    for (const t of tokens) {
      const gap = gapBetween(cur.at(-1), t, space, numGap);
      if (cur.length && width + gap + t.width > maxWidth) {
        // O número do versículo nunca fica sozinho no fim da linha: desce com a palavra.
        const carry = cur.at(-1)!.kind === "num" && cur.length > 1 ? cur.pop()! : null;
        if (carry) width -= carry.width + gapBetween(cur.at(-1), carry, space, numGap);
        push(false);
        if (carry) {
          cur = [carry];
          width = carry.width;
        }
      }
      width += gapBetween(cur.at(-1), t, space, numGap) + t.width;
      cur.push(t);
    }
    push(true);
    if (input.display === "verses" && pi < paragraphs.length - 1) lines.at(-1)!.paraEnd = true;
  });
  return { lines, space, numGap };
}

function textHeight(lines: readonly Line[], px: number, lineHeight: number): number {
  const gaps = lines.filter((l) => l.paraEnd).length;
  return lines.length * px * lineHeight + gaps * px * VERSE_GAP_EM;
}

/** Quebra o título (pode ocupar 2 linhas em livros de nome longo). */
function wrapTitle(ctx: CanvasRenderingContext2D, title: string, maxWidth: number): string[] {
  const words = title.split(" ");
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(next).width > maxWidth) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------

async function ensureShareFonts(fontFamily: string): Promise<void> {
  await import("@fontsource/unbounded/900.css");
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([
    document.fonts.load(fontSpec(400, 40, fontFamily)),
    document.fonts.load(fontSpec(600, 40, fontFamily)),
    document.fonts.load(fontSpec(700, 40, fontFamily)),
    document.fonts.load(fontSpec(900, 40, BRAND_FONT)),
    document.fonts.load(fontSpec(500, 40, UI_FONT)),
  ]).catch(() => undefined);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

export async function renderVerseShareImage(input: VerseShareImageInput): Promise<Blob> {
  await ensureShareFonts(input.fontFamily);
  const verses = input.verses.filter((v) => v.text.trim());
  if (!verses.length) throw new Error("Aucun verset à partager");
  const palette = paletteFor(input.theme);
  const marked = verses.every((v) => v.markHex);
  const W = SHARE_CARD_WIDTH;
  const innerW = W - PAD_X * 2;

  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("Canvas indisponible");

  // Altura fixa do resto do cartão (título com todos os versículos).
  measure.font = fontSpec(700, TITLE_PX, input.fontFamily);
  const fullTitle = shareCardTitle(input.bookTitle, input.chapter, verses.map((v) => v.number));
  const titleLinesAll = wrapTitle(measure, fullTitle, innerW);
  const chromeFor = (titleLines: number) =>
    PAD_TOP +
    HEADER_PAD_Y * 2 +
    titleLines * TITLE_PX * TITLE_LINE +
    RULE_PX +
    BODY_PAD_Y * 2 +
    RULE_PX +
    FOOTER_PAD_TOP +
    Math.max(BRAND_PX, NOTE_PX) +
    PAD_BOTTOM;
  const chrome = chromeFor(titleLinesAll.length);
  const roomFor = (f: ShareCardFormat) => SHARE_CARD_HEIGHTS[f] - chrome;
  const heightAt = (px: number, count: number) =>
    textHeight(layoutText(measure, verses.slice(0, count), px, input, innerW).lines, px, input.lineHeight);

  const plan = planShareCard(verses.length, heightAt, roomFor);
  const shownVerses = verses.slice(0, plan.shown);
  const hidden = verses.length - plan.shown;
  const H = SHARE_CARD_HEIGHTS[plan.format];

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");
  ctx.textBaseline = "alphabetic";

  // Fundo
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  // Título (descreve os versículos mostrados)
  ctx.font = fontSpec(700, TITLE_PX, input.fontFamily);
  ctx.fillStyle = palette.title;
  const title = shareCardTitle(input.bookTitle, input.chapter, shownVerses.map((v) => v.number));
  const titleLines = wrapTitle(ctx, title, innerW);
  let y = PAD_TOP + HEADER_PAD_Y;
  for (const line of titleLines) {
    y += TITLE_PX * TITLE_LINE;
    ctx.fillText(line, PAD_X, y - TITLE_PX * 0.27);
  }
  y += HEADER_PAD_Y;
  ctx.fillStyle = palette.rule;
  ctx.fillRect(PAD_X, y, innerW, RULE_PX);
  const bodyTop = y + RULE_PX + BODY_PAD_Y;

  // Rodapé
  const footerRuleY = H - PAD_BOTTOM - Math.max(BRAND_PX, NOTE_PX) - FOOTER_PAD_TOP - RULE_PX;
  const bodyBottom = footerRuleY - BODY_PAD_Y;

  // Texto (centrado na vertical quando sobra espaço)
  const px = plan.size;
  const lh = px * input.lineHeight;
  const { lines, space, numGap } = layoutText(ctx, shownVerses, px, input, innerW);
  const blockH = textHeight(lines, px, input.lineHeight);
  let lineTop = bodyTop + Math.max(0, (bodyBottom - bodyTop - blockH) / 2);
  const markOf = new Map(shownVerses.map((v) => [v.number, v.markHex ?? null]));

  for (const line of lines) {
    const baseline = lineTop + lh / 2 + px * 0.32;
    // Justificado: distribui o que sobra pelos espaços (não na última linha do parágrafo).
    const gaps = line.tokens.slice(1).filter((_, i) => line.tokens[i]!.kind !== "num").length;
    const extra = input.align === "justify" && !line.last && gaps > 0 ? (innerW - line.width) / gaps : 0;
    // Posições
    const xs: number[] = [];
    let x = PAD_X;
    line.tokens.forEach((t, i) => {
      if (i > 0) {
        const prev = line.tokens[i - 1]!;
        x += gapBetween(prev, t, space, numGap) + (prev.kind === "num" ? 0 : extra);
      }
      xs.push(x);
      x += t.width;
    });
    // Runs de palavras do mesmo versículo nesta linha (realce / sublinhado).
    const runs: { verse: number; x0: number; x1: number }[] = [];
    line.tokens.forEach((t, i) => {
      if (t.kind !== "word") return;
      const last = runs.at(-1);
      if (last && last.verse === t.verse && line.tokens[i - 1]?.kind === "word") last.x1 = xs[i]! + t.width;
      else runs.push({ verse: t.verse, x0: xs[i]!, x1: xs[i]! + t.width });
    });
    if (marked) {
      for (const r of runs) {
        const hex = markOf.get(r.verse);
        if (!hex) continue;
        ctx.fillStyle = rgba(adaptVerseColorForTheme(hex, input.theme), 0.64);
        roundRect(ctx, r.x0 - px * 0.1, baseline - px * 0.86, r.x1 - r.x0 + px * 0.2, px * 1.16, px * 0.15);
      }
    }
    // Texto e números
    line.tokens.forEach((t, i) => {
      if (t.kind === "num") {
        ctx.font = fontSpec(600, px * NUM_SCALE, input.fontFamily);
        ctx.fillStyle = palette.meta;
        ctx.fillText(t.text, xs[i]!, baseline - px * 0.38);
      } else {
        ctx.font = fontSpec(400, px, input.fontFamily);
        ctx.fillStyle = palette.text;
        ctx.fillText(t.text, xs[i]!, baseline);
      }
    });
    if (!marked) {
      ctx.fillStyle = palette.underline;
      const thick = Math.max(2, px * 0.055);
      for (const r of runs) ctx.fillRect(r.x0, baseline + px * 0.2, r.x1 - r.x0, thick);
    }
    lineTop += lh + (line.paraEnd ? px * VERSE_GAP_EM : 0);
  }

  // Rodapé: traço, aviso (versículos de fora) e marca.
  ctx.fillStyle = palette.rule;
  ctx.fillRect(PAD_X, footerRuleY, innerW, RULE_PX);
  const footerBaseline = H - PAD_BOTTOM;
  ctx.font = fontSpec(900, BRAND_PX, BRAND_FONT);
  ctx.fillStyle = palette.text;
  const brand = "BIBLOS";
  const brandW = ctx.measureText(brand).width;
  ctx.fillText(brand, W - PAD_X - brandW, footerBaseline);
  if (hidden > 0) {
    ctx.font = fontSpec(500, NOTE_PX, UI_FONT);
    ctx.fillStyle = palette.meta;
    ctx.fillText(input.moreLabel(hidden, hiddenRange(verses, plan.shown)), PAD_X, footerBaseline);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Échec de l’export PNG"))),
      "image/png",
    );
  });
}
