import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useUiLocale } from "../i18n/UiLocaleContext";
import {
  formatVerseColorHex,
  hexToHsv,
  hsvToHex,
  loadVerseColorSlots,
  saveVerseColorSlot,
  type VerseColorSlots,
  resolveVerseMarkColor,
  themeMaxSaturation,
  themeTargetValue,
  verseColorHue,
} from "../verseColors";
import type { ResolvedTheme } from "../theme";

const WHEEL_SIZE = 220;
const WHEEL_PAD = 12;
const RADIUS = WHEEL_SIZE / 2 - WHEEL_PAD;
/** Teclado na roda: passo de matiz (graus) e de saturação (0–1); Shift = ×3. */
const HUE_STEP = 5;
const SAT_STEP = 0.05;
/**
 * Lupa ao arrastar: diâmetro (px CSS) e ampliação da roda. O pixel ao centro
 * é a cor aplicada (a roda já desenha as cores adaptadas ao tema).
 */
const LOUPE_PX = 64;
const LOUPE_ZOOM = 3;
/** Distância ao ponto tocado: o dedo tapa mais do que o rato / caneta. */
const LOUPE_GAP_TOUCH_PX = 44;
const LOUPE_GAP_POINTER_PX = 22;
/**
 * Perto do bordo (saturação relativa ≥ isto) a lupa vai para FORA da roda, na
 * direção do bordo (topo → acima, lados → ao lado). Com o dedo, nunca por baixo
 * (a mão tapava-a): aí fica por cima.
 */
const LOUPE_EDGE_S = 0.75;
/** Folga da lupa às margens da folha (não é cortada). */
const LOUPE_SAFE_PX = 6;
/** Raio do polegar (CSS .circular-color-thumb). */
const THUMB_RADIUS_PX = 11;

/** Moldura medida ao premir: roda e área visível da folha (px de ecrã). */
type LoupeFrame = { left: number; top: number; width: number; bounds: DOMRect };

export type CircularColorEditorProps = {
  open: boolean;
  initialHex: string;
  theme: ResolvedTheme;
  onConfirm: (hex: string) => void;
};

