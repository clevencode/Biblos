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
