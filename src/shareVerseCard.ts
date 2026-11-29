/** Cartão PNG do plano de leitura (canvas). O do versículo está em shareVerseImage.ts. */

export type PlanShareCardInput = {
  brand?: string;
  /** Titre du plan (thème). */
  title: string;
  /** Intro / Devotional (texte brut). */
  description?: string;
  /** Ex. « 40 jours » / « 4 étapes ». */
  meta?: string;
  accentHex?: string | null;
  shareUrl?: string;
};

/** Retire markdown / HTML léger pour le canvas. */
export function plainShareText(raw: string): string {
  return String(raw || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[^>]+>/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/\*|_|~~|`/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const W = 1080;
const H_PLAN = 1350;
const PAD_X = 88;
const PAD_TOP = 88;
const PAD_BOTTOM = 72;

function normalizeHex(hex: string | null | undefined): string {
  const raw = String(hex || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const r = raw[1]!;
    const g = raw[2]!;
    const b = raw[3]!;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return "#C4A574";
}

/** Accent lisible sur le fond sombre fixe du cartão (indépendant du thème app). */
function accentForDarkCard(hex: string | null | undefined): string {
  const normalized = normalizeHex(hex);
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (luminance < 0.28) return "#C4A574";
  if (luminance > 0.78) {
    const darken = (c: number) => Math.max(0, Math.round(c * 0.72));
    const toHex = (c: number) => darken(c).toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
  }
  return normalized;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let current = words[0]!;
  for (let i = 1; i < words.length; i += 1) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i]!;
    }
  }
  lines.push(current);
  return lines;
}

function truncateLines(lines: string[], maxLines: number): string[] {
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1] ?? "";
  kept[maxLines - 1] = `${last.replace(/\s+\S*$/, "").trimEnd()}…`;
  return kept;
}

function fillDarkCardBackground(
  ctx: CanvasRenderingContext2D,
  height: number,
): void {
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#141a22");
  bg.addColorStop(0.55, "#0d1117");
  bg.addColorStop(1, "#0a0d12");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, height);
}

async function ensurePlanCardFonts(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts?.load) return;
  try {
    await Promise.all([
      document.fonts.load("700 64px Outfit"),
      document.fonts.load("500 36px Outfit"),
      document.fonts.load("400 48px Source Serif 4"),
      document.fonts.load("italic 400 48px Source Serif 4"),
    ]);
  } catch {
    /* system fallbacks */
  }
}

/** Cartão PNG pour partager un plan de lecture (pas un verset). */
export async function renderPlanShareCard(
  input: PlanShareCardInput,
): Promise<Blob> {
  await ensurePlanCardFonts();

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H_PLAN;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");

  const accent = accentForDarkCard(input.accentHex);
  const brand = (input.brand || "Biblos").trim();
  const title = plainShareText(input.title || "Plan de lecture");
  const description = plainShareText(input.description || "");
  const meta = plainShareText(input.meta || "");

  fillDarkCardBackground(ctx, H_PLAN);

  ctx.fillStyle = accent;
  ctx.fillRect(PAD_X, PAD_TOP, 72, 6);

  ctx.fillStyle = "#F5F2EB";
  ctx.font = "700 56px Outfit, Avenir Next, Segoe UI, sans-serif";
  ctx.textBaseline = "top";
  ctx.fillText(brand, PAD_X, PAD_TOP + 28);

  const maxTextWidth = W - PAD_X * 2;

  ctx.fillStyle = accent;
  ctx.font = "600 28px Outfit, Avenir Next, Segoe UI, sans-serif";
  ctx.fillText("PLAN DE LECTURE", PAD_X, PAD_TOP + 110);

  ctx.fillStyle = "#F5F2EB";
  ctx.font = "700 52px Outfit, Avenir Next, Segoe UI, sans-serif";
  let titleLines = wrapLines(ctx, title, maxTextWidth);
  titleLines = truncateLines(titleLines, 3);
  let y = PAD_TOP + 160;
  for (const line of titleLines) {
    ctx.fillText(line, PAD_X, y);
    y += 62;
  }

  if (meta) {
    y += 12;
    ctx.fillStyle = "rgba(245, 242, 235, 0.58)";
    ctx.font = "500 28px Outfit, Avenir Next, Segoe UI, sans-serif";
    ctx.fillText(meta, PAD_X, y);
    y += 48;
  }

  if (description) {
    y += 16;
    ctx.fillStyle = "#E8E4DC";
    ctx.font = "italic 400 40px Source Serif 4, Georgia, serif";
    const bodyMax = Math.max(4, Math.floor((H_PLAN - PAD_BOTTOM - 80 - y) / 58));
    let bodyLines = wrapLines(ctx, description, maxTextWidth);
    bodyLines = truncateLines(bodyLines, Math.min(10, bodyMax));
    for (const line of bodyLines) {
      ctx.fillText(line, PAD_X, y);
      y += 58;
    }
  }

  const footerY = H_PLAN - PAD_BOTTOM;
  ctx.strokeStyle = "rgba(245, 242, 235, 0.14)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD_X, footerY - 36);
  ctx.lineTo(W - PAD_X, footerY - 36);
  ctx.stroke();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Échec de l’export PNG"));
      },
      "image/png",
      0.92,
    );
  });
}
