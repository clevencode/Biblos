import type { StudyIntent, StudyRequestIntent } from "./studyIntent";

/**
 * Conversa com a IA sobre a seleção — contrato da UI. O serviço mock
 * (demonstração) e a IA na cloud devolvem a MESMA forma.
 */

/** Pedido: a seleção do painel do versículo. */
export type VerseStudyRequest = {
  bookId: string;
  chapterId: string;
  verses: readonly number[];
  versionId: string;
  /** Texto dos versículos selecionados (vai para o servidor; nunca a chave). */
  verseText: string;
};

/** Referência navegável (chip): rótulo legível + USFM (ex. JHN.3.16). */
export type StudyRef = { label: string; usfm: string };

export type VerseStudyAnswer = {
  text: string;
  refs: StudyRef[];
  /** Parada pelo leitor (« parar »): texto parcial, guardado como está. */
  stopped?: boolean;
  /** A IA marcou a pergunta como assunto novo (`[[sujet: …]]`): título. */
  topic?: string;
  /** Perguntas de seguimento sugeridas pela IA (`[[suites: …]]`): pills. */
  suggestions?: string[];
  /** Cortada no limite de tamanho (« Continuer » gera a suite). */
  truncated?: boolean;
  /** Plano de leitura criado a pedido (`[[plan: …]]`): cartão « Plan créé ». */
  plan?: StudyPlanLink;
};

/** Plano criado por uma resposta (o plano em si vive no ecrã Plans). */
export type StudyPlanLink = { id: string; title: string; count: number; stages: number };

/**
 * Streaming da resposta: `onText` recebe o texto acumulado (bruto) a cada
 * pedaço; `signal` para a geração (a promessa rejeita com AbortError).
 */
export type StudyStreamOptions = {
  signal?: AbortSignal;
  onText?: (text: string) => void;
  /** Pedido guiado (chips): o servidor monta o prompt a partir do modelo. */
  intent?: StudyRequestIntent;
  /** O servidor deu sinal de vida (texto ou « ping » enquanto raciocina). */
  onActivity?: () => void;
};

/** Troca já respondida, enviada como contexto da conversa. */
export type StudyTurn = {
  question: string;
  answer: string;
  /** Troca nascida de um chip (a paráfrase apoia-se na explicação). */
  intent?: StudyIntent;
};

/**
 * Contexto enviado com a pergunta (`domain/contextNodes`): resumo do nó
 * anterior + trocas do nó atual — nunca o histórico todo.
 */
export type StudyContextWindow = {
  summary?: string;
  turns: readonly StudyTurn[];
};

/** Falhas que a UI distingue (mensagem própria por código, FR/HT). */
export type StudyErrorCode =
  | "unavailable"
  /** Serviço momentaneamente sobrecarregado (xAI ocupado, 502/503/504). */
  | "busy"
  | "rate_limited"
  | "invalid"
  | "network"
  | "forbidden"
  | "failed";

export class StudyServiceError extends Error {
  readonly code: StudyErrorCode;
  /** `Retry-After` do servidor (429/503), em ms: quando voltar a tentar. */
  readonly retryAfterMs?: number;
  constructor(code: StudyErrorCode, message?: string, retryAfterMs?: number) {
    super(message ?? code);
    this.name = "StudyServiceError";
    this.code = code;
    if (retryAfterMs != null) this.retryAfterMs = retryAfterMs;
  }
}

export function studyErrorCode(error: unknown): StudyErrorCode {
  return error instanceof StudyServiceError ? error.code : "failed";
}

/**
 * Conversa geral (secção IA): sem texto selecionado. `reference` só quando a
 * conversa nasceu de um passagem (retomada a partir do histórico).
 */
export type StudyChatContext = { reference?: string; versionId: string };

/** Porta do serviço: mock (demonstração) ou IA na cloud (proxy /api/bible-study). */
export type VerseStudyService = {
  /** true = conteúdo de exemplo (aviso « Démonstration » na UI). */
  demo: boolean;
  /** Conversa livre: `context` = janela do nó atual (resumo + trocas). */
  ask(
    request: VerseStudyRequest,
    question: string,
    context: StudyContextWindow,
    options?: StudyStreamOptions,
  ): Promise<VerseStudyAnswer>;
  /** Conversa geral sobre a Bíblia (secção IA), mesmo contrato de resposta. */
  chat(
    context: StudyChatContext,
    question: string,
    window: StudyContextWindow,
    options?: StudyStreamOptions,
  ): Promise<VerseStudyAnswer>;
  /**
   * Nó cheio: resumo dos pontos bíblicos discutidos (≤ 3 linhas), pedido em
   * 2.º plano — passa a ser o contexto inicial do nó seguinte.
   */
  summarize(
    turns: readonly StudyTurn[],
    previousSummary?: string,
  ): Promise<string>;
};
