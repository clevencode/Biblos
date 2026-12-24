/**
 * Enquadramento de uma foto que enche uma caixa (zoom, posição, espelho).
 * Contas puras, trazidas do PhotoGrid (src/layouts.ts): as mesmas para o
 * editor e para a imagem exportada, por isso o que se vê é o que sai.
 */
export type Size = { width: number; height: number };
export type Crop = { x: number; y: number; width: number; height: number };

/**
 * `zoom` ≥ 1 (1 = a foto enche a caixa à justa) e posição do recorte na folga
 * que sobra em cada eixo (0–1; 0,5 = centro).
 */
export type PhotoFrame = {
  zoom: number;
  x: number;
  y: number;
  /** Espelhada: o recorte é na foto original e desenha-se ao contrário. */
  flip: boolean;
};

export const DEFAULT_FRAME: PhotoFrame = { zoom: 1, x: 0.5, y: 0.5, flip: false };
export const MAX_ZOOM = 5;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Parte da foto (px dela) que enche a caixa, sem deformar. */
export function framedCrop(photo: Size, box: Size, frame: PhotoFrame): Crop {
  const scale = Math.max(box.width / photo.width, box.height / photo.height) * clamp(frame.zoom, 1, MAX_ZOOM);
  const width = box.width / scale;
  const height = box.height / scale;
  return {
    x: (photo.width - width) * clamp(frame.x, 0, 1),
    y: (photo.height - height) * clamp(frame.y, 0, 1),
    width,
    height,
  };
}

/** Recorte → enquadramento; eixo sem folga fica centrado. */
function frameFromCrop(photo: Size, crop: Crop, zoom: number, flip: boolean): PhotoFrame {
  const roomX = photo.width - crop.width;
  const roomY = photo.height - crop.height;
  return {
    zoom,
    x: roomX > 1e-6 ? clamp(crop.x / roomX, 0, 1) : 0.5,
    y: roomY > 1e-6 ? clamp(crop.y / roomY, 0, 1) : 0.5,
    flip,
  };
}

/** Arrasta a foto `dx`/`dy` px da caixa: ela segue o dedo, sem sair da borda. */
export function panFrame(frame: PhotoFrame, dx: number, dy: number, photo: Size, box: Size): PhotoFrame {
  const crop = framedCrop(photo, box, frame);
  const k = crop.width / box.width;
  const moved = { ...crop, x: crop.x - (frame.flip ? -dx : dx) * k, y: crop.y - dy * k };
  return frameFromCrop(photo, moved, clamp(frame.zoom, 1, MAX_ZOOM), frame.flip);
}

/** Muda o zoom sem mexer no ponto (`ax`, `ay`) da caixa, em frações dela. */
export function zoomFrame(
  frame: PhotoFrame,
  zoom: number,
  photo: Size,
  box: Size,
  ax = 0.5,
  ay = 0.5,
): PhotoFrame {
  const z = clamp(zoom, 1, MAX_ZOOM);
  const crop = framedCrop(photo, box, frame);
  const next = framedCrop(photo, box, { ...frame, zoom: z });
  const fx = frame.flip ? 1 - ax : ax;
  const x = crop.x + crop.width * fx - next.width * fx;
  const y = crop.y + crop.height * ay - next.height * ay;
  return frameFromCrop(photo, { ...next, x, y }, z, frame.flip);
}

/** Espelha na horizontal; o mesmo lado da foto continua à vista. */
export function flipFrame(frame: PhotoFrame): PhotoFrame {
  return { ...frame, flip: !frame.flip };
}

/** Tem zoom ou deslocação (só espelhada não conta). */
export function isFramed(frame: PhotoFrame): boolean {
  return frame.zoom !== 1 || frame.x !== 0.5 || frame.y !== 0.5;
}
