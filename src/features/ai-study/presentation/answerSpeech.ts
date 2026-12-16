/**
 * « Écouter » uma resposta da IA: um só leitor para o app inteiro (ouvir
 * outra resposta pára a anterior). Áudio guardado em memória (as últimas
 * respostas ouvidas não se pagam duas vezes). Estado lido pelos botões com
 * `useAnswerSpeech(key)`.
 */
import { useSyncExternalStore } from "react";
import {
  synthesize,
  VoiceError,
  type VoiceErrorCode,
} from "../data/voiceService";
import { speechText, type VoiceLanguage } from "../domain/voiceText";

export type SpeechPhase = "idle" | "loading" | "playing" | "paused" | "error";

type State = {
  key: string | null;
  phase: SpeechPhase;
  error: VoiceErrorCode | null;
};

/** Respostas com áudio guardado (URLs de blob; as mais antigas saem). */
const CACHE_MAX = 12;

let state: State = { key: null, phase: "idle", error: null };
const listeners = new Set<() => void>();
const cache = new Map<string, string>();
let audio: HTMLAudioElement | null = null;
let pending: AbortController | null = null;

function set(next: State) {
  state = next;
  listeners.forEach((listener) => listener());
}

function player(): HTMLAudioElement {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = "auto";
  audio.addEventListener("ended", () =>
    set({ key: null, phase: "idle", error: null }),
  );
  audio.addEventListener("pause", () => {
    if (state.phase === "playing" && !audio?.ended)
      set({ ...state, phase: "paused" });
  });
  audio.addEventListener("play", () => {
    if (state.key) set({ ...state, phase: "playing" });
  });
  audio.addEventListener("error", () => {
    /* Só um erro do áudio atual (o de um `src` já trocado vem com
       `audio.error` a null). */
    if (state.key && audio?.error && audio.getAttribute("src"))
      set({ ...state, phase: "error", error: "failed" });
  });
  return audio;
}

function remember(key: string, url: string) {
  cache.set(key, url);
  while (cache.size > CACHE_MAX) {
    const [oldest, oldUrl] = cache.entries().next().value as [string, string];
    cache.delete(oldest);
    URL.revokeObjectURL(oldUrl);
  }
}

/** Pára a leitura (e o pedido em curso). */
export function stopAnswerSpeech(): void {
  pending?.abort();
  pending = null;
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
  if (state.key) set({ key: null, phase: "idle", error: null });
}

/**
 * Botão « Écouter » de uma resposta: lê / pausa / retoma; noutra resposta,
 * pára a atual e começa esta.
 */
export async function toggleAnswerSpeech(
  key: string,
  answer: string,
  language: VoiceLanguage,
): Promise<void> {
  if (state.key === key) {
    if (state.phase === "playing") return void audio?.pause();
    if (state.phase === "paused") return void audio?.play().catch(() => {});
    if (state.phase === "loading") return stopAnswerSpeech();
  }
  stopAnswerSpeech();
  const el = player();
  /* Desbloqueio no gesto (iOS/Android): o play depois do fetch é permitido. */
  set({ key, phase: "loading", error: null });
  try {
    let url = cache.get(key);
    if (!url) {
      const controller = new AbortController();
      pending = controller;
      const blob = await synthesize(
        speechText(answer),
        language,
        controller.signal,
      );
      if (pending !== controller) return;
      pending = null;
      url = URL.createObjectURL(blob);
      remember(key, url);
    }
    if (state.key !== key) return;
    el.src = url;
    await el.play();
  } catch (err) {
    if (state.key !== key) return;
    if (err instanceof DOMException && err.name === "AbortError") return;
    set({
      key,
      phase: "error",
      error: err instanceof VoiceError ? err.code : "failed",
    });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Estado do leitor para a resposta `key` (idle se for outra). */
export function useAnswerSpeech(key: string): {
  phase: SpeechPhase;
  error: VoiceErrorCode | null;
} {
  const current = useSyncExternalStore(subscribe, () => state);
  return current.key === key
    ? { phase: current.phase, error: current.error }
    : { phase: "idle", error: null };
}
