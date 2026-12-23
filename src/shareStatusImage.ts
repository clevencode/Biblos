/**
 * Imagem 1080×1920 do texto em estatuto (canvas), só fundo, âncora,
 * título, texto e marcadores (sem marca), + estilo lembrado no aparelho.
 * Layout em shareStatusLayout.ts (o mesmo do editor).
 */
import {
  DEFAULT_STATUS_STYLE,
  layoutStatusText,
  parseStatusStyle,
  STATUS_ANCHOR_GAP,
  STATUS_BADGE,
  STATUS_H,
  STATUS_INNER_W,
  STATUS_MAX_TEXT_H,
  STATUS_PAD_TOP,
  STATUS_PAD_X,
  STATUS_QUOTE,
  STATUS_W,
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

export async function renderStatusImage(content: StatusContent, style: StatusStyle): Promise<Blob> {
  const font = statusFont(style.font);
  const titleFont = statusTitleFont(font);
  await Promise.all([loadStatusFont(font), loadStatusFont(titleFont)]);
  const bg = style.color;
  const fg = statusTextColor(bg);
  const type = canvasStatusTypography(font);
  const layout = layoutStatusText(content, type, style.size);

  const canvas = document.createElement("canvas");
  canvas.width = STATUS_W;
  canvas.height = STATUS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, STATUS_W, STATUS_H);

  // Âncora + título + texto centrados na vertical dentro da caixa.
  const lh = layout.px * font.lineHeight;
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
    const right = STATUS_PAD_X + STATUS_INNER_W;
    return style.align === "center" ? (left + right) / 2 : style.align === "right" ? right : left;
  };

  if (layout.anchor) {
    const { width, height } = layout.anchor;
    const free = STATUS_INNER_W - width;
    const left = STATUS_PAD_X + (style.align === "center" ? free / 2 : style.align === "right" ? free : 0);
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
      const r = height / 2;
      ctx.beginPath();
      ctx.arc(left + r, top + r, r, Math.PI / 2, Math.PI * 1.5);
      ctx.arc(left + width - r, top + r, r, Math.PI * 1.5, Math.PI / 2);
      ctx.fill();
      ctx.save();
      ctx.fillStyle = bg;
      ctx.textAlign = "center";
      ctx.font = statusFontSpec(titleFont, STATUS_BADGE.px);
      ctx.fillText(content.category.trim(), left + width / 2, top + r);
      ctx.restore();
    }
    top += height + STATUS_ANCHOR_GAP;
  }

  ctx.font = statusFontSpec(titleFont, layout.titlePx);
  const titleLh = layout.titlePx * titleFont.lineHeight;
  for (const line of layout.titleLines) {
    ctx.fillText(line, xFrom(STATUS_PAD_X), top + titleLh / 2);
    top += titleLh;
  }
  top += layout.gap;

  ctx.font = statusFontSpec(font, layout.px);
  layout.lines.forEach((line, i) => {
    if (line.text) ctx.fillText(line.text, xFrom(STATUS_PAD_X + layout.gutter), top + (i + 0.5) * lh);
  });

  ctx.translate(STATUS_PAD_X, top);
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
