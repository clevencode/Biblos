/**
 * Texto em estatuto (estilo Status do WhatsApp): estilo e layout puros.
 * O editor (ShareStatusEditor) e a imagem (shareStatusImage) usam as mesmas
 * medidas a 1080×1920, por isso o que se vê ao escrever é o que se partilha.
 * Sem DOM: o medidor de texto é passado de fora (canvas no app, falso nos testes).
 */

export const STATUS_W = 1080;
export const STATUS_H = 1920;
/**
 * Margem lateral do texto (a 1080), sem cartão: larga com texto curto (mais ar), estreita com texto longo
 * (a letra só encolhe depois de a margem chegar ao mínimo).
 */
export const STATUS_PAD_X_MAX = 160;
export const STATUS_PAD_X_MIN = 80;
const PAD_X_STEPS = 10;
/** Margem de cima e de baixo que se tenta guardar por cada px lateral a mais. */
const PAD_Y_RATIO = 1.5;
/** Mínimo em cima e em baixo: fora da barra e da resposta do WhatsApp. */
export const STATUS_PAD_TOP = 220;
export const STATUS_PAD_BOTTOM = 220;
/** Largura e altura máximas do texto (margens mínimas). */
export const STATUS_INNER_W = STATUS_W - STATUS_PAD_X_MIN * 2;
export const STATUS_MAX_TEXT_H = STATUS_H - STATUS_PAD_TOP - STATUS_PAD_BOTTOM;

/** Cartão atrás do texto: cantos (px a 1080) e tamanho (% da imagem). */
export const STATUS_CARD_RADIUS_MAX = 160;
export const STATUS_CARD_SIZE_MIN = 76;
export const STATUS_CARD_SIZE_MAX = 94;
/** Margem mínima entre o texto e a borda do cartão. */
export const STATUS_CARD_PAD = 64;

/** Tamanho escolhido (px a 1080); o texto encolhe sozinho se não couber. */
export const STATUS_SIZE_MIN = 44;
export const STATUS_SIZE_MAX = 132;
export const STATUS_SIZE_DEFAULT = 76;
/** Limite do encolhimento automático. */
export const STATUS_FIT_MIN = 28;
export const STATUS_MAX_CHARS = 700;
/** Título opcional por cima do texto: proporcional ao tamanho escolhido. */
export const STATUS_TITLE_MAX = 80;
const TITLE_SCALE = 1.4;
/** Espaço entre o título e o texto (× tamanho do texto). */
const TITLE_GAP = 0.5;

/** Marcadores visuais: um por parágrafo, ou uma barra ao lado (« quote »). */
export type StatusMarker = "none" | "bullet" | "dash" | "check" | "number" | "quote";
export const STATUS_MARKERS: readonly StatusMarker[] = ["none", "bullet", "dash", "check", "number", "quote"];

/** Âncora visual no topo do cartão: aspas, linha fina ou selo de categoria. */
export type StatusAnchor = "none" | "quote" | "line" | "badge";
export const STATUS_ANCHORS: readonly StatusAnchor[] = ["none", "quote", "line", "badge"];
export const STATUS_CATEGORY_MAX = 20;
/** Espaço por baixo da âncora: segue o tamanho do texto, entre dois limites. */
const ANCHOR_GAP = { scale: 0.65, min: 32, max: 72 };
/** Medidas fixas (px a 1080): a âncora não cresce nem encolhe com o texto. */
export const STATUS_QUOTE = {
  width: 140,
  height: 100,
  scale: 10,
  /** Canto da forma nas unidades do caminho. */
  x: 5,
  y: 7,
  path: "M10 7H7L5 11v6h6v-6H8zM18 7h-3l-2 4v6h6v-6h-3z",
} as const;
export const STATUS_RULE = { width: 160, height: 6 } as const;
export const STATUS_BADGE = { height: 80, px: 38, padX: 36 } as const;

/**
 * O que se escreve: âncora (e a categoria do selo), título, texto e marcador.
 * Título ou categoria vazios não se desenham.
 */
export type StatusContent = {
  anchor: StatusAnchor;
  category: string;
  title: string;
  text: string;
  marker: StatusMarker;
};

export type StatusAlign = "center" | "left" | "right";
export const STATUS_ALIGNS: readonly StatusAlign[] = ["center", "left", "right"];

export type StatusFontId = "fraunces" | "lora" | "dm-serif" | "montserrat" | "oswald" | "caveat";

export type StatusFont = {
  id: StatusFontId;
  label: string;
  family: string;
  weight: number;
  /** Peso do título (a DM Serif Display só tem um corte). */
  titleWeight: number;
  lineHeight: number;
};

