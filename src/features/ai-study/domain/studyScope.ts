import type { StudyIntent } from "./studyIntent";

/**
 * Identidade da seleção estudada — módulo leve partilhado pelo leitor e pelo
 * painel (o painel é carregado à parte, só para quem tem acesso à IA).
 */

/**
 * Conversa da aba « Étude »: UMA por capítulo (livro.capítulo) — escolher
 * outros versículos do mesmo capítulo continua a mesma conversa; cada troca
 * guarda os versículos a que se refere. Conversas antigas (uma por seleção,
 * `livro.capítulo.versículos`) ficam no histórico como estavam.
 */
export function studyChapterScope(bookId: string, chapterId: string): string {
  return `${bookId}.${chapterId}`;
}

/** Mesma seleção (ordem indiferente). */
export function sameVerses(
  a: readonly number[] | undefined,
  b: readonly number[],
): boolean {
  if (!a || a.length !== b.length) return false;
  const sorted = [...b].sort((x, y) => x - y);
  return [...a].sort((x, y) => x - y).every((n, i) => n === sorted[i]);
}

/** Versículos guardados numa troca (dados da sync: só inteiros ≥ 1). */
export function exchangeVerses(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const verses = raw.filter((n): n is number => Number.isInteger(n) && n >= 1).slice(0, 200);
  return verses.length ? verses : undefined;
}

/**
 * Pergunta da barra do leitor; `scope` = conversa (capítulo) a que se destina;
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
