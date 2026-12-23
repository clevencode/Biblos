/**
 * Texto em estatuto (estilo Status do WhatsApp): estilo e layout puros.
 * O editor (ShareStatusEditor) e a imagem (shareStatusImage) usam as mesmas
 * medidas a 1080×1920, por isso o que se vê ao escrever é o que se partilha.
 * Sem DOM: o medidor de texto é passado de fora (canvas no app, falso nos testes).
 */
import { bibleFontOption } from "./typography/bibleFonts";
import { UI_FONT_STACK } from "./typography/uiFont";

export const STATUS_W = 1080;
export const STATUS_H = 1920;
/** Margens do texto (a 1080). */
export const STATUS_PAD_X = 96;
export const STATUS_PAD_TOP = 220;
export const STATUS_PAD_BOTTOM = 300;
export const STATUS_INNER_W = STATUS_W - STATUS_PAD_X * 2;
export const STATUS_MAX_TEXT_H = STATUS_H - STATUS_PAD_TOP - STATUS_PAD_BOTTOM;
/** Marca « BIBLOS » no fundo. */
export const STATUS_BRAND_PX = 40;
export const STATUS_BRAND_BOTTOM = 120;
export const STATUS_BRAND_FONT = 'Unbounded, "Archivo Black", "Arial Black", sans-serif';

/** Tamanho escolhido (px a 1080); o texto encolhe sozinho se não couber. */
export const STATUS_SIZE_MIN = 44;
export const STATUS_SIZE_MAX = 132;
export const STATUS_SIZE_DEFAULT = 76;
/** Limite do encolhimento automático. */
export const STATUS_FIT_MIN = 28;
export const STATUS_MAX_CHARS = 700;

export type StatusAlign = "center" | "left" | "right";
export const STATUS_ALIGNS: readonly StatusAlign[] = ["center", "left", "right"];

export type StatusFontId = "literata" | "fraunces" | "playfair" | "azurio" | "sans" | "display";

export type StatusFont = {
  id: StatusFontId;
  label: string;
  family: string;
  weight: number;
  lineHeight: number;
};

export const STATUS_FONTS: readonly StatusFont[] = [
  { id: "fraunces", label: "Fraunces", family: bibleFontOption("fraunces").cssFamily, weight: 500, lineHeight: 1.3 },
  { id: "literata", label: "Literata", family: bibleFontOption("literata").cssFamily, weight: 500, lineHeight: 1.32 },
  { id: "playfair", label: "Playfair", family: bibleFontOption("playfair").cssFamily, weight: 500, lineHeight: 1.28 },
  { id: "azurio", label: "Azurio", family: bibleFontOption("azurio").cssFamily, weight: 400, lineHeight: 1.3 },
  { id: "sans", label: "Sans", family: UI_FONT_STACK, weight: 600, lineHeight: 1.25 },
  { id: "display", label: "Display", family: STATUS_BRAND_FONT, weight: 900, lineHeight: 1.22 },
];

export type StatusColor = { id: string; bg: string };

/** Fundos (a cor do texto escolhe-se sozinha pelo melhor contraste). */
export const STATUS_COLORS: readonly StatusColor[] = [
  { id: "forest", bg: "#1F5C4A" },
  { id: "ink", bg: "#141413" },
  { id: "cream", bg: "#F8F5EE" },
  { id: "teal", bg: "#0E6E78" },
  { id: "navy", bg: "#23407F" },
  { id: "violet", bg: "#5B3E96" },
  { id: "wine", bg: "#8E2C48" },
  { id: "terracotta", bg: "#B9523A" },
  { id: "ochre", bg: "#C9962B" },
  { id: "slate", bg: "#46505C" },
];

export type StatusStyle = {
  color: string;
  font: StatusFontId;
  size: number;
  align: StatusAlign;
};

export const DEFAULT_STATUS_STYLE: StatusStyle = {
  color: STATUS_COLORS[0]!.id,
  font: "fraunces",
  size: STATUS_SIZE_DEFAULT,
  align: "center",
};

export function statusFont(id: StatusFontId): StatusFont {
  return STATUS_FONTS.find((f) => f.id === id) ?? STATUS_FONTS[0]!;
}

export function statusColor(id: string): StatusColor {
  return STATUS_COLORS.find((c) => c.id === id) ?? STATUS_COLORS[0]!;
}

