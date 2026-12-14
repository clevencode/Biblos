/**
 * 📁 src/features/ai-study/data/studyCache.ts  (cliente)
 *
 * Desempenho do estudo com IA:
 * - deduplicação: o mesmo estudo em curso é partilhado (StrictMode, remontar
 *   o painel, voltar à aba) — uma só chamada paga à xAI;
 * - cache persistente (localStorage, 7 dias, 40 entradas): reabrir um
 *   versículo já estudado é instantâneo e não gasta tokens.
 * A demonstração (mock) só deduplica: não ocupa espaço no disco.
 */
import type { VerseStudyInsight, VerseStudyRequest, VerseStudyService } from "../domain/types";

const STORAGE_KEY = "biblos-ai-study-cache-v1";
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 40;

type Entry = { at: number; insight: VerseStudyInsight };
type Store = Record<string, Entry>;

const inflight = new Map<string, Promise<VerseStudyInsight>>();

/** Chave = fonte + versão + seleção ordenada (o texto deriva destes). */
export function studyCacheKey(service: VerseStudyService, request: VerseStudyRequest): string {
  const verses = [...request.verses].sort((a, b) => a - b).join(",");
  return `${service.demo ? "demo" : "cloud"}:${request.versionId}:${request.bookId.toUpperCase()}.${request.chapterId}.${verses}`;
}

function readStore(): Store {
  try {
    if (typeof localStorage === "undefined") return {};
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Store) : {};
  } catch {
    return {};
  }
}

function writeStore(store: Store, now: number) {
  try {
    if (typeof localStorage === "undefined") return;
    const fresh = Object.entries(store)
      .filter(([, entry]) => now - entry.at < TTL_MS)
      .sort(([, a], [, b]) => b.at - a.at)
      .slice(0, MAX_ENTRIES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(fresh)));
  } catch {
    /* quota / modo privado: a cache é só uma otimização */
  }
}

/** Estudo guardado e ainda válido (leitura síncrona → painel sem « loading »). */
export function readCachedStudy(key: string, now = Date.now()): VerseStudyInsight | null {
  if (key.startsWith("demo:")) return null;
  const entry = readStore()[key];
  return entry && now - entry.at < TTL_MS ? entry.insight : null;
}

/**
 * Estudo com cache + deduplicação. `force` (Réessayer) ignora a cache, mas
 * continua a partilhar um pedido já em curso.
 */
export function cachedStudy(
  service: VerseStudyService,
  request: VerseStudyRequest,
  { force = false }: { force?: boolean } = {},
): Promise<VerseStudyInsight> {
  const key = studyCacheKey(service, request);
  if (!force) {
    const cached = readCachedStudy(key);
    if (cached) return Promise.resolve(cached);
  }
  const running = inflight.get(key);
  if (running) return running;
  const promise = service
    .study(request)
    .then((insight) => {
      if (!service.demo) {
        const now = Date.now();
        writeStore({ ...readStore(), [key]: { at: now, insight } }, now);
      }
      return insight;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}
