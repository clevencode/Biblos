/**
 * Conversa da IA sem scroll automático: a pergunta nova sobe ao topo
 * (`revealLatest`) e a resposta escreve-se por baixo, lida ao ritmo do
 * leitor — o ecrã não persegue o texto até ao fim (padrão das apps de chat
 * atuais). Quando a resposta cresce para lá do fundo do ecrã, `showJump`
 * mostra o botão « ↓ » para ir ao fim; chegar ao fundo esconde-o.
 *
 * @param scroller contentor com scroll da conversa
 * @param content muda a cada atualização da última resposta (texto/estado)
 * @param live resposta a ser escrita (o botão só aparece por texto novo)
 */
import { useCallback, useEffect, useLayoutEffect, useState } from "react";

/** Distância ao fim que ainda conta como « no fundo » (px). */
export const BOTTOM_SLACK = 96;

export function isAtBottom(el: HTMLElement, slack = BOTTOM_SLACK): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= slack;
}

export function useJumpToLatest(
  scroller: React.RefObject<HTMLElement | null>,
  content: string,
  live: boolean,
) {
  const [showJump, setShowJump] = useState(false);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      if (isAtBottom(el)) setShowJump(false);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [scroller]);

  /* Texto novo para lá do fundo do ecrã → oferece o botão (sem scroll). */
  useLayoutEffect(() => {
    const el = scroller.current;
    if (live && el && !isAtBottom(el)) setShowJump(true);
  }, [content, live, scroller]);

  const jumpToBottom = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setShowJump(false);
    const reduce =
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [scroller]);

  /** Conversa trocada / nova: sem botão. */
  const reset = useCallback(() => setShowJump(false), []);

  return { showJump, jumpToBottom, reset };
}
