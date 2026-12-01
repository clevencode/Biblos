/**
 * Thème CLEVENCODE — light | dark | system, + cor do tema (neutral | petrol).
 * A cor é independente do claro/escuro: `petrol` (azul-petróleo) mantém
 * `data-theme` e todas as regras light/dark, e só troca os tokens de cor
 * (`html[data-palette="petrol"]` em index.css).
 */

import {
  getStorageAdapter,
  STORAGE_PREF_KEYS,
} from "./services/storage/StorageAdapter";

export type ThemePref = "light" | "dark" | "system";
export type ThemeColor = "neutral" | "petrol";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = STORAGE_PREF_KEYS.theme;
export const THEME_COLOR_STORAGE_KEY = STORAGE_PREF_KEYS.themeColor;

/** Âncoras do color system (CSS: --ink / --paper). */
export const BRAND_INK = "#0D1117";
export const BRAND_PAPER = "#FFFFFF";

export const THEME_COLORS: Record<ResolvedTheme, string> = {
  light: BRAND_PAPER,
  dark: BRAND_INK,
};

/** Fundo / texto por cor e tema resolvido — iguais ao CSS e ao boot (index.html). */
const THEME_COLOR_BG: Record<ThemeColor, Record<ResolvedTheme, string>> = {
  neutral: { light: BRAND_PAPER, dark: BRAND_INK },
  petrol: { light: "#F1F8F8", dark: "#000E0E" },
};
const THEME_COLOR_FG: Record<ThemeColor, Record<ResolvedTheme, string>> = {
  neutral: { light: BRAND_INK, dark: BRAND_PAPER },
  petrol: { light: "#002B2B", dark: "#E3F1F1" },
};

export function isThemePref(value: unknown): value is ThemePref {
  return value === "light" || value === "dark" || value === "system";
}

export function isThemeColor(value: unknown): value is ThemeColor {
  return value === "neutral" || value === "petrol";
}

export function loadThemeColor(): ThemeColor {
  try {
    const raw = localStorage.getItem(THEME_COLOR_STORAGE_KEY);
    if (isThemeColor(raw)) return raw;
  } catch {
    /* ignore */
  }
  return "neutral";
}

export function saveThemeColor(color: ThemeColor): void {
  try {
    localStorage.setItem(THEME_COLOR_STORAGE_KEY, color);
  } catch {
    /* ignore */
  }
  void getStorageAdapter().setString(THEME_COLOR_STORAGE_KEY, color);
}

/** Cor de fundo do tema (meta theme-color, status bar nativa). */
export function themeBackground(
  pref: ThemePref = loadThemePref(),
  color: ThemeColor = loadThemeColor(),
): string {
  return THEME_COLOR_BG[color][resolveTheme(pref)];
}

/** Leitura síncrona (localStorage / espelho Preferences). */
export function loadThemePref(): ThemePref {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemePref(raw)) return raw;
  } catch {
    /* ignore */
  }
  return "system";
}

export function saveThemePref(pref: ThemePref): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    /* ignore */
  }
  void getStorageAdapter().setString(THEME_STORAGE_KEY, pref);
}

export function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function resolveTheme(pref: ThemePref = loadThemePref()): ResolvedTheme {
  if (pref === "system") return systemPrefersDark() ? "dark" : "light";
  return pref;
}

/** Toggle d’apparence : uniquement clair ↔ sombre (quitte `system` si besoin). */
export function nextThemePref(pref: ThemePref): ThemePref {
  return resolveTheme(pref) === "light" ? "dark" : "light";
}

export function themePrefLabel(pref: ThemePref): string {
  const resolved = resolveTheme(pref);
  return resolved === "light" ? "Thème clair" : "Thème sombre";
}

export function updateThemeColorMeta(
  resolved: ResolvedTheme,
  color: string = THEME_COLORS[resolved],
): void {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", color);
  const apple = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (apple) {
    apple.setAttribute("content", resolved === "dark" ? "black-translucent" : "default");
  }
}

/** Applique le thème résolu (+ cor) sur <html> + meta. */
export function applyTheme(
  pref: ThemePref = loadThemePref(),
  color: ThemeColor = loadThemeColor(),
): ResolvedTheme {
  const resolved = resolveTheme(pref);
  const root = document.documentElement;
  const bg = THEME_COLOR_BG[color][resolved];
  const fg = THEME_COLOR_FG[color][resolved];
  root.dataset.theme = resolved;
  if (color === "neutral") delete root.dataset.palette;
  else root.dataset.palette = color;
  root.style.colorScheme = resolved;
  /* Mantém inline até o CSS do tema estar activo — evita flash/CLS no relançamento. */
  root.style.backgroundColor = bg;
  root.style.color = fg;
  updateThemeColorMeta(resolved, bg);
  return resolved;
}

/** Écoute OS quand pref === system. Retourne unsubscribe. */
export function watchSystemTheme(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = () => onChange();
  mq.addEventListener("change", handler);
  return () => mq.removeEventListener("change", handler);
}
