import { useEffect, type RefObject } from "react";

/**
 * Fecha um menu flutuante (hub do shell, hub « Verset ») ao tocar fora dele,
 * sem backdrop: o toque fora só fecha (o clique seguinte é engolido, para não
 * selecionar texto por baixo), exceto em `passThrough` (topbar do leitor),
 * onde fecha e a ação segue (single modal).
 */
export function useDismissOnOutsidePress(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  onDismiss: () => void,
  passThrough = ".bible-yv-top",
): void {
  useEffect(() => {
    if (!open) return;
    let swallowTimer: ReturnType<typeof setTimeout> | null = null;

    const swallowClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      stopSwallowing();
    };
    function stopSwallowing() {
      document.removeEventListener("click", swallowClick, true);
      if (swallowTimer) clearTimeout(swallowTimer);
      swallowTimer = null;
    }

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (containerRef.current?.contains(target)) return;
      onDismiss();
      if (target.closest(passThrough)) return;
      document.addEventListener("click", swallowClick, true);
      swallowTimer = setTimeout(stopSwallowing, 600);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      stopSwallowing();
    };
  }, [open, containerRef, onDismiss, passThrough]);
}
