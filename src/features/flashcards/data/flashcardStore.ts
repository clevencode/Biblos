/**
 * 📁 src/features/flashcards/data/flashcardStore.ts  (cliente)
 *
 * Baralho do leitor: cartões de versículos com o estado da repetição
 * espaçada. Guardado no aparelho e sincronizado pelo `user-sync` (store
 * « flashcards »: uma entrada por cartão, última alteração ganha, remoções
 * incluídas). Sem textos bíblicos.
 */
import {
  persistLocalString,
  removePersistedString,
  STORAGE_PREF_KEYS,
} from "../../../services/storage/StorageAdapter";
import {
  flashcardId,
  normalizeVerses,
  type Flashcard,
  type SrsState,
  type VerseSelection,
} from "../domain/flashcard";
import { newSrs } from "../domain/scheduler";

const STORAGE_KEY = STORAGE_PREF_KEYS.flashcards;
const CARDS_EVENT = "biblos-flashcards";
/** Teto do baralho (documento sincronizado bem abaixo de 1 MiB). */
export const MAX_FLASHCARDS = 2000;

type Store = Record<string, Flashcard>;

const ISO = (value: unknown): value is string =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));

function isSrs(value: unknown): value is SrsState {
  const v = value as Partial<SrsState> | null;
  return Boolean(
    v &&
    ISO(v.due) &&
    [v.stability, v.difficulty, v.scheduled_days, v.reps, v.lapses, v.learning_steps].every(
      (n) => typeof n === "number" && Number.isFinite(n),
    ) &&
    [0, 1, 2, 3].includes(v.state as number),
  );
}

function isCard(id: string, value: unknown): value is Flashcard {
  const v = value as Partial<Flashcard> | null;
  return Boolean(
    v &&
    v.id === id &&
    typeof v.versionId === "string" &&
    typeof v.bookId === "string" &&
    typeof v.chapterId === "string" &&
    Array.isArray(v.verses) &&
    v.verses.length > 0 &&
    ISO(v.createdAt) &&
    ISO(v.updatedAt) &&
    isSrs(v.srs),
  );
}

function clean(raw: unknown): Store {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).filter(([id, value]) =>
      isCard(id, value),
    ),
  ) as Store;
}

/* Cache do parse: a lista é lida em cada render do leitor. */
let cache: { raw: string | null; store: Store } | null = null;

function readStore(): Store {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (cache && cache.raw === raw) return cache.store;
    const store = clean(raw ? JSON.parse(raw) : {});
    cache = { raw, store };
    return store;
  } catch {
    return {};
  }
}

function emit() {
  try {
    if (typeof window !== "undefined")
      window.dispatchEvent(new CustomEvent(CARDS_EVENT));
  } catch {
    /* ignore */
  }
}

function writeStore(store: Store) {
  const kept = Object.values(store)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_FLASHCARDS);
  if (kept.length) {
    persistLocalString(
      STORAGE_KEY,
      JSON.stringify(Object.fromEntries(kept.map((c) => [c.id, c]))),
    );
  } else {
    removePersistedString(STORAGE_KEY);
  }
  emit();
}

let listCache: { store: Store; list: Flashcard[] } | null = null;

/**
 * Cartões, mais recentes primeiro. Mesma referência enquanto o store não
 * muda (snapshot estável para `useSyncExternalStore`).
 */
export function listFlashcards(): Flashcard[] {
  const store = readStore();
  if (listCache?.store === store) return listCache.list;
  const list = Object.values(store).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  listCache = { store, list };
  return list;
}

export function getFlashcard(id: string): Flashcard | null {
  return readStore()[id] ?? null;
}

/** Cria o cartão da seleção (ou devolve o que já existe). */
export function createFlashcard(
  selection: VerseSelection,
  now = new Date(),
): Flashcard | null {
  const verses = normalizeVerses(selection.verses);
  if (!verses.length || !selection.bookId || !selection.chapterId) return null;
  const id = flashcardId({ ...selection, verses });
  const store = readStore();
  if (store[id]) return store[id];
  const at = now.toISOString();
  const card: Flashcard = {
    id,
    versionId: selection.versionId,
    bookId: selection.bookId.toUpperCase(),
    chapterId: selection.chapterId,
    verses,
    createdAt: at,
    updatedAt: at,
    srs: newSrs(now),
  };
  writeStore({ ...store, [id]: card });
  return card;
}

export function deleteFlashcard(id: string): void {
  const store = readStore();
  if (!(id in store)) return;
  const next = { ...store };
  delete next[id];
  writeStore(next);
}

/** Grava a revisão (novo estado FSRS). */
export function saveFlashcardReview(
  id: string,
  srs: SrsState,
  now = new Date(),
): void {
  const store = readStore();
  const card = store[id];
  if (!card) return;
  writeStore({ ...store, [id]: { ...card, srs, updatedAt: now.toISOString() } });
}

/** Recomeçar um cartão do zero (como novo). */
export function resetFlashcard(id: string, now = new Date()): void {
  const card = readStore()[id];
  if (card) saveFlashcardReview(id, newSrs(now), now);
}

/* ——— Sync entre aparelhos (motor em features/user-sync) ——— */

export function exportFlashcards(): Record<string, Flashcard> {
  return readStore();
}

export function replaceFlashcards(entries: Record<string, unknown>): void {
  writeStore(clean(entries));
}

/** Logout: limpa só este aparelho. */
export function clearFlashcardsLocal(): void {
  removePersistedString(STORAGE_KEY);
  emit();
}

export function subscribeFlashcards(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener(CARDS_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CARDS_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
