/**
 * Bible HAT98 hors ligne — assets `/bibles/ht1998.json` (sem seed IndexedDB).
 */

import { Capacitor } from "@capacitor/core";
import { requestPersistentStorage } from "../offlineStorageGuard";
import { HT1998_JSON_URL, loadHt1998Root, type Ht1998Root } from "./ht1998";
import { OFFLINE_BOOK_TOTAL } from "../bibleOffline";

const META_KEY = "ht1998";

export type Ht1998OfflineMeta = {
  key: typeof META_KEY;
  complete: boolean;
  at: number;
  bytes?: number;
};

export type Ht1998OfflineProgress = {
  done: number;
  total: number;
  phase: "fetch" | "store";
};

/** Cache do service worker onde fica o JSON (vite.config.ts → runtimeCaching). */
const HT98_CACHE_NAME = "biblos-ht98-json";

/** O JSON já está na cache do aparelho (sem o descarregar nem o ler). */
async function isHt1998Cached(): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  try {
    if (!(await caches.has(HT98_CACHE_NAME))) return false;
    const cache = await caches.open(HT98_CACHE_NAME);
    return Boolean(await cache.match(HT1998_JSON_URL, { ignoreSearch: true }));
  } catch {
    return false;
  }
}

/**
 * Pronta para ler sem rede? APK: sempre (asset no pacote). Web: o JSON está
 * na cache. Antes descarregava e lia os 8 MB em cada arranque só para isto.
 */
export async function isHt1998OfflineReady(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) return true;
  return isHt1998Cached();
}

let warming: Promise<boolean> | null = null;
/** « Vider le cache » nesta sessão: não voltar a guardar até ao próximo arranque. */
let warmSuppressed = false;

/**
 * Guarda a HT98 no aparelho em segundo plano (para trocar de versão offline),
 * sem a ler: o service worker põe a resposta na cache. Só com rede e sem
 * poupança de dados / 2G. Devolve se ficou pronta.
 */
export function warmHt1998Offline(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) return Promise.resolve(true);
  if (warming) return warming;
  if (warmSuppressed) return Promise.resolve(false);
  warming = (async () => {
    if (await isHt1998Cached()) return true;
    const conn = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (navigator.onLine === false || conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? "")) {
      return false;
    }
    try {
      const res = await fetch(HT1998_JSON_URL);
      if (!res.ok) return false;
      /*
       * Grava na mesma cache que o service worker usa (CacheFirst): funciona
       * também na 1.ª visita, quando a página ainda não é controlada por ele.
       * `put` consome o corpo sem JSON.parse (8 MB).
       */
      const cache = await caches.open(HT98_CACHE_NAME);
      await cache.put(HT1998_JSON_URL, res);
      /* A cache foi limpa entretanto: respeitar a limpeza. */
      if (warmSuppressed) {
        await caches.delete(HT98_CACHE_NAME).catch(() => false);
        return false;
      }
      return isHt1998Cached();
    } catch {
      return false;
    }
  })().finally(() => {
    warming = null;
  });
  return warming;
}

export async function readHt1998OfflineRoot(): Promise<Ht1998Root | null> {
  try {
    return await loadHt1998Root();
  } catch {
    return null;
  }
}

export async function getHt1998OfflineMeta(): Promise<Ht1998OfflineMeta | null> {
  if (!(await isHt1998OfflineReady())) return null;
  return {
    key: META_KEY,
    complete: true,
    at: Date.now(),
  };
}

export function validateHt1998Root(root: Ht1998Root | null | undefined): Ht1998Root {
  if (!root?.books?.length) {
    throw new Error("Catalogue haïtien vide");
  }
  if (root.books.length < OFFLINE_BOOK_TOTAL) {
    throw new Error("Catalogue haïtien incomplet");
  }
  for (const book of root.books) {
    const usfm = String(book?.usfm || "").trim();
    if (!usfm) throw new Error("Catalogue haïtien invalide");
    const chapters = book.chapters;
    if (!Array.isArray(chapters) || chapters.length === 0) {
      throw new Error(`Données invalides: ${usfm}`);
    }
    const hasVerse = chapters.some(
      (ch) =>
        Array.isArray(ch.verses) &&
        ch.verses.some((v) => String(v?.text || "").trim()),
    );
    if (!hasVerse) throw new Error(`Données invalides: ${usfm}`);
  }
  return root;
}

/** Assets-first: aquece fetch + RAM; sem gravar IndexedDB. */
export async function downloadHt1998Offline(
  onProgress?: (p: Ht1998OfflineProgress) => void,
  signal?: AbortSignal,
): Promise<Ht1998OfflineMeta> {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  void requestPersistentStorage();
  onProgress?.({ done: 0, total: 2, phase: "fetch" });
  const root = await loadHt1998Root();
  validateHt1998Root(root);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  onProgress?.({ done: 2, total: 2, phase: "store" });
  return {
    key: META_KEY,
    complete: true,
    at: Date.now(),
  };
}

export async function clearHt1998Offline(): Promise<void> {
  warmSuppressed = true;
  const { invalidateHt1998CatalogCache } = await import("./ht1998");
  invalidateHt1998CatalogCache();
  const { invalidateSearchIndexInWorker } = await import("./verseSearchClient");
  invalidateSearchIndexInWorker("ht98");
}
