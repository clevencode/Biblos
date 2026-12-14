/**
 * Dica progressiva das apps de memorização bíblica: só a primeira letra de
 * cada palavra, com a pontuação no lugar (« Car Dieu a tant aimé le monde »
 * → « C D a t a l m »). Ajuda a recitar sem mostrar o versículo.
 */
const WORD_RE = /(\p{L})[\p{L}\p{M}\p{N}]*(?:['’-][\p{L}\p{M}]+)*/gu;

export function firstLetters(text: string): string {
  return text.replace(WORD_RE, "$1");
}