/** Fontes recomendadas para citações (@font-face em typography/statusFonts.css). */
export const STATUS_FONTS: readonly StatusFont[] = [
  { id: "fraunces", label: "Fraunces", family: '"Status Fraunces", Georgia, serif', weight: 500, titleWeight: 700, lineHeight: 1.3 },
  { id: "lora", label: "Lora", family: '"Status Lora", Georgia, serif', weight: 500, titleWeight: 700, lineHeight: 1.34 },
  { id: "dm-serif", label: "DM Serif Display", family: '"Status DM Serif Display", Georgia, serif', weight: 400, titleWeight: 400, lineHeight: 1.24 },
  { id: "montserrat", label: "Montserrat", family: '"Status Montserrat", Arial, sans-serif', weight: 600, titleWeight: 800, lineHeight: 1.28 },
  { id: "oswald", label: "Oswald", family: '"Status Oswald", "Arial Narrow", sans-serif', weight: 500, titleWeight: 700, lineHeight: 1.3 },
  { id: "caveat", label: "Caveat", family: '"Status Caveat", cursive', weight: 600, titleWeight: 700, lineHeight: 1.16 },
];

/** Fundo por omissão (até o utilizador escolher na roda de cores). */
export const STATUS_DEFAULT_BG = "#1F5C4A";

export type StatusStyle = {
  /** Fundo « #rrggbb » escolhido na roda de cores do app. */
  color: string;
  font: StatusFontId;
  size: number;
  align: StatusAlign;
  /** Fundo em cartão: a cor do texto no cartão, a do fundo no texto. */
  card: boolean;
  cardRadius: number;
  cardSize: number;
};

export const DEFAULT_STATUS_STYLE: StatusStyle = {
  color: STATUS_DEFAULT_BG,
  font: "fraunces",
  size: STATUS_SIZE_DEFAULT,
  align: "center",
  card: false,
  cardRadius: 56,
  cardSize: 84,
};

export function statusFont(id: StatusFontId): StatusFont {
  return STATUS_FONTS.find((f) => f.id === id) ?? STATUS_FONTS[0]!;
}

/** A mesma fonte para o título: mais forte e com linhas mais juntas. */
export function statusTitleFont(font: StatusFont): StatusFont {
  return { ...font, weight: font.titleWeight, lineHeight: 1.15 };
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

/** Próximo valor de uma lista (cíclico): botão de alinhamento. */
export function nextOf<T>(list: readonly T[], current: T): T {
  const i = list.indexOf(current);
  return list[(i + 1) % list.length]!;
}

function clampedInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.round(Math.min(max, Math.max(min, n)));
}

