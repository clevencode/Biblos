/**
 * 📁 src/features/ai-study/data/aiMemory.ts  (cliente)
 *
 * O que a IA retém do leitor entre conversas: notas curtas que o próprio
 * modelo propõe no fim de uma resposta (`[[mémoire: …]]`), sobre hábitos,
 * objetivos e preferências de estudo. O leitor vê-as e apaga-as na gaveta
 * da IA; só são lidas e gravadas com a personalização ligada. Guardadas no
 * aparelho e sincronizadas pelo `user-sync` (store « aiMemory »: uma entrada
 * por nota, última alteração ganha, remoções incluídas).
 */
import {
  persistLocalString,
  removePersistedString,
  STORAGE_PREF_KEYS,
} from "../../../services/storage/StorageAdapter";
import { MEMORY_NOTE_MAX, type MemoryTags } from "../domain/memoryTags";

const STORAGE_KEY = STORAGE_PREF_KEYS.aiMemory;
const MEMORY_EVENT = "biblos-ai-memory";
/** Teto de notas: as mais recentes ficam. */
export const MAX_MEMORY_NOTES = 40;

export type MemoryNote = {
  id: string;
  text: string;
  /** Criação ou última reafirmação (ISO). */
  at: string;
};

type Store = Record<string, MemoryNote>;

const ID_RE = /^m[a-z0-9]{2,16}$/;

function isNote(id: string, value: unknown): value is MemoryNote {
  const v = value as Partial<MemoryNote> | null;
  return Boolean(
    ID_RE.test(id) &&
    v &&
    v.id === id &&
    typeof v.text === "string" &&
    v.text.trim() &&
    typeof v.at === "string",
  );
}

function clean(raw: unknown): Store {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).filter(([id, value]) =>
      isNote(id, value),
    ),
  ) as Store;
}

function readStore(): Store {
  try {
    if (typeof localStorage === "undefined") return {};
    return clean(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}"));
  } catch {
    return {};
  }
}

function emit() {
  try {
    if (typeof window !== "undefined")
      window.dispatchEvent(new CustomEvent(MEMORY_EVENT));
  } catch {
    /* ignore */
  }
}

function writeStore(store: Store) {
  const kept = Object.values(store)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, MAX_MEMORY_NOTES);
  if (kept.length) {
    persistLocalString(
      STORAGE_KEY,
      JSON.stringify(Object.fromEntries(kept.map((n) => [n.id, n]))),
    );
  } else {
    removePersistedString(STORAGE_KEY);
  }
  emit();
}

/** Comparação tolerante: maiúsculas, acentos e pontuação não contam. */
function key(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Quase iguais (a IA reformulou a mesma ideia): palavras significativas em
 * comum ≥ SIMILAR (Jaccard). A nota nova substitui a antiga (mesmo id) —
 * uma nota por facto, a memória não cresce com repetições.
 */
export const SIMILAR = 0.6;
function similar(a: string, b: string): boolean {
  const words = (k: string) => new Set(k.split(" ").filter((w) => w.length >= 3));
  const wa = words(a);
  const wb = words(b);
  if (!wa.size || !wb.size) return false;
  let common = 0;
  for (const w of wa) if (wb.has(w)) common += 1;
  return common / (wa.size + wb.size - common) >= SIMILAR;
}

function newId(now: number, i: number): string {
  return `m${now.toString(36)}${i.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

/** Notas, mais recentes primeiro. */
export function listMemoryNotes(): MemoryNote[] {
  return Object.values(readStore()).sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * Aplica as marcas de uma resposta: esquece os ids pedidos e junta as notas
 * novas (repetida ou quase igual → atualiza a existente, sem duplicar).
 * @returns true se a memória mudou.
 */
export function applyMemoryTags(tags: MemoryTags, now = Date.now()): boolean {
  if (!tags.remember.length && !tags.forget.length) return false;
  const store = readStore();
  let changed = false;
  for (const id of tags.forget) {
    if (id in store) {
      delete store[id];
      changed = true;
    }
  }
  const at = new Date(now).toISOString();
  const byKey = new Map(Object.values(store).map((n) => [key(n.text), n]));
  tags.remember.forEach((raw, i) => {
    const text = raw.replace(/\s+/g, " ").trim().slice(0, MEMORY_NOTE_MAX);
    const k = key(text);
    if (!k) return;
    const existing =
      byKey.get(k) ?? [...byKey.values()].find((n) => similar(key(n.text), k));
    const note = existing ? { ...existing, text, at } : { id: newId(now, i), text, at };
    if (existing) byKey.delete(key(existing.text));
    store[note.id] = note;
    byKey.set(k, note);
    changed = true;
  });
  if (changed) writeStore(store);
  return changed;
}

export function deleteMemoryNote(id: string): void {
  const store = readStore();
  if (!(id in store)) return;
  delete store[id];
  writeStore(store);
}

/** Esquecer tudo (também nos outros aparelhos, pela sync). */
export function clearAiMemory(): void {
  writeStore({});
}

/* ——— Sync entre aparelhos (motor em features/user-sync) ——— */

export function exportAiMemory(): Record<string, MemoryNote> {
  return readStore();
}

export function replaceAiMemory(entries: Record<string, unknown>): void {
  writeStore(clean(entries));
}

/** Logout: limpa só este aparelho. */
export function clearAiMemoryLocal(): void {
  removePersistedString(STORAGE_KEY);
  emit();
}

export function subscribeAiMemory(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener(MEMORY_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(MEMORY_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
