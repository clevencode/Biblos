/** Paths Firestore — dados pessoais apenas (nunca textos bíblicos). */

export function userHighlightsDoc(uid: string) {
  return `users/${uid}/highlights/state`;
}

export function userNotesDoc(uid: string) {
  return `users/${uid}/notes/state`;
}

/** Notas de estudo por versículo (nunca textos bíblicos). */
export function userVerseNotesDoc(uid: string) {
  return `users/${uid}/verseNotes/state`;
}

export function userPlanProgressDoc(uid: string) {
  return `users/${uid}/planProgress/state`;
}

/** Journal d’activité / historique de lecture (cap local 300). */
export function userActivityDoc(uid: string) {
  return `users/${uid}/activity/state`;
}

/** Conversas com a IA (perguntas e respostas; nunca textos bíblicos). */
export function userAiConversationsDoc(uid: string) {
  return `users/${uid}/aiConversations/state`;
}

/**
 * Respostas da IA a gerar agora (sinal de vida + texto parcial, uma entrada
 * por aparelho). Efémero e pequeno: nunca entra no histórico.
 */
export function userAiLiveDoc(uid: string) {
  return `users/${uid}/aiLive/state`;
}

/** Memória dos hábitos de leitura: um resumo por dia (sem textos bíblicos). */
export function userReadingHabitsDoc(uid: string) {
  return `users/${uid}/readingHabits/state`;
}

/** O que a IA retém do leitor (notas curtas que ele pode apagar). */
export function userAiMemoryDoc(uid: string) {
  return `users/${uid}/aiMemory/state`;
}

/** Cartões de memorização (referências + repetição espaçada; sem textos). */
export function userFlashcardsDoc(uid: string) {
  return `users/${uid}/flashcards/state`;
}

/** Planos de leitura criados pela IA a pedido do leitor (só referências). */
export function userPlansDoc(uid: string) {
  return `users/${uid}/userPlans/state`;
}
