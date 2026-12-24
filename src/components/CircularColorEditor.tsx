import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useUiLocale } from "../i18n/UiLocaleContext";
import { YvIcon } from "./YvIcon";
import {
  formatVerseColorHex,
  hexToHsv,
  hsvToHex,
  loadVerseColorSlots,
  saveVerseColorSlot,
  type VerseColorSlots,
  VERSE_COLORS,
  resolveVerseMarkColor,
  themeMaxSaturation,
  themeTargetValue,
  verseColorHue,
} from "../verseColors";
import type { ResolvedTheme } from "../theme";

/*
 * Coordenadas « mundo » = disco de cores em WHEEL_SIZE (centro C, raio R):
 * ângulo = matiz, distância ao centro = saturação (relativa ao máximo do tema).
 * O disco mostrado é uma lente sobre esse mundo: ecrã = C + (mundo − centro da vista) × zoom.
 */
const WHEEL_SIZE = 220;
const WHEEL_PAD = 12;
const C = WHEEL_SIZE / 2;
const R = C - WHEEL_PAD;

/*
 * Grelha calibrada pela perceção e pelo toque (medido em CIELAB, temas claro e escuro):
 * - colmeia grossa R/12: vizinhas com ΔE ≈ 6–7 (famílias de nuance bem distintas);
 * - colmeia fina R/24: ΔE ≈ 3,2 (mediana), logo acima do limiar de perceção (≈ 2,3).
 *   Mais fino já não se distingue (R/48 ≈ 1,6; R/96 ≈ 0,9): não é precisão, é ruído.
 * - A grossa é exactamente 2× a fina (mesma rede): ao passar de uma à outra, o
 *   centro da célula escolhida continua a ser um centro → a cor não salta.
 * - Zoom: cada camada entra quando as células chegam a ~44 px (alvo de toque);
 *   o máximo (8×) deixa a célula fina em ~85 px: mais zoom só mostraria menos cores.
 */
const ZOOM_MIN = 1;
const ZOOM_MAX = 8;
/** Botões − / + e setas: passo multiplicativo. */
const ZOOM_STEP = 1.5;
/** Gradiente contínuo → colmeia (nível 2). */
const HEX_FADE_START = 1.6;
const HEX_FADE_END = 2.4;
/** A partir daqui a cor é a da célula (o que se vê é o que se aplica). */
const CELL_ZOOM = 2;
/** Colmeia grossa → fina (nível 3). */
const FINE_FADE_START = 3.5;
const FINE_FADE_END = 4.5;
/** Nível 3: colmeia fina, pílula HEX, encaixe magnético e vibração por célula. */
const MICRO_ZOOM = 4;
const FINE_SWITCH = MICRO_ZOOM;
/** Raio das células (centro → vértice), em unidades do mundo. */
const FINE_CELL = R / 24;
const COARSE_CELL = FINE_CELL * 2;
/** Abaixo disto, tocar/arrastar escolhe o ponto; acima, arrasta-se o mapa. */
const GRAB_ZOOM = 1.25;
/** Toque sem arrasto (px de ecrã). */
const TAP_SLOP_PX = 6;
/** Teclado no nível 1: passo de matiz (graus) e de saturação (0–1); Shift = ×3. */
const HUE_STEP = 5;
const SAT_STEP = 0.05;
/** Anel do cursor (nível 1–2), em unidades do disco mostrado. */
const RING_RADIUS = 11;
const SQRT3 = Math.sqrt(3);

type Point = { x: number; y: number };

/** Cores rápidas ainda vazias → cores predefinidas da app (só para mostrar). */
const SLOT_PRESETS = ["yellow", "green", "blue"].map((id) => VERSE_COLORS.find((c) => c.id === id)!.hex);
function withPresets(slots: VerseColorSlots): VerseColorSlots {
  return slots.map((color, i) => color ?? SLOT_PRESETS[i] ?? null);
}

export type CircularColorEditorProps = {
  open: boolean;
  initialHex: string;
  theme: ResolvedTheme;
  onConfirm: (hex: string) => void;
  /**
   * `edit`: a seleção já está marcada — abre na cor da marca, o primário diz
   * « Modifier » e há « Démarquer » (`onRemove`). `apply` (default): nova marca.
   */
  mode?: "apply" | "edit";
  onRemove?: () => void;
  /**
   * `sheet` (default): folha do leitor (marcas, cores rápidas gravadas).
   * `panel`: a mesma roda embutida noutro ecrã (texto em estatuto), com as
   * mesmas cores rápidas (as vazias trazem uma cor predefinida); abre em
   * `initialHex`, sem nenhuma activa.
   */
  variant?: "sheet" | "panel";
  /** Cor do disco a cada mudança (pré-visualização ao vivo). */
  onPreview?: (hex: string) => void;
  /** Texto do botão primário (por omissão « Appliquer » / « Modifier »). */
  applyLabel?: string;
};

function clamp01(n: number) {
  return Math.min(1, Math.max(0, n));
}

function clampZoom(z: number) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
}

