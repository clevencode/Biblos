/**
 * Preferências de voz da IA guardadas no aparelho (localStorage): voz
 * escolhida, leitura automática e normalização. Store pequeno com `subscribe`, lido pelo
 * painel « Voix », pelo leitor das respostas e pela leitura automática.
 */
import { useSyncExternalStore } from "react";
import {
  DEFAULT_VOICE_PREFS,
  parseVoicePrefs,
  type VoicePrefs,
} from "../domain/voicePrefs";

const STORAGE_KEY = "biblos:ai-voice";

let current: VoicePrefs | null = null;
const listeners = new Set<() => void>();

export function readVoicePrefs(): VoicePrefs {
  if (current) return current;
  try {
    current = parseVoicePrefs(
      JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"),
    );
  } catch {
    current = DEFAULT_VOICE_PREFS;
  }
  return current;
}

export function setVoicePrefs(patch: Partial<VoicePrefs>): void {
  current = parseVoicePrefs({ ...readVoicePrefs(), ...patch });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
  listeners.forEach((listener) => listener());
}

/** Segue as mudanças (o leitor liga / desliga a normalização ao vivo). */
export function subscribeVoicePrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useVoicePrefs(): VoicePrefs {
  return useSyncExternalStore(subscribeVoicePrefs, readVoicePrefs);
}
