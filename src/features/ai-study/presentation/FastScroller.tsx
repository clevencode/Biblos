/**
 * Fast scroller com balão de secção (padrão Google Docs mobile / Android
 * « fast scroll »), na borda direita da conversa:
 * - escondido por omissão; aparece (fade ~150 ms) quando o utilizador rola
 *   uma conversa longa e some 1,5 s depois de parar (nunca a meio de um
 *   arrasto). Scroll programático (resposta a escrever-se) não o mostra;
 * - arrastar a alça leva o scroll em proporção ao dedo, sem suavização, e
 *   sem selecionar texto;
 * - durante o arrasto, um balão à esquerda da alça mostra a pergunta à
 *   vista (mesma linha de leitura do sumário); cada mudança de pergunta dá
 *   uma vibração curta. Tocar no balão abre o « Sommaire ».
 * Só para o dedo/rato: teclado e leitores de ecrã usam o scroll nativo e a
 * barra do sumário (por isso `aria-hidden`).
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import {
  HIDE_MS,
  isLongScroll,
  scrollForThumb,
  sectionIndexAt,
  thumbOffset,
  type ScrollBox,
} from "../domain/fastScroll";
import { exchangeAnchor, type OutlineEntry } from "./StudyThread";

type Props = {
  scroller: RefObject<HTMLElement | null>;
  entries: readonly OutlineEntry[];
  anchors: string;
  /** Ecrã ativo, sem gaveta nem sumário abertos. */
  enabled: boolean;
  /** Toque no balão: abre o sumário completo. */
  onOpenOutline: () => void;
  /** A alça apareceu / sumiu (a barra do sumário cede-lhe o lugar). */
  onShownChange: (shown: boolean) => void;
};

/** Um scroll até isto depois de um gesto conta como do utilizador. */
const USER_GESTURE_MS = 1000;

type Drag = {
  pointerId: number;
  /** Distância do dedo ao topo da alça (não salta ao agarrar). */
  grab: number;
  /** Topo de cada pergunta no conteúdo (px), medido ao agarrar. */
  offsets: number[];
  section: number;
};

const boxOf = (el: HTMLElement): ScrollBox => ({
  scrollTop: el.scrollTop,
  scrollHeight: el.scrollHeight,
  clientHeight: el.clientHeight,
});

export function FastScroller({
  scroller,
  entries,
  anchors,
  enabled,
  onOpenOutline,
  onShownChange,
}: Props) {
  const { t } = useUiLocale();
  const trackRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const [dragging, setDragging] = useState(false);
  /** Balão: aparece no 1.º arrasto e fica até a alça sumir (para o toque). */
  const [bubble, setBubble] = useState(false);
  const [section, setSection] = useState(-1);
  const [thumbTop, setThumbTop] = useState(0);
  /** Pista = a área de scroll (mesmo contentor posicionado). */
  const [track, setTrack] = useState({ top: 0, height: 0 });
  const dragRef = useRef<Drag | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  /** Último gesto do utilizador (dedo, roda, teclado), em ms: só um
      scroll logo a seguir a um gesto mostra a alça (não o da resposta a
      escrever-se); com a alça à vista, a inércia mantém-na. */
  const userAtRef = useRef(-Infinity);
  const shownRef = useRef(false);
  shownRef.current = shown;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const hide = () => {
    window.clearTimeout(hideTimer.current);
    userAtRef.current = -Infinity;
    setShown(false);
    setBubble(false);
  };
  const hideLater = () => {
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!dragRef.current) hide();
    }, HIDE_MS);
  };

  useEffect(() => {
    onShownChange(shown);
  }, [shown, onShownChange]);

  useEffect(() => {
    if (!enabled) hide();
  }, [enabled]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let frame = 0;
    const markUser = () => {
      userAtRef.current = performance.now();
    };
    const update = () => {
      frame = 0;
      const box = boxOf(el);
      if (!enabledRef.current || !isLongScroll(box)) return;
      const byUser =
        shownRef.current ||
        performance.now() - userAtRef.current < USER_GESTURE_MS;
      if (!byUser && !dragRef.current) return;
      const height = el.clientHeight;
      setTrack({ top: el.offsetTop, height });
      setThumbTop(thumbOffset(box, height));
      setShown(true);
      if (!dragRef.current) hideLater();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("touchstart", markUser, { passive: true });
    el.addEventListener("wheel", markUser, { passive: true });
    el.addEventListener("pointerdown", markUser);
    el.addEventListener("keydown", markUser);
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("touchstart", markUser);
      el.removeEventListener("wheel", markUser);
      el.removeEventListener("pointerdown", markUser);
      el.removeEventListener("keydown", markUser);
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(hideTimer.current);
    };
  }, [scroller]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = scroller.current;
    if (!el || event.button !== 0) return;
    /* Sem seleção de texto nem scroll da página a partir da alça. */
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    window.clearTimeout(hideTimer.current);
    const origin = el.getBoundingClientRect().top - el.scrollTop;
    const offsets = entries.map((entry) => {
      const node = document.getElementById(
        exchangeAnchor(anchors, entry.exchangeId),
      );
      return node ? node.getBoundingClientRect().top - origin : 0;
    });
    const current = sectionIndexAt(offsets, boxOf(el));
    dragRef.current = {
      pointerId: event.pointerId,
      grab: event.clientY - event.currentTarget.getBoundingClientRect().top,
      offsets,
      section: current,
    };
    el.classList.add("is-scrubbing");
    setDragging(true);
    setBubble(true);
    setSection(current);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const el = scroller.current;
    const trackEl = trackRef.current;
    if (!drag || !el || !trackEl || drag.pointerId !== event.pointerId) return;
    const rect = trackEl.getBoundingClientRect();
    const top = event.clientY - rect.top - drag.grab;
    /* Direto, sem suavização: o conteúdo segue o dedo. */
    el.scrollTop = scrollForThumb(top, boxOf(el), rect.height);
    const box = boxOf(el);
    setThumbTop(thumbOffset(box, rect.height));
    const next = sectionIndexAt(drag.offsets, box);
    if (next !== drag.section) {
      drag.section = next;
      setSection(next);
      navigator.vibrate?.(10);
    }
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    scroller.current?.classList.remove("is-scrubbing");
    setDragging(false);
    hideLater();
  };

  const entry = section >= 0 ? entries[section] : undefined;
  const bubbleLabel = entry ? (
    <>
      <span className="ai-fast-bubble-index">{section + 1}</span>
      <span className="ai-fast-bubble-text">{entry.question}</span>
    </>
  ) : null;

  return (
    <div
      ref={trackRef}
      className={`ai-fast-scroll${shown ? " is-shown" : ""}${dragging ? " is-dragging" : ""}`}
      style={{ top: track.top, height: track.height }}
      aria-hidden="true"
    >
      <div
        className="ai-fast-thumb"
        style={{ transform: `translateY(${thumbTop}px)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <span className="ai-fast-grip" />
      </div>
      {bubble && entry ? (
        entries.length > 1 ? (
          <button
            type="button"
            tabIndex={-1}
            className="ai-fast-bubble"
            style={{ top: thumbTop }}
            title={t("aiChat.outline")}
            onClick={() => {
              hide();
              onOpenOutline();
            }}
          >
            {bubbleLabel}
          </button>
        ) : (
          <div className="ai-fast-bubble" style={{ top: thumbTop }}>
            {bubbleLabel}
          </div>
        )
      ) : null}
    </div>
  );
}
