/**
 * 📁 src/features/ai-study/data/aiStudyAccess.ts  (cliente)
 *
 * Acesso à IA: só o admin (custom claim `admin`, mesma regra do editor CMS e
 * de firestore.rules). Na UI isto só esconde a aba e a barra; a autorização
 * real é do servidor, que verifica o ID token enviado em cada pedido.
 */
import { useEffect, useState } from "react";
import { ensureFirebase } from "../../../lib/firebase";
import {
  isEditorialEditor,
  subscribeEditorialAuth,
} from "../../editorial-auth/data/editorialFirebaseAuth";

/** true quando o utilizador atual é admin (reavalia a cada mudança de sessão). */
export function useAiStudyAccess(): boolean {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let alive = true;
    const unsubscribe = subscribeEditorialAuth((user) => {
      void isEditorialEditor(user)
        .catch(() => false)
        .then((ok) => alive && setAllowed(ok));
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  return allowed;
}

/** ID token da sessão atual (renovado pelo SDK quando expira) ou null. */
export async function aiStudyIdToken(): Promise<string | null> {
  const ready = await ensureFirebase();
  const user = ready?.auth.currentUser;
  return user ? user.getIdToken() : null;
}
