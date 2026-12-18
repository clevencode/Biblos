/**
 * Leitura em voz alta de uma resposta: o parágrafo a ser lido (dado pelo
 * leitor, `subscribeSpeechProgress`) fica destacado (`.is-reading`) e o
 * scroll acompanha-o quando sai da vista. Se o leitor mexer no scroll
 * (dedo, roda, teclado), o acompanhamento espera uns segundos — o destaque
 * continua.
 *
 * Navegação por bloco: com a leitura ativa, tocar num parágrafo (ou Enter /
 * Espaço com ele focado) faz o áudio saltar para o início dele
 * (`seekToParagraph`). Toques em referências / botões dentro do bloco e
 * seleção de texto ficam como estavam.
 *
 * Sem leitura ativa (`useBlockDoubleTap`): duplo toque num bloco liga o
 * áudio a partir dele.
 */
import { useEffect, type RefObject } from "react";
import { seekToParagraph, subscribeSpeechProgress } from "./answerSpeech";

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

    /* Bloco tocado → o áudio salta para ele. */
    const blockOf = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      if (target.closest("button, a, input, textarea")) return null;
      const block = target.closest<HTMLElement>("[data-speech]");
      return block && container.contains(block) ? block : null;
    };
    const seek = (block: HTMLElement) => {
      const index = Number(block.dataset.speech);
      if (Number.isInteger(index)) seekToParagraph(speechKey, index);
    };
    const onClick = (event: MouseEvent) => {
      const block = blockOf(event.target);
      if (!block) return;
      /* Arrastar para selecionar texto não é um toque. */
      if (window.getSelection?.()?.toString()) return;
      seek(block);
    };
    const onBlockKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const block = blockOf(event.target);
      if (!block || block !== event.target) return;
      event.preventDefault();
      seek(block);
    };
    container.addEventListener("click", onClick);
    container.addEventListener("keydown", onBlockKey);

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
      container.removeEventListener("click", onClick);
      container.removeEventListener("keydown", onBlockKey);
      current?.classList.remove("is-reading");
    };
  }, [containerRef, speechKey, active]);
}

/** Dois toques no mesmo bloco dentro deste intervalo = duplo toque. */
const DOUBLE_TAP_MS = 400;

/**
 * Duplo toque (ou duplo clique) num bloco `[data-speech]` → `onDouble(índice)`.
 * Detetado pelos dois `click` (o `dblclick` não chega em todos os telemóveis);
 * a palavra que o duplo clique seleciona no computador é desmarcada.
 */
export function useBlockDoubleTap(
  containerRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  onDouble: (paragraph: number) => void,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!enabled || !container) return;
    let last: { block: Element; at: number } | null = null;
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest("button, a, input, textarea")) return;
      const block = event.target.closest<HTMLElement>("[data-speech]");
      if (!block || !container.contains(block)) {
        last = null;
        return;
      }
      const now = event.timeStamp;
      if (last && last.block === block && now - last.at <= DOUBLE_TAP_MS) {
        last = null;
        const index = Number(block.dataset.speech);
        if (!Number.isInteger(index)) return;
        window.getSelection?.()?.removeAllRanges();
        onDouble(index);
        return;
      }
      last = { block, at: now };
    };
    container.addEventListener("click", onClick);
    return () => container.removeEventListener("click", onClick);
  }, [containerRef, enabled, onDouble]);
}
