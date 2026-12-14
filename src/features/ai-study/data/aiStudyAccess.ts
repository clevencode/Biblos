/**
 * 📁 src/features/ai-study/data/aiStudyAccess.ts  (cliente)
 *
 * Acesso à IA: só o admin (custom claim `admin`, mesma regra do editor CMS e
 * de firestore.rules). Na UI isto só esconde a aba e a barra; a autorização
 * real é do servidor, que verifica o ID token enviado em cada pedido.
 *
 * `npm run dev` (import.meta.env.DEV): aberta a todos para testar — o
 * middleware local também dispensa o token. Builds (deploy/APK) exigem admin.
 */

/** true só no servidor de desenvolvimento do Vite (removido do build). */
export const AI_STUDY_DEV_OPEN = import.meta.env.DEV;
import { useEffect, useState } from "react";
import { afterBootContent } from "../../../boot/hideSplash";
import { ensureFirebase } from "../../../lib/firebase";
import {
  isEditorialEditor,
  subscribeEditorialAuth,
} from "../../editorial-auth/data/editorialFirebaseAuth";

/** true quando o utilizador atual é admin (reavalia a cada mudança de sessão). */
export function useAiStudyAccess(): boolean {
  const [allowed, setAllowed] = useState(AI_STUDY_DEV_OPEN);
  useEffect(() => {
    if (AI_STUDY_DEV_OPEN) return;
    let alive = true;
    let unsubscribe: (() => void) | null = null;
    /* Fora do arranque: a verificação do claim pode ir à rede (token). */
    afterBootContent(() => {
      if (!alive) return;
      unsubscribe = subscribeEditorialAuth((user) => {
        /* Anónimo nunca é admin: sem pedido de token. */
        if (!user || user.isAnonymous) {
          if (alive) setAllowed(false);
          return;
        }
        void isEditorialEditor(user)
          .catch(() => false)
          .then((ok) => alive && setAllowed(ok));
      });
    });
    return () => {
      alive = false;
      unsubscribe?.();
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
