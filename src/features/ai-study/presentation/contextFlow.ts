/**
 * Ponte entre os nós de contexto (`domain/contextNodes`), o histórico
 * gravado e o serviço da IA — partilhada pelo ecrã de conversa e pela aba
 * « Étude »:
 * - `contextFor`: a janela a enviar com a pergunta (resumo do nó anterior +
 *   trocas respondidas do nó atual), lida do histórico gravado;
 * - `summarizeFullNode`: nó com 10 mensagens respondidas → pede o resumo ao
 *   Grok em 2.º plano (silencioso; falha → resumo local) e abre o nó seguinte.
 */
import { useMemo, useSyncExternalStore } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { StudyContextWindow, VerseStudyService } from "../domain/types";
import {
  NODE_MAX_MESSAGES,
  contextWindow,
  currentNode,
  localSummary,
  nodeBreaks,
  nodeMessages,
  nodeReadyToSummarize,
  summaryTurns,
  type NodeReason,
} from "../domain/contextNodes";
import {
  applyNodeSummary,
  getConversation,
  subscribeConversations,
} from "../data/conversationStore";
import { answeredTurns, type Exchange } from "./StudyThread";

/**
 * Janela para a pergunta `key` (já gravada). Sem histórico gravado
 * (demonstração): as últimas trocas no ecrã, com o mesmo teto do nó.
 */
export function contextFor(
  conversationId: string,
  key: string | undefined,
  thread: readonly Exchange[],
): StudyContextWindow {
  const stored = key ? getConversation(conversationId) : null;
  if (stored) return contextWindow(stored, key);
  return { turns: answeredTurns(thread).slice(-(NODE_MAX_MESSAGES - 1)) };
}

/** Resumos em curso (conversa:nó): um pedido por nó. */
const inFlight = new Set<string>();

export function summarizeFullNode(
  conversationId: string,
  service: VerseStudyService,
): void {
  const stored = getConversation(conversationId);
  if (!stored || !nodeReadyToSummarize(stored)) return;
  const node = currentNode(stored);
  const task = `${conversationId}:${node.id}`;
  if (inFlight.has(task)) return;
  inFlight.add(task);
  const fallback = () => localSummary(nodeMessages(stored, node.id));
  void service
    .summarize(summaryTurns(stored), node.resumo_anterior)
    .catch(fallback)
    .then((summary) => applyNodeSummary(conversationId, node.id, summary || fallback()))
    .finally(() => inFlight.delete(task));
}

/** Início de nó mostrado no fio: porquê (e o trecho, se for uma âncora). */
export type NodeDivider = { motivo: NodeReason; referencia?: string };

export type NodeView = {
  /** Chave da troca → divisor por cima dela. */
  before: ReadonlyMap<string, NodeDivider>;
  /** Nó novo ainda sem mensagens: divisor no fim do fio. */
  trailing?: NodeDivider;
  /** Mensagens do nó atual (« Nouveau thème » só com o nó já usado). */
  current: number;
};

const EMPTY_VIEW = JSON.stringify({ before: [], current: 0 });

/** Snapshot em texto: estável entre leituras iguais do histórico. */
function nodeSnapshot(conversationId: string | null): string {
  const stored = conversationId ? getConversation(conversationId) : null;
  if (!stored) return EMPTY_VIEW;
  const before: [string, NodeDivider][] = [];
  let trailing: NodeDivider | undefined;
  for (const { node, beforeIndex } of nodeBreaks(stored)) {
    const divider: NodeDivider = {
      motivo: node.motivo,
      ...(node.referencia_biblica ? { referencia: node.referencia_biblica } : {}),
    };
    const key = stored.exchanges[beforeIndex]?.key;
    if (key) before.push([key, divider]);
    else trailing = divider;
  }
  return JSON.stringify({
    before,
    ...(trailing ? { trailing } : {}),
    current: currentNode(stored).contador_mensagens,
  });
}

/** Nós da conversa para o fio (divisores) e para a barra de contexto. */
export function useNodeView(conversationId: string | null): NodeView {
  const snapshot = useSyncExternalStore(
    subscribeConversations,
    () => nodeSnapshot(conversationId),
    () => EMPTY_VIEW,
  );
  return useMemo(() => {
    const parsed = JSON.parse(snapshot) as {
      before: [string, NodeDivider][];
      trailing?: NodeDivider;
      current: number;
    };
    return { ...parsed, before: new Map(parsed.before) };
  }, [snapshot]);
}

/** Divisores do fio já com texto: « Contexte renouvelé », « Nouveau thème », « 📖 Jean 3 ». */
export function useNodeDividers(conversationId: string | null) {
  const { t } = useUiLocale();
  const view = useNodeView(conversationId);
  return useMemo(() => {
    const label = ({ motivo, referencia }: NodeDivider) =>
      motivo === "limite"
        ? t("aiChat.nodeRenewed")
        : motivo === "ancora" && referencia
          ? `📖 ${referencia}`
          : t("aiChat.newTopic");
    const dividers = new Map<string, string>();
    view.before.forEach((divider, key) => dividers.set(key, label(divider)));
    return {
      dividers,
      trailingDivider: view.trailing ? label(view.trailing) : undefined,
      current: view.current,
    };
  }, [view, t]);
}
