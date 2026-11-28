/** Surligneurs style YouVersion — défaut bleu + couleur libre. */
export type VerseColor = {
  id: string;
  hex: string;
  label: string;
};

export const VERSE_COLORS: readonly VerseColor[] = [
  { id: "blue", hex: "#2563eb", label: "Bleu" },
  { id: "yellow", hex: "#e8b923", label: "Jaune" },
  { id: "green", hex: "#22a06b", label: "Vert" },
  { id: "orange", hex: "#e56910", label: "Orange" },
  { id: "pink", hex: "#e65caa", label: "Rose" },
  { id: "purple", hex: "#8270db", label: "Violet" },
] as const;

/** Trois préréglages rapides dans le sélecteur Marquer. */
export const VERSE_COLOR_PRESETS: readonly VerseColor[] = VERSE_COLORS.slice(0, 3);

export const DEFAULT_VERSE_COLOR = VERSE_COLORS[0]!.hex;

const PREFERRED_COLOR_KEY = "biblos.preferredVerseColor";
const COLOR_SLOTS_KEY = "biblos.verseColorSlots";
/** Cores rápidas: slots fixos e independentes (cada um guarda a sua cor). */
export const VERSE_COLOR_SLOT_COUNT = 3;

export type VerseColorSlots = (string | null)[];

/** Accepte #rgb / #rrggbb / id préréglé. */
export function parseVerseHex(value: string | null | undefined): string | null {
  const raw = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^#/, "");
  if (!raw) return null;
  const byId = VERSE_COLORS.find((c) => c.id === raw);
  if (byId) return byId.hex;
  if (/^[0-9a-f]{3}$/.test(raw)) {
    return `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`;
  }
  if (/^[0-9a-f]{6}$/.test(raw)) return `#${raw}`;
  return null;
}

export function normalizeVerseColor(value: string | null | undefined): string {
  return parseVerseHex(value) ?? DEFAULT_VERSE_COLOR;
}

function parseHex(hex: string): { r: number; g: number; b: number } | null {
  const normalized = parseVerseHex(hex);
  if (!normalized) return null;
  const raw = normalized.slice(1);
  return {
    r: Number.parseInt(raw.slice(0, 2), 16),
    g: Number.parseInt(raw.slice(2, 4), 16),
    b: Number.parseInt(raw.slice(4, 6), 16),
  };
}

