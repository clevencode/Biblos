/**
 * 📁 src/features/ai-study/data/conversationMerge.ts  (cliente, puro)
 *
 * Fusão de uma conversa alterada em dois aparelhos ao mesmo tempo (p. ex.
 * pergunta no telemóvel enquanto o computador ainda responde). A sync
 * genérica é « última alteração ganha » por conversa — sozinha, perderia a
 * troca do outro aparelho. Aqui a fusão é troca a troca:
 * - campos da conversa (título, arquivada, nós): os da versão vencedora;
 * - trocas: união pela chave; a mesma troca nos dois → a de `rev` maior
 *   (empate: a de hash maior — os dois aparelhos escolhem a mesma);
 * - trocas retiradas (`dropped`: editar, Réessayer) não voltam;
 * - ordem pelo momento do pedido; teto MAX_EXCHANGES; contadores dos nós
 *   recalculados.
 * Determinística e idempotente: os dois aparelhos convergem no mesmo valor.
 */
import { hashValue } from "../../user-sync/data/syncEntries";
import { nodesOf, recount, type NoContexto } from "../domain/contextNodes";
import {
  addDropped,
  MAX_EXCHANGES,
  type StudyConversation,
  type StudyExchangeRecord,
} from "./conversationStore";

const exchangeId = (record: StudyExchangeRecord) =>
  record.key ?? `t${record.at}:${record.question}`;

/** A mesma troca nos dois aparelhos: a alteração mais recente. */
function newer(a: StudyExchangeRecord, b: StudyExchangeRecord): StudyExchangeRecord {
  const ra = a.rev ?? a.at;
  const rb = b.rev ?? b.at;
  if (ra !== rb) return ra > rb ? a : b;
  return hashValue(a) >= hashValue(b) ? a : b;
}

/** Nós dos dois lados (os do vencedor primeiro), por data de criação. */
function unionNodes(
  winner: StudyConversation,
  loser: StudyConversation,
): NoContexto[] | undefined {
  if (!winner.nodes && !loser.nodes) return undefined;
  const byId = new Map<string, NoContexto>();
  for (const node of nodesOf(winner)) byId.set(node.id, node);
  for (const node of nodesOf(loser)) if (!byId.has(node.id)) byId.set(node.id, node);
  return [...byId.values()].sort(
    (a, b) => a.criado_em - b.criado_em || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export function combineConversations(
  winner: StudyConversation,
  loser: StudyConversation,
): StudyConversation {
  const dropped = addDropped(winner.dropped, loser.dropped ?? []);
  const gone = new Set(dropped ?? []);
  const byId = new Map<string, StudyExchangeRecord>();
  for (const record of [...winner.exchanges, ...loser.exchanges]) {
    const id = exchangeId(record);
    if (record.key && gone.has(record.key)) continue;
    const current = byId.get(id);
    byId.set(id, current ? newer(current, record) : record);
  }
  const exchanges = [...byId.values()]
    .sort(
      (a, b) =>
        a.at - b.at ||
        (exchangeId(a) < exchangeId(b) ? -1 : exchangeId(a) > exchangeId(b) ? 1 : 0),
    )
    .slice(-MAX_EXCHANGES);
  const nodes = unionNodes(winner, loser);
  const counted = recount({ exchanges, ...(nodes ? { nodes } : {}) });
  const base: StudyConversation = { ...winner };
  delete base.dropped;
  delete base.nodes;
  return {
    ...base,
    createdAt: Math.min(winner.createdAt, loser.createdAt),
    updatedAt: Math.max(winner.updatedAt, loser.updatedAt),
    exchanges: counted.exchanges,
    ...(counted.nodes && nodes ? { nodes: counted.nodes } : {}),
    ...(dropped ? { dropped } : {}),
  };
}
