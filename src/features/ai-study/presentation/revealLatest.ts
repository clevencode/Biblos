/**
 * Pergunta nova na conversa: a última troca ganha a altura da área visível
 * (`--ai-latest-min-h`, CSS `.ai-study-exchange.is-latest`) e sobe ao topo
 * do scroller — a resposta escreve-se por baixo, à vista, sem o ecrã a
 * perseguir cada palavra do streaming.
 */
const TOP_GAP = 12;

export function revealLatest(
  scroller: HTMLElement | null,
  latest: HTMLElement | null,
) {
  if (!scroller || !latest) return;
  scroller.style.setProperty("--ai-latest-min-h", `${scroller.clientHeight}px`);
  const top =
    scroller.scrollTop +
    latest.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top -
    TOP_GAP;
  const reduce =
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  scroller.scrollTo({ top: Math.max(0, top), behavior: reduce ? "auto" : "smooth" });
}