function smoothstep(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function hsvToRgbBytes(h: number, s: number, v: number): [number, number, number] {
  const hh = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = v - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hh < 60) [rp, gp, bp] = [c, x, 0];
  else if (hh < 120) [rp, gp, bp] = [x, c, 0];
  else if (hh < 180) [rp, gp, bp] = [0, c, x];
  else if (hh < 240) [rp, gp, bp] = [0, x, c];
  else if (hh < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return [
    Math.round((rp + m) * 255),
    Math.round((gp + m) * 255),
    Math.round((bp + m) * 255),
  ];
}

/**
 * Espectro pintado pela GPU, em coordenadas do mundo (nítido em qualquer zoom):
 * HSV com V fixo é linear por troços de 60° em cada canal e linear na saturação,
 * logo 7 paragens cónicas (S máx. do tema) + uma camada radial de cinzento V
 * (opaca no centro → transparente no bordo) reproduzem a roda exactamente.
 */
type Spectrum =
  | { kind: "gradient"; conic: CanvasGradient; radial: CanvasGradient }
  | { kind: "bitmap"; image: HTMLCanvasElement };

function createSpectrum(
  ctx: CanvasRenderingContext2D,
  devicePx: number,
  value: number,
  maxS: number,
): Spectrum {
  if (typeof ctx.createConicGradient === "function") {
    const conic = ctx.createConicGradient(0, C, C);
    for (let h = 0; h <= 360; h += 60) {
      const [r, g, b] = hsvToRgbBytes(h % 360, maxS, value);
      conic.addColorStop(h / 360, `rgb(${r},${g},${b})`);
    }
    const gray = Math.round(value * 255);
    const radial = ctx.createRadialGradient(C, C, 0, C, C, R);
    radial.addColorStop(0, `rgba(${gray},${gray},${gray},1)`);
    radial.addColorStop(1, `rgba(${gray},${gray},${gray},0)`);
    return { kind: "gradient", conic, radial };
  }
  /* WebView antiga (sem createConicGradient): bitmap à resolução do ecrã. */
  const image = document.createElement("canvas");
  image.width = devicePx;
  image.height = devicePx;
  const ictx = image.getContext("2d");
  if (ictx) drawWheelBitmap(ictx, devicePx, value, maxS);
  return { kind: "bitmap", image };
}

function paintSpectrum(ctx: CanvasRenderingContext2D, spectrum: Spectrum) {
  if (spectrum.kind === "bitmap") {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(spectrum.image, 0, 0, WHEEL_SIZE, WHEEL_SIZE);
    return;
  }
  ctx.beginPath();
  ctx.arc(C, C, R, 0, Math.PI * 2);
  ctx.fillStyle = spectrum.conic;
  ctx.fill();
  ctx.fillStyle = spectrum.radial;
  ctx.fill();
}

function drawWheelBitmap(ctx: CanvasRenderingContext2D, size: number, value: number, maxS: number) {
  const scale = size / WHEEL_SIZE;
  const center = size / 2;
  const radius = R * scale;
  const image = ctx.createImageData(size, size);
  const data = image.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - center;
      const dy = y + 0.5 - center;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const i = (y * size + x) * 4;
      const coverage = clamp01(radius + 0.5 - dist);
      if (coverage <= 0) {
        data[i + 3] = 0;
        continue;
      }
      const h = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
      const [r, g, b] = hsvToRgbBytes(h, clamp01(dist / radius) * maxS, value);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = Math.round(coverage * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
}

function polarToWorld(h: number, s: number): Point {
  const rad = (h * Math.PI) / 180;
  return { x: C + Math.cos(rad) * s * R, y: C + Math.sin(rad) * s * R };
}

function worldToPolar(p: Point) {
  const dx = p.x - C;
  const dy = p.y - C;
  return {
    h: ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360,
    s: clamp01(Math.sqrt(dx * dx + dy * dy) / R),
  };
}

function clampToDisk(p: Point): Point {
  const dx = p.x - C;
  const dy = p.y - C;
  const d = Math.sqrt(dx * dx + dy * dy);
  return d <= R ? p : { x: C + (dx / d) * R, y: C + (dy / d) * R };
}

function cellSizeFor(zoom: number) {
  return zoom >= FINE_SWITCH ? FINE_CELL : COARSE_CELL;
}

/** Hexágono (vértice em cima) que contém `p`: coordenadas axiais e centro. */
function cellAt(p: Point, size: number) {
  const x = p.x - C;
  const y = p.y - C;
  const qf = ((SQRT3 / 3) * x - y / 3) / size;
  const rf = ((2 / 3) * y) / size;
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);
  const dq = Math.abs(q - qf);
  const dr = Math.abs(r - rf);
  const ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q, r, center: cellCenter(q, r, size) };
}

function cellCenter(q: number, r: number, size: number): Point {
  return { x: C + size * SQRT3 * (q + r / 2), y: C + size * 1.5 * r };
}

/** Célula escolhida: dentro do disco (a célula do bordo fica com o centro no bordo). */
function snapToCell(p: Point, size: number): Point {
  return clampToDisk(cellAt(p, size).center);
}