/** Próximo valor de uma lista (cíclico), como o botão « T » do WhatsApp. */
export function nextOf<T>(list: readonly T[], current: T): T {
  const i = list.indexOf(current);
  return list[(i + 1) % list.length]!;
}

/** Estilo guardado → estilo válido (valores estranhos voltam ao padrão). */
export function parseStatusStyle(raw: unknown): StatusStyle {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const color = STATUS_COLORS.some((c) => c.id === o.color) ? (o.color as string) : DEFAULT_STATUS_STYLE.color;
  const font = STATUS_FONTS.some((f) => f.id === o.font) ? (o.font as StatusFontId) : DEFAULT_STATUS_STYLE.font;
  const align = STATUS_ALIGNS.includes(o.align as StatusAlign) ? (o.align as StatusAlign) : DEFAULT_STATUS_STYLE.align;
  const n = typeof o.size === "number" && Number.isFinite(o.size) ? o.size : DEFAULT_STATUS_STYLE.size;
  const size = Math.round(Math.min(STATUS_SIZE_MAX, Math.max(STATUS_SIZE_MIN, n)));
  return { color, font, size, align };
}

// ---------------------------------------------------------------------------
// Cor do texto
// ---------------------------------------------------------------------------

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1]!, 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

export const STATUS_LIGHT_TEXT = "#FFFFFF";
export const STATUS_DARK_TEXT = "#141413";

/** Branco ou tinta, o que contrastar mais com o fundo. */
export function statusTextColor(bg: string): string {
  return contrastRatio(bg, STATUS_LIGHT_TEXT) >= contrastRatio(bg, STATUS_DARK_TEXT)
    ? STATUS_LIGHT_TEXT
    : STATUS_DARK_TEXT;
}

// ---------------------------------------------------------------------------
// Quebra de linhas e ajuste do tamanho
// ---------------------------------------------------------------------------

/** Largura do texto a `px` (font-size) na fonte escolhida. */
export type StatusMeasure = (text: string, px: number) => number;

/**
 * Quebra por palavras, respeitando as mudanças de linha do utilizador
 * (linha vazia = linha em branco). Palavra mais larga que a caixa parte-se
 * por letras.
 */
export function wrapStatusText(
  text: string,
  measure: StatusMeasure,
  px: number,
  width: number,
): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r/g, "").split("\n")) {
    const words = para.split(/[ \t]+/).filter(Boolean);
    if (!words.length) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const pieces = measure(word, px) <= width ? [word] : splitWord(word, measure, px, width);
      for (const piece of pieces) {
        const next = line ? `${line} ${piece}` : piece;
        if (line && measure(next, px) > width) {
          out.push(line);
          line = piece;
        } else {
          line = next;
        }
      }
    }
    out.push(line);
  }
  return out;
}

function splitWord(word: string, measure: StatusMeasure, px: number, width: number): string[] {
  const parts: string[] = [];
  let cur = "";
  for (const ch of Array.from(word)) {
    if (cur && measure(cur + ch, px) > width) {
      parts.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}

export type StatusLayout = {
  /** Tamanho final (px a 1080): o escolhido, ou menor se não couber. */
  px: number;
  lines: string[];
  /** Altura do bloco de texto (px a 1080). */
  height: number;
  /** false = nem no tamanho mínimo cabe (texto cortado). */
  fits: boolean;
};

/** Texto no tamanho escolhido; encolhe de 2 em 2 px até caber na caixa. */
export function layoutStatusText(
  text: string,
  measure: StatusMeasure,
  size: number,
  lineHeight: number,
): StatusLayout {
  let px = Math.max(STATUS_FIT_MIN, Math.round(size));
  for (;;) {
    const lines = wrapStatusText(text, measure, px, STATUS_INNER_W);
    const height = lines.length * px * lineHeight;
    if (height <= STATUS_MAX_TEXT_H) return { px, lines, height, fits: true };
    if (px <= STATUS_FIT_MIN) return { px, lines, height, fits: false };
    px = Math.max(STATUS_FIT_MIN, px - 2);
  }
}

/** Texto inicial a partir dos versículos: texto corrido + referência. */
export function statusTextFromVerses(verses: readonly { text: string }[], ref: string): string {
  const body = verses
    .map((v) => v.text.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" ");
  return [body, ref.trim()].filter(Boolean).join("\n\n").slice(0, STATUS_MAX_CHARS);
}
