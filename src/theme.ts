/** Thème CLEVENCODE — light | dark | system | eink. */

import {
  getStorageAdapter,
  STORAGE_PREF_KEYS,
} from "./services/storage/StorageAdapter";

/**
 * `eink`: monocromático para ecrãs de tinta eletrónica — assenta no tema claro
 * (`data-theme="light"`) e reescreve-o via `data-eink` (papel cinzento,
 * contraste alto, sem animações).
 */
export type ThemePref = "light" | "dark" | "system" | "eink";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = STORAGE_PREF_KEYS.theme;

/** Âncoras do color system (CSS: --ink / --paper). */
export const BRAND_INK = "#000000";
export const BRAND_PAPER = "#FFFFFF";
/** Papel do tema e-ink (CSS: html[data-eink] --paper / --bg). */
export const EINK_PAPER = "#EFEFEF";

export const THEME_COLORS: Record<ResolvedTheme, string> = {
  light: BRAND_PAPER,
  dark: BRAND_INK,
};

export function isThemePref(value: unknown): value is ThemePref {
  return value === "light" || value === "dark" || value === "system" || value === "eink";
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
  if (pref === "eink") return "light";
  return pref;
}

/** Cor do fundo da app (meta theme-color, barras do sistema, arranque). */
export function themeChromeColor(pref: ThemePref = loadThemePref()): string {
  if (pref === "eink") return EINK_PAPER;
  return THEME_COLORS[resolveTheme(pref)];
}

function updateThemeColorMeta(resolved: ResolvedTheme, color: string): void {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", color);
  const apple = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (apple) {
    apple.setAttribute("content", resolved === "dark" ? "black-translucent" : "default");
  }
}

/** Applique le thème résolu sur <html> + meta. */
export function applyTheme(pref: ThemePref = loadThemePref()): ResolvedTheme {
  const resolved = resolveTheme(pref);
  const root = document.documentElement;
  const bg = themeChromeColor(pref);
  const fg = resolved === "dark" ? BRAND_PAPER : BRAND_INK;
  root.dataset.theme = resolved;
  if (pref === "eink") root.dataset.eink = "";
  else delete root.dataset.eink;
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
