/**
 * Posição do áudio da Bíblia (segundos), fora do estado do leitor.
 *
 * `timeupdate` dispara ~4×/s durante a reprodução: como estado do leitor
 * (componente grande) re-renderizava-o inteiro a cada tick — e travava o
 * scroll enquanto se ouvia. Aqui só quem lê o tempo (a pill do áudio)
 * re-renderiza.
 */

import { create } from "zustand";

type AudioTimeState = {
  time: number;
  setTime: (seconds: number) => void;
};

export const useAudioTimeStore = create<AudioTimeState>((set) => ({
  time: 0,
  setTime: (seconds) => set({ time: Number.isFinite(seconds) ? seconds : 0 }),
}));
