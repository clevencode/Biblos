/**
 * Foto do texto em estatuto, com a edição do PhotoGrid: um toque mostra a
 * barra (trocar, espelhar, retirar, repor, fechar); arrastar enquadra, dois
 * dedos ou a roda do rato aproximam. Com teclado: setas, + e −.
 */
import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode, type WheelEvent } from "react";
import { useUiLocale } from "../i18n/UiLocaleContext";
import {
  DEFAULT_FRAME,
  flipFrame,
  framedCrop,
  isFramed,
  panFrame,
  zoomFrame,
  type PhotoFrame,
  type Size,
} from "../photoFrame";
import type { StatusPhoto } from "../shareStatusPhoto";
import { STATUS_H, STATUS_PHOTO_H, STATUS_W } from "../shareStatusLayout";

/** Distância (px) a partir da qual um toque passa a ser arrastar. */
const DRAG_THRESHOLD = 8;
const KEY_PAN = 16;
const KEY_ZOOM = 1.15;

type Point = { x: number; y: number };
/** Gesto em curso; `pts`: posição atual de cada dedo. */
type Gesture = { pts: Map<number, Point>; start: Point; moved: boolean };

type Props = {
  photo: StatusPhoto;
  frame: PhotoFrame;
  /** Barra de edição à vista. */
  selected: boolean;
  onSelect: (selected: boolean) => void;
  onFrame: (change: (frame: PhotoFrame) => PhotoFrame) => void;
  onReplace: () => void;
  onRemove: () => void;
};

/** Ícones de traço fino do PhotoGrid. */
const ICONS = {
  replace: <path d="M4 5.5h16v13H4zM4 16l4.5-4.5 3.5 3.5 3-3 5 5M9 9.5h.01" />,
  flip: <path d="M12 3.5v17M9 7 3.5 17H9zM15 7l5.5 10H15z" />,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 10.5v6M14 10.5v6" />,
  reset: <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
} satisfies Record<string, ReactNode>;

function Tool({ icon, label, onClick }: { icon: keyof typeof ICONS; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {ICONS[icon]}
      </svg>
    </button>
  );
}

export function StatusPhotoFrame({ photo, frame, selected, onSelect, onFrame, onReplace, onRemove }: Props) {
  const { t } = useUiLocale();
  const paneRef = useRef<HTMLButtonElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  /** O « click » que o browser envia no fim de um arrasto não é um toque. */
  const suppressClickRef = useRef(false);

  const size: Size = { width: photo.image.naturalWidth, height: photo.image.naturalHeight };
  const crop = framedCrop(size, { width: STATUS_W, height: STATUS_PHOTO_H }, frame);
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;

  const pan = (dx: number, dy: number) => {
    const box = paneRef.current?.getBoundingClientRect();
    if (box?.width) onFrame((f) => panFrame(f, dx, dy, size, box));
  };

  /** Aproxima `factor`×, preso ao ponto do ecrã (sem ponto: ao centro). */
  const zoomBy = (factor: number, at?: Point) => {
    const box = paneRef.current?.getBoundingClientRect();
    if (!box?.width) return;
    const ax = at ? (at.x - box.left) / box.width : 0.5;
    const ay = at ? (at.y - box.top) / box.height : 0.5;
    onFrame((f) => zoomFrame(f, f.zoom * factor, size, box, ax, ay));
  };

  function onPointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = { x: e.clientX, y: e.clientY };
    const g = gestureRef.current;
    if (g) {
      /* Segundo dedo: pinça. */
      g.pts.set(e.pointerId, p);
      g.moved = true;
      return;
    }
    suppressClickRef.current = false;
    gestureRef.current = { pts: new Map([[e.pointerId, p]]), start: p, moved: false };
  }

  function onPointerMove(e: PointerEvent<HTMLButtonElement>) {
    const g = gestureRef.current;
    const before = g?.pts.get(e.pointerId);
    if (!g || !before) return;
    const now = { x: e.clientX, y: e.clientY };
    if (!g.moved) {
      if (Math.hypot(now.x - g.start.x, now.y - g.start.y) < DRAG_THRESHOLD) return;
      g.moved = true;
    }
    const [a0, b0] = [...g.pts.values()];
    g.pts.set(e.pointerId, now);
    const [a1, b1] = [...g.pts.values()];
    if (!a0 || !a1 || !b0 || !b1) {
      pan(now.x - before.x, now.y - before.y);
      return;
    }
    /* Pinça: o ponto médio arrasta, a distância entre os dedos aproxima. */
    const mid = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 };
    pan(mid.x - (a0.x + b0.x) / 2, mid.y - (a0.y + b0.y) / 2);
    const was = Math.hypot(a0.x - b0.x, a0.y - b0.y);
    if (was > 0) zoomBy(Math.hypot(a1.x - b1.x, a1.y - b1.y) / was, mid);
  }

  function endPointer(e: PointerEvent<HTMLButtonElement>) {
    const g = gestureRef.current;
    if (!g?.pts.delete(e.pointerId)) return;
    if (g.moved) suppressClickRef.current = true;
    if (!g.pts.size) gestureRef.current = null;
  }

  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) pan(step[0]! * KEY_PAN, step[1]! * KEY_PAN);
    else if (e.key === "+" || e.key === "=") zoomBy(KEY_ZOOM);
    else if (e.key === "-") zoomBy(1 / KEY_ZOOM);
    else return;
    e.preventDefault();
  }

  return (
    /* Os toques na foto e na barra ficam aqui: fora dela é que se escreve. */
    <div
      className={`share-status-photo${selected ? " is-selected" : ""}`}
      style={{ height: pct(STATUS_PHOTO_H, STATUS_H) }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={paneRef}
        type="button"
        className="share-status-photo-pane"
        aria-label={t("status.photoEdit")}
        aria-expanded={selected}
        onClick={() => {
          if (suppressClickRef.current) suppressClickRef.current = false;
          else onSelect(!selected);
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onWheel={(e: WheelEvent) => zoomBy(Math.exp(-e.deltaY * 0.0015), { x: e.clientX, y: e.clientY })}
        onKeyDown={onKeyDown}
      >
        <span style={frame.flip ? { transform: "scaleX(-1)" } : undefined}>
          <img
            src={photo.url}
            alt=""
            draggable={false}
            style={{
              left: pct(-crop.x, crop.width),
              top: pct(-crop.y, crop.height),
              width: pct(size.width, crop.width),
              height: pct(size.height, crop.height),
            }}
          />
        </span>
      </button>
      {selected ? (
        <div className="share-status-photo-bar" role="toolbar" aria-label={t("status.photoEdit")}>
          <Tool icon="replace" label={t("status.photoChange")} onClick={onReplace} />
          <Tool icon="flip" label={t("status.photoFlip")} onClick={() => onFrame(flipFrame)} />
          {isFramed(frame) ? (
            <Tool
              icon="reset"
              label={t("status.photoReset")}
              onClick={() => onFrame((f) => ({ ...DEFAULT_FRAME, flip: f.flip }))}
            />
          ) : null}
          <Tool icon="trash" label={t("status.photoRemove")} onClick={onRemove} />
          <Tool icon="close" label={t("status.photoDone")} onClick={() => onSelect(false)} />
        </div>
      ) : null}
    </div>
  );
}
