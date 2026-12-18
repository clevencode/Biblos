/**
 * Ficheiros de uma resposta da IA — áudio (mp3) e vídeo-letra (mp4 / webm):
 * descarregar e partilhar.
 *
 * - APK: plugin nativo do projeto `MediaFile` (sem dependências novas) —
 *   `save` grava em Téléchargements/Biblos (Android 10+; antes, numa pasta
 *   da app) e guarda uma cópia na cache; `share` abre a folha de partilha do
 *   sistema com essa cópia (FileProvider). O tipo vem da extensão.
 * - Web: descarregar = transferência do browser; partilhar = Web Share com
 *   ficheiros, só onde o browser aceita esse tipo (senão não há botão).
 * Os ficheiros desta sessão ficam em memória por chave: « Partager »
 * reutiliza o ficheiro já gerado.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { useSyncExternalStore } from "react";

type MediaFilePlugin = {
  save(options: { name: string; data: string }): Promise<{ location?: string }>;
  share(options: { name: string; title: string }): Promise<void>;
};

const MediaFile = registerPlugin<MediaFilePlugin>("MediaFile");

export type SavedMedia = {
  name: string;
  blob: Blob;
  /** Onde ficou (texto para o leitor), se o sistema disser. */
  location?: string;
};

const saved = new Map<string, SavedMedia>();
const listeners = new Set<() => void>();

/** Ficheiro já gerado com esta chave (mesmo texto e voz). */
export function useSavedMedia(key: string): SavedMedia | null {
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

/** Transferência do browser (fallback quando não há partilha de ficheiros). */
export function downloadInBrowser(blob: Blob, name: string): void {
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

/**
 * Grava o ficheiro (APK: Téléchargements/Biblos; web: transferência, salvo
 * `download: false` — só fica em memória para partilhar).
 */
export async function saveMediaFile(
  key: string,
  blob: Blob,
  name: string,
  { download = true }: { download?: boolean } = {},
): Promise<SavedMedia> {
  let location: string | undefined;
  if (Capacitor.isNativePlatform()) {
    const result = await MediaFile.save({ name, data: await blobToBase64(blob) });
    location = result.location || undefined;
  } else if (download) {
    downloadInBrowser(blob, name);
  }
  const entry: SavedMedia = { name, blob, ...(location ? { location } : {}) };
  saved.set(key, entry);
  listeners.forEach((listener) => listener());
  return entry;
}

/** Tipo de um ficheiro pelo nome (.mp3 / .mp4 / .webm). */
export function mediaType(name: string): string {
  if (/\.mp4$/i.test(name)) return "video/mp4";
  if (/\.webm$/i.test(name)) return "video/webm";
  return "audio/mpeg";
}

/** Partilhar ficheiros deste tipo é possível aqui? (APK: sempre; web: Web Share.) */
export function canShareMedia(type = "audio/mpeg"): boolean {
  if (Capacitor.isNativePlatform()) return true;
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
  if (typeof navigator.canShare !== "function" || typeof File === "undefined") return false;
  const extension = type === "video/mp4" ? "mp4" : type === "video/webm" ? "webm" : "mp3";
  try {
    return navigator.canShare({
      files: [new File([new Uint8Array(1)], `biblos.${extension}`, { type })],
    });
  } catch {
    return false;
  }
}

/** « not-allowed »: o browser exige um toque recente (ficheiro pronto: tocar de novo). */
export type ShareMediaResult = "shared" | "cancelled" | "not-allowed" | "failed";

/** Partilha o ficheiro já gerado (folha do sistema). */
export async function shareMediaFile(file: SavedMedia, title: string): Promise<ShareMediaResult> {
  try {
    if (Capacitor.isNativePlatform()) {
      await MediaFile.share({ name: file.name, title });
      return "shared";
    }
    await navigator.share({
      title,
      files: [new File([file.blob], file.name, { type: mediaType(file.name) })],
    });
    return "shared";
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    const message = err instanceof Error ? err.message : String(err ?? "");
    if (name === "AbortError" || /cancel|dismiss|abort/i.test(message)) return "cancelled";
    if (name === "NotAllowedError") return "not-allowed";
    return "failed";
  }
}
