/**
 * Imagem 1080×1920 do texto em estatuto (canvas) + estilo lembrado no aparelho.
 * Layout em shareStatusLayout.ts (o mesmo do editor).
 */
import { ensureBibleFontLoaded, isBibleFontId } from "./typography/bibleFonts";
import {
  DEFAULT_STATUS_STYLE,
  layoutStatusText,
  parseStatusStyle,
  STATUS_BRAND_BOTTOM,
  STATUS_BRAND_FONT,
  STATUS_BRAND_PX,
  STATUS_H,
  STATUS_INNER_W,
  STATUS_MAX_TEXT_H,
  STATUS_PAD_TOP,
  STATUS_PAD_X,
  STATUS_W,
  statusColor,
  statusFont,
  statusTextColor,
  type StatusFont,
  type StatusMeasure,
  type StatusStyle,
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

/** Carrega a fonte escolhida (e a da marca) antes de medir ou desenhar. */
export async function loadStatusFont(font: StatusFont): Promise<void> {
  if (isBibleFontId(font.id)) await ensureBibleFontLoaded(font.id);
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([
    document.fonts.load(statusFontSpec(font, 60)),
    document.fonts.load(`900 ${STATUS_BRAND_PX}px ${STATUS_BRAND_FONT}`),
  ]).catch(() => undefined);
}

/** Medidor de largura com canvas para uma fonte. */
export function canvasStatusMeasure(font: StatusFont): StatusMeasure {
  const ctx = document.createElement("canvas").getContext("2d");
  return (text, px) => {
    if (!ctx) return text.length * px * 0.5;
    ctx.font = statusFontSpec(font, px);
    return ctx.measureText(text).width;
  };
}

export async function renderStatusImage(text: string, style: StatusStyle): Promise<Blob> {
  const font = statusFont(style.font);
  await loadStatusFont(font);
  const bg = statusColor(style.color).bg;
  const fg = statusTextColor(bg);
  const layout = layoutStatusText(text, canvasStatusMeasure(font), style.size, font.lineHeight);

  const canvas = document.createElement("canvas");
  canvas.width = STATUS_W;
  canvas.height = STATUS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, STATUS_W, STATUS_H);

  // Texto centrado na vertical dentro da caixa.
  const lh = layout.px * font.lineHeight;
  const blockH = Math.min(layout.height, STATUS_MAX_TEXT_H);
  let top = STATUS_PAD_TOP + (STATUS_MAX_TEXT_H - blockH) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, STATUS_PAD_TOP, STATUS_W, STATUS_MAX_TEXT_H);
  ctx.clip();
  ctx.font = statusFontSpec(font, layout.px);
  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.textAlign = style.align;
  const x =
    style.align === "center"
      ? STATUS_W / 2
      : style.align === "right"
        ? STATUS_PAD_X + STATUS_INNER_W
        : STATUS_PAD_X;
  for (const line of layout.lines) {
    if (line) ctx.fillText(line, x, top + lh / 2);
    top += lh;
  }
  ctx.restore();

  // Marca discreta no fundo.
  ctx.font = `900 ${STATUS_BRAND_PX}px ${STATUS_BRAND_FONT}`;
  ctx.fillStyle = fg;
  ctx.globalAlpha = 0.55;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("BIBLOS", STATUS_W / 2, STATUS_H - STATUS_BRAND_BOTTOM);
  ctx.globalAlpha = 1;

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Échec de l’export PNG"))),
      "image/png",
    );
  });
}
