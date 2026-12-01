/**
 * Esconde o ecrã de arranque (logo web, `#boot-splash`) e a splash nativa
 * (Capacitor). Idempotente.
 * Caminho normal: AppReadiness, após shell estável (prefs + markShellReady +
 * 2 rAF) — anti-CLS no relançamento. Também chamada como rede de segurança
 * (erro de arranque / timeout) para a splash nunca ficar presa.
 */

import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";

let hidden = false;

/** Ecrã de arranque web (logo, `#boot-splash` no index.html): fade e sai. */
function removeBootSplash(): void {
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

  removeBootSplash();

  if (!Capacitor.isNativePlatform()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 0 });
  } catch (error) {
    console.warn("[splash] hide failed", error);
  }
}
