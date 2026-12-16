/**
 * Mede o envolvimento real com o capítulo aberto e promove a abertura a
 * « lido » só quando se qualifica (regras em `bible/readingEngagement`).
 *
 * Sinais: documento visível + leitor ativo, interação recente (scroll, toque,
 * tecla, roda) ou áudio deste capítulo a tocar, e último versículo no ecrã.
 * Escritas raras: uma ao qualificar e uma ao sair (tempo ativo final), para a
 * sync não reenviar o journal a cada segundo.
 */
import { useEffect, useRef, type RefObject } from "react";
import { recordReadingEngagement } from "../activityLog";
import { EngagementClock } from "../bible/readingEngagement";

const TICK_MS = 1_000;
/** Tempo ativo novo mínimo para gravar à saída (evita escritas inúteis). */
const FLUSH_MIN_SEC = 5;

export function useChapterEngagement(input: {
  /** Capítulo mostrado (ex. « JHN.3 »); null = sem texto no ecrã. */
  usfm: string | null;
  versionId: string;
  /** Tempo estimado de leitura do capítulo (ms); null = desconhecido. */
  estimatedMs: number | null;
  scrollRoot: RefObject<HTMLElement | null>;
  /** Leitor visível (separador ativo, sem ecrã por cima). */
  active: boolean;
  /** Áudio deste capítulo a tocar. */
  listening: boolean;
}): void {
  const { usfm, versionId, estimatedMs, scrollRoot } = input;
  const activeRef = useRef(input.active);
  const listeningRef = useRef(input.listening);
  activeRef.current = input.active;
  listeningRef.current = input.listening;

  useEffect(() => {
    if (!usfm || typeof window === "undefined") return;
    const est = estimatedMs ?? 0;
    const clock = new EngagementClock(Date.now(), est);
    let lastInteractionAt = Date.now();
    let reported = false;
    let flushedSec = 0;

    const touch = () => {
      lastInteractionAt = Date.now();
    };
    const root = scrollRoot.current;
    const opts = { passive: true } as const;
    root?.addEventListener("scroll", touch, opts);
    window.addEventListener("pointerdown", touch, opts);
    window.addEventListener("keydown", touch);
    window.addEventListener("wheel", touch, opts);
    window.addEventListener("touchmove", touch, opts);

    const lastVerseVisible = () => {
      const container = scrollRoot.current;
      if (!container) return false;
      const verses = container.querySelectorAll<HTMLElement>("[data-verse]");
      const last = verses[verses.length - 1];
      if (!last) return false;
      const box = last.getBoundingClientRect();
      const view = container.getBoundingClientRect();
      return box.top < Math.min(view.bottom, window.innerHeight) && box.bottom > view.top;
    };

    const save = (read: boolean) => {
      const activeSec = Math.round(clock.activeMs / 1000);
      recordReadingEngagement({ usfm, versionId, activeSec, read, via: clock.via() });
      flushedSec = activeSec;
    };

    const tick = () => {
      clock.tick(Date.now(), {
        visible: document.visibilityState === "visible" && activeRef.current,
        lastInteractionAt,
        listening: listeningRef.current,
      });
      if (!clock.reachedEnd && lastVerseVisible()) clock.reachedEnd = true;
      if (!reported && clock.qualified(est)) {
        reported = true;
        save(true);
      }
    };

    const flush = () => {
      if (Math.round(clock.activeMs / 1000) - flushedSec >= FLUSH_MIN_SEC) save(reported);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
      else touch();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(tick, TICK_MS);

    return () => {
      window.clearInterval(timer);
      tick();
      flush();
      root?.removeEventListener("scroll", touch);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      window.removeEventListener("wheel", touch);
      window.removeEventListener("touchmove", touch);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [usfm, versionId, estimatedMs, scrollRoot]);
}
