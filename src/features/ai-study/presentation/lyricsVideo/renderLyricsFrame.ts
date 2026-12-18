/**
 * Um quadro do vídeo-letra (função pura: o mesmo desenho na pré-visualização
 * e na exportação mp4). Desenhado em coordenadas 1080×1920 e escalado para
 * `width` (pré-visualização mais pequena = mesmo desenho, proporcional).
 *
 * Tema fixo: fundo creme editorial, serifa escura; frase atual em destaque
 * (negrito, opacidade 1, entra em 0,25 s), anterior e seguinte suavizadas
 * (0,35); pílula com a referência no topo (se houver) e « Biblos IA » no
 * rodapé.
 */
import { activeLineIndex, type LyricLine } from "../../domain/lyricsLines";

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;

const BG = "#F8F5EE";
const INK = "#141413";
const DIM = 0.35;
const FADE_S = 0.25;
const SERIF = '"Fraunces Variable", Fraunces, Georgia, serif';
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TEXT_WIDTH = 880;

export type FrameContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Fontes do vídeo prontas antes de desenhar (senão a 1.ª imagem sai em Georgia). */
export async function loadLyricsFonts(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts?.load) return;
  await Promise.all([
    document.fonts.load(`700 76px ${SERIF}`),
    document.fonts.load(`400 52px ${SERIF}`),
  ]).catch(() => {});
}

/** Quebra `text` em linhas que cabem em `maxWidth` (fonte já definida no ctx). */
function wrap(ctx: FrameContext, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/u).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx: FrameContext, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

type Block = { lines: string[]; font: string; lineHeight: number; alpha: number };

/** Bloco de texto; com `minSize`, encolhe até caber numa só linha antes de quebrar. */
function block(
  ctx: FrameContext,
  text: string,
  size: number,
  weight: number,
  alpha: number,
  minSize = size,
): Block {
  let fontSize = size;
  let font = `${weight} ${fontSize}px ${SERIF}`;
  ctx.font = font;
  while (fontSize > minSize && ctx.measureText(text).width > TEXT_WIDTH) {
    fontSize -= 2;
    font = `${weight} ${fontSize}px ${SERIF}`;
    ctx.font = font;
  }
  return { lines: wrap(ctx, text, TEXT_WIDTH), font, lineHeight: fontSize * 1.28, alpha };
}

function drawBlock(ctx: FrameContext, b: Block, top: number) {
  ctx.font = b.font;
  ctx.globalAlpha = b.alpha;
  b.lines.forEach((line, i) => {
    ctx.fillText(line, VIDEO_WIDTH / 2, top + b.lineHeight * (i + 0.5));
  });
  ctx.globalAlpha = 1;
}

const height = (b: Block | null) => (b ? b.lines.length * b.lineHeight : 0);

export function renderLyricsFrame(
  ctx: FrameContext,
  width: number,
  _height: number,
  currentTime: number,
  lines: readonly LyricLine[],
  referenceTitle?: string | null,
): void {
  const scale = width / VIDEO_WIDTH;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  /* Pílula da referência. */
  const reference = referenceTitle?.trim();
  if (reference) {
    ctx.font = `600 34px ${SANS}`;
    const w = Math.min(ctx.measureText(reference).width + 64, TEXT_WIDTH);
    const h = 68;
    ctx.globalAlpha = 0.07;
    roundRect(ctx, (VIDEO_WIDTH - w) / 2, 150, w, h, h / 2);
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.fillText(reference, VIDEO_WIDTH / 2, 150 + h / 2 + 1, TEXT_WIDTH - 64);
    ctx.globalAlpha = 1;
  }

  /* Frases: anterior · atual · seguinte, centradas no ecrã. */
  if (lines.length) {
    const index = Math.max(0, activeLineIndex(lines, currentTime));
    const line = lines[index]!;
    const enter = Math.min(1, Math.max(0, (currentTime - line.start) / FADE_S));
    const alpha = index === 0 && currentTime < line.start ? 1 : DIM + (1 - DIM) * enter;
    const current = block(ctx, line.text, 76, 700, alpha, 58);
    const prev = index > 0 ? block(ctx, lines[index - 1]!.text, 52, 400, DIM) : null;
    const next = index < lines.length - 1 ? block(ctx, lines[index + 1]!.text, 52, 400, DIM) : null;
    const gap = 64;
    const top = VIDEO_HEIGHT / 2 - height(current) / 2;
    if (prev) drawBlock(ctx, prev, top - gap - height(prev));
    drawBlock(ctx, current, top);
    if (next) drawBlock(ctx, next, top + height(current) + gap);
  }

  /* Marca d'água. */
  ctx.font = `600 30px ${SANS}`;
  ctx.globalAlpha = 0.42;
  ctx.fillText("Biblos IA", VIDEO_WIDTH / 2, VIDEO_HEIGHT - 120);
  ctx.globalAlpha = 1;
  ctx.restore();
}
