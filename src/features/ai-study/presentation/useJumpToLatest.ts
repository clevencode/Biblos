/**
 * Conversa da IA sem scroll automático: a pergunta nova sobe ao topo
 * (`revealLatest`) e a resposta escreve-se por baixo, lida ao ritmo do
 * leitor — o ecrã não persegue o texto (padrão das apps de chat atuais).
 *
 * Botão « ↓ Nouvelle réponse » (`showJump`), afinado para aparecer só quando
 * serve:
 * - só por texto novo (resposta a ser escrita) que já passou o fundo do
 *   ecrã — mede-se o fim do TEXTO da resposta, não o espaço reservado por
 *   baixo da última troca;
 * - não durante a subida da pergunta ao topo (`REVEAL_GRACE_MS`) e só se o
 *   texto continuar escondido um instante (`SHOW_DELAY_MS`) — sem piscar;
 * - some assim que o fim do texto fica à vista (scroll do leitor), e fica
 *   depois de a resposta acabar se o fim ainda não foi visto;
 * - tocar leva ao fim do texto (não ao fundo vazio da troca);
 * - o fundo visível desconta o que flutua por cima da conversa (seletor de
 *   estilo sobre a barra, `coverTop`): texto tapado não conta como visto.
 *
 * @param scroller contentor com scroll da conversa
 * @param answerEnd fim do texto da última resposta (o seu bloco)
 * @param content muda a cada atualização da última resposta (id:estado:tamanho)
 * @param live resposta a ser escrita
 * @param turn id da última troca (pergunta nova → nova subida ao topo)
 * @param coverTop topo do que flutua sobre o fundo da conversa (∞ = nada)
 */
import { useCallback, useEffect, useRef, useState } from "react";

/** Subida da pergunta ao topo (scroll suave): o botão espera. */
export const REVEAL_GRACE_MS = 700;
/** Texto escondido durante isto antes de mostrar o botão (sem piscar). */
export const SHOW_DELAY_MS = 350;
/** Margem do fundo visível (px): o botão tapa esta faixa. */
export const BOTTOM_EDGE_PX = 8;

/** O fim do texto passa o fundo visível do scroller? */
export function endHidden(
  scrollerBottom: number,
  endBottom: number,
  edge = BOTTOM_EDGE_PX,
): boolean {
  return endBottom > scrollerBottom - edge;
}

/** Fundo visível: o do scroller, ou o topo do que flutua por cima dele. */
export function visibleBottom(scrollerBottom: number, coverTop = Infinity): number {
  return Math.min(scrollerBottom, coverTop);
}

/** Margem acima do fundo visível ao saltar para o fim do texto (px). */
export const JUMP_MARGIN_PX = 16;

export function useJumpToLatest(
  scroller: React.RefObject<HTMLElement | null>,
  answerEnd: () => Element | null,
  content: string,
  live: boolean,
  turn: number | null,
  coverTop: () => number = () => Infinity,
) {
  const [showJump, setShowJump] = useState(false);
  const endRef = useRef(answerEnd);
  endRef.current = answerEnd;
  const coverRef = useRef(coverTop);
  coverRef.current = coverTop;
  const bottomOf = useCallback(() => {
    const el = scroller.current;
    return el ? visibleBottom(el.getBoundingClientRect().bottom, coverRef.current()) : 0;
  }, [scroller]);
  const graceUntil = useRef(0);

  const hidden = useCallback(() => {
    const el = scroller.current;
    const end = endRef.current();
    if (!el || !end) return false;
    return endHidden(bottomOf(), end.getBoundingClientRect().bottom);
  }, [scroller, bottomOf]);

  /* Pergunta nova: sem botão enquanto sobe ao topo. */
  useEffect(() => {
    graceUntil.current = Date.now() + REVEAL_GRACE_MS;
    setShowJump(false);
  }, [turn]);

  /* Fim do texto à vista (scroll do leitor) → esconde. */
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      if (!hidden()) setShowJump(false);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [scroller, hidden]);

  /* Texto novo escondido por baixo, um instante depois → mostra (também
     no último pedaço, quando a resposta acaba de chegar). */
  const wasLive = useRef(live);
  useEffect(() => {
    const justEnded = wasLive.current && !live;
    wasLive.current = live;
    if (!live && !justEnded) return;
    const wait = Math.max(SHOW_DELAY_MS, graceUntil.current - Date.now());
    const timer = window.setTimeout(() => {
      if (hidden()) setShowJump(true);
    }, wait);
    return () => window.clearTimeout(timer);
  }, [content, live, hidden]);

  /* Fim do texto logo acima do fundo VISÍVEL (não por baixo do seletor). */
  const jumpToBottom = useCallback(() => {
    setShowJump(false);
    const el = scroller.current;
    const end = endRef.current();
    if (!el || !end) return;
    const reduce =
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    const delta = end.getBoundingClientRect().bottom - (bottomOf() - JUMP_MARGIN_PX);
    el.scrollBy({ top: delta, behavior: reduce ? "auto" : "smooth" });
  }, [scroller, bottomOf]);

  /** Conversa trocada / nova: sem botão. */
  const reset = useCallback(() => setShowJump(false), []);

  return { showJump, jumpToBottom, reset };
}
