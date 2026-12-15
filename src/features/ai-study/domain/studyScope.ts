import type { StudyIntent } from "./studyIntent";

/**
 * Identidade da seleção estudada — módulo leve partilhado pelo leitor e pelo
 * painel (o painel é carregado à parte, só para quem tem acesso à IA).
 */

/** Chave estável da seleção (livro.capítulo.versículos ordenados). */
export function studySelectionScope(
  bookId: string,
  chapterId: string,
  verses: readonly number[],
): string {
  return `${bookId}.${chapterId}.${[...verses].sort((a, b) => a - b).join(",")}`;
}

/**
 * Pergunta da barra do leitor; `scope` = seleção a que se destina;
 * `editOf` = troca substituída (pergunta modificada); `intent` = chip
 * (« Expliquer »): o painel põe o rótulo e o servidor o prompt.
 */
export type StudyAskRequest = {
  id: number;
  scope: string;
  question: string;
  editOf?: number;
  intent?: StudyIntent;
};
