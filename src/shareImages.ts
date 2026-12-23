/**
 * Partilha de várias imagens de uma vez (telas do texto em estatuto).
 * - APK: o WebView não tem Web Share; o plugin do projeto `ShareImages`
 *   guarda-as na cache e abre a folha do sistema (1 imagem: igual).
 * - Web: Web Share com todos os ficheiros; onde não existe, transferência.
 *   Com 1 imagem: Web Share, senão copia.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { canShareData, downloadBlob, shareVersePayload, type ShareVerseResult } from "./shareVerse";

type ShareImagesPlugin = {
  /** Uma de cada vez: a ponte não leva todas as imagens numa só mensagem. */
  put(options: { index: number; data: string }): Promise<void>;
  share(options: { count: number; title: string }): Promise<void>;
};

const NativeShare = registerPlugin<ShareImagesPlugin>("ShareImages");

function toBase64(blob: Blob): Promise<string> {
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

export async function shareImages(title: string, images: readonly Blob[]): Promise<ShareVerseResult> {
  const files = images.map((blob, i) => {
    const suffix = images.length > 1 ? `-${i + 1}` : "";
    return new File([blob], `biblos-statut${suffix}.png`, { type: "image/png" });
  });

  if (Capacitor.isNativePlatform()) {
    try {
      for (const [index, file] of files.entries()) await NativeShare.put({ index, data: await toBase64(file) });
      await NativeShare.share({ count: files.length, title });
      return { ok: true, method: "share" };
    } catch (error) {
      console.warn("[partage] images", error);
      if (files.length > 1) return { ok: false, error: "Impossible de partager les images" };
      /* 1 imagem: segue o caminho comum (copia). */
    }
  }
  if (files.length === 1) return shareVersePayload({ title, file: files[0]! });

  if (canShareData({ files })) {
    try {
      await navigator.share({ files });
      return { ok: true, method: "share" };
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return { ok: false, cancelled: true, error: "Partage annulé" };
      }
      /* Recusada (ex. toque já antigo): transferência. */
    }
  }
  const saved = files.map((file) => downloadBlob(file, file.name)).every(Boolean);
  return saved ? { ok: true, method: "download" } : { ok: false, error: "Impossible de partager les images" };
}