/** Luminance relative WCAG (0–1). */
export function verseColorLuminance(hex: string): number {
  const rgb = parseHex(normalizeVerseColor(hex));
  if (!rgb) return 0.2;
  const toLinear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

/** Hex normalisé en #rrggbb minuscule (affichage UI). */
export function formatVerseColorHex(hex: string): string {
  return normalizeVerseColor(hex);
}

/** Rapport de contraste WCAG 2.x entre deux couleurs (1–21). */
export function contrastRatio(a: string, b: string): number {
  const la = verseColorLuminance(a);
  const lb = verseColorLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Encre lisible sur un fond : celle (sombre ou blanche) qui donne le meilleur
 * contraste WCAG. Un seuil fixe de luminance (ex. 0.55) met du blanc sur des
 * fonds moyens (#90a6d6 → 2.5:1) ; l'égalité réelle est vers L ≈ 0.18.
 */
export function readableInkOn(bg: string, dark = "#0d1117"): string {
  return contrastRatio(bg, dark) >= contrastRatio(bg, "#ffffff") ? dark : "#ffffff";
}

/** Encre du ✓ sur swatch (contraste vs fond). */
export function verseSwatchCheckInk(hex: string): string {
  return readableInkOn(hex);
}

/** Nom approximatif FR pour a11y (ne repose pas sur la seule couleur). */
export function verseColorHueLabel(hex: string): string {
  const rgb = parseHex(normalizeVerseColor(hex));
  if (!rgb) return "Couleur";
  const { r, g, b } = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const light = (max + min) / (2 * 255);
  const sat = delta === 0 ? 0 : delta / (255 - Math.abs(2 * light * 255 - 255));

  if (sat < 0.12) {
    if (light > 0.85) return "Blanc";
    if (light > 0.55) return "Gris clair";
    if (light > 0.25) return "Gris";
    return "Noir";
  }

  let hue = 0;
  if (delta !== 0) {
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }

  if (hue < 15 || hue >= 345) return light > 0.55 ? "Rose" : "Rouge";
  if (hue < 40) return "Orange";
  if (hue < 65) return "Jaune";
  if (hue < 150) return "Vert";
  if (hue < 200) return "Cyan";
  if (hue < 255) return "Bleu";
  if (hue < 290) return "Violet";
  return "Rose";
}

export type HsvColor = { h: number; s: number; v: number };

/**
 * Valeur HSV (V) cible pour marks lisibles :
 * dark → tons clairs ; light → pastels (surligneur, não tinta escura).
 */
export function themeTargetValue(theme: "light" | "dark"): number {
  return theme === "dark" ? 0.9 : 0.72;
}

/** @deprecated Preferir themeTargetValue */
export function themeDefaultValue(theme: "light" | "dark"): number {
  return themeTargetValue(theme);
}

/**
 * Saturation max pour marks pastel (évite #d1007f saturé sur fond sombre).
 * dark → pastel plus doux ; light → un peu plus de chroma.
 */
export function themeMaxSaturation(theme: "light" | "dark"): number {
  return theme === "dark" ? 0.55 : 0.65;
}

/**
 * Résolution déterministique d’une couleur de marquage pour le thème :
 * H préservé, S plafonnée, V forcé à la cible thème.
 */
export function resolveVerseMarkColor(
  hex: string,
  theme: "light" | "dark",
): string {
  const { h, s } = hexToHsv(normalizeVerseColor(hex));
  const cappedS = Math.min(s, themeMaxSaturation(theme));
  return hsvToHex(h, cappedS, themeTargetValue(theme));
}

/** Alias : adapte toute couleur libre au thème (marks / preferências / editor). */
export function adaptVerseColorForTheme(
  hex: string,
  theme: "light" | "dark",
): string {
  return resolveVerseMarkColor(hex, theme);
}

/** Clé teinte+saturation pour reconnaître la même couleur sous deux luminosités. */
export function verseColorFamilyKey(hex: string): string {
  const { h, s, v } = hexToHsv(hex);
  if (s < 0.12) return `g:${Math.round(v * 5)}`;
  return `${Math.round(h / 12) * 12}:${Math.round(s * 8)}`;
}

export function sameVerseColorFamily(a: string, b: string): boolean {
  return verseColorFamilyKey(a) === verseColorFamilyKey(b);
}

export function isPresetVerseColor(hex: string): boolean {
  const n = normalizeVerseColor(hex);
  return VERSE_COLOR_PRESETS.some((c) => sameVerseColorFamily(c.hex, n));
}

export function hexToHsv(hex: string): HsvColor {
  const rgb = parseHex(normalizeVerseColor(hex));
  if (!rgb) return { h: 210, s: 0.65, v: 0.55 };
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.min(1, Math.max(0, s));
  const vv = Math.min(1, Math.max(0, v));
  const c = vv * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vv - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hh < 60) [rp, gp, bp] = [c, x, 0];
  else if (hh < 120) [rp, gp, bp] = [x, c, 0];
  else if (hh < 180) [rp, gp, bp] = [0, c, x];
  else if (hh < 240) [rp, gp, bp] = [0, x, c];
  else if (hh < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  const ch = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${ch(rp)}${ch(gp)}${ch(bp)}`;
}

function mixHex(hex: string, toward: string, amount: number): string {
  const a = parseHex(hex);
  const b = parseHex(toward);
  if (!a || !b) return hex;
  const t = Math.min(1, Math.max(0, amount));
  const ch = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `#${[ch(a.r, b.r), ch(a.g, b.g), ch(a.b, b.b)]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("")}`;
}

export type VerseActionTone = {
  /** Couleur de surlignage / carte. */
  tint: string;
  /** Fond du CTA « Créer flashcard ». */
  fill: string;
  /** Texte du CTA (contraste auto). */
  ink: string;
};

/**
 * Algo UX couleur : le swatch reste fidèle ;
 * le CTA suit la teinte sélectionnée (light + dark).
 * dark : marks déjà pastels (V haut) — garder la matiz visible, pas de gris neutre.
 */
export function verseActionTone(
  hex: string,
  theme: "light" | "dark" = "light",
): VerseActionTone {
  const tint = normalizeVerseColor(hex);
  const lum = verseColorLuminance(tint);
  let fill: string;
  if (theme === "dark") {
    if (lum >= 0.72) {
      fill = mixHex(tint, "#0d1117", 0.1);
    } else if (lum >= 0.45) {
      fill = mixHex(tint, "#ffffff", 0.1);
    } else {
      fill = mixHex(tint, "#ffffff", 0.32);
    }
  } else if (lum >= 0.62) {
    fill = mixHex(tint, "#ffffff", 0.1);
  } else if (lum >= 0.4) {
    fill = mixHex(tint, "#ffffff", 0.28);
  } else {
    fill = mixHex(tint, "#ffffff", 0.42);
  }
  return {
    tint,
    fill,
    ink: readableInkOn(fill, "#1c1c1c"),
  };
}

export function loadPreferredVerseColor(): string {
  try {
    return normalizeVerseColor(localStorage.getItem(PREFERRED_COLOR_KEY));
  } catch {
    return DEFAULT_VERSE_COLOR;
  }
}

export function savePreferredVerseColor(hex: string): void {
  try {
    localStorage.setItem(PREFERRED_COLOR_KEY, normalizeVerseColor(hex));
  } catch {
    /* ignore quota / private mode */
  }
}

export function loadVerseColorSlots(): VerseColorSlots {
  const slots: VerseColorSlots = Array.from(
    { length: VERSE_COLOR_SLOT_COUNT },
    () => null,
  );
  try {
    const raw = localStorage.getItem(COLOR_SLOTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (!Array.isArray(parsed)) return slots;
    for (let i = 0; i < VERSE_COLOR_SLOT_COUNT; i++) {
      slots[i] = parseVerseHex(String(parsed[i] ?? ""));
    }
  } catch {
    /* ignore */
  }
  return slots;
}

/** Grava a cor só no slot `index` (os outros ficam intactos) e devolve os slots. */
export function saveVerseColorSlot(index: number, hex: string): VerseColorSlots {
  const slots = loadVerseColorSlots();
  if (index < 0 || index >= VERSE_COLOR_SLOT_COUNT) return slots;
  slots[index] = normalizeVerseColor(hex);
  try {
    localStorage.setItem(COLOR_SLOTS_KEY, JSON.stringify(slots));
  } catch {
    /* ignore quota / private mode */
  }
  return slots;
}
