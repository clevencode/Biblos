/**
 * 📁 src/features/ai-study/data/conversationStore.ts  (cliente)
 *
 * Histórico das conversas com a IA — controlo de dados do leitor (secção IA):
 * listar, arquivar, apagar. Dois tipos: conversa de passagem (aba
 * « Étude »; `id` = livro.capítulo.versículos, o `scope` do painel) e conversa
 * geral sobre a Bíblia (secção IA; `id` = `chat-…`, sem passagem).
 * Guardado no aparelho (localStorage) e sincronizado entre aparelhos pelo
 * `user-sync` (store « aiConversations »: uma entrada por conversa, última
 * alteração ganha, remoções incluídas). A preferência « personalizar com a
 * minha atividade » fica só neste aparelho.
 *
 * Modelo (nós de contexto, `domain/contextNodes`): Estudo = conversa;
 * No_Contexto = `nodes` (≤ 10 mensagens cada, resumo do anterior, referência
 * bíblica); Mensagem = `exchanges` (cada uma com o `node` a que pertence).
 * Os nós viajam com a conversa na sincronização.
 */
import type { StudyErrorCode, VerseStudyAnswer } from "../domain/types";
import { isStudyIntent, type StudyIntent } from "../domain/studyIntent";
import {
  addMessage,
  applySummary,
  recount,
  splitTopic,
  type NoContexto,
} from "../domain/contextNodes";

const STORAGE_KEY = "biblos-ai-conversations-v1";
const PERSONALIZE_KEY = "biblos-ai-personalize-v1";
/** Id deste aparelho (só local, nunca sincronizado): quem está a gerar. */
const DEVICE_KEY = "biblos-ai-device-v1";
/** Tetos: o histórico não cresce sem limite no localStorage. */
export const MAX_CONVERSATIONS = 100;
export const MAX_EXCHANGES = 40;
/** Chaves de trocas retiradas guardadas (a fusão não as ressuscita). */
export const MAX_DROPPED = 80;
/**
 * Pedido em curso noutro aparelho: sinal de vida (`beat`) a cada
 * HEARTBEAT_MS; sem sinal durante REMOTE_STALE_MS, deixa de estar « em
 * curso » (a app fechou lá) e passa a « interrompue » com « Réessayer ».
 */
export const HEARTBEAT_MS = 5_000;
export const REMOTE_STALE_MS = 45_000;
/**
 * Orçamento em bytes (UTF-8) do histórico: o documento sincronizado (limite
 * do Firestore: 1 MiB, com a meta) e o aparelho guardam o mesmo conjunto —
 * as conversas mais recentes que cabem.
 */
export const MAX_STORE_BYTES = 750_000;

/**
 * Uma troca guardada. Gravada no momento do pedido (padrão das apps de chat:
 * a pergunta nunca se perde) e completada depois:
 * - `status: "pending"` — pedido feito, sem resposta ainda (ou a app fechou
 *   a meio: mostra-se « interrompue » com « Réessayer »);
 * - `status: "error"` + `code` — o pedido falhou (com `answer`: o texto já
 *   escrito antes da falha, incompleto — nunca se apaga);
 * - `status: "stopped"` — parada antes de qualquer texto;
 * - `status: "pending"` + `answer` — nova tentativa em curso; `answer` é a
 *   parcial anterior (se a app fechar, fica essa parcial);
 * - `answer` sem `status` — respondida (parada a meio: `answer.stopped`,
 *   marcada como interrompida, nunca como completa).
 */
export type StudyExchangeRecord = {
  /** Id estável da troca (atualizar / retirar); ausente nas antigas. */
  key?: string;
  question: string;
  answer?: VerseStudyAnswer;
  status?: "pending" | "error" | "stopped";
  code?: StudyErrorCode;
  /** Erro com `Retry-After`: a partir de quando se pode voltar a tentar (ms). */
  retryAt?: number;
  /** Pedido guiado (chips « Expliquer » / « Paraphraser »). */
  intent?: StudyIntent;
  at: number;
  /** Nó de contexto a que pertence (ausente nas antigas: nó implícito). */
  node?: string;
  /** Última alteração (ms): na fusão entre aparelhos, a troca mais recente ganha. */
  rev?: number;
  /** « pending »: aparelho que está a gerar (`deviceId`). */
  by?: string;
  /** « pending »: último sinal de vida da geração (ms). */
  beat?: number;
};

