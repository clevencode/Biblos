/**
 * Leitura em voz alta de uma resposta: o parágrafo a ser lido (dado pelo
 * leitor, `subscribeSpeechProgress`) fica destacado (`.is-reading`) e o
 * scroll acompanha-o quando sai da vista. Se o leitor mexer no scroll
 * (dedo, roda, teclado), o acompanhamento espera uns segundos — o destaque
 * continua.
 */
import { useEffect, type RefObject } from "react";
import { subscribeSpeechProgress } from "./answerSpeech";

/** Depois de um scroll do leitor, o texto não é puxado durante… */
const USER_SCROLL_PAUSE_MS = 4000;
/** Margens da zona « à vista » (barra de topo e barra de pergunta). */
const VIEW_TOP_PX = 72;
const VIEW_BOTTOM_PX = 140;

function inView(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  return (
    rect.top >= VIEW_TOP_PX && rect.bottom <= window.innerHeight - VIEW_BOTTOM_PX
  );
}

export function useReadingFollow(
  containerRef: RefObject<HTMLElement | null>,
  speechKey: string,
  active: boolean,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!active || !container) return;
    let current: Element | null = null;
    let currentIndex = -1;
    let pausedUntil = 0;
    const pause = () => {
      pausedUntil = Date.now() + USER_SCROLL_PAUSE_MS;
    };
    const onKey = (event: KeyboardEvent) => {
      if (/^(Arrow|Page|Home|End| )/.test(event.key)) pause();
    };
    window.addEventListener("wheel", pause, { passive: true });
    window.addEventListener("touchmove", pause, { passive: true });
    window.addEventListener("keydown", onKey);

    const off = subscribeSpeechProgress((key, index) => {
      if (key !== speechKey || index === currentIndex) return;
      currentIndex = index;
      current?.classList.remove("is-reading");
      current = container.querySelector(`[data-speech="${index}"]`);
      if (!current) return;
      current.classList.add("is-reading");
      if (Date.now() < pausedUntil || inView(current)) return;
      const tall =
        current.getBoundingClientRect().height > window.innerHeight * 0.5;
      const reduce = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      current.scrollIntoView({
        block: tall ? "start" : "center",
        behavior: reduce ? "auto" : "smooth",
      });
    });

    return () => {
      off();
      window.removeEventListener("wheel", pause);
      window.removeEventListener("touchmove", pause);
      window.removeEventListener("keydown", onKey);
      current?.classList.remove("is-reading");
    };
  }, [containerRef, speechKey, active]);
}
