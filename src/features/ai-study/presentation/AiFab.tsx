/**
 * Botão flutuante ✦ da IA (« Sparkle button »), em todas as secções.
 *
 * Padrão « floating bubble » (AssistiveTouch, bolhas de chat, FAB Material):
 * - toque abre a IA; arrastar (≥ 6 px) move-o para qualquer ponto — com uma
 *   vibração curta ao começar e um íman que o encaixa numa borda próxima ao
 *   largar (assenta com mola);
 * - nunca fica sob a barra de estado, o entalhe, a barra de gestos nem a
 *   linha da navbar (limites lidos do CSS: `scroll-margin` da `.ai-fab`);
 * - em repouso (4 s sem uso) fica translúcido, para não competir com o
 *   texto; volta ao normal ao tocar, passar o rato ou focar;
 * - teclado: setas movem-no (Shift = passo maior), Home volta ao canto.
 * Posição guardada em frações da área livre (`domain/fabPosition`).
 */
import { useEffect, useRef, useState } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { YvIcon } from "../../../components/YvIcon";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import {
  clampFab,
  fabBounds,
  fromFabPosition,
  isDrag,
  parseFabPosition,
  snapFab,
  toFabPosition,
  type FabBounds,
  type FabPoint,
  type FabPosition,
} from "../domain/fabPosition";

const STORAGE_KEY = "biblos:ai-fab-position";
/** Tamanho antes do 1.º layout (= --mode-tabs-hub-size). */
const DEFAULT_SIZE = 50;
/** Sem uso durante isto: o botão repousa (translúcido). */
const REST_MS = 4000;
/** Duração da mola ao assentar (= CSS `.ai-fab.is-settling`). */
const SETTLE_MS = 320;
/** Passo das setas do teclado (Shift: maior). */
const KEY_STEP_PX = 16;
const KEY_STEP_BIG_PX = 64;

function readPosition(): FabPosition | null {
  try {
    return parseFabPosition(
      JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"),
    );
  } catch {
    return null;
  }
}

function savePosition(position: FabPosition | null): void {
  try {
    if (position) localStorage.setItem(STORAGE_KEY, JSON.stringify(position));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* sem armazenamento: a posição vale só nesta sessão */
  }
}

/** Área livre: ecrã menos áreas seguras e a linha da navbar (do CSS). */
function boundsFor(el: HTMLElement | null): FabBounds {
  const size = el?.offsetWidth || DEFAULT_SIZE;
  const css = el ? getComputedStyle(el) : null;
  const px = (value: string | undefined) => parseFloat(value ?? "") || 0;
  return fabBounds(
    { width: window.innerWidth, height: window.innerHeight },
    size,
    {
      top: px(css?.scrollMarginTop),
      right: px(css?.scrollMarginRight),
      bottom: px(css?.scrollMarginBottom),
      left: px(css?.scrollMarginLeft),
    },
  );
}

type Drag = {
  pointerId: number;
  startX: number;
  startY: number;
  origin: FabPoint;
  bounds: FabBounds;
  moved: boolean;
  /** Último ponto (o botão a arrastar está ampliado: não ler o rect). */
  point: FabPoint;
};

export function AiFab({ onOpen }: { onOpen: () => void }) {
  const { t } = useUiLocale();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<FabPosition | null>(readPosition);
  /** Durante o arrasto: px diretos (segue o dedo). */
  const [live, setLive] = useState<FabPoint | null>(null);
  const [settling, setSettling] = useState(false);
  const [resting, setResting] = useState(false);
  const dragRef = useRef<Drag | null>(null);
  /** O `click` que segue um arrasto não abre a IA. */
  const suppressClickRef = useRef(false);
  const restTimer = useRef<number | undefined>(undefined);
  const settleTimer = useRef<number | undefined>(undefined);

  /* Ecrã rodado / redimensionado: a posição em frações volta a caber. */
  const [, setResizes] = useState(0);
  useEffect(() => {
    const onResize = () => setResizes((n) => n + 1);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  /** Interação: acorda o botão e volta a contar o repouso. */
  const wake = () => {
    setResting(false);
    window.clearTimeout(restTimer.current);
    restTimer.current = window.setTimeout(() => setResting(true), REST_MS);
  };
  useEffect(() => {
    restTimer.current = window.setTimeout(() => setResting(true), REST_MS);
    return () => {
      window.clearTimeout(restTimer.current);
      window.clearTimeout(settleTimer.current);
    };
  }, []);

  /** Nova posição com a mola de assentar (sem salto seco). */
  const settleAt = (next: FabPosition | null) => {
    setSettling(true);
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(
      () => setSettling(false),
      SETTLE_MS,
    );
    savePosition(next);
    setPosition(next);
    setLive(null);
  };

  const placed =
    live ??
    (position ? fromFabPosition(position, boundsFor(buttonRef.current)) : null);

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    wake();
    const rect = event.currentTarget.getBoundingClientRect();
    const origin = { left: rect.left, top: rect.top };
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin,
      bounds: boundsFor(event.currentTarget),
      moved: false,
      point: origin,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved) {
      if (!isDrag(dx, dy)) return;
      drag.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      /* Mesmo toque háptico do « puxar para recarregar ». */
      navigator.vibrate?.(10);
    }
    drag.point = clampFab(
      { left: drag.origin.left + dx, top: drag.origin.top + dy },
      drag.bounds,
    );
    setLive(drag.point);
  };

  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    wake();
    if (!drag.moved) return;
    /* O `click` deste arrasto chega já a seguir (se chegar): bloqueia-o e
       liberta no fim da tarefa, para o próximo toque nunca ser engolido. */
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
    /* Íman: perto de uma borda encaixa nela, com mola. */
    const snapped = snapFab(drag.point, drag.bounds);
    settleAt(toFabPosition(snapped, drag.bounds));
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    wake();
    if (event.key === "Home") {
      event.preventDefault();
      settleAt(null);
      return;
    }
    const step = event.shiftKey ? KEY_STEP_BIG_PX : KEY_STEP_PX;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = delta[event.key];
    if (!move) return;
    event.preventDefault();
    const bounds = boundsFor(event.currentTarget);
    const rect = event.currentTarget.getBoundingClientRect();
    const next = clampFab(
      { left: rect.left + move[0], top: rect.top + move[1] },
      bounds,
    );
    settleAt(toFabPosition(next, bounds));
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`ai-fab${live ? " is-dragging" : ""}${
        settling ? " is-settling" : ""
      }${resting && !live ? " is-resting" : ""}`}
      style={
        placed
          ? {
              left: `${placed.left}px`,
              top: `${placed.top}px`,
              right: "auto",
              bottom: "auto",
            }
          : undefined
      }
      aria-label={t("shell.askAi")}
      aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home"
      title={t("shell.askAiDrag")}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerEnter={wake}
      onFocus={wake}
      onKeyDown={onKeyDown}
      onClick={() => {
        if (suppressClickRef.current) {
          suppressClickRef.current = false;
          return;
        }
        onOpen();
      }}
    >
      <YvIcon name="sparkle" filled />
    </button>
  );
}