/** Sem localStorage (modo privado): um id por arranque. */
let fallbackDevice: string | null = null;

const makeDeviceId = () =>
  `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Id estável deste aparelho (localStorage, nunca sincronizado). */
export function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = makeDeviceId();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    fallbackDevice ??= makeDeviceId();
    return fallbackDevice;
  }
}

/**
 * Troca « pending » a gerar noutro aparelho e ainda viva (sinal recente).
 * Neste aparelho, « pending » sem geração viva = a app fechou a meio.
 */
export function isRemotePending(
  record: StudyExchangeRecord,
  now = Date.now(),
): boolean {
  return (
    record.status === "pending" &&
    typeof record.by === "string" &&
    record.by !== deviceId() &&
    now - (record.beat ?? record.at) < REMOTE_STALE_MS
  );
}

/** Id de uma troca nova (único neste aparelho). */
export function newExchangeKey(now = Date.now()): string {
  return `x${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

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
  /** Nós de contexto, por ordem (ausente nas antigas: um nó implícito). */
  nodes?: NoContexto[];
  /** Chaves de trocas retiradas (editar / Réessayer): não voltam na fusão. */
  dropped?: string[];
};

/** Junta chaves retiradas (ordenadas, as MAX_DROPPED mais recentes). */
export function addDropped(
  current: readonly string[] | undefined,
  keys: readonly (string | undefined)[],
): string[] | undefined {
  const all = new Set([...(current ?? []), ...keys.filter((k): k is string => Boolean(k))]);
  if (!all.size) return undefined;
  return [...all].sort().slice(-MAX_DROPPED);
}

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
    conversation.bookId &&
    conversation.chapterId &&
    conversation.verses?.length,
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
  return line.length > TITLE_MAX
    ? `${line.slice(0, TITLE_MAX - 1).trimEnd()}…`
    : line;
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
    const parsed = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "{}",
    ) as unknown;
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

const utf8 = new TextEncoder();

/** Tetos: as mais recentes, até MAX_CONVERSATIONS e MAX_STORE_BYTES. */
function keepNewest(store: Store): StudyConversation[] {
  const kept: StudyConversation[] = [];
  let bytes = 0;
  for (const conversation of Object.values(store).sort(
    (a, b) => b.updatedAt - a.updatedAt,
  )) {
    if (kept.length >= MAX_CONVERSATIONS) break;
    bytes += utf8.encode(JSON.stringify(conversation)).length;
    if (bytes > MAX_STORE_BYTES) break;
    kept.push(conversation);
  }
  return kept;
}

