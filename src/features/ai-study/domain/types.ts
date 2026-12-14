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
};

/**
 * Streaming da resposta: `onText` recebe o texto acumulado (bruto) a cada
 * pedaço; `signal` para a geração (a promessa rejeita com AbortError).
 */
export type StudyStreamOptions = {
  signal?: AbortSignal;
  onText?: (text: string) => void;
};

/** Troca já respondida, enviada como contexto da conversa. */
export type StudyTurn = { question: string; answer: string };

/** Falhas que a UI distingue (mensagem própria por código, FR/HT). */
export type StudyErrorCode =
  | "unavailable"
  | "rate_limited"
  | "invalid"
  | "network"
  | "forbidden"
  | "failed";

export class StudyServiceError extends Error {
  readonly code: StudyErrorCode;
  constructor(code: StudyErrorCode, message?: string) {
    super(message ?? code);
    this.name = "StudyServiceError";
    this.code = code;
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
  /** Conversa livre: `history` = trocas anteriores (contexto, mais recentes no fim). */
  ask(
    request: VerseStudyRequest,
    question: string,
    history: readonly StudyTurn[],
    options?: StudyStreamOptions,
  ): Promise<VerseStudyAnswer>;
  /** Conversa geral sobre a Bíblia (secção IA), mesmo contrato de resposta. */
  chat(
    context: StudyChatContext,
    question: string,
    history: readonly StudyTurn[],
    options?: StudyStreamOptions,
  ): Promise<VerseStudyAnswer>;
};
