/**
 * Estudo do versículo com IA — contrato da resposta (MVP de UI).
 * A UI só depende disto: o serviço mock de hoje e a IA na cloud de amanhã
 * devolvem a MESMA forma estruturada.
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

export type OriginalLanguage = "hebrew" | "aramaic" | "greek";

/** Palavra-chave na língua original. */
export type OriginalWord = {
  original: string;
  transliteration: string;
  /** Número Strong (H… / G…), quando existe. */
  strong?: string;
  gloss: string;
};

export type InvestigativeQuestion = { question: string; refs: StudyRef[] };

export type VerseStudyInsight = {
  /** « Jean 3.16 » — a passagem estudada. */
  reference: string;
  language: OriginalLanguage;
  words: OriginalWord[];
  historical: string;
  cultural: string;
  /** Tom investigativo: perguntas que abrem pistas, com versículos. */
  questions: InvestigativeQuestion[];
  related: StudyRef[];
  /** true = conteúdo genérico (sem estudo específico para esta passagem). */
  generic: boolean;
};

export type VerseStudyAnswer = { text: string; refs: StudyRef[] };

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

/** Porta do serviço: mock (demonstração) ou IA na cloud (proxy /api/bible-study). */
export type VerseStudyService = {
  /** true = conteúdo de exemplo (aviso « Démonstration » na UI). */
  demo: boolean;
  study(request: VerseStudyRequest): Promise<VerseStudyInsight>;
  /** Conversa livre: `history` = trocas anteriores (contexto, mais recentes no fim). */
  ask(
    request: VerseStudyRequest,
    question: string,
    history: readonly StudyTurn[],
  ): Promise<VerseStudyAnswer>;
};
