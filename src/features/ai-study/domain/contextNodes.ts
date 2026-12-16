/**
 * Gestão de contexto por nós (« session chunking »): cada estudo (conversa)
 * é dividido em nós de no máximo NODE_MAX_MESSAGES mensagens (pares
 * pergunta/resposta). Ao Grok vai APENAS: prompt de sistema + resumo do nó
 * anterior (se houver) + as mensagens do nó atual — nunca o histórico todo.
 *
 * Transições (motivo do nó novo):
 * - "limite": o nó atual chegou às 10 mensagens → resumo (≤ 3 linhas, pedido
 *   em 2.º plano ao Grok; enquanto não chega, um resumo local) passa a ser o
 *   contexto inicial do nó seguinte;
 * - "tema": a própria IA marcou a pergunta como um assunto novo, sem ligação
 *   ao histórico (`[[sujet: …]]` no fim da resposta) → essa troca abre um nó
 *   limpo (sem resumo), com o título curto que a IA deu (carga conceitual
 *   gerida pela IA, sem controlo manual).
 *
 * Módulo puro (sem armazenamento): o store aplica estas funções ao gravar.
 */

import type { StudyTurn } from "./types";
import { isStudyIntent, type StudyIntent } from "./studyIntent";

/** Mensagens (pares pergunta/resposta) por nó. */
export const NODE_MAX_MESSAGES = 10;
/** Teto do resumo guardado/enviado (≈ 3 linhas). */
export const SUMMARY_MAX_CHARS = 420;

export type NodeReason = "inicio" | "limite" | "tema";

/** Nó de contexto. */
export type NoContexto = {
  id: string;
  /** Resumo do nó anterior: contexto inicial deste nó (só em « limite »). */
  resumo_anterior?: string;
  /** Mensagens (pares) já neste nó. */
  contador_mensagens: number;
  /** Passagem do estudo (conversas da aba « Étude »: « Jean 3.16 »). */
  referencia_biblica?: string;
  /** Assunto novo detetado pela IA (« tema »): título curto do divisor. */
  titulo?: string;
  motivo: NodeReason;
  criado_em: number;
};

/**
 * Pergunta com os versículos a que se referia (conversa de capítulo): a IA
 * distingue « ce verset » de uma troca anterior do da pergunta atual.
 */
export function withRef(question: string, ref: unknown): string {
  if (typeof ref !== "string" || !ref.trim() || question.includes(ref)) return question;
  return `[${ref.trim().slice(0, 80)}] ${question}`;
}

/** Mensagem: um par pergunta/resposta, num nó. */
export type Mensagem = {
  key?: string;
  /** Nó a que pertence (ausente nas antigas: nó implícito LEGACY_NODE). */
  node?: string;
  question: string;
  answer?: { text: string };
  status?: string;
  /** Pedido guiado (chips) — segue na janela de contexto. */
  intent?: StudyIntent;
  /** Versículos da pergunta (conversa de capítulo): segue na janela. */
  ref?: string;
  at: number;
};

/** Estudo: conversa com as mensagens e os nós (por ordem). */
export type Estudo<M extends Mensagem = Mensagem> = {
  exchanges: M[];
  nodes?: NoContexto[];
};

/** Nó implícito das conversas anteriores aos nós (migração sem perda). */
export const LEGACY_NODE = "n0";

/** Nó lido do histórico/sync: só os bem formados contam. */
function isNode(value: unknown): value is NoContexto {
  const node = value as Partial<NoContexto> | null;
  return Boolean(
    node &&
      typeof node === "object" &&
      typeof node.id === "string" &&
      typeof node.motivo === "string",
  );
}

/**
 * Nó de cada mensagem, pela ordem. Mensagem órfã (sem nó ou com um nó que
 * já não existe — p. ex. conversa regravada por uma versão antiga da app
 * noutro aparelho) fica no nó da mensagem anterior (a 1.ª, no 1.º nó):
 * nada se perde da contagem nem da janela.
 */
function assignments(estudo: Estudo): string[] {
  const nodes = nodesOf(estudo);
  const known = new Set(nodes.map((node) => node.id));
  let previous = nodes[0]!.id;
  return estudo.exchanges.map((message) => {
    const id = message.node ?? LEGACY_NODE;
    previous = known.has(id) ? id : previous;
    return previous;
  });
}

/** Nós do estudo (antigo sem nós, ou nós corrompidos → um nó implícito com tudo). */
export function nodesOf(estudo: Estudo): NoContexto[] {
  const valid = Array.isArray(estudo.nodes) ? estudo.nodes.filter(isNode) : [];
  if (valid.length) return valid;
  return [
    {
      id: LEGACY_NODE,
      contador_mensagens: estudo.exchanges.length,
      motivo: "inicio",
      criado_em: estudo.exchanges[0]?.at ?? 0,
    },
  ];
}

