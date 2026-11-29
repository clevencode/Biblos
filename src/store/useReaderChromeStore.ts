/**
 * Chrome do leitor (hub pill / topbar) — estado atómico para o shell
 * sem forçar re-render de toda a árvore do App via props intermediárias.
 */

import { create } from "zustand";

type ReaderChromeState = {
  /** Leitura imersiva: navbar/hub dimmed ou ocultos. */
  chromeHidden: boolean;
  setChromeHidden: (hidden: boolean) => void;
  /** Tela cheia: topbar, navbar e play ocultos; só o botão de sair fica. */
  fullscreen: boolean;
  setFullscreen: (fullscreen: boolean) => void;
  /**
   * Percurso do versículo aberto (painel / partilha): a tela cheia fica
   * suspensa visualmente (chrome igual ao modo normal) e volta ao fechar.
   */
  fullscreenSuspended: boolean;
  setFullscreenSuspended: (suspended: boolean) => void;
};

export const useReaderChromeStore = create<ReaderChromeState>((set) => ({
  chromeHidden: false,
  setChromeHidden: (chromeHidden) => set({ chromeHidden }),
  fullscreen: false,
  setFullscreen: (fullscreen) => set({ fullscreen }),
  fullscreenSuspended: false,
  setFullscreenSuspended: (fullscreenSuspended) => set({ fullscreenSuspended }),
}));
