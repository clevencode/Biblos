/**
 * Posição do botão flutuante ✦ (AiFab): toque vs. arrasto, limites do ecrã
 * (com as áreas seguras: barra de estado, entalhe, barra de gestos), íman
 * nas bordas e posição guardada em frações da área livre (cabe depois de
 * rodar o ecrã ou mudar de tamanho). Puro: testado em
 * `scripts/test-ai-study.ts`.
 */

/** Abaixo disto é um toque, não um arrasto (px). */
export const DRAG_THRESHOLD_PX = 6;
/** Distância mínima às bordas (e às áreas seguras), em px. */
export const EDGE_PX = 8;
/** Largado a menos disto de uma borda: encaixa nela (íman), em px. */
export const SNAP_PX = 32;

/** Frações (0–1) da área livre na horizontal e na vertical. */
export type FabPosition = { fx: number; fy: number };
export type FabPoint = { left: number; top: number };
export type Viewport = { width: number; height: number };
export type Insets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};
/** Onde pode ficar o canto superior esquerdo do botão. */
export type FabBounds = {
  minLeft: number;
  maxLeft: number;
  minTop: number;
  maxTop: number;
};

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

/** Área livre para o botão: ecrã menos margem e áreas seguras. */
export function fabBounds(
  viewport: Viewport,
  size: number,
  insets: Insets = NO_INSETS,
): FabBounds {
  const minLeft = EDGE_PX + insets.left;
  const minTop = EDGE_PX + insets.top;
  return {
    minLeft,
    minTop,
    maxLeft: Math.max(minLeft, viewport.width - size - EDGE_PX - insets.right),
    maxTop: Math.max(minTop, viewport.height - size - EDGE_PX - insets.bottom),
  };
}

/** O dedo já se afastou o suficiente para ser um arrasto. */
export function isDrag(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX;
}

/** Ponto pedido → ponto com o botão inteiro dentro da área livre. */
export function clampFab(point: FabPoint, bounds: FabBounds): FabPoint {
  return {
    left: clamp(point.left, bounds.minLeft, bounds.maxLeft),
    top: clamp(point.top, bounds.minTop, bounds.maxTop),
  };
}

/**
 * Íman: perto de uma borda (≤ SNAP_PX) encaixa nela; longe, fica onde foi
 * largado (qualquer posição continua possível).
 */
export function snapFab(point: FabPoint, bounds: FabBounds): FabPoint {
  const p = clampFab(point, bounds);
  const snap = (value: number, min: number, max: number) =>
    value - min <= SNAP_PX ? min : max - value <= SNAP_PX ? max : value;
  return {
    left: snap(p.left, bounds.minLeft, bounds.maxLeft),
    top: snap(p.top, bounds.minTop, bounds.maxTop),
  };
}

/** Ponto no ecrã → frações a guardar. */
export function toFabPosition(point: FabPoint, bounds: FabBounds): FabPosition {
  const width = bounds.maxLeft - bounds.minLeft;
  const height = bounds.maxTop - bounds.minTop;
  return {
    fx: width ? clamp((point.left - bounds.minLeft) / width, 0, 1) : 1,
    fy: height ? clamp((point.top - bounds.minTop) / height, 0, 1) : 1,
  };
}

/** Frações guardadas → ponto no ecrã atual. */
export function fromFabPosition(
  position: FabPosition,
  bounds: FabBounds,
): FabPoint {
  return {
    left: bounds.minLeft + position.fx * (bounds.maxLeft - bounds.minLeft),
    top: bounds.minTop + position.fy * (bounds.maxTop - bounds.minTop),
  };
}

/** Valor guardado (JSON) → posição válida, ou null (canto por omissão). */
export function parseFabPosition(raw: unknown): FabPosition | null {
  if (!raw || typeof raw !== "object") return null;
  const { fx, fy } = raw as Record<string, unknown>;
  if (typeof fx !== "number" || typeof fy !== "number") return null;
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
  return { fx: clamp(fx, 0, 1), fy: clamp(fy, 0, 1) };
}
