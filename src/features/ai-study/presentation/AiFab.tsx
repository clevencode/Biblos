/**
 * Botão flutuante ✦ da IA (« Sparkle button »), em todas as secções.
 *
 * Padrão « floating bubble » (AssistiveTouch, bolhas de chat, FAB Material):
 * - toque abre a IA; arrastar (≥ 6 px) move-o para qualquer ponto — com uma
 *   vibração curta ao começar e um íman que o encaixa numa borda próxima ao
 *   largar (assenta com mola);
 * - sempre sólido; nunca fica atrás da topbar, da navbar, do ⛶, do
 *   entalhe nem da barra de gestos (zonas lidas do CSS: `scroll-margin` da
 *   `.ai-fab`);
 * - teclado: setas movem-no (Shift = passo maior), Home volta ao canto.
 * Posição guardada em frações da área livre (`domain/fabPosition`).
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
  const dragRef = useRef<Drag | null>(null);
  /** O `click` que segue um arrasto não abre a IA. */
  const suppressClickRef = useRef(false);
  const settleTimer = useRef<number | undefined>(undefined);

  /*
   * Limites medidos no botão montado (zonas reservadas vêm do CSS), ANTES da
   * 1.ª pintura: ao remontar (p. ex. ao sair da IA) a posição guardada nunca
   * é aplicada sem as zonas — senão cairia sob o pill « Bible ». Medidos de
   * novo ao rodar o ecrã / redimensionar (as frações voltam a caber).
   */
  const [bounds, setBounds] = useState<FabBounds | null>(null);
  useLayoutEffect(() => {
    const measure = () => setBounds(boundsFor(buttonRef.current));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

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
    live ?? (position && bounds ? fromFabPosition(position, bounds) : null);
  /* Posição guardada mas limites ainda por medir (só o render antes do
     layout effect, nunca pintado): escondido em vez de num sítio errado. */
  const unmeasured = Boolean(position && !bounds && !live);

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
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
      }`}
      style={
        placed
          ? {
              left: `${placed.left}px`,
              top: `${placed.top}px`,
              right: "auto",
              bottom: "auto",
            }
          : unmeasured
            ? { visibility: "hidden" }
            : undefined
      }
      aria-label={t("shell.askAi")}
      aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home"
      title={t("shell.askAiDrag")}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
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
