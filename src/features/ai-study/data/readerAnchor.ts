/**
 * Âncora bíblica da conversa IA: o trecho em que o leitor está — a última
 * seleção de versículos ou, ao mudar de capítulo sem selecionar, o capítulo.
 * Publicada pelo leitor, mostrada no cartão por cima da barra do chat
 * (« 📖 Jean 3.16 ✕ »). Fechar o cartão esconde esta âncora até o leitor ir
 * para outro trecho. Desmarcar versículos não muda a âncora (só outro trecho).
 */
import { useSyncExternalStore } from "react";

export type ReaderAnchor = {
  /** « Jean 3.16 » / « Jean 3 ». */
  label: string;
  /** USFM do trecho (« JHN.3.16 », « JHN.3 »). */
  usfm: string;
  /** Capítulo (« JHN.3 »): mudar de capítulo atualiza a âncora. */
  chapter: string;
};

let anchor: ReaderAnchor | null = null;
let dismissed: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

/** Versículos selecionados no leitor → âncora. */
export function publishSelectionAnchor(next: ReaderAnchor): void {
  if (anchor?.usfm === next.usfm && anchor.label === next.label) return;
  anchor = next;
  emit();
}

/** Capítulo aberto: só vira âncora se for outro capítulo. */
export function publishChapterAnchor(next: ReaderAnchor): void {
  if (anchor?.chapter === next.chapter) return;
  anchor = next;
  emit();
}

/** ✕ no cartão: esconde a âncora atual (outro trecho volta a mostrá-la). */
export function dismissReaderAnchor(): void {
  if (!anchor || dismissed === anchor.usfm) return;
  dismissed = anchor.usfm;
  emit();
}

/** Âncora visível (null: nenhuma ou fechada). */
export function readReaderAnchor(): ReaderAnchor | null {
  return anchor && anchor.usfm !== dismissed ? anchor : null;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function useReaderAnchor(): ReaderAnchor | null {
  return useSyncExternalStore(subscribe, readReaderAnchor, () => null);
}