function hexPath(ctx: CanvasRenderingContext2D, center: Point, radius: number) {
  ctx.moveTo(center.x, center.y - radius);
  for (let i = 1; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    ctx.lineTo(center.x + Math.cos(a) * radius, center.y + Math.sin(a) * radius);
  }
  ctx.closePath();
}

/**
 * Seletor circular com zoom progressivo (o disco é uma lente sobre o espaço de cores).
 * Sem barra de luminosidade: V e saturação máxima vêm do tema (vivas no escuro,
 * pastel no claro).
 * - 1–2×: espectro contínuo (gradientes da GPU); tocar/arrastar escolhe a cor.
 * - 2–4×: colmeia (cada célula = uma nuance distinta de matiz × saturação);
 *   arrasta-se o mapa (1 px de dedo = 1 px de ecrã → movimento amortecido).
 * - 4–8×: colmeia fina (o passo mais pequeno que ainda se vê), célula destacada
 *   com a pílula HEX, encaixe magnético e vibração a cada célula.
 * O zoom gira sempre à volta da cor escolhida (centrada na vista). Zoom pela
 * barra − / +, pinça ou roda do rato. Ao abrir, repousa na 1.ª cor rápida.
 * Respeita « reduzir movimento ». Só as células visíveis são desenhadas.
 * Folha do percurso do versículo: título « Couleur » na topbar; cores rápidas +
 * Appliquer na faixa da barra da Bíblia. ‹ / Escape / voltar fecham só esta folha.
 * Teclado: setas mudam a cor (matiz/saturação, ou uma célula com zoom), + / − zoom,
 * Enter aplica.
 */
