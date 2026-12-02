import { apiUrl, readApiJson } from "../apiBase";

export type BibleAudioEpisode = {
  usfm: string;
  title: string;
  audioUrl: string;
  duration: string | null;
  guid: string | null;
};

export type BibleAudioCatalog = {
  ok: boolean;
  error?: string;
  source?: string;
  podcast?: string;
  scope?: string;
  books?: Record<string, BibleAudioEpisode>;
  count?: number;
};

const AUDIO_POS_KEY = "biblos-bible-audio-pos";
/** Último catálogo bom: o play funciona mesmo com a API lenta ou em baixo. */
const AUDIO_CATALOG_KEY = "biblos-bible-audio-catalog";
const CATALOG_TIMEOUT_MS = 12_000;

function hasEpisodes(catalog: BibleAudioCatalog | null | undefined): boolean {
  return Boolean(catalog?.ok && catalog.books && Object.keys(catalog.books).length);
}

export function loadCachedAudioCatalog(): BibleAudioCatalog | null {
  try {
    const raw = localStorage.getItem(AUDIO_CATALOG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BibleAudioCatalog;
    return hasEpisodes(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function saveCachedAudioCatalog(catalog: BibleAudioCatalog) {
  try {
    localStorage.setItem(AUDIO_CATALOG_KEY, JSON.stringify(catalog));
  } catch {
    /* private mode / quota */
  }
}

export async function fetchBibleAudioCatalog(): Promise<BibleAudioCatalog> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), CATALOG_TIMEOUT_MS);
  try {
    const res = await fetch(apiUrl("/api/bible-audio"), { signal: controller.signal });
    const parsed = await readApiJson<BibleAudioCatalog>(res);
    if (!parsed.ok || !hasEpisodes(parsed.data)) {
      return {
        ok: false,
        error: parsed.data?.error || "Catalogue audio invalide",
        books: {},
        count: 0,
      };
    }
    const catalog = parsed.data as BibleAudioCatalog;
    saveCachedAudioCatalog(catalog);
    return catalog;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      books: {},
      count: 0,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export function loadAudioPositions(): Record<string, number> {
  try {
    const raw = localStorage.getItem(AUDIO_POS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAudioPosition(usfm: string, seconds: number) {
  try {
    const all = loadAudioPositions();
    if (!Number.isFinite(seconds) || seconds < 2) {
      delete all[usfm];
    } else {
      all[usfm] = Math.floor(seconds);
    }
    localStorage.setItem(AUDIO_POS_KEY, JSON.stringify(all));
  } catch {
    /* private mode */
  }
}
