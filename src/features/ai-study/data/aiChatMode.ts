/**
 * Modo das respostas da IA, escolhido por cima da barra de pergunta:
 * « Étude » (estudo profundo) ou « Conversation » (conversa meditativa
 * natural). Guardado no aparelho; lido no momento de cada pedido (o servidor
 * escolhe o prompt — `api/_lib/bible-study-core.mjs`, `CHAT_MODES`).
 */
import { useSyncExternalStore } from "react";

export const AI_CHAT_MODES = ["study", "conversation"] as const;
export type AiChatMode = (typeof AI_CHAT_MODES)[number];

const STORAGE_KEY = "biblos:ai-mode";

/** Valor guardado → modo válido (desconhecido → « study »). */
export function parseAiChatMode(raw: unknown): AiChatMode {
  return raw === "conversation" ? "conversation" : "study";
}

let current: AiChatMode | null = null;
const listeners = new Set<() => void>();

export function readAiChatMode(): AiChatMode {
  if (current) return current;
  try {
    current = parseAiChatMode(localStorage.getItem(STORAGE_KEY));
  } catch {
    current = "study";
  }
  return current;
}

export function setAiChatMode(mode: AiChatMode): void {
  current = parseAiChatMode(mode);
  try {
    localStorage.setItem(STORAGE_KEY, current);
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAiChatMode(): AiChatMode {
  return useSyncExternalStore(subscribe, readAiChatMode);
}
