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

/** Porta do serviço: mock (MVP) ou IA na cloud (fase seguinte). */
export type VerseStudyService = {
  study(request: VerseStudyRequest): Promise<VerseStudyInsight>;
  ask(request: VerseStudyRequest, question: string): Promise<VerseStudyAnswer>;
};
