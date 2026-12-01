/**
 * Thème CLEVENCODE — light | dark | petrol | system.
 * `petrol` (azul-petróleo) é uma paleta sobre o tema escuro: resolve para
 * `dark` (herda todas as regras dark) e só troca os tokens de cor
 * (`html[data-palette="petrol"]` em index.css).
 */

import {
  getStorageAdapter,
  STORAGE_PREF_KEYS,
} from "./services/storage/StorageAdapter";

export type ThemePref = "light" | "dark" | "petrol" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = STORAGE_PREF_KEYS.theme;

/** Âncoras do color system (CSS: --ink / --paper). */
export const BRAND_INK = "#0D1117";
export const BRAND_PAPER = "#FFFFFF";

export const THEME_COLORS: Record<ResolvedTheme, string> = {
  light: BRAND_PAPER,
  dark: BRAND_INK,
};

/** Âncoras da paleta azul-petróleo (fundo / texto) — iguais ao CSS. */
export const PETROL_INK = "#002B2B";
export const PETROL_PAPER = "#E3F1F1";

export type ThemePalette = "petrol";

export function isThemePref(value: unknown): value is ThemePref {
  return (
    value === "light" || value === "dark" || value === "petrol" || value === "system"
  );
}

/** Paleta de cor sobre o tema resolvido (null = cores base light/dark). */
export function themePalette(pref: ThemePref = loadThemePref()): ThemePalette | null {
  return pref === "petrol" ? "petrol" : null;
}

/** Cor de fundo do tema (meta theme-color, status bar nativa, boot). */
export function themeBackground(pref: ThemePref = loadThemePref()): string {
  if (themePalette(pref) === "petrol") return PETROL_INK;
  return THEME_COLORS[resolveTheme(pref)];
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
  if (pref === "petrol") return "dark";
  return pref;
}

/** Toggle d’apparence : uniquement clair ↔ sombre (quitte `system` si besoin). */
export function nextThemePref(pref: ThemePref): ThemePref {
  return resolveTheme(pref) === "light" ? "dark" : "light";
}

export function themePrefLabel(pref: ThemePref): string {
  if (pref === "petrol") return "Thème pétrole";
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

/** Applique le thème résolu sur <html> + meta. */
export function applyTheme(pref: ThemePref = loadThemePref()): ResolvedTheme {
  const resolved = resolveTheme(pref);
  const palette = themePalette(pref);
  const root = document.documentElement;
  const bg = themeBackground(pref);
  const fg = palette === "petrol"
    ? PETROL_PAPER
    : resolved === "dark"
      ? BRAND_PAPER
      : BRAND_INK;
  root.dataset.theme = resolved;
  if (palette) root.dataset.palette = palette;
  else delete root.dataset.palette;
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
