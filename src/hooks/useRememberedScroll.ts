import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

/** Posição de scroll por lista (dura a sessão da app). */
const positions = new Map<string, number>();

/**
 * Lembra a posição de uma lista que abre e fecha (histórico, surlignages):
 * ao reabrir — ex. « Retourner à … » depois de um salto — volta ao mesmo sítio.
 * `ready` = a lista já tem itens (repõe só quando há altura para isso).
 */
export function useRememberedScroll(
  key: string,
  open: boolean,
  ready: boolean,
  ref: RefObject<HTMLElement | null>,
): void {
  const restored = useRef(false);

  useLayoutEffect(() => {
    if (!open) {
      restored.current = false;
      return;
    }
    if (restored.current || !ready) return;
    const el = ref.current;
    if (!el) return;
    restored.current = true;
    el.scrollTop = positions.get(key) ?? 0;
  }, [key, open, ready, ref]);

  useEffect(() => {
    if (!open) return;
    const el = ref.current;
    if (!el) return;
    const onScroll = () => positions.set(key, el.scrollTop);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [key, open, ref]);
}
