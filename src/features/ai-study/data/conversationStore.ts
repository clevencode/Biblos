/**
 * 📁 src/features/ai-study/data/conversationStore.ts  (cliente)
 *
 * Histórico das conversas com a IA — controlo de dados do leitor (secção IA):
 * listar, pesquisar, arquivar, apagar. Dois tipos: conversa de passagem (aba
 * « Étude »; `id` = livro.capítulo.versículos, o `scope` do painel) e conversa
 * geral sobre a Bíblia (secção IA; `id` = `chat-…`, sem passagem).
 * Fica SÓ neste aparelho (localStorage); nada disto é sincronizado.
 * Também guarda a preferência « personalizar com a minha atividade ».
 */
import type { VerseStudyAnswer } from "../domain/types";

const STORAGE_KEY = "biblos-ai-conversations-v1";
const PERSONALIZE_KEY = "biblos-ai-personalize-v1";
/** Tetos: o histórico não cresce sem limite no localStorage. */
export const MAX_CONVERSATIONS = 100;
export const MAX_EXCHANGES = 40;

export type StudyExchangeRecord = {
  question: string;
  answer: VerseStudyAnswer;
  at: number;
};

export type StudyConversation = {
  id: string;
  /** Passagem (só nas conversas da aba « Étude »). */
  bookId?: string;
  chapterId?: string;
  verses?: number[];
  versionId: string;
  /** Título: « Genèse 30.4 » ou o início da 1.ª pergunta (conversa geral). */
  reference: string;
  createdAt: number;
  updatedAt: number;
  archived: boolean;
  exchanges: StudyExchangeRecord[];
};

export type ConversationMeta = Pick<
  StudyConversation,
  "id" | "bookId" | "chapterId" | "verses" | "versionId" | "reference"
>;

type Store = Record<string, StudyConversation>;

/** Conversa da aba « Étude » (tem versículos para reabrir no leitor). */
export function isPassageConversation(
  conversation: Pick<StudyConversation, "bookId" | "chapterId" | "verses">,
): conversation is StudyConversation & {
  bookId: string;
  chapterId: string;
  verses: number[];
} {
  return Boolean(
    conversation.bookId && conversation.chapterId && conversation.verses?.length,
  );
}

/** Id de uma conversa geral nova (único neste aparelho). */
export function newChatId(now = Date.now()): string {
  return `chat-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const TITLE_MAX = 60;

/** Título da conversa geral: início da 1.ª pergunta, numa linha. */
export function chatTitle(question: string): string {
  const line = question.replace(/\s+/g, " ").trim();
  return line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX - 1).trimEnd()}…` : line;
}

const listeners = new Set<() => void>();

function isConversation(value: unknown): value is StudyConversation {
  const v = value as Partial<StudyConversation> | null;
  return Boolean(
    v &&
      typeof v.id === "string" &&
      typeof v.reference === "string" &&
      typeof v.updatedAt === "number" &&
      (v.verses === undefined || Array.isArray(v.verses)) &&
      Array.isArray(v.exchanges),
  );
}

function readStore(): Store {
  try {
    if (typeof localStorage === "undefined") return {};
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(([, v]) =>
        isConversation(v),
      ),
    ) as Store;
  } catch {
    return {};
  }
}

function writeStore(store: Store) {
  try {
    if (typeof localStorage === "undefined") return;
    /* Teto: ficam as mais recentes. */
    const kept = Object.values(store)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CONVERSATIONS);
    if (kept.length) {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(Object.fromEntries(kept.map((c) => [c.id, c]))),
      );
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    /* quota / modo privado: o histórico é só conveniência */
  }
  listeners.forEach((fn) => fn());
}

/** Conversas, mais recentes primeiro. */
export function listConversations(): StudyConversation[] {
  return Object.values(readStore()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getConversation(id: string): StudyConversation | null {
  return readStore()[id] ?? null;
}

/** Guarda uma troca respondida; perguntar de novo desarquiva a conversa. */
export function recordExchange(
  meta: ConversationMeta,
  exchange: StudyExchangeRecord,
): void {
  const store = readStore();
  const prev = store[meta.id];
  store[meta.id] = {
    ...meta,
    ...(meta.verses ? { verses: [...meta.verses] } : {}),
    createdAt: prev?.createdAt ?? exchange.at,
    updatedAt: exchange.at,
    archived: false,
    exchanges: [...(prev?.exchanges ?? []), exchange].slice(-MAX_EXCHANGES),
  };
  writeStore(store);
}

export function setConversationArchived(id: string, archived: boolean): void {
  const store = readStore();
  const conversation = store[id];
  if (!conversation || conversation.archived === archived) return;
  store[id] = { ...conversation, archived };
  writeStore(store);
}

export function archiveAllConversations(): void {
  const store = readStore();
  for (const id of Object.keys(store)) store[id] = { ...store[id]!, archived: true };
  writeStore(store);
}

export function deleteConversation(id: string): void {
  const store = readStore();
  if (!(id in store)) return;
  delete store[id];
  writeStore(store);
}

/** `scope`: "active" (não arquivadas), "archived" ou "all". */
export function deleteConversations(scope: "active" | "archived" | "all"): void {
  const store = readStore();
  for (const [id, conversation] of Object.entries(store)) {
    if (scope === "all" || (scope === "archived") === conversation.archived) {
      delete store[id];
    }
  }
  writeStore(store);
}

/** Mudanças nesta aba e noutras (evento `storage`). */
export function subscribeConversations(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === PERSONALIZE_KEY) onChange();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/* ——— Pesquisa e agrupamento (puros, testáveis) ——— */

function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

/** Procura no título, nas perguntas e nas respostas (sem acentos/maiúsculas). */
export function searchConversations(
  list: readonly StudyConversation[],
  query: string,
): StudyConversation[] {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [...list];
  return list.filter((conversation) => {
    const haystack = fold(
      [
        conversation.reference,
        ...conversation.exchanges.flatMap((e) => [e.question, e.answer.text]),
      ].join(" "),
    );
    return terms.every((term) => haystack.includes(term));
  });
}

export type RecencyGroup = "today" | "week" | "month" | "older";

/** Grupo por data da última atividade (padrão das apps de IA). */
export function recencyGroup(updatedAt: number, now = Date.now()): RecencyGroup {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const day = 24 * 60 * 60 * 1000;
  if (updatedAt >= startOfToday.getTime()) return "today";
  if (updatedAt >= startOfToday.getTime() - 6 * day) return "week";
  if (updatedAt >= startOfToday.getTime() - 29 * day) return "month";
  return "older";
}

/* ——— Preferência: personalizar com a atividade do leitor ——— */

/** true por defeito; desligada, o perfil de leitura não é enviado à IA. */
export function readAiPersonalization(): boolean {
  try {
    return localStorage.getItem(PERSONALIZE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setAiPersonalization(enabled: boolean): void {
  try {
    if (enabled) localStorage.removeItem(PERSONALIZE_KEY);
    else localStorage.setItem(PERSONALIZE_KEY, "off");
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn());
}
