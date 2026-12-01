import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { bookHeroFor, warmBookHero } from "../bible/bookHero";

export type BookHeroPhase = "hidden" | "shown" | "leaving";

type UseBookHeroOptions = {
  /** Leitor visível (só então pré-carrega a imagem). */
  active: boolean;
  bookId: string;
  chapterId: string;
  /** O hero só aparece em tela cheia. */
  readerFullscreen: boolean;
  /** Scroller do texto — compensação de scroll quando o hero entra/sai. */
  scrollRef: RefObject<HTMLElement | null>;
};

/**
 * Hero full-bleed da categoria do livro (`bookHero`), só em tela cheia.
 *
 * Fases: shown (tela cheia) → leaving (a recolher ao sair da tela cheia, se
 * estiver à vista) → hidden. Derivado no render: ao mudar de capítulo ou
 * entrar na tela cheia salta logo para a fase certa. Quando o hero entra/sai
 * a meio do capítulo, o scroll é compensado para o versículo lido não saltar.
 */
export function useBookHero({
  active,
  bookId,
  chapterId,
  readerFullscreen,
  scrollRef,
}: UseBookHeroOptions) {
  const bookHero = useMemo(() => bookHeroFor(bookId), [bookId]);
  const hasHero = bookHero != null;
  const showHero = readerFullscreen && hasHero;

  /* Pré-carrega a imagem do livro aberto em idle → tela cheia instantânea. */
  useEffect(() => {
    if (!active || !hasHero) return;
    const id = bookId;
    const t = window.setTimeout(() => warmBookHero(id), 1500);
    return () => window.clearTimeout(t);
  }, [active, hasHero, bookId]);

  /** Imagem do hero pronta (decodificada) → só então entra com o fade. */
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  const [phase, setPhase] = useState<BookHeroPhase>(showHero ? "shown" : "hidden");
  if (showHero && phase !== "shown") setPhase("shown");
  else if (!hasHero && phase !== "hidden") setPhase("hidden");
  else if (!showHero && phase === "shown") setPhase("leaving");
  const rendered = phase !== "hidden";

  /** Espaço que o hero acrescenta antes do texto (altura + margens negativas). */
  const shiftRef = useRef(0);
  /** Saída instantânea (hero fora de vista): compensar o scroll ao remover. */
  const compensateOutRef = useRef(false);
  const prevRef = useRef({ rendered, chapter: `${bookId}.${chapterId}` });

  /*
   * A sair da tela cheia: se o hero está à vista, recolhe (CSS .is-leaving;
   * no fim ocupa 0px, nada a compensar). Se já passou do topo do ecrã (a meio
   * do capítulo) ou com movimento reduzido, sai já e compensa o scroll.
   */
  useLayoutEffect(() => {
    if (phase !== "leaving") return;
    const root = scrollRef.current;
    const hero = root?.querySelector<HTMLElement>(".bible-passage-hero");
    const visible =
      Boolean(root && hero) &&
      hero!.getBoundingClientRect().bottom > root!.getBoundingClientRect().top + 1;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!visible || reduceMotion) {
      compensateOutRef.current = true;
      setPhase("hidden");
      return;
    }
    // Rede de segurança: sem frames (app em segundo plano a meio do
    // recolher) o animationend só chega ao voltar — termina na mesma.
    const fallback = window.setTimeout(() => setPhase("hidden"), 500);
    return () => window.clearTimeout(fallback);
  }, [phase, scrollRef]);

  /*
   * Hero entra/sai por cima do texto a meio do capítulo: compensa o scroll
   * para o versículo que se lê não saltar. No topo não compensa ao entrar
   * (o hero deve ficar à vista).
   */
  useLayoutEffect(() => {
    const root = scrollRef.current;
    const chapter = `${bookId}.${chapterId}`;
    const prev = prevRef.current;
    prevRef.current = { rendered, chapter };
    const compensateOut = compensateOutRef.current;
    compensateOutRef.current = false;
    if (!root || prev.rendered === rendered || prev.chapter !== chapter) return;
    if (rendered) {
      const hero = root.querySelector<HTMLElement>(".bible-passage-hero");
      const head = root.querySelector<HTMLElement>(".bible-passage-head");
      if (!hero) return;
      shiftRef.current =
        hero.offsetHeight +
        (parseFloat(getComputedStyle(hero).marginTop) || 0) +
        (head ? parseFloat(getComputedStyle(head).marginTop) || 0 : 0);
      if (root.scrollTop > 8) root.scrollTop += shiftRef.current;
    } else if (compensateOut && shiftRef.current) {
      root.scrollTop = Math.max(0, root.scrollTop - shiftRef.current);
    }
  }, [rendered, bookId, chapterId, scrollRef]);

  /** Fim da animação de recolher (`animationend` do próprio hero). */
  const onLeaveEnd = useCallback(() => {
    setPhase((current) => (current === "leaving" ? "hidden" : current));
  }, []);

  return {
    bookHero,
    hasHero,
    phase,
    rendered,
    loadedSrc,
    onImageReady: setLoadedSrc,
    onLeaveEnd,
  };
}
