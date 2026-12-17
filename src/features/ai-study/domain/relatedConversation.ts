/**
 * Dois âmbitos da IA, que se influenciam sem se confundirem:
 * - conversa do capítulo (versículo escolhido no leitor);
 * - conversa geral (ícone IA).
 * Cada pedido leva só as últimas perguntas da conversa do OUTRO âmbito — a
 * do capítulo em leitura, numa conversa geral; a geral mais recente, numa
 * conversa de capítulo. O servidor marca-as como contexto, nunca o assunto.
 */
import type { StudyConversation } from "../data/conversationStore";

/** Perguntas levadas (as mais recentes) e o seu tamanho (= servidor). */
export const RELATED_QUESTIONS = 3;
export const RELATED_QUESTION_MAX = 160;
/** Conversa geral antiga já não conta como contexto de um capítulo. */
export const RELATED_GENERAL_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export type RelatedConversation = {
  scope: "chapter" | "general";
  reference: string;
  questions: string[];
};

type Candidate = Pick<
  StudyConversation,
  | "id"
  | "bookId"
  | "chapterId"
  | "verses"
  | "reference"
  | "archived"
  | "updatedAt"
  | "exchanges"
>;

function isChapterConversation(c: Candidate): boolean {
  return Boolean(c.bookId && c.chapterId);
}

function lastQuestions(c: Candidate): string[] {
  return c.exchanges
    .map((exchange) => exchange.question.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(-RELATED_QUESTIONS)
    .map((question) => question.slice(0, RELATED_QUESTION_MAX));
}

/**
 * Conversa vizinha para um pedido:
 * - `inChapter` (pedido com passagem): a geral mais recente (≤ 12 h);
 * - senão (conversa geral): a do capítulo em leitura (`readingUsfm`).
 * A própria conversa nunca é a vizinha (é sempre do outro âmbito).
 * null = nenhuma.
 */
export function relatedConversation(
  conversations: readonly Candidate[],
  {
    inChapter,
    readingUsfm,
    now,
  }: {
    inChapter: boolean;
    readingUsfm?: string | null;
    now: number;
  },
): RelatedConversation | null {
  const live = conversations.filter(
    (c) => !c.archived && c.exchanges.length,
  );
  let found: Candidate | undefined;
  if (inChapter) {
    found = live
      .filter(
        (c) =>
          !isChapterConversation(c) &&
          now - c.updatedAt <= RELATED_GENERAL_MAX_AGE_MS,
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  } else if (readingUsfm) {
    const usfm = readingUsfm.toUpperCase();
    found = live
      .filter(
        (c) =>
          isChapterConversation(c) &&
          `${c.bookId}.${c.chapterId}`.toUpperCase() === usfm,
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  }
  if (!found) return null;
  const questions = lastQuestions(found);
  if (!questions.length) return null;
  return {
    scope: inChapter ? "general" : "chapter",
    reference: found.reference,
    questions,
  };
}