export function currentNode(estudo: Estudo): NoContexto {
  const nodes = nodesOf(estudo);
  return nodes[nodes.length - 1]!;
}

export function nodeMessages<M extends Mensagem>(
  estudo: Estudo<M>,
  nodeId: string,
): M[] {
  const owners = assignments(estudo);
  return estudo.exchanges.filter((_message, index) => owners[index] === nodeId);
}

/**
 * Contadores sempre derivados das mensagens (apagar/editar não os desalinha);
 * nós que ficaram vazios saem, exceto o atual (o último).
 */
export function recount<M extends Mensagem>(estudo: Estudo<M>): Estudo<M> {
  const counts = new Map<string, number>();
  const owners = assignments(estudo);
  for (const id of owners) counts.set(id, (counts.get(id) ?? 0) + 1);
  const nodes = nodesOf(estudo);
  return {
    ...estudo,
    /* Órfãs passam a ter o nó explícito (o histórico fica coerente). */
    exchanges: estudo.exchanges.map((message, index) =>
      message.node === owners[index] || (!message.node && owners[index] === LEGACY_NODE)
        ? message
        : { ...message, node: owners[index] },
    ),
    nodes: nodes
      .map((node) => ({ ...node, contador_mensagens: counts.get(node.id) ?? 0 }))
      .filter(
        (node, index) => node.contador_mensagens > 0 || index === nodes.length - 1,
      ),
  };
}

let nodeSeq = 0;
export function newNodeId(now = Date.now()): string {
  nodeSeq = (nodeSeq + 1) % 1296;
  return `n${now.toString(36)}${nodeSeq.toString(36)}`;
}

/**
 * Abre um nó novo. Se o atual ainda não tem mensagens, é substituído (não se
 * acumulam nós vazios, p. ex. dois « Nouveau thème » seguidos).
 */
export function startNode<M extends Mensagem>(
  estudo: Estudo<M>,
  init: {
    motivo: NodeReason;
    resumo?: string;
    referencia?: string;
    titulo?: string;
  },
  now = Date.now(),
  id = newNodeId(now),
): Estudo<M> {
  const counted = recount(estudo);
  const nodes = [...nodesOf(counted)];
  const node: NoContexto = {
    id,
    contador_mensagens: 0,
    motivo: init.motivo,
    criado_em: now,
    ...(init.resumo ? { resumo_anterior: cleanSummary(init.resumo) } : {}),
    ...(init.referencia ? { referencia_biblica: init.referencia } : {}),
    ...(init.titulo ? { titulo: init.titulo } : {}),
  };
  if (nodes[nodes.length - 1]!.contador_mensagens === 0) nodes[nodes.length - 1] = node;
  else nodes.push(node);
  return { ...counted, nodes };
}

/**
 * Insere uma mensagem no nó atual. Nó cheio (10) → abre o nó seguinte
 * (« limite ») com `summary` (do Grok) ou, sem ele, o resumo local.
 */
export function addMessage<M extends Mensagem>(
  estudo: Estudo<M>,
  message: M,
  options: {
    summary?: string;
    now?: number;
    /** Passagem do estudo (aba « Étude »): marca o nó que ainda não a tem. */
    referencia?: string;
  } = {},
): { estudo: Estudo<M>; node: NoContexto; created: boolean } {
  let next = recount(estudo);
  let created = false;
  const { referencia } = options;
  if (referencia && !currentNode(next).referencia_biblica) {
    const id = currentNode(next).id;
    next = {
      ...next,
      nodes: nodesOf(next).map((n) =>
        n.id === id ? { ...n, referencia_biblica: referencia } : n,
      ),
    };
  }
  const full = currentNode(next);
  if (full.contador_mensagens >= NODE_MAX_MESSAGES) {
    next = startNode(
      next,
      {
        motivo: "limite",
        resumo: options.summary ?? localSummary(nodeMessages(next, full.id)),
        ...(full.referencia_biblica ? { referencia: full.referencia_biblica } : {}),
      },
      options.now ?? message.at,
    );
    created = true;
  }
  const node = currentNode(next);
  next = recount({
    ...next,
    exchanges: [...next.exchanges, { ...message, node: node.id }],
  });
  return { estudo: next, node: currentNode(next), created };
}

/** Pares já respondidos de um conjunto de mensagens (contexto para a IA). */
function answered(messages: readonly Mensagem[]): StudyTurn[] {
  return messages.flatMap((m) =>
    m.answer?.text
      ? [
          {
            question: withRef(m.question, m.ref),
            answer: m.answer.text,
            ...(isStudyIntent(m.intent) ? { intent: m.intent } : {}),
          },
        ]
      : [],
  );
}

/**
 * Janela enviada ao Grok para a próxima pergunta do nó atual: o resumo do
 * nó anterior + as trocas respondidas DESTE nó (no máximo 9: a 10.ª é a
 * pergunta que vai). `exceptKey` = a mensagem que está a ser enviada.
 */