function clamp01(n: number) {
  return Math.min(1, Math.max(0, n));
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
 * Roda com S efetiva = (dist/R) * maxS e V = target do tema.
 * `size` = pixels reais do canvas (tamanho mostrado × devicePixelRatio): a roda
 * fica nítida e o bordo tem anti-aliasing (cobertura parcial no último pixel).
 * As coordenadas da lógica continuam em WHEEL_SIZE (ver `scale`).
 */
function drawWheel(
  ctx: CanvasRenderingContext2D,
  size: number,
  value: number,
  maxS: number,
) {
  const scale = size / WHEEL_SIZE;
  const center = size / 2;
  const radius = (WHEEL_SIZE / 2 - WHEEL_PAD) * scale;
  const image = ctx.createImageData(size, size);
  const data = image.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      /* Centro do pixel: bordo simétrico. */
      const dx = x + 0.5 - center;
      const dy = y + 0.5 - center;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const i = (y * size + x) * 4;
      const coverage = clamp01(radius + 0.5 - dist);
      if (coverage <= 0) {
        data[i + 3] = 0;
        continue;
      }
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      const h = (angle + 360) % 360;
      const s = clamp01(dist / radius) * maxS;
      const [r, g, b] = hsvToRgbBytes(h, s, value);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = Math.round(coverage * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
}

/**
 * Éditeur circulaire HSV (teinte × saturation).
 * Sem barra de luminosidade: V automático (claro no dark, pastel no light).
 * Folha do percurso do versículo (= partilha): título « Couleur » no pill de
 * retorno da topbar, roda ao centro, cores rápidas + Appliquer na faixa da
 * barra da Bíblia. O foco entra na roda ao abrir e volta ao botão de origem.
 * ‹ / Escape / voltar fecham só esta folha (pilha de voltar do leitor). A roda
 * é um slider (setas ← → matiz, ↑ ↓ saturação, Enter aplica).
 */
export function CircularColorEditor({
  open,
  initialHex,
  theme,
  onConfirm,
}: CircularColorEditorProps) {
  const { t } = useUiLocale();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const loupeRef = useRef<HTMLCanvasElement | null>(null);
  /** A arrastar na roda (pointer): mostra a lupa. */
  const [dragging, setDragging] = useState(false);
  /** Toque (dedo) → lupa mais afastada do ponto. */
  const [touchDrag, setTouchDrag] = useState(false);
  const [loupeFrame, setLoupeFrame] = useState<LoupeFrame | null>(null);
  const targetV = themeTargetValue(theme);
  const maxS = themeMaxSaturation(theme);

  const [h, setH] = useState(210);
  /** Saturation UI 0–1 (bord = maxS du thème). */
  const [sNorm, setSNorm] = useState(0.7);
  /** Cores rápidas: slots independentes (cada um guarda a sua cor). */
  const [slots, setSlots] = useState<VerseColorSlots>([]);
  /** Slot que recebe a cor ao aplicar (`null` = nenhum é sobrescrito). */
  const [activeSlot, setActiveSlot] = useState<number | null>(null);

  /** Hex → posição na roda (matiz + saturação normalizada ao tema). */
  function wheelPos(value: string) {
    const hsv = hexToHsv(resolveVerseMarkColor(value, theme));
    return { h: hsv.h, s: maxS > 0 ? clamp01(hsv.s / maxS) : 0 };
  }

  /** Hex tal como a roda o produz (mesmo arredondamento do `hex` actual). */
  function wheelHex(value: string) {
    const pos = wheelPos(value);
    return resolveVerseMarkColor(hsvToHex(pos.h, pos.s, 1), theme).toLowerCase();
  }

  function selectHex(value: string) {
    const pos = wheelPos(value);
    setH(pos.h);
    setSNorm(pos.s);
  }

  function selectSlot(index: number) {
    setActiveSlot(index);
    const color = slots[index];
    if (color) selectHex(color);
  }

  useEffect(() => {
    if (!open) return;
    selectHex(initialHex);
    const loaded = loadVerseColorSlots();
    setSlots(loaded);
    /* Activo: slot com a cor actual; senão o 1.º vazio; senão nenhum. */
    const current = wheelHex(initialHex);
    const match = loaded.findIndex((c) => c != null && wheelHex(c) === current);
    const empty = loaded.findIndex((c) => c == null);
    setActiveSlot(match >= 0 ? match : empty >= 0 ? empty : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helpers dependem só de theme/maxS
  }, [open, initialHex, theme, maxS]);

  /* Roda à resolução do ecrã (tamanho mostrado × dpr); redesenha se mudar. */
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const paint = () => {
      const shown = canvas.getBoundingClientRect().width || WHEEL_SIZE;
      const px = Math.max(1, Math.round(shown * (window.devicePixelRatio || 1)));
      if (canvas.width !== px) {
        canvas.width = px;
        canvas.height = px;
      } else if (canvas.dataset.painted === `${targetV}:${maxS}`) {
        return;
      }
      canvas.dataset.painted = `${targetV}:${maxS}`;
      drawWheel(ctx, px, targetV, maxS);
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [open, targetV, maxS]);

  /* Foco: entra na roda ao abrir; volta ao elemento de origem ao fechar. */
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    /* Sem anel de foco ao abrir por toque (só com teclado). */
    wheelRef.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    return () => opener?.focus?.({ preventScroll: true });
  }, [open]);

  const hex = useMemo(
    () => resolveVerseMarkColor(hsvToHex(h, clamp01(sNorm), 1), theme),
    [h, sNorm, theme],
  );

  /** Polegar em coordenadas da roda (WHEEL_SIZE) e em % do contentor. */
  const thumb = (() => {
    const cx = WHEEL_SIZE / 2;
    const cy = WHEEL_SIZE / 2;
    const rad = (h * Math.PI) / 180;
    const maxR = Math.max(0, RADIUS - 1);
    const r = clamp01(sNorm) * maxR;
    const x = cx + Math.cos(rad) * r;
    const y = cy + Math.sin(rad) * r;
    return {
      x,
      y,
      left: `${(x / WHEEL_SIZE) * 100}%`,
      top: `${(y / WHEEL_SIZE) * 100}%`,
    };
  })();

  /* Lupa: zona da roda à volta do polegar, ampliada (nítida em ecrãs densos). */
  useLayoutEffect(() => {
    if (!dragging) return;
    const src = canvasRef.current;
    const dst = loupeRef.current;
    if (!src || !dst) return;
    const shown = src.getBoundingClientRect().width / WHEEL_SIZE;
    if (shown <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const px = Math.round(LOUPE_PX * dpr);
    if (dst.width !== px) {
      dst.width = px;
      dst.height = px;
    }
    const ctx = dst.getContext("2d");
    if (!ctx) return;
    /* Canvas da roda está à resolução do ecrã: converte de WHEEL_SIZE. */
    const k = src.width / WHEEL_SIZE;
    const srcSize = (LOUPE_PX / (LOUPE_ZOOM * shown)) * k;
    ctx.clearRect(0, 0, px, px);
    ctx.drawImage(
      src,
      thumb.x * k - srcSize / 2,
      thumb.y * k - srcSize / 2,
      srcSize,
      srcSize,
      0,
      0,
      px,
      px,
    );
  }, [dragging, thumb.x, thumb.y]);

  /** Centro da lupa (px, relativo à roda): acima, ou para fora no bordo; dentro da folha. */
  const loupeCenter = (() => {
    if (!loupeFrame) return null;
    const scale = loupeFrame.width / WHEEL_SIZE;
    const tx = thumb.x * scale;
    const ty = thumb.y * scale;
    const half = LOUPE_PX / 2;
    const gap = touchDrag ? LOUPE_GAP_TOUCH_PX : LOUPE_GAP_POINTER_PX;
    let dx = 0;
    let dy = -1;
    if (clamp01(sNorm) >= LOUPE_EDGE_S) {
      const rad = (h * Math.PI) / 180;
      dx = Math.cos(rad);
      dy = Math.sin(rad);
      if (touchDrag && dy > 0.5) {
        dx = 0;
        dy = -1;
      }
    }
    const reach = THUMB_RADIUS_PX + gap + half;
    const b = loupeFrame.bounds;
    const minX = b.left - loupeFrame.left + half + LOUPE_SAFE_PX;
    const maxX = b.right - loupeFrame.left - half - LOUPE_SAFE_PX;
    const minY = b.top - loupeFrame.top + half + LOUPE_SAFE_PX;
    const maxY = b.bottom - loupeFrame.top - half - LOUPE_SAFE_PX;
    return {
      x: Math.min(maxX, Math.max(minX, tx + dx * reach)),
      y: Math.min(maxY, Math.max(minY, ty + dy * reach)),
    };
  })();

  function pickAtClient(clientX: number, clientY: number) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const scaleX = WHEEL_SIZE / rect.width;
    const scaleY = WHEEL_SIZE / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;
    const cx = WHEEL_SIZE / 2;
    const cy = WHEEL_SIZE / 2;
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const clamped = Math.min(dist, RADIUS);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    setH((angle + 360) % 360);
    setSNorm(clamped / RADIUS);
  }

  function apply() {
    if (activeSlot != null) {
      setSlots(saveVerseColorSlot(activeSlot, hex));
    }
    onConfirm(hex);
  }

  function onWheelKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    const k = event.shiftKey ? 3 : 1;
    switch (event.key) {
      case "ArrowLeft":
        setH((v) => (v - HUE_STEP * k + 360) % 360);
        break;
      case "ArrowRight":
        setH((v) => (v + HUE_STEP * k) % 360);
        break;
      case "ArrowUp":
        setSNorm((v) => clamp01(v + SAT_STEP * k));
        break;
      case "ArrowDown":
        setSNorm((v) => clamp01(v - SAT_STEP * k));
        break;
      case "Enter":
        apply();
        break;
      default:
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

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    /* Só o botão principal (rato) / dedo / caneta. */
    if (event.button !== 0) return;
    event.preventDefault();
    setTouchDrag(event.pointerType === "touch");
    const wrap = event.currentTarget.getBoundingClientRect();
    const sheet = event.currentTarget.closest(".top-floating-sheet");
    setLoupeFrame({
      left: wrap.left,
      top: wrap.top,
      width: wrap.width,
      bounds: (sheet ?? document.body).getBoundingClientRect(),
    });
    setDragging(true);
    pickAtClient(event.clientX, event.clientY);
    /* A captura pode falhar (ponteiro já inativo): a escolha não depende dela. */
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    pickAtClient(event.clientX, event.clientY);
  }

  /* Captura perdida (gesto do sistema, alerta…): a lupa não fica presa. */
  function onLostPointerCapture() {
    setDragging(false);
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    setDragging(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  }

  if (!open) return null;

  return (
    <section
      className="bible-color-sheet top-floating-sheet is-open"
      role="dialog"
      aria-modal="false"
      aria-label={t("color.title")}
    >
      <div className="bible-color-sheet-body">
        <div
          ref={wheelRef}
          className="circular-color-wheel-wrap"
          role="slider"
          tabIndex={0}
          aria-label={t("color.wheel")}
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={Math.round(h)}
          aria-valuetext={t("color.wheelValue", {
            hue: t(`color.hue.${verseColorHue(hex)}`),
            hex: formatVerseColorHex(hex),
          })}
          onKeyDown={onWheelKey}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onLostPointerCapture={onLostPointerCapture}
        >
          <canvas
            ref={canvasRef}
            className="circular-color-wheel"
            aria-hidden
          />
          <span
            className="circular-color-thumb"
            style={{
              left: thumb.left,
              top: thumb.top,
              background: hex,
            }}
            aria-hidden
          />
          {dragging && loupeCenter ? (
            <span
              className="circular-color-loupe"
              style={
                {
                  left: `${loupeCenter.x}px`,
                  top: `${loupeCenter.y}px`,
                  ["--loupe-size" as string]: `${LOUPE_PX}px`,
                  ["--loupe-ring" as string]: hex,
                } as CSSProperties
              }
              aria-hidden
            >
              <canvas ref={loupeRef} className="circular-color-loupe-canvas" />
            </span>
          ) : null}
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
            /* Slot activo pré-visualiza a cor da roda (gravada ao aplicar). */
            const swatch = active
              ? hex
              : slotColor
                ? wheelHex(slotColor)
                : null;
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
        <button
          type="button"
          className="circular-color-apply"
          onClick={apply}
        >
          {t("color.apply")}
        </button>
      </div>
    </section>
  );
}
