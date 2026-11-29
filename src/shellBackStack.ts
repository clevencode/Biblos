/**
 * Pilha de voltar da shell — evento para o leitor consumir overlays
 * (mesmo padrão de publicação que shellRadial).
 */

export const SHELL_BACK_EVENT = "biblos-shell-back";

export type ShellBackDetail = {
  handled: boolean;
};

/**
 * Camadas abertas por cima (modais, passos internos), LIFO: a do topo é
 * fechada antes de o leitor tratar as suas camadas. Ver `useBackLayer`.
 */
const backLayers: Array<() => void> = [];

/** Regista uma camada; devolve a função que a retira. */
export function pushBackLayer(onBack: () => void): () => void {
  backLayers.push(onBack);
  return () => {
    const index = backLayers.lastIndexOf(onBack);
    if (index >= 0) backLayers.splice(index, 1);
  };
}

/** Pede ao leitor que feche o overlay topo. Devolve true se consumido. */
export function requestReaderShellBack(): boolean {
  if (typeof window === "undefined") return false;
  const top = backLayers[backLayers.length - 1];
  if (top) {
    top();
    return true;
  }
  const detail: ShellBackDetail = { handled: false };
  window.dispatchEvent(
    new CustomEvent<ShellBackDetail>(SHELL_BACK_EVENT, { detail }),
  );
  return detail.handled;
}

/** O leitor regista um handler; se devolver true, marca o evento como handled. */
export function subscribeReaderShellBack(
  onBack: () => boolean,
): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handler = (event: Event) => {
    const custom = event as CustomEvent<ShellBackDetail>;
    if (!custom.detail) return;
    if (onBack()) custom.detail.handled = true;
  };
  window.addEventListener(SHELL_BACK_EVENT, handler);
  return () => window.removeEventListener(SHELL_BACK_EVENT, handler);
}
