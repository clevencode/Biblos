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
import { selectedVoice } from "../domain/voicePrefs";
import { readVoicePrefs } from "../data/voiceSettings";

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
/* Progresso (0–1) da leitura atual: para o destaque do texto lido. */
type ProgressListener = (key: string, fraction: number) => void;
const progressListeners = new Set<ProgressListener>();

function emitProgress() {
  const key = state.key;
  if (!audio || !key || !Number.isFinite(audio.duration) || !audio.duration)
    return;
  const fraction = audio.currentTime / audio.duration;
  progressListeners.forEach((listener) => listener(key, fraction));
}

/** Segue o progresso da leitura (chamado a cada `timeupdate`). */
export function subscribeSpeechProgress(listener: ProgressListener) {
  progressListeners.add(listener);
  return () => {
    progressListeners.delete(listener);
  };
}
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
  audio.addEventListener("timeupdate", emitProgress);
  audio.addEventListener("seeked", emitProgress);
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

/** Chave de uma resposta no leitor (botão « Écouter » e leitura automática). */
export function answerSpeechKey(
  anchors: string | undefined,
  exchangeId: number,
  answer: string,
): string {
  return `${anchors ?? "study"}:${exchangeId}:${answer.length}`;
}

/** Som vazio (WAV de 0 amostras): desbloqueia o leitor dentro de um gesto. */
const SILENCE =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

/**
 * Leitura automática: no toque de enviar, o leitor é « desbloqueado » (iOS e
 * alguns Android só deixam tocar áudio começado num gesto), para a resposta
 * poder tocar sozinha quando acabar de ser escrita.
 */
export function primeAnswerSpeech(): void {
  if (state.key) return;
  const el = player();
  el.src = SILENCE;
  void el
    .play()
    .then(() => el.pause())
    .catch(() => {});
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
 * pára a atual e começa esta. `voice` omitida = a das preferências.
 */
export async function toggleAnswerSpeech(
  key: string,
  answer: string,
  language: VoiceLanguage,
  voice: string = selectedVoice(readVoicePrefs()),
): Promise<void> {
  if (state.key === key) {
    if (state.phase === "playing") return void audio?.pause();
    if (state.phase === "paused") return void audio?.play().catch(() => {});
    if (state.phase === "loading") return stopAnswerSpeech();
  }
  return startSpeech(key, answer, language, voice);
}

/**
 * Leitura automática de uma resposta acabada: começa (ou não faz nada se
 * já estiver a ler esta). Nunca pausa.
 */
export function playAnswerSpeech(
  key: string,
  answer: string,
  language: VoiceLanguage,
): Promise<void> {
  if (state.key === key && state.phase !== "error") return Promise.resolve();
  return startSpeech(key, answer, language, selectedVoice(readVoicePrefs()));
}

async function startSpeech(
  key: string,
  answer: string,
  language: VoiceLanguage,
  voice: string,
): Promise<void> {
  stopAnswerSpeech();
  const el = player();
  /* Desbloqueio no gesto (iOS/Android): o play depois do fetch é permitido. */
  set({ key, phase: "loading", error: null });
  try {
    /* Mesma resposta noutra voz é outro áudio. */
    const cacheKey = `${key}|${voice}`;
    let url = cache.get(cacheKey);
    if (!url) {
      const controller = new AbortController();
      pending = controller;
      const blob = await synthesize(
        speechText(answer),
        language,
        voice,
        controller.signal,
      );
      if (pending !== controller) return;
      pending = null;
      url = URL.createObjectURL(blob);
      remember(cacheKey, url);
    }
    if (state.key !== key) return;
    el.src = url;
    await el.play();
  } catch (err) {
    if (state.key !== key) return;
    if (err instanceof DOMException && err.name === "AbortError") return;
    /* Leitura automática bloqueada pelo sistema (sem gesto): sem erro, o
       botão « Écouter » continua lá. */
    if (err instanceof DOMException && err.name === "NotAllowedError") {
      set({ key: null, phase: "idle", error: null });
      return;
    }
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