/** Estilo guardado → estilo válido (valores estranhos voltam ao padrão). */
export function parseStatusStyle(raw: unknown): StatusStyle {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const color = typeof o.color === "string" && HEX_RE.test(o.color) ? o.color.toUpperCase() : DEFAULT_STATUS_STYLE.color;
  const font = STATUS_FONTS.some((f) => f.id === o.font) ? (o.font as StatusFontId) : DEFAULT_STATUS_STYLE.font;
  const align = STATUS_ALIGNS.includes(o.align as StatusAlign) ? (o.align as StatusAlign) : DEFAULT_STATUS_STYLE.align;
  const size = clampedInt(o.size, STATUS_SIZE_MIN, STATUS_SIZE_MAX, DEFAULT_STATUS_STYLE.size);
  const card = o.card === true;
  const cardRadius = clampedInt(o.cardRadius, 0, STATUS_CARD_RADIUS_MAX, DEFAULT_STATUS_STYLE.cardRadius);
  const cardSize = clampedInt(o.cardSize, STATUS_CARD_SIZE_MIN, STATUS_CARD_SIZE_MAX, DEFAULT_STATUS_STYLE.cardSize);
  return { color, font, size, align, card, cardRadius, cardSize };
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

export type StatusLine = {
  text: string;
  /** N.º do parágrafo se a linha o começa (leva o marcador); senão null. */
  item: number | null;
};

export type StatusLayout = {
  /** Caixa da âncora no topo do bloco (null = sem âncora). */
  anchor: { width: number; height: number; /** Letra do selo. */ px: number } | null;
  /** Espaço entre a âncora e o que vem a seguir. */
  anchorGap: number;
  /** Margem lateral escolhida e largura que sobra para o bloco. */
  padX: number;
  innerW: number;
  /** Tamanho final (px a 1080): o escolhido, ou menor se não couber. */
  px: number;
  lines: StatusLine[];
  /** Espaço à esquerda do texto para o marcador (px a 1080). */
  gutter: number;
  titlePx: number;
  titleLines: string[];
  /** Espaço entre título e texto (0 sem título ou sem texto). */
  gap: number;
  /** Altura do bloco inteiro, âncora e título incluídos (px a 1080). */
  height: number;
  /** false = nem no tamanho mínimo cabe (texto cortado). */
  fits: boolean;
};

/** Medidores e alturas de linha do texto e do título. */
export type StatusTypography = {
  measure: StatusMeasure;
  lineHeight: number;
  measureTitle: StatusMeasure;
  titleLineHeight: number;
};

/** Até onde a letra encolhe só para não partir uma palavra. */
const WORD_FIT_MIN = 0.6;

function gutterFor(marker: StatusMarker, items: number, measure: StatusMeasure, px: number): number {
  if (marker === "none") return 0;
  if (marker === "number") return measure(`${"0".repeat(String(items).length)}.`, px) + px * 0.35;
  return px * (marker === "quote" ? 0.6 : 0.95);
}

function anchorBox(
  { anchor, category }: StatusContent,
  measureTitle: StatusMeasure,
  innerW: number,
): StatusLayout["anchor"] {
  const px = STATUS_BADGE.px;
  if (anchor === "quote") return { width: STATUS_QUOTE.width, height: STATUS_QUOTE.height, px };
  if (anchor === "line") return { width: STATUS_RULE.width, height: STATUS_RULE.height, px };
  const label = category.trim();
  if (anchor === "none" || !label) return null;
  /* Categoria comprida num cartão estreito: a letra do selo encolhe. */
  const width = measureTitle(label, px) + STATUS_BADGE.padX * 2;
  const fit = Math.min(1, innerW / width);
  return { width: width * fit, height: STATUS_BADGE.height, px: px * fit };
}

type CardStyle = Pick<StatusStyle, "card" | "cardRadius" | "cardSize">;

export type StatusCard = { x: number; y: number; width: number; height: number; radius: number };

/**
 * Cartão centrado (px a 1080×1920) à volta de um bloco com `contentH` de
 * altura: no tamanho mínimo abraça o texto; ao aumentar alarga e cresce até
 * quase encher a imagem. null = sem cartão.
 */
export function statusCard({ card, cardRadius, cardSize }: CardStyle, contentH: number): StatusCard | null {
  if (!card) return null;
  const width = (STATUS_W * cardSize) / 100;
  const grow = (cardSize - STATUS_CARD_SIZE_MIN) / (STATUS_CARD_SIZE_MAX - STATUS_CARD_SIZE_MIN);
  const tallest = (STATUS_H * STATUS_CARD_SIZE_MAX) / 100;
  const hug = Math.min(contentH, STATUS_MAX_TEXT_H) + STATUS_CARD_PAD * 2;
  const height = Math.max(hug, tallest * grow);
  return {
    x: (STATUS_W - width) / 2,
    y: (STATUS_H - height) / 2,
    width,
    height,
    radius: Math.min(cardRadius, width / 2, height / 2),
  };
}

/**
 * Âncora + título + texto no tamanho escolhido, com a margem mais larga em que
 * tudo cabe sem partir palavras. Se nem com a margem mínima couber, a letra
 * encolhe de 2 em 2 px (por uma palavra comprida, só até 60 % do tamanho: daí
 * em diante parte-se). Com cartão, as margens contam a partir da borda dele.
 */
export function layoutStatusText(
  content: StatusContent,
  type: StatusTypography,
  { size, ...card }: CardStyle & Pick<StatusStyle, "size">,
): StatusLayout {
  const { title, text, marker } = content;
  const paras = text.replace(/\r/g, "").split("\n");
  const items = paras.filter((para) => para.trim()).length;
  const heading = title.trim();
  const words = text.split(/\s+/).filter(Boolean);
  const titleWords = heading.split(/\s+/).filter(Boolean);

  const at = (px: number, padX: number) => {
    const innerW = STATUS_W - padX * 2;
    const anchor = anchorBox(content, type.measureTitle, innerW);
    const gutter = items ? gutterFor(marker, items, type.measure, px) : 0;
    const lines: StatusLine[] = [];
    let item = 0;
    for (const para of paras) {
      const starts = para.trim() ? ++item : null;
      wrapStatusText(para, type.measure, px, innerW - gutter).forEach((line, i) =>
        lines.push({ text: line, item: i === 0 ? starts : null }),
      );
    }
    const titlePx = Math.round(px * TITLE_SCALE);
    const titleLines = heading ? wrapStatusText(heading, type.measureTitle, titlePx, innerW) : [];
    const gap = titleLines.length && items ? px * TITLE_GAP : 0;
    const anchorGap = Math.min(ANCHOR_GAP.max, Math.max(ANCHOR_GAP.min, px * ANCHOR_GAP.scale));
    const height =
      (anchor ? anchor.height + anchorGap : 0) +
      titleLines.length * titlePx * type.titleLineHeight +
      gap +
      (items || !titleLines.length ? lines.length * px * type.lineHeight : 0);
    const fits = height <= STATUS_MAX_TEXT_H;
    return { anchor, anchorGap, padX, innerW, px, lines, gutter, titlePx, titleLines, gap, height, fits };
  };

  const edge = statusCard(card, 0)?.x;
  const padMin = edge == null ? STATUS_PAD_X_MIN : edge + STATUS_CARD_PAD;
  const padMax = padMin + (edge == null ? STATUS_PAD_X_MAX - STATUS_PAD_X_MIN : STATUS_CARD_PAD / 2);
  const full = Math.max(STATUS_FIT_MIN, Math.round(size));
  let px = full;
  const longest = Math.max(0, ...words.map((word) => type.measure(word, px)));
  const longestTitle = Math.max(
    0,
    ...titleWords.map((word) => type.measureTitle(word, Math.round(px * TITLE_SCALE))),
  );
  /** Palavras inteiras com a letra a `k` × o tamanho escolhido. */
  const whole = (l: StatusLayout, k: number) =>
    longest * k <= l.innerW - l.gutter && longestTitle * k <= l.innerW;
  for (let step = PAD_X_STEPS; step > 0; step--) {
    const padX = padMin + ((padMax - padMin) * step) / PAD_X_STEPS;
    const airy = at(px, padX);
    const roomY = STATUS_MAX_TEXT_H - (padX - padMin) * PAD_Y_RATIO * 2;
    if (whole(airy, 1) && airy.height <= roomY) return airy;
  }
  const keepWords = whole(at(Math.max(STATUS_FIT_MIN, full * WORD_FIT_MIN), padMin), WORD_FIT_MIN);
  for (;;) {
    const tight = at(px, padMin);
    if ((tight.fits && (!keepWords || whole(tight, px / full))) || px <= STATUS_FIT_MIN) return tight;
    px = Math.max(STATUS_FIT_MIN, px - 2);
  }
}

/** Desenho de um marcador, em px a 1080 a partir do canto do bloco de texto. */
export type StatusMark =
  | { kind: "dot"; x: number; y: number; r: number }
  | { kind: "stroke"; points: [number, number][]; width: number }
  | { kind: "number"; text: string; x: number; y: number };

/**
 * Marcadores como formas (e não letras: ✓ falta em várias fontes), iguais no
 * editor (SVG) e na imagem (canvas). Ficam logo antes do início da 1.ª linha
 * de cada parágrafo, também com o texto centrado ou à direita; a barra da
 * citação acompanha o bloco todo, ao lado da linha mais larga.
 */
export function statusMarks(
  layout: StatusLayout,
  marker: StatusMarker,
  align: StatusAlign,
  { measure, lineHeight }: Pick<StatusTypography, "measure" | "lineHeight">,
): StatusMark[] {
  const { px, gutter, lines, innerW } = layout;
  if (marker === "none" || !gutter) return [];
  const lh = px * lineHeight;
  const room = innerW - gutter;
  const startOf = (text: string) => {
    const free = align === "left" ? 0 : Math.max(0, room - measure(text, px));
    return gutter + (align === "center" ? free / 2 : free);
  };
  if (marker === "quote") {
    const used = lines.flatMap((line, i) => (line.text ? [i] : []));
    const x = Math.min(...used.map((i) => startOf(lines[i]!.text))) - gutter + px * 0.05;
    const top = used[0]! * lh + px * 0.15;
    const bottom = (used.at(-1)! + 1) * lh - px * 0.15;
    return [{ kind: "stroke", points: [[x, top], [x, bottom]], width: px * 0.1 }];
  }
  return lines.flatMap((line, i): StatusMark[] => {
    if (line.item == null) return [];
    const x = startOf(line.text) - gutter;
    const y = (i + 0.5) * lh;
    if (marker === "bullet") return [{ kind: "dot", x: x + px * 0.3, y, r: px * 0.13 }];
    if (marker === "dash") {
      return [{ kind: "stroke", points: [[x + px * 0.08, y], [x + px * 0.58, y]], width: px * 0.09 }];
    }
    if (marker === "check") {
      const at = (dx: number, dy: number): [number, number] => [x + px * dx, y + px * dy];
      return [{ kind: "stroke", points: [at(0.06, 0.02), at(0.24, 0.2), at(0.6, -0.22)], width: px * 0.1 }];
    }
    return [{ kind: "number", text: `${line.item}.`, x, y }];
  });
}

/** Texto inicial a partir dos versículos: texto corrido + referência. */
export function statusTextFromVerses(verses: readonly { text: string }[], ref: string): string {
  const body = verses
    .map((v) => v.text.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" ");
  return [body, ref.trim()].filter(Boolean).join("\n\n").slice(0, STATUS_MAX_CHARS);
}
