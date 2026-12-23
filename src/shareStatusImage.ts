/**
 * Imagem 1080×1920 do texto em estatuto (canvas), só fundo, cartão, âncora,
 * título, texto e marcadores (sem marca), + estilo lembrado no aparelho.
 * Layout em shareStatusLayout.ts (o mesmo do editor).
 */
import {
  DEFAULT_STATUS_STYLE,
  layoutStatusText,
  parseStatusStyle,
  STATUS_H,
  STATUS_MAX_TEXT_H,
  STATUS_PAD_TOP,
  STATUS_QUOTE,
  STATUS_W,
  statusCard,
  statusFont,
  statusMarks,
  statusTextColor,
  statusTitleFont,
  type StatusContent,
  type StatusFont,
  type StatusMeasure,
  type StatusStyle,
  type StatusTypography,
} from "./shareStatusLayout";

const STYLE_KEY = "biblos.statusStyle";

/** Último estilo usado (conveniência local; sem ele vale o padrão). */
export function readStatusStyle(): StatusStyle {
  try {
    const raw = localStorage.getItem(STYLE_KEY);
    return raw ? parseStatusStyle(JSON.parse(raw)) : DEFAULT_STATUS_STYLE;
  } catch {
    return DEFAULT_STATUS_STYLE;
  }
}

export function writeStatusStyle(style: StatusStyle): void {
  try {
    localStorage.setItem(STYLE_KEY, JSON.stringify(style));
  } catch {
    /* modo privado / quota: só não fica lembrado */
  }
}

export function statusFontSpec(font: StatusFont, px: number): string {
  return `${font.weight} ${px}px ${font.family}`;
}

/** Carrega a fonte escolhida antes de medir ou desenhar. */
export async function loadStatusFont(font: StatusFont): Promise<void> {
  await import("./typography/statusFonts.css").catch(() => undefined);
  if (typeof document === "undefined" || !document.fonts) return;
  await document.fonts.load(statusFontSpec(font, 60)).catch(() => undefined);
}

/** Medidor de largura com canvas para uma fonte. */
function canvasStatusMeasure(font: StatusFont): StatusMeasure {
  const ctx = document.createElement("canvas").getContext("2d");
  return (text, px) => {
    if (!ctx) return text.length * px * 0.5;
    ctx.font = statusFontSpec(font, px);
    return ctx.measureText(text).width;
  };
}

/** Medidas do texto e do título numa fonte (editor e imagem). */
export function canvasStatusTypography(font: StatusFont): StatusTypography {
  const titleFont = statusTitleFont(font);
  return {
    measure: canvasStatusMeasure(font),
    lineHeight: font.lineHeight,
    measureTitle: canvasStatusMeasure(titleFont),
    titleLineHeight: titleFont.lineHeight,
  };
}

/** Retângulo de cantos redondos cheio (sem ctx.roundRect, que falta em WebViews antigas). */
function fillRounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

export async function renderStatusImage(content: StatusContent, style: StatusStyle): Promise<Blob> {
  const font = statusFont(style.font);
  const titleFont = statusTitleFont(font);
  await Promise.all([loadStatusFont(font), loadStatusFont(titleFont)]);
  const type = canvasStatusTypography(font);
  const layout = layoutStatusText(content, type, style);

  const canvas = document.createElement("canvas");
  canvas.width = STATUS_W;
  canvas.height = STATUS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");

  ctx.fillStyle = style.color;
  ctx.fillRect(0, 0, STATUS_W, STATUS_H);
  const contrast = statusTextColor(style.color);
  const card = statusCard(style, layout.height);
  if (card) {
    ctx.fillStyle = contrast;
    fillRounded(ctx, card.x, card.y, card.width, card.height, card.radius);
  }
  /* No cartão as cores trocam: mesmo contraste. */
  const [bg, fg] = card ? [contrast, style.color] : [style.color, contrast];

  // Âncora + título + texto centrados na vertical dentro da caixa.
  const lh = layout.px * font.lineHeight;
  const { padX, innerW } = layout;
  const blockH = Math.min(layout.height, STATUS_MAX_TEXT_H);
  let top = STATUS_PAD_TOP + (STATUS_MAX_TEXT_H - blockH) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, STATUS_PAD_TOP, STATUS_W, STATUS_MAX_TEXT_H);
  ctx.clip();
  ctx.fillStyle = fg;
  ctx.strokeStyle = fg;
  ctx.textBaseline = "middle";
  ctx.textAlign = style.align;
  /* Texto alinhado entre `left` e a margem direita. */
  const xFrom = (left: number) => {
    const right = padX + innerW;
    return style.align === "center" ? (left + right) / 2 : style.align === "right" ? right : left;
  };

  if (layout.anchor) {
    const { width, height } = layout.anchor;
    const free = innerW - width;
    const left = padX + (style.align === "center" ? free / 2 : style.align === "right" ? free : 0);
    if (content.anchor === "quote") {
      ctx.save();
      ctx.translate(left, top);
      ctx.scale(STATUS_QUOTE.scale, STATUS_QUOTE.scale);
      ctx.translate(-STATUS_QUOTE.x, -STATUS_QUOTE.y);
      ctx.fill(new Path2D(STATUS_QUOTE.path));
      ctx.restore();
    } else if (content.anchor === "line") {
      ctx.fillRect(left, top, width, height);
    } else {
      /* Selo: pílula na cor do texto, com o nome na cor do fundo. */
      fillRounded(ctx, left, top, width, height, height / 2);
      ctx.save();
      ctx.fillStyle = bg;
      ctx.textAlign = "center";
      ctx.font = statusFontSpec(titleFont, layout.anchor.px);
      ctx.fillText(content.category.trim(), left + width / 2, top + height / 2);
      ctx.restore();
    }
    top += height + layout.anchorGap;
  }

  ctx.font = statusFontSpec(titleFont, layout.titlePx);
  const titleLh = layout.titlePx * titleFont.lineHeight;
  for (const line of layout.titleLines) {
    ctx.fillText(line, xFrom(padX), top + titleLh / 2);
    top += titleLh;
  }
  top += layout.gap;

  ctx.font = statusFontSpec(font, layout.px);
  layout.lines.forEach((line, i) => {
    if (line.text) ctx.fillText(line.text, xFrom(padX + layout.gutter), top + (i + 0.5) * lh);
  });

  ctx.translate(padX, top);
  ctx.textAlign = "left";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const mark of statusMarks(layout, content.marker, style.align, type)) {
    if (mark.kind === "number") {
      ctx.fillText(mark.text, mark.x, mark.y);
      continue;
    }
    ctx.beginPath();
    if (mark.kind === "dot") {
      ctx.arc(mark.x, mark.y, mark.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      mark.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.lineWidth = mark.width;
      ctx.stroke();
    }
  }
  ctx.restore();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Échec de l’export PNG"))),
      "image/png",
    );
  });
}
