/**
 * Ficheiro de áudio de uma resposta da IA: descarregar e partilhar.
 *
 * - APK: plugin nativo do projeto `AudioFile` (sem dependências novas) —
 *   `save` grava em Téléchargements/Biblos (Android 10+; antes, na pasta de
 *   música da app) e guarda uma cópia na cache; `share` abre a folha de
 *   partilha do sistema com essa cópia (FileProvider).
 * - Web: descarregar = transferência do browser; partilhar = Web Share com
 *   ficheiros, só onde o browser aceita mp3 (senão o botão não aparece).
 * Os ficheiros descarregados nesta sessão ficam em memória por resposta:
 * « Partager » só aparece depois de « Télécharger » (áudio já baixado).
 */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { useSyncExternalStore } from "react";

type AudioFilePlugin = {
  save(options: { name: string; data: string }): Promise<{ location?: string }>;
  share(options: { name: string; title: string }): Promise<void>;
};

const AudioFile = registerPlugin<AudioFilePlugin>("AudioFile");

export type SavedAudio = {
  name: string;
  blob: Blob;
  /** Onde ficou (texto para o leitor), se o sistema disser. */
  location?: string;
};

const saved = new Map<string, SavedAudio>();
const listeners = new Set<() => void>();

/** Ficheiro já descarregado desta resposta (mesmo texto e voz). */
export function savedAudio(key: string): SavedAudio | null {
  return saved.get(key) ?? null;
}

export function useSavedAudio(key: string): SavedAudio | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => saved.get(key) ?? null,
  );
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

function downloadInBrowser(blob: Blob, name: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 4000);
}

/** Grava o mp3 (APK: Téléchargements/Biblos; web: transferência). */
export async function saveAudioFile(key: string, blob: Blob, name: string): Promise<SavedAudio> {
  let location: string | undefined;
  if (Capacitor.isNativePlatform()) {
    const result = await AudioFile.save({ name, data: await blobToBase64(blob) });
    location = result.location || undefined;
  } else {
    downloadInBrowser(blob, name);
  }
  const entry: SavedAudio = { name, blob, ...(location ? { location } : {}) };
  saved.set(key, entry);
  listeners.forEach((listener) => listener());
  return entry;
}

/** Partilhar ficheiros áudio é possível aqui? (APK: sempre; web: Web Share.) */
export function canShareAudio(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
  if (typeof navigator.canShare !== "function" || typeof File === "undefined") return false;
  try {
    return navigator.canShare({
      files: [new File([new Uint8Array(1)], "biblos.mp3", { type: "audio/mpeg" })],
    });
  } catch {
    return false;
  }
}

export type ShareAudioResult = "shared" | "cancelled" | "failed";

/** Partilha o mp3 já descarregado (folha do sistema). */
export async function shareAudioFile(file: SavedAudio, title: string): Promise<ShareAudioResult> {
  try {
    if (Capacitor.isNativePlatform()) {
      await AudioFile.share({ name: file.name, title });
      return "shared";
    }
    await navigator.share({
      title,
      files: [new File([file.blob], file.name, { type: "audio/mpeg" })],
    });
    return "shared";
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    const message = err instanceof Error ? err.message : String(err ?? "");
    if (name === "AbortError" || /cancel|dismiss|abort/i.test(message)) return "cancelled";
    return "failed";
  }
}