export function contextWindow(estudo: Estudo, exceptKey?: string) {
  const node = currentNode(estudo);
  const turns = answered(
    nodeMessages(estudo, node.id).filter((m) => !exceptKey || m.key !== exceptKey),
  ).slice(-(NODE_MAX_MESSAGES - 1));
  return {
    ...(node.resumo_anterior ? { summary: node.resumo_anterior } : {}),
    turns,
  };
}

/** O nó atual está cheio e todas as suas respostas chegaram → hora do resumo. */
export function nodeReadyToSummarize(estudo: Estudo): boolean {
  const node = currentNode(recount(estudo));
  if (node.contador_mensagens < NODE_MAX_MESSAGES) return false;
  return nodeMessages(estudo, node.id).every(
    (m) => m.status !== "pending" && !m.status?.startsWith("stream"),
  );
}

/** Pares do nó atual para o pedido de resumo. */
export function summaryTurns(estudo: Estudo) {
  return answered(nodeMessages(estudo, currentNode(estudo).id));
}

/** Teto do título de assunto dado pela IA (divisor discreto). */
export const TOPIC_TITLE_MAX = 60;

/**
 * A IA marcou a troca `key` como assunto novo: ela passa a abrir um nó limpo
 * (« tema », sem resumo) — as perguntas seguintes já não levam o assunto
 * anterior. Só se for a última troca do nó atual e não a única (no início
 * de um nó, o contexto já está limpo).
 */
export function splitTopic<M extends Mensagem>(
  estudo: Estudo<M>,
  key: string,
  titulo: string,
  now = Date.now(),
): Estudo<M> {
  const counted = recount(estudo);
  const node = currentNode(counted);
  const messages = nodeMessages(counted, node.id);
  if (messages.length < 2 || messages[messages.length - 1]!.key !== key) {
    return estudo;
  }
  const title = titulo.replace(/\s+/g, " ").trim().slice(0, TOPIC_TITLE_MAX);
  const id = newNodeId(now);
  const topic: NoContexto = {
    id,
    contador_mensagens: 1,
    motivo: "tema",
    criado_em: now,
    ...(node.referencia_biblica ? { referencia_biblica: node.referencia_biblica } : {}),
    ...(title ? { titulo: title } : {}),
  };
  return recount({
    exchanges: counted.exchanges.map((m) => (m.key === key ? { ...m, node: id } : m)),
    nodes: [...nodesOf(counted), topic],
  });
}

/**
 * Resumo do Grok chegou para o nó `fromNodeId`: abre o nó seguinte com ele;
 * se o seguinte já foi aberto (pergunta feita antes do resumo chegar), passa
 * a ser o resumo dele.
 */
export function applySummary<M extends Mensagem>(
  estudo: Estudo<M>,
  fromNodeId: string,
  summary: string,
  now = Date.now(),
): Estudo<M> {
  const nodes = nodesOf(estudo);
  const index = nodes.findIndex((node) => node.id === fromNodeId);
  if (index < 0) return estudo;
  const following = nodes[index + 1];
  if (following) {
    if (following.motivo !== "limite") return estudo;
    return {
      ...estudo,
      nodes: nodes.map((node) =>
        node.id === following.id
          ? { ...node, resumo_anterior: cleanSummary(summary) }
          : node,
      ),
    };
  }
  const from = nodes[index]!;
  return startNode(
    estudo,
    {
      motivo: "limite",
      resumo: summary,
      ...(from.referencia_biblica ? { referencia: from.referencia_biblica } : {}),
    },
    now,
  );
}

/** Resumo local (sem rede): as perguntas do nó, numa linha. */
export function localSummary(messages: readonly Mensagem[]): string {
  const topics = messages
    .map((m) => m.question.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(-6);
  return cleanSummary(topics.length ? `Sujets abordés : ${topics.join(" ; ")}` : "");
}

/** Resumo: no máximo 3 linhas e SUMMARY_MAX_CHARS. */
export function cleanSummary(text: string): string {
  const lines = text
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 3)
    .join("\n");
  return lines.length > SUMMARY_MAX_CHARS
    ? `${lines.slice(0, SUMMARY_MAX_CHARS - 1).trimEnd()}…`
    : lines;
}

/** Divisores na conversa: antes da 1.ª mensagem de cada nó (exceto o 1.º). */
export type NodeBreak = {
  /** Índice da mensagem antes da qual fica (= nº de mensagens: no fim). */
  beforeIndex: number;
  node: NoContexto;
};

export function nodeBreaks(estudo: Estudo): NodeBreak[] {
  const nodes = nodesOf(estudo);
  const owners = assignments(estudo);
  const breaks: NodeBreak[] = [];
  nodes.forEach((node, index) => {
    if (index === 0) return;
    const first = owners.indexOf(node.id);
    breaks.push({
      node,
      beforeIndex: first >= 0 ? first : estudo.exchanges.length,
    });
  });
  return breaks;
}