export const CircularColorEditor = memo(function CircularColorEditor({
  open,
  initialHex,
  theme,
  onConfirm,
  mode = "apply",
  onRemove,
  variant = "sheet",
  onPreview,
  applyLabel,
}: CircularColorEditorProps) {
  const isPanel = variant === "panel";
  const { t } = useUiLocale();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const hexPillRef = useRef<HTMLSpanElement | null>(null);
  const targetV = themeTargetValue(theme);
  const maxS = themeMaxSaturation(theme);

  /*
   * Fonte de verdade do motor = refs (selRef, zoomRef), escritas pelos gestos.
   * O React só recebe um retrato por frame (paint), e só quando algo visível
   * na UI muda (cor aplicável ou zoom) — arrastar o mapa dentro da mesma
   * célula não re-renderiza o componente.
   */
  const [view, setView] = useState<{ sel: Point; zoom: number }>(() => ({
    sel: polarToWorld(210, 0.7),
    zoom: 1,
  }));
  const { sel, zoom } = view;
  const selRef = useRef(sel);
  const zoomRef = useRef(zoom);
  /** Vista animada: zoom e centro mostrados (seguem os pedidos com suavidade). */
  const shownZoomRef = useRef(1);
  const shownCenterRef = useRef<Point>({ x: C, y: C });
  const frameRef = useRef(0);
  const dirtyRef = useRef(true);
  /** Espectro (gradientes da GPU) e cor de cada célula, por grelha. */
  const spectrumRef = useRef<Spectrum | null>(null);
  const cellColorsRef = useRef(new Map<number, string>());
  /** « Reduzir movimento » do sistema: a vista salta em vez de deslizar. */
  const reduceMotionRef = useRef(false);
  /** Último retrato passado ao React: cor aplicável + zoom pedido. */
  const pushedRef = useRef<{ hex: string; zoom: number }>({ hex: "", zoom: 1 });
  /** Rect do canvas (cache): ler o layout a cada pointermove força reflow. */
  const canvasRectRef = useRef<DOMRect | null>(null);
  /** Realce da célula ao mudar (nível 3): instante da última mudança. */
  const cellBumpRef = useRef(0);
  const lastCellRef = useRef("");
  /** Último `paint` (lê o tema actual); o ciclo de frames chama-o por aqui. */
  const paintRef = useRef<() => boolean>(() => false);

  /** Gestos no disco: ponteiros activos e o gesto em curso. */
  const pointersRef = useRef(new Map<number, Point>());
  const gestureRef = useRef<{
    mode: "pick" | "grab" | "pinch";
    start: Point;
    last: Point;
    moved: boolean;
    pinchDist: number;
    pinchZoom: number;
  } | null>(null);
  /** Barra de zoom: pista e arrasto em curso. */
  const zoomTrackRef = useRef<HTMLDivElement | null>(null);
  const zoomDragRef = useRef(false);

  /**
   * Modo fixado na abertura: uma sincronização das marcas com a roda aberta
   * não troca o botão (Appliquer ↔ Modifier) nem reinicia a cor em edição.
   */
  const [openMode, setOpenMode] = useState(mode);

  /** Cores rápidas: slots independentes (cada um guarda a sua cor). */
  const [slots, setSlots] = useState<VerseColorSlots>([]);
  /** Slot que recebe a cor ao aplicar (`null` = nenhum é sobrescrito). */
  const [activeSlot, setActiveSlot] = useState<number | null>(null);

  const colorAt = useCallback(
    (p: Point) => {
      const { h, s } = worldToPolar(p);
      return resolveVerseMarkColor(hsvToHex(h, s, 1), theme);
    },
    [theme],
  );

  /** Ponto cuja cor se aplica: com zoom ≥ 2×, o centro da célula. */
  const effectivePoint = useCallback(
    (p: Point, z: number) => (z >= CELL_ZOOM ? snapToCell(p, cellSizeFor(z)) : p),
    [],
  );

  /** Hex → ponto no disco (matiz + saturação normalizada ao tema). */
  const wheelPoint = useCallback(
    (value: string) => {
      const hsv = hexToHsv(resolveVerseMarkColor(value, theme));
      return polarToWorld(hsv.h, maxS > 0 ? clamp01(hsv.s / maxS) : 0);
    },
    [theme, maxS],
  );

  /** Hex tal como o disco o produz (mesmo arredondamento do `hex` actual). */
  const wheelHex = useCallback(
    (value: string) => colorAt(wheelPoint(value)).toLowerCase(),
    [colorAt, wheelPoint],
  );

  const kick = useCallback(() => {
    dirtyRef.current = true;
    if (frameRef.current) return;
    frameRef.current = requestAnimationFrame(function step() {
      frameRef.current = 0;
      if (paintRef.current()) frameRef.current = requestAnimationFrame(step);
    });
  }, []);

  const select = useCallback(
    (p: Point) => {
      selRef.current = clampToDisk(p);
      kick();
    },
    [kick],
  );

  const setZoomTo = useCallback(
    (z: number, immediate: boolean) => {
      const next = clampZoom(z);
      zoomRef.current = next;
      if (immediate) shownZoomRef.current = next;
      kick();
    },
    [kick],
  );

  /** Com zoom, o que se larga fica na célula (zoom-out não muda a cor). */
  const commitCell = useCallback(() => {
    const z = zoomRef.current;
    if (z >= CELL_ZOOM) select(effectivePoint(selRef.current, z));
  }, [effectivePoint, select]);

  function selectHex(value: string) {
    select(wheelPoint(value));
  }

  function selectSlot(index: number) {
    setActiveSlot(index);
    const color = slots[index];
    if (color) selectHex(color);
  }

  useEffect(() => {
    if (!open) return;
    setZoomTo(1, true);
    shownCenterRef.current = { x: C, y: C };
    const loaded = isPanel ? withPresets(loadVerseColorSlots()) : loadVerseColorSlots();
    setSlots(loaded);
    setOpenMode(mode);
    if (isPanel || mode === "edit") {
      /* Já há uma cor (marca a editar, fundo do estatuto): o disco abre nela e
       * nenhuma cor rápida fica activa — aplicar não grava por cima de uma
       * (só se o utilizador lhe tocar). */
      setActiveSlot(null);
      selectHex(initialHex);
    } else {
      /* Repouso ao abrir: a 1.ª cor rápida activa e o disco nela (vazia → cor inicial). */
      setActiveSlot(loaded.length ? 0 : null);
      selectHex(loaded[0] ?? initialHex);
    }
    /* Retrato inicial já no 1.º render aberto (não o da sessão anterior). */
    pushedRef.current = { hex: colorAt(selRef.current), zoom: 1 };
    setView({ sel: selRef.current, zoom: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir (e ao mudar de tema)
  }, [open, theme, maxS]);

  /** Desenha um frame; devolve true enquanto a vista ainda está a animar. */
  function paint(): boolean {
    /* Estado React (hex, aria, slots, barra de zoom): no máximo um render por
     * frame, e só quando a cor aplicável ou o zoom mudam. */
    {
      const zNow = zoomRef.current;
      const hexNow = colorAt(effectivePoint(selRef.current, zNow));
      const pushed = pushedRef.current;
      if (pushed.hex !== hexNow || pushed.zoom !== zNow) {
        pushedRef.current = { hex: hexNow, zoom: zNow };
        setView({ sel: selRef.current, zoom: zNow });
      }
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const spectrum = spectrumRef.current;
    if (!canvas || !ctx || !spectrum) return false;
    const still = reduceMotionRef.current;

    /* Zoom em escala logarítmica; centro em direcção à cor (magnético no nível 3). */
    const zTarget = zoomRef.current;
    let z = shownZoomRef.current;
    const lz = Math.log(z) + (Math.log(zTarget) - Math.log(z)) * 0.28;
    z = still || Math.abs(lz - Math.log(zTarget)) < 0.002 ? zTarget : Math.exp(lz);
    shownZoomRef.current = z;
    const focus = zTarget >= MICRO_ZOOM ? effectivePoint(selRef.current, zTarget) : selRef.current;
    const pull = smoothstep(1, CELL_ZOOM, z);
    const wanted = { x: C + (focus.x - C) * pull, y: C + (focus.y - C) * pull };
    const prev = shownCenterRef.current;
    const center = {
      x: prev.x + (wanted.x - prev.x) * 0.35,
      y: prev.y + (wanted.y - prev.y) * 0.35,
    };
    if (still || Math.hypot(center.x - wanted.x, center.y - wanted.y) < 0.002 / z) {
      center.x = wanted.x;
      center.y = wanted.y;
    }
    shownCenterRef.current = center;
    const bumpAge = still ? Infinity : performance.now() - cellBumpRef.current;
    const animating =
      z !== zTarget || center.x !== wanted.x || center.y !== wanted.y || bumpAge < 160;
    if (!animating && !dirtyRef.current) return false;
    dirtyRef.current = false;

    const k = canvas.width / WHEEL_SIZE;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    /* Lente: só o disco do tamanho do disco a 1×. */
    ctx.beginPath();
    ctx.arc(C * k, C * k, R * k + 0.5, 0, Math.PI * 2);
    ctx.clip();
    ctx.setTransform(k * z, 0, 0, k * z, k * (C - center.x * z), k * (C - center.y * z));
    /* Fim do espectro: a colmeia acaba no bordo liso do disco. */
    ctx.beginPath();
    ctx.arc(C, C, R, 0, Math.PI * 2);
    ctx.clip();

    const hexAlpha = smoothstep(HEX_FADE_START, HEX_FADE_END, z);
    if (hexAlpha < 1) {
      ctx.globalAlpha = 1 - hexAlpha;
      paintSpectrum(ctx, spectrum);
    }
    if (hexAlpha > 0) {
      const fine = smoothstep(FINE_FADE_START, FINE_FADE_END, z);
      if (fine < 1) drawCells(ctx, COARSE_CELL, hexAlpha * (1 - fine), center, z);
      if (fine > 0) drawCells(ctx, FINE_CELL, hexAlpha * fine, center, z);
    }
    ctx.globalAlpha = 1;

    /* Cursor: anel (níveis 1–2) ou célula em destaque (nível 3). */
    const e = effectivePoint(selRef.current, zTarget);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sx = k * (C + (e.x - center.x) * z);
    const sy = k * (C + (e.y - center.y) * z);
    const micro = smoothstep(MICRO_ZOOM - 1, MICRO_ZOOM, z);
    if (micro > 0) {
      const radius = cellSizeFor(zTarget) * 0.93 * z * k;
      const bump = bumpAge < 160 ? 1 - bumpAge / 160 : 0;
      ctx.save();
      ctx.globalAlpha = micro;
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 10 * k;
      ctx.shadowOffsetY = 3 * k;
      ctx.beginPath();
      hexPath(ctx, { x: sx, y: sy }, radius * (1 + 0.06 * bump));
      ctx.fillStyle = colorAt(e);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.lineWidth = (2.5 + bump) * k;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      ctx.lineWidth = 1 * k;
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      hexPath(ctx, { x: sx, y: sy }, radius * (1 + 0.06 * bump) + 1.75 * k);
      ctx.stroke();
      ctx.restore();
    }
    if (micro < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - micro;
      ctx.beginPath();
      ctx.arc(sx, sy, RING_RADIUS * k, 0, Math.PI * 2);
      ctx.fillStyle = colorAt(e);
      ctx.fill();
      ctx.lineWidth = 2 * k;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, RING_RADIUS * k + 1.5 * k, 0, Math.PI * 2);
      ctx.lineWidth = 1 * k;
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    /* Pílula HEX por cima da célula em destaque. */
    const pill = hexPillRef.current;
    if (pill) {
      const lift = cellSizeFor(zTarget) * z + 8;
      pill.style.left = `${((sx / k) / WHEEL_SIZE) * 100}%`;
      pill.style.top = `${((sy / k - lift) / WHEEL_SIZE) * 100}%`;
      pill.style.opacity = String(micro);
    }
    return animating;
  }

  paintRef.current = paint;

  /** Colmeia: só as células visíveis na lente (dentro do disco). */
  function drawCells(
    ctx: CanvasRenderingContext2D,
    size: number,
    alpha: number,
    center: Point,
    z: number,
  ) {
    const reach = R / z + size * 2;
    const r0 = Math.floor((center.y - reach - C) / (1.5 * size));
    const r1 = Math.ceil((center.y + reach - C) / (1.5 * size));
    const gap = size * 0.93;
    const colors = cellColorsRef.current;
    const grid = size === FINE_CELL ? 1 : 0;
    ctx.globalAlpha = alpha;
    for (let r = r0; r <= r1; r++) {
      const q0 = Math.floor((center.x - reach - C) / (SQRT3 * size) - r / 2);
      const q1 = Math.ceil((center.x + reach - C) / (SQRT3 * size) - r / 2);
      for (let q = q0; q <= q1; q++) {
        const p = cellCenter(q, r, size);
        /* Células do bordo entram (o disco corta-as): bordo cheio, sem dentes. */
        if (Math.hypot(p.x - C, p.y - C) > R + size) continue;
        if (Math.hypot(p.x - center.x, p.y - center.y) > reach) continue;
        const key = ((grid * 1024 + q + 512) * 1024 + r + 512);
        let fill = colors.get(key);
        if (!fill) {
          /* Cor da célula = a que se aplica (centro trazido para dentro do disco). */
          fill = colorAt(clampToDisk(p));
          colors.set(key, fill);
        }
        ctx.beginPath();
        hexPath(ctx, p, gap);
        ctx.fillStyle = fill;
        ctx.fill();
      }
    }
  }

  /* Canvas à resolução do ecrã; espectro criado uma vez por tema (GPU, sem custo ao abrir). */
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    cellColorsRef.current = new Map();
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    reduceMotionRef.current = Boolean(motion?.matches);
    const onMotion = () => {
      reduceMotionRef.current = Boolean(motion?.matches);
    };
    motion?.addEventListener?.("change", onMotion);
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvasRectRef.current = rect;
      const shown = rect.width || WHEEL_SIZE;
      const px = Math.max(1, Math.round(shown * (window.devicePixelRatio || 1)));
      if (canvas.width !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      /* Gradientes vivem em coordenadas do mundo: criados uma vez por tema.
       * Só o bitmap (WebView antiga, caro) depende da resolução. */
      const spectrum = spectrumRef.current;
      if (
        !spectrum ||
        (spectrum.kind === "bitmap" && spectrum.image.width !== px)
      ) {
        spectrumRef.current = createSpectrum(ctx, px, targetV, maxS);
      }
      kick();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      motion?.removeEventListener?.("change", onMotion);
      spectrumRef.current = null;
      canvasRectRef.current = null;
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
      /* Fechar a meio de um gesto (Enter, voltar): nada fica preso para a
       * próxima abertura (uma pinça fantasma, uma barra « a arrastar »). */
      pointersRef.current.clear();
      gestureRef.current = null;
      zoomDragRef.current = false;
    };
  }, [open, targetV, maxS, kick]);

  /* Roda do rato: zoom à volta da cor escolhida (não faz scroll à página). */
  useEffect(() => {
    if (!open) return;
    const el = wheelRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : 1;
      setZoomTo(zoomRef.current * Math.exp(-event.deltaY * unit * 0.0025), true);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [open, setZoomTo]);

  /* Foco: entra no disco ao abrir; volta ao elemento de origem ao fechar. */
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    wheelRef.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    return () => opener?.focus?.({ preventScroll: true });
  }, [open]);

  const hex = useMemo(
    () => colorAt(effectivePoint(sel, zoom)),
    [colorAt, effectivePoint, sel, zoom],
  );

  const onPreviewRef = useRef(onPreview);
  onPreviewRef.current = onPreview;
  useEffect(() => {
    if (open) onPreviewRef.current?.(hex);
  }, [open, hex]);

  /* Nível 3: vibração subtil a cada mudança de célula. */
  useEffect(() => {
    if (zoom < MICRO_ZOOM) {
      lastCellRef.current = "";
      return;
    }
    const cell = cellAt(sel, cellSizeFor(zoom));
    const key = `${cell.q}:${cell.r}`;
    if (lastCellRef.current && lastCellRef.current !== key) {
      cellBumpRef.current = performance.now();
      navigator.vibrate?.(10);
      kick();
    }
    lastCellRef.current = key;
  }, [sel, zoom, kick]);

  // —— Gestos ——

  /** Rect do canvas: em cache durante o gesto (medido no início e no resize). */
  function canvasRect(fresh = false): DOMRect | null {
    if (fresh || !canvasRectRef.current) {
      canvasRectRef.current = canvasRef.current?.getBoundingClientRect() ?? null;
    }
    return canvasRectRef.current;
  }

  /** Ponto do ecrã (px de cliente) → unidades do disco mostrado. */
  function toLocal(clientX: number, clientY: number, fresh = false): Point | null {
    const rect = canvasRect(fresh);
    if (!rect || rect.width < 1) return null;
    const scale = WHEEL_SIZE / rect.width;
    return { x: (clientX - rect.left) * scale, y: (clientY - rect.top) * scale };
  }

  /** Unidades do disco mostrado → mundo (com a vista actual). */
  function toWorld(local: Point): Point {
    const z = shownZoomRef.current;
    const c = shownCenterRef.current;
    return { x: c.x + (local.x - C) / z, y: c.y + (local.y - C) / z };
  }

  function pinchDistance() {
    const [a, b] = [...pointersRef.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    /* Medição fresca no início do gesto (a folha pode ter mudado de lugar). */
    const local = toLocal(event.clientX, event.clientY, pointersRef.current.size === 0);
    if (!local) return;
    pointersRef.current.set(event.pointerId, local);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* a escolha não depende da captura */
    }
    if (pointersRef.current.size >= 2) {
      gestureRef.current = {
        mode: "pinch",
        start: local,
        last: local,
        moved: true,
        pinchDist: pinchDistance(),
        pinchZoom: zoomRef.current,
      };
      return;
    }
    const mode = zoomRef.current < GRAB_ZOOM ? "pick" : "grab";
    gestureRef.current = { mode, start: local, last: local, moved: false, pinchDist: 0, pinchZoom: 1 };
    if (mode === "pick") select(toWorld(local));
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    if (!g || !pointersRef.current.has(event.pointerId)) return;
    const local = toLocal(event.clientX, event.clientY);
    if (!local) return;
    pointersRef.current.set(event.pointerId, local);
    if (g.mode === "pinch") {
      const d = pinchDistance();
      if (d > 0 && g.pinchDist > 0) setZoomTo(g.pinchZoom * (d / g.pinchDist), true);
      return;
    }
    const rect = canvasRect();
    const slop = rect ? (TAP_SLOP_PX * WHEEL_SIZE) / rect.width : TAP_SLOP_PX;
    if (!g.moved && Math.hypot(local.x - g.start.x, local.y - g.start.y) > slop) g.moved = true;
    if (g.mode === "pick") {
      select(toWorld(local));
    } else if (g.moved) {
      /* Arrasta-se o mapa: a cor sob o centro move-se ao contrário do dedo, 1:1 no ecrã. */
      const z = shownZoomRef.current;
      const cur = selRef.current;
      select({ x: cur.x - (local.x - g.last.x) / z, y: cur.y - (local.y - g.last.y) / z });
    }
    g.last = local;
  }

  function endPointer(event: ReactPointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    pointersRef.current.delete(event.pointerId);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    if (!g) return;
    if (g.mode === "pinch") {
      /* Fim da pinça: o dedo que fica não arrasta até voltar a tocar. */
      if (pointersRef.current.size === 0) gestureRef.current = null;
      commitCell();
      return;
    }
    /* Toque com zoom: escolhe a célula tocada (a vista centra-se nela). */
    if (g.mode === "grab" && !g.moved && event.type === "pointerup") select(toWorld(g.start));
    gestureRef.current = null;
    commitCell();
  }

  function apply() {
    /* A seleção mais recente (o estado React acompanha ao frame seguinte). */
    const chosen = colorAt(effectivePoint(selRef.current, zoomRef.current));
    if (activeSlot != null) {
      setSlots(saveVerseColorSlot(activeSlot, chosen));
    }
    onConfirm(chosen);
  }

  function onWheelKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    const k = event.shiftKey ? 3 : 1;
    const z = zoomRef.current;
    if (event.key === "+" || event.key === "=") {
      setZoomTo(z * ZOOM_STEP, false);
    } else if (event.key === "-" || event.key === "_") {
      setZoomTo(z / ZOOM_STEP, false);
    } else if (event.key === "Enter") {
      apply();
    } else if (z >= CELL_ZOOM && event.key.startsWith("Arrow")) {
      /* Com zoom: uma célula (Shift = 3). */
      const size = cellSizeFor(z);
      const step = {
        ArrowLeft: { x: -SQRT3 * size, y: 0 },
        ArrowRight: { x: SQRT3 * size, y: 0 },
        ArrowUp: { x: 0, y: -1.5 * size },
        ArrowDown: { x: 0, y: 1.5 * size },
      }[event.key];
      if (!step) return;
      const cur = selRef.current;
      select(snapToCell({ x: cur.x + step.x * k, y: cur.y + step.y * k }, size));
    } else if (event.key.startsWith("Arrow")) {
      const { h, s } = worldToPolar(selRef.current);
      const next =
        event.key === "ArrowLeft"
          ? { h: h - HUE_STEP * k, s }
          : event.key === "ArrowRight"
            ? { h: h + HUE_STEP * k, s }
            : event.key === "ArrowUp"
              ? { h, s: clamp01(s + SAT_STEP * k) }
              : { h, s: clamp01(s - SAT_STEP * k) };
      select(polarToWorld(next.h, next.s));
    } else {
      return;
    }
    event.preventDefault();
  }

  /* Radiogroup: roving tabindex (Tab entra no activo; setas mudam de cor). */
  function onSlotsKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    const delta =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!delta || !slots.length) return;
    event.preventDefault();
    const next = ((activeSlot ?? 0) + delta + slots.length) % slots.length;
    selectSlot(next);
    event.currentTarget.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
  }

  // —— Barra de zoom: padrão do slider « Texte » (marcas − / +, linha, pontos, polegar) ——
  /** Zoom ↔ posição na barra (escala logarítmica, 0–1). */
  const zoomPct = (z: number) => Math.log(z) / Math.log(ZOOM_MAX);

  function zoomFromClientX(clientX: number) {
    const rect = zoomTrackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return zoomRef.current;
    return ZOOM_MAX ** clamp01((clientX - rect.left) / rect.width);
  }

  function onZoomPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    zoomDragRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    setZoomTo(zoomFromClientX(event.clientX), false);
  }

  function onZoomPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!zoomDragRef.current) return;
    setZoomTo(zoomFromClientX(event.clientX), true);
  }

  function onZoomPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    if (!zoomDragRef.current) return;
    zoomDragRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    commitCell();
  }

  function onZoomKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    const z = zoomRef.current;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowUp"
        ? z * ZOOM_STEP
        : event.key === "ArrowLeft" || event.key === "ArrowDown"
          ? z / ZOOM_STEP
          : event.key === "Home"
            ? ZOOM_MIN
            : event.key === "End"
              ? ZOOM_MAX
              : null;
    if (next == null) return;
    event.preventDefault();
    setZoomTo(next, false);
    commitCell();
  }

  if (!open) return null;

  const hue = t(`color.hue.${verseColorHue(hex)}`);

  return (
    <section
      className={isPanel ? "circular-color-panel" : "bible-color-sheet top-floating-sheet is-open"}
      role={isPanel ? "group" : "dialog"}
      aria-modal={isPanel ? undefined : "false"}
      aria-label={t("color.title")}
    >
      <div className="bible-color-sheet-body">
        <div className="circular-color-stage">
          <div
            ref={wheelRef}
            className="circular-color-wheel-wrap"
            role="slider"
            tabIndex={0}
            aria-label={t("color.wheel")}
            aria-valuemin={0}
            aria-valuemax={359}
            aria-valuenow={Math.round(worldToPolar(sel).h)}
            aria-valuetext={t("color.wheelValue", { hue, hex: formatVerseColorHex(hex) })}
            onKeyDown={onWheelKey}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
            onLostPointerCapture={endPointer}
          >
            <canvas ref={canvasRef} className="circular-color-wheel" aria-hidden />
            {/* Sempre montada: posição e opacidade vêm do paint (sem corrida
                entre o mount e o frame que a posiciona). */}
            <span ref={hexPillRef} className="circular-color-hex-pill" aria-hidden>
              {formatVerseColorHex(hex)}
            </span>
          </div>

          <div className="bible-yv-font-slider circular-color-zoom">
            <button
              type="button"
              className="hdr-trigger is-circle circular-color-zoom-btn"
              aria-label={t("color.zoomOut")}
              title={t("color.zoomOut")}
              disabled={zoom <= ZOOM_MIN}
              onClick={() => {
                setZoomTo(zoomRef.current / ZOOM_STEP, false);
                commitCell();
              }}
            >
              <YvIcon name="zoom_out" />
            </button>
            <div
              ref={zoomTrackRef}
              className="bible-yv-font-slider-track"
              role="slider"
              tabIndex={0}
              aria-label={t("color.zoom")}
              aria-valuemin={ZOOM_MIN}
              aria-valuemax={ZOOM_MAX}
              aria-valuenow={Math.round(zoom * 10) / 10}
              aria-valuetext={`${zoom.toFixed(1)}×`}
              onPointerDown={onZoomPointerDown}
              onPointerMove={onZoomPointerMove}
              onPointerUp={onZoomPointerEnd}
              onPointerCancel={onZoomPointerEnd}
              onKeyDown={onZoomKey}
            >
              <span className="bible-yv-font-slider-line" aria-hidden />
              <span
                className="bible-yv-font-slider-fill"
                style={{ width: `${zoomPct(zoom) * 100}%` }}
                aria-hidden
              />
              {/* Pontos nas camadas: espectro, colmeia, colmeia fina, máximo. */}
              {[ZOOM_MIN, CELL_ZOOM, MICRO_ZOOM, ZOOM_MAX].map((z) => (
                <span
                  key={z}
                  className={`bible-yv-font-slider-dot${z <= zoom ? " is-passed" : ""}`}
                  style={{ left: `${zoomPct(z) * 100}%` }}
                  aria-hidden
                />
              ))}
              <span
                className="bible-yv-font-slider-thumb"
                style={{ left: `${zoomPct(zoom) * 100}%` }}
                aria-hidden
              />
            </div>
            <button
              type="button"
              className="hdr-trigger is-circle circular-color-zoom-btn"
              aria-label={t("color.zoomIn")}
              title={t("color.zoomIn")}
              disabled={zoom >= ZOOM_MAX}
              onClick={() => {
                setZoomTo(zoomRef.current * ZOOM_STEP, false);
                commitCell();
              }}
            >
              <YvIcon name="zoom_in" />
            </button>
          </div>
        </div>
      </div>

      <div className="bible-sheet-band circular-color-band">
        <div
          className="circular-color-slots"
          role="radiogroup"
          aria-label={t("color.slots")}
          onKeyDown={onSlotsKey}
        >
          {slots.map((slotColor, index) => {
            const active = index === activeSlot;
            /* Slot activo pré-visualiza a cor do disco (gravada ao aplicar). */
            const swatch = active ? hex : slotColor ? wheelHex(slotColor) : null;
            return (
              <button
                key={index}
                type="button"
                role="radio"
                aria-checked={active}
                tabIndex={active || (activeSlot == null && index === 0) ? 0 : -1}
                className={`circular-color-slot${active ? " is-active" : ""}${
                  swatch ? "" : " is-empty"
                }`}
                style={swatch ? { background: swatch } : undefined}
                aria-label={
                  swatch
                    ? t("color.slot", {
                        n: index + 1,
                        color: `${t(`color.hue.${verseColorHue(swatch)}`)} · ${formatVerseColorHex(swatch)}`,
                      })
                    : t("color.slotEmpty", { n: index + 1 })
                }
                title={swatch ? formatVerseColorHex(swatch) : undefined}
                onClick={() => selectSlot(index)}
              />
            );
          })}
        </div>
        <div className="circular-color-actions">
          {openMode === "edit" && onRemove ? (
            <button
              type="button"
              className="hdr-trigger is-circle circular-color-remove"
              aria-label={t("verse.unmark")}
              title={t("verse.unmark")}
              onClick={onRemove}
            >
              <YvIcon name="bookmark_remove" />
            </button>
          ) : null}
          <button type="button" className="circular-color-apply" onClick={apply}>
            {applyLabel ?? (openMode === "edit" ? t("color.modify") : t("color.apply"))}
          </button>
        </div>
      </div>
    </section>
  );
});
