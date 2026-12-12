import { Capacitor, registerPlugin } from "@capacitor/core";
import { THEME_COLORS, type ResolvedTheme } from "./theme";

type SystemBarsColorNative = {
  apply(options: { color: string; dark: boolean }): Promise<void>;
};

/** Plugin nativo (android/…/SystemBarsColorPlugin.java). */
const systemBars = registerPlugin<SystemBarsColorNative>("SystemBarsColor");

/**
 * Barras do sistema (estado + navegação) fundidas com o fundo da app e
 * ícones do tema — sempre visíveis, também na tela cheia do leitor (só em
 * Capacitor nativo; no navegador vale a meta `theme-color`).
 */
export async function syncNativeChrome(resolved: ResolvedTheme = "light"): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await systemBars.apply({
      color: THEME_COLORS[resolved],
      dark: resolved === "dark",
    });
  } catch (error) {
    console.warn("system bars setup failed", error);
  }
}
