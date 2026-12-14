/**
 * Auto-scroll inteligente da conversa (padrão « stick to bottom » das apps
 * de chat): enquanto a resposta chega, o ecrã acompanha o fim **só se o
 * leitor já estiver na base**. Se ele subir para ler, o acompanhamento pára
 * e `showJump` pede o botão flutuante « ↓ Nouvelle réponse »; tocar nele (ou
 * voltar à base) retoma.
 *
 * @param scroller contentor com scroll da conversa
 * @param content muda a cada atualização da última resposta (texto/estado)
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** Distância ao fim que ainda conta como « na base » (px). */
export const BOTTOM_SLACK = 96;

export function isAtBottom(el: HTMLElement, slack = BOTTOM_SLACK): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= slack;
}

export function useStickToBottom(
  scroller: React.RefObject<HTMLElement | null>,
  content: string,
) {
  const atBottomRef = useRef(true);
  const [showJump, setShowJump] = useState(false);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      atBottomRef.current = isAtBottom(el);
      if (atBottomRef.current) setShowJump(false);
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [scroller]);

  /* Antes da pintura: na base → segue o fim; acima → oferece o botão. */
  const firstRef = useRef(true);
  useLayoutEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    const el = scroller.current;
    if (!el) return;
    if (atBottomRef.current) {
      if (!isAtBottom(el, 1)) el.scrollTop = el.scrollHeight;
    } else if (!isAtBottom(el)) {
      setShowJump(true);
    }
  }, [content, scroller]);

  const jumpToBottom = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    atBottomRef.current = true;
    setShowJump(false);
    const reduce =
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [scroller]);

  /** Conversa trocada / nova: volta a seguir, sem botão. */
  const reset = useCallback(() => {
    atBottomRef.current = true;
    setShowJump(false);
  }, []);

  return { showJump, jumpToBottom, reset };
}
