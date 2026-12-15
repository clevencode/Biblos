/**
 * « Demander à propos » na conversa da IA (padrão Google AI Mode): ao
 * selecionar texto, aparece um botão por baixo da seleção — a barra nativa
 * Copier / Partager do sistema fica por cima, sem choque — e fora da faixa
 * direita do fast scroller. Tocar leva o excerto para a barra de mensagem
 * como citação (a seleção desfaz-se). Segue a seleção ao rolar; some quando
 * ela sai da área visível ou desaparece.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { YvIcon } from "../../../components/YvIcon";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import {
  normalizeSelection,
  placeAskButton,
  type AskPlacement,
  type Box,
} from "../domain/selectionAsk";

/** Faixa direita reservada: alça do fast scroller (40 px) + folga. */
const RESERVE_RIGHT_PX = 52;
/** A seleção assenta (alças a arrastar) antes de mostrar o botão. */
const SETTLE_MS = 120;

type Props = {
  scroller: RefObject<HTMLElement | null>;
  enabled: boolean;
  onAsk: (text: string) => void;
  /** Há texto selecionado na conversa (o fast scroller cede o lugar). */
  onActiveChange: (active: boolean) => void;
};

const relative = (rect: DOMRect, origin: DOMRect): Box => ({
  left: rect.left - origin.left,
  top: rect.top - origin.top,
  right: rect.right - origin.left,
  bottom: rect.bottom - origin.top,
});

export function SelectionAsk({
  scroller,
  enabled,
  onAsk,
  onActiveChange,
}: Props) {
  const { t } = useUiLocale();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rangeRef = useRef<Range | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [place, setPlace] = useState<AskPlacement | null>(null);

  const measure = () => {
    const el = scroller.current;
    const range = rangeRef.current;
    const origin = el?.offsetParent;
    if (!el || !range || !(origin instanceof HTMLElement))
      return setPlace(null);
    const base = origin.getBoundingClientRect();
    const button = buttonRef.current;
    setPlace(
      placeAskButton(
        relative(range.getBoundingClientRect(), base),
        relative(el.getBoundingClientRect(), base),
        {
          width: button?.offsetWidth || 180,
          height: button?.offsetHeight || 40,
        },
        RESERVE_RIGHT_PX,
      ),
    );
  };
  const measureRef = useRef(measure);
  measureRef.current = measure;

  useEffect(() => {
    onActiveChange(Boolean(text));
  }, [text, onActiveChange]);

  useEffect(() => {
    const clear = () => {
      rangeRef.current = null;
      setText(null);
      setPlace(null);
    };
    if (!enabled) {
      clear();
      return;
    }
    let timer = 0;
    let frame = 0;
    const read = () => {
      const el = scroller.current;
      const selection = window.getSelection();
      if (!el || !selection || selection.isCollapsed || !selection.rangeCount)
        return clear();
      const range = selection.getRangeAt(0);
      if (!el.contains(range.commonAncestorContainer)) return clear();
      const value = normalizeSelection(selection.toString());
      if (!value) return clear();
      rangeRef.current = range;
      setText(value);
      measureRef.current();
    };
    const onSelection = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, SETTLE_MS);
    };
    const onMove = () => {
      if (!rangeRef.current || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measureRef.current();
      });
    };
    const el = scroller.current;
    document.addEventListener("selectionchange", onSelection);
    el?.addEventListener("scroll", onMove, { passive: true });
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("selectionchange", onSelection);
      el?.removeEventListener("scroll", onMove);
      window.removeEventListener("resize", onMove);
      window.clearTimeout(timer);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [enabled, scroller]);

  /* 1.º render com o botão: medir a largura real e recentrar. */
  useLayoutEffect(() => {
    if (text) measureRef.current();
  }, [text]);

  if (!text) return null;
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`ai-select-ask${place ? "" : " is-offscreen"}`}
      style={place ? { left: place.left, top: place.top } : undefined}
      /* Não desfaz a seleção antes do toque chegar. */
      onPointerDown={(event) => event.preventDefault()}
      onClick={() => {
        onAsk(text);
        window.getSelection()?.removeAllRanges();
      }}
    >
      <YvIcon name="sparkle" filled opsz={20} />
      {t("aiChat.askAbout")}
    </button>
  );
}
