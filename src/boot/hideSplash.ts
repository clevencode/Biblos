/**
 * Duas camadas de arranque, retiradas em momentos diferentes (AppReadiness):
 *  1. splash nativa (Capacitor, fundo sólido) → `hideAppSplash`, com o shell
 *     estável (prefs + markShellReady + 2 rAF) — anti-CLS no relançamento;
 *  2. ecrã de arranque web com o logo (`#boot-splash`, index.html) →
 *     `releaseBootSplash`, quando há conteúdo (1.º capítulo, gate ou erro) —
 *     sem ecrã vazio entre o logo e o texto.
 * Ambas idempotentes; erros de arranque / timeouts chamam as duas para nada
 * ficar preso.
 */

import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";

let hidden = false;
let bootSplashReleased = false;

/** Ecrã de arranque web (logo, `#boot-splash` no index.html): fade e sai. */
export function releaseBootSplash(): void {
  if (bootSplashReleased) return;
  bootSplashReleased = true;
  const splash = document.getElementById("boot-splash");
  if (!splash) return;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) {
    splash.remove();
    return;
  }
  splash.classList.add("is-leaving");
  /* transitionend pode não chegar (aba em 2.º plano): teto fixo. */
  const done = () => splash.remove();
  splash.addEventListener("transitionend", (event) => {
    /* Só o fade do próprio ecrã (o do logo também borbulha até aqui). */
    if (event.target === splash) done();
  });
  window.setTimeout(done, 400);
}

export async function hideAppSplash(): Promise<void> {
  if (hidden) return;
  hidden = true;

  if (!Capacitor.isNativePlatform()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 0 });
  } catch (error) {
    console.warn("[splash] hide failed", error);
  }
}
