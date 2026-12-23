/**
 * Imagem 1080×1920 do texto em estatuto (canvas), só fundo, foto, âncora,
 * título, texto e marcadores (sem marca), + estilo lembrado no aparelho.
 * Layout em shareStatusLayout.ts (o mesmo do editor).
 */
import {
  DEFAULT_STATUS_STYLE,
  layoutStatusText,
  parseStatusStyle,
  STATUS_BADGE,
  STATUS_H,
  STATUS_PHOTO_H,
  STATUS_QUOTE,
  STATUS_SIZE,
  STATUS_W,
  statusFont,
  statusMarks,
  statusPhotoCrop,
  statusTextArea,
  statusTextColor,
  statusTitleFont,
  type StatusContent,
  type StatusFont,
  type StatusMeasure,
  type StatusStyle,
  type StatusTypography,
} from "./shareStatusLayout";

import type { StatusPhoto } from "./shareStatusPhoto";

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

/** Foto escolhida e parte à vista (0–1). */
export type StatusPhotoChoice = { photo: StatusPhoto; focus: number };

/** Desenha a tela em `canvas`, no tamanho que ele já tiver (imagem ou miniatura). */
export async function drawStatus(
  canvas: HTMLCanvasElement,
  content: StatusContent,
  style: StatusStyle,
  photo: StatusPhotoChoice | null,
  /** Miniatura já desatualizada quando a fonte chega: não desenha. */
  stillWanted: () => boolean = () => true,
): Promise<void> {
  const font = statusFont(style.font);
  const titleFont = statusTitleFont(font);
  await Promise.all([loadStatusFont(font), loadStatusFont(titleFont)]);
  if (!stillWanted()) return;
  const bg = style.color;
  const fg = statusTextColor(bg);
  const area = statusTextArea(photo != null);
  const type = canvasStatusTypography(font);
  const layout = layoutStatusText(content, type, STATUS_SIZE, area.height);

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");

  ctx.setTransform(canvas.width / STATUS_W, 0, 0, canvas.height / STATUS_H, 0, 0);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, STATUS_W, STATUS_H);
  if (photo) {
    const { image } = photo.photo;
    const box = { width: STATUS_W, height: STATUS_PHOTO_H };
    const crop = statusPhotoCrop({ width: image.naturalWidth, height: image.naturalHeight }, box, photo.focus);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, box.width, box.height);
  }

  // Âncora + título + texto centrados na vertical dentro da caixa.
  const lh = layout.px * font.lineHeight;
  const { padX, innerW } = layout;
  const blockH = Math.min(layout.height, area.height);
  let top = area.top + (area.height - blockH) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, area.top, STATUS_W, area.height);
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
}

export async function renderStatusImage(
  content: StatusContent,
  style: StatusStyle,
  photo: StatusPhotoChoice | null,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = STATUS_W;
  canvas.height = STATUS_H;
  await drawStatus(canvas, content, style, photo);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Échec de l’export PNG"))),
      "image/png",
    );
  });
}