function writeStore(store: Store) {
  try {
    if (typeof localStorage === "undefined") return;
    const kept = keepNewest(store);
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
  watchRemotePending();
}

let staleTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Pedido em curso noutro aparelho deixa de dar sinal: avisa os ouvintes no
 * momento em que passa a « interrompue » (o ecrã não fica preso em « en
 * cours » sem nada mudar no histórico).
 */
function watchRemotePending(now = Date.now()) {
  if (staleTimer) clearTimeout(staleTimer);
  staleTimer = null;
  if (!listeners.size) return;
  let next = Infinity;
  for (const conversation of Object.values(readStore())) {
    for (const record of conversation.exchanges) {
      if (isRemotePending(record, now))
        next = Math.min(next, (record.beat ?? record.at) + REMOTE_STALE_MS);
    }
  }
  if (next === Infinity) return;
  staleTimer = setTimeout(
    () => {
      listeners.forEach((fn) => fn());
      watchRemotePending();
    },
    Math.max(0, next - now) + 50,
  );
}

/** Conversas, mais recentes primeiro. */
export function listConversations(): StudyConversation[] {
  return Object.values(readStore()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getConversation(id: string): StudyConversation | null {
  return readStore()[id] ?? null;
}

/**
 * Acrescenta uma troca (no pedido: `status: "pending"`); perguntar de novo
 * desarquiva a conversa e põe-na no topo do histórico.
 */
export function recordExchange(
  meta: ConversationMeta,
  exchange: StudyExchangeRecord,
): void {
  const store = readStore();
  const prev = store[meta.id];
  exchange = {
    ...exchange,
    rev: exchange.at,
    ...(exchange.status === "pending"
      ? { by: deviceId(), beat: exchange.at }
      : {}),
  };
  /* No nó atual; nó cheio (10) → abre o seguinte com o resumo (local até
     chegar o do Grok — `applyNodeSummary`). */
  const placed = addMessage(
    { exchanges: prev?.exchanges ?? [], nodes: prev?.nodes },
    exchange,
    isPassageConversation(meta) ? { referencia: meta.reference } : {},
  ).estudo;
  const kept = recount({
    exchanges: placed.exchanges.slice(-MAX_EXCHANGES),
    nodes: placed.nodes,
  });
  store[meta.id] = {
    ...meta,
    ...(meta.verses ? { verses: [...meta.verses] } : {}),
    createdAt: prev?.createdAt ?? exchange.at,
    updatedAt: exchange.at,
    archived: false,
    exchanges: kept.exchanges,
    ...(kept.nodes ? { nodes: kept.nodes } : {}),
    ...(prev?.dropped ? { dropped: prev.dropped } : {}),
  };
  writeStore(store);
}

/**
 * A IA marcou a troca `key` como assunto novo (`[[sujet: …]]`): ela abre um
 * nó limpo — as perguntas seguintes já não levam o assunto anterior.
 */
export function applyTopicShift(id: string, key: string, titulo: string): void {
  const store = readStore();
  const conversation = store[id];
  if (!conversation) return;
  const next = splitTopic(conversation, key, titulo);
  if (next === conversation) return;
  store[id] = { ...conversation, exchanges: next.exchanges, nodes: next.nodes };
  writeStore(store);
}

/** Resumo do nó `fromNodeId` (Grok, em 2.º plano) → contexto do nó seguinte. */
export function applyNodeSummary(
  id: string,
  fromNodeId: string,
  summary: string,
): void {
  const store = readStore();
  const conversation = store[id];
  if (!conversation || !summary.trim()) return;
  const next = applySummary(conversation, fromNodeId, summary);
  if (next === conversation) return;
  store[id] = { ...conversation, nodes: next.nodes };
  writeStore(store);
}

/**
 * Completa a troca `key` (resposta, erro ou paragem). Conversa ou troca que
 * já não existem (apagada, editada): nada — a resposta não as recria.
 */
export function updateExchange(
  id: string,
  key: string,
  patch: Pick<StudyExchangeRecord, "answer" | "status" | "code" | "retryAt">,
): boolean {
  const store = readStore();
  const conversation = store[id];
  const index = conversation?.exchanges.findIndex((e) => e.key === key) ?? -1;
  if (!conversation || index < 0) return false;
  const prev = conversation.exchanges[index]!;
  const now = Date.now();
  const next: StudyExchangeRecord = {
    key,
    question: prev.question,
    at: prev.at,
    rev: Math.max(now, (prev.rev ?? prev.at) + 1),
    ...(prev.node ? { node: prev.node } : {}),
    ...(isStudyIntent(prev.intent) ? { intent: prev.intent } : {}),
  };
  if (patch.answer) next.answer = patch.answer;
  if (patch.status) next.status = patch.status;
  /* Em curso: este aparelho gera (os outros mostram « en cours »). */
  if (patch.status === "pending") {
    next.by = deviceId();
    next.beat = now;
  }
  if (patch.status === "error" && patch.code) next.code = patch.code;
  if (patch.status === "error" && patch.retryAt) next.retryAt = patch.retryAt;
  const exchanges = [...conversation.exchanges];
  exchanges[index] = next;
  store[id] = { ...conversation, updatedAt: now, exchanges };
  writeStore(store);
  return true;
}

/**
 * Sinal de vida da geração deste aparelho (a cada HEARTBEAT_MS): os outros
 * aparelhos veem-na « en cours » com o texto já escrito (`partial`, marcado
 * `stopped` — se a app fechar, fica como resposta interrompida). Troca que
 * já não está em curso aqui: nada.
 */
export function heartbeatExchange(
  id: string,
  key: string,
  partial?: VerseStudyAnswer,
): void {
  const store = readStore();
  const conversation = store[id];
  const index = conversation?.exchanges.findIndex((e) => e.key === key) ?? -1;
  if (!conversation || index < 0) return;
  const prev = conversation.exchanges[index]!;
  if (prev.status !== "pending" || prev.by !== deviceId()) return;
  const now = Date.now();
  const exchanges = [...conversation.exchanges];
  exchanges[index] = {
    ...prev,
    rev: Math.max(now, (prev.rev ?? prev.at) + 1),
    beat: now,
    ...(partial?.text ? { answer: { ...partial, stopped: true } } : {}),
  };
  store[id] = { ...conversation, exchanges };
  writeStore(store);
}

/** Retira a troca `key` (perguntar outra vez); sem trocas, sai a conversa. */
export function removeExchange(id: string, key: string): void {
  const store = readStore();
  const conversation = store[id];
  if (!conversation) return;
  const exchanges = conversation.exchanges.filter((e) => e.key !== key);
  if (exchanges.length === conversation.exchanges.length) return;
  if (exchanges.length) {
    const dropped = addDropped(conversation.dropped, [key]);
    store[id] = {
      ...conversation,
      updatedAt: Date.now(),
      ...recount({ ...conversation, exchanges }),
      ...(dropped ? { dropped } : {}),
    };
  } else delete store[id];
  writeStore(store);
}

/**
 * Pergunta editada: ficam só as primeiras `keep` trocas (a editada e as
 * seguintes saem); sem nenhuma, a conversa sai do histórico.
 */
export function truncateConversation(id: string, keep: number): void {
  const store = readStore();
  const conversation = store[id];
  if (!conversation || conversation.exchanges.length <= keep) return;
  if (keep <= 0) delete store[id];
  else {
    const dropped = addDropped(
      conversation.dropped,
      conversation.exchanges.slice(keep).map((e) => e.key),
    );
    store[id] = {
      ...conversation,
      updatedAt: Date.now(),
      ...recount({ ...conversation, exchanges: conversation.exchanges.slice(0, keep) }),
      ...(dropped ? { dropped } : {}),
    };
  }
  writeStore(store);
}

export function setConversationArchived(id: string, archived: boolean): void {
  const store = readStore();
  const conversation = store[id];
  if (!conversation || conversation.archived === archived) return;
  store[id] = { ...conversation, archived };
  writeStore(store);
}

export function deleteConversation(id: string): void {
  const store = readStore();
  if (!(id in store)) return;
  delete store[id];
  writeStore(store);
}

/* ——— Sync entre aparelhos (motor em features/user-sync) ——— */

/** Estado local como mapa `id → conversa`. */
export function exportConversationStore(): Record<string, StudyConversation> {
  return readStore();
}

/** Substitui pelo resultado da fusão (entradas inválidas são ignoradas). */
export function replaceConversationStore(
  entries: Record<string, unknown>,
): void {
  writeStore(
    Object.fromEntries(
      Object.entries(entries).filter(
        ([id, value]) => isConversation(value) && value.id === id,
      ),
    ) as Store,
  );
}

/** Logout / apagar dados: limpa o histórico deste aparelho. */
export function clearConversationStore(): void {
  writeStore({});
}

/** Mudanças nesta aba e noutras (evento `storage`). */
export function subscribeConversations(onChange: () => void): () => void {
  listeners.add(onChange);
  watchRemotePending();
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY && event.key !== PERSONALIZE_KEY) return;
    onChange();
    /* Outra aba gravou: o prazo de um pedido « en cours » pode ter mudado. */
    if (event.key === STORAGE_KEY) watchRemotePending();
  };
  if (typeof window !== "undefined")
    window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    if (typeof window !== "undefined")
      window.removeEventListener("storage", onStorage);
  };
}

/* ——— Agrupamento por data (puro, testável) ——— */

export type RecencyGroup = "today" | "week" | "month" | "older";

/** Grupo por data da última atividade (padrão das apps de IA). */
export function recencyGroup(
  updatedAt: number,
  now = Date.now(),
): RecencyGroup {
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
