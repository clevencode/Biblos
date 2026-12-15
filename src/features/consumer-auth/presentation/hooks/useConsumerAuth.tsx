import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { reassignActivityUserIds } from "../../../../activityLog";
import {
  applyFirebaseAuthUser,
  clearFirebaseFromProfile,
  loadOrCreateProfile,
  type UserProfile,
} from "../../../../userProfile";
import {
  deleteFirebaseUser,
  ensureAnonymousSession,
  isConsumerAuthConfigured,
  isNetworkAuthError,
  resetPasswordForEmail,
  signOutConsumer,
  subscribeConsumerAuth,
  upgradeOrSignInWithEmail,
  upgradeOrSignInWithGoogle,
  type ConsumerAuthUser,
} from "../../data/consumerFirebaseAuth";
import {
  clearPersonalLocalData,
  deleteUserCloudData,
  flushUserDataBeforeSignOut,
  startUserDataSync,
  stopUserDataSync,
} from "../../../user-sync";
import { forgetLastAccount, rememberAccount } from "../../data/lastAccount";
import { markAutoPromptShown, resetAutoPrompt } from "../../data/signInPrompt";
import { mapAuthErrorToMessage } from "../mapAuthErrorToMessage";
import { afterBootContent } from "../../../../boot/hideSplash";

/** Liga eventos de activity ao uid Firebase antes do sync. */
function migrateActivityUserIds(profile: UserProfile, uid: string): void {
  const from = [profile.legacyLocalId, profile.id].filter(
    (id): id is string => Boolean(id && id !== uid),
  );
  if (from.length) reassignActivityUserIds(from, uid);
}

export type AuthSessionState =
  | { status: "initializing" }
  | { status: "offline_guest"; localId: string }
  | { status: "anonymous"; uid: string }
  | {
      status: "authenticated";
      uid: string;
      email: string | null;
      displayName: string | null;
      photoURL: string | null;
    };

type ConsumerAuthContextValue = {
  configured: boolean;
  session: AuthSessionState;
  loading: boolean;
  /** Utilisateur Firebase (anonymous ou authenticated). null si offline_guest. */
  user: ConsumerAuthUser | null;
  profile: UserProfile;
  error: string | null;
  isAuthenticated: boolean;
  isAnonymous: boolean;
  /** `loginHint`: última conta deste aparelho (web: abre já nessa conta). */
  signInWithGoogle: (options?: { loginHint?: string }) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccountAndData: () => Promise<void>;
  clearError: () => void;
  refreshProfile: () => void;
};

const ConsumerAuthContext = createContext<ConsumerAuthContextValue | null>(null);

function sessionFromUser(
  user: ConsumerAuthUser | null,
  offlineLocalId: string,
): AuthSessionState {
  if (!user) {
    return { status: "offline_guest", localId: offlineLocalId };
  }
  if (user.isAnonymous) {
    return { status: "anonymous", uid: user.uid };
  }
  return {
    status: "authenticated",
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

export function ConsumerAuthProvider({ children }: { children: ReactNode }) {
  const configured = isConsumerAuthConfigured();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<ConsumerAuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile>(() => loadOrCreateProfile());
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<AuthSessionState>({
    status: "initializing",
  });

  const refreshProfile = useCallback(() => {
    setProfile(loadOrCreateProfile());
  }, []);

  useEffect(() => {
    if (!configured) {
      const local = loadOrCreateProfile();
      setProfile(local);
      setSession({ status: "offline_guest", localId: local.id });
      setLoading(false);
      return;
    }

    let cancelled = false;
    /** Só após o 1.º onAuthStateChanged — evita signInAnonymously a apagar login Google. */
    let sawFirstAuth = false;
    /* Sync na cloud (carrega o Firestore) só após o 1.º capítulo visível; as
       alterações locais ficam na fila persistida até lá. */
    let syncUid: string | null = null;

    function applyUser(next: ConsumerAuthUser) {
      rememberAccount(next);
      const before = loadOrCreateProfile();
      migrateActivityUserIds(before, next.uid);
      const p = applyFirebaseAuthUser(next);
      setUser(next);
      setProfile(p);
      setSession(sessionFromUser(next, p.id));
      syncUid = next.uid;
      afterBootContent(() => {
        if (!cancelled && syncUid === next.uid) void startUserDataSync(next.uid);
      });
    }

    function applyGuest() {
      syncUid = null;
      stopUserDataSync();
      const local = loadOrCreateProfile();
      setUser(null);
      setProfile(local);
      setSession({ status: "offline_guest", localId: local.id });
    }

    const stop = subscribeConsumerAuth((next) => {
      if (cancelled) return;

      void (async () => {
        if (!sawFirstAuth) {
          sawFirstAuth = true;
          if (next) {
            applyUser(next);
            if (!cancelled) setLoading(false);
            return;
          }
          /* Sem sessão persistida → guest anónimo (não há login a preservar). */
          try {
            const anon = await ensureAnonymousSession();
            if (cancelled) return;
            if (anon) applyUser(anon);
            else applyGuest();
          } catch (err) {
            if (cancelled) return;
            if (!isNetworkAuthError(err)) {
              console.warn("[auth] anonymous boot", err);
            }
            applyGuest();
          } finally {
            if (!cancelled) setLoading(false);
          }
          return;
        }

        /* Updates seguintes: login Google / logout manual */
        if (next) {
          applyUser(next);
        } else {
          applyGuest();
        }
        setLoading(false);
      })();
    });

    return () => {
      cancelled = true;
      stop();
      stopUserDataSync();
    };
  }, [configured]);

  const runUpgrade = useCallback(
    async (action: () => Promise<{ user: ConsumerAuthUser; linked: boolean }>) => {
      setError(null);
      /* Para listeners: evita onSnapshot a correr com o login a meio. */
      stopUserDataSync();
      try {
        /*
         * Conta existente (uid novo): os dados locais do anónimo ficam no
         * aparelho e a reconciliação funde-os com os da conta (por entrada,
         * última alteração ganha) — nada é apagado.
         */
        const result = await action();
        rememberAccount(result.user);
        /* Entrou numa conta: o login automático recomeça do zero. */
        if (!result.user.isAnonymous) resetAutoPrompt();
        const before = loadOrCreateProfile();
        migrateActivityUserIds(before, result.user.uid);
        setUser(result.user);
        setProfile(applyFirebaseAuthUser(result.user));
        setSession(sessionFromUser(result.user, result.user.uid));
        await startUserDataSync(result.user.uid);
      } catch (err) {
        setError(mapAuthErrorToMessage(err));
        throw err;
      }
    },
    [],
  );

  const signInWithGoogle = useCallback(
    async (options?: { loginHint?: string }) => {
      await runUpgrade(() => upgradeOrSignInWithGoogle(options));
    },
    [runUpgrade],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      await runUpgrade(() =>
        upgradeOrSignInWithEmail(email, password, "signin"),
      );
    },
    [runUpgrade],
  );

  const registerWithEmail = useCallback(
    async (email: string, password: string) => {
      await runUpgrade(() =>
        upgradeOrSignInWithEmail(email, password, "register"),
      );
    },
    [runUpgrade],
  );

  const resetPassword = useCallback(async (email: string) => {
    setError(null);
    try {
      await resetPasswordForEmail(email);
    } catch (err) {
      setError(mapAuthErrorToMessage(err));
      throw err;
    }
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    /* Saiu de propósito: o login não reaparece sozinho nesta abertura. */
    markAutoPromptShown();
    /* Envia o que ainda não chegou ao Firestore antes de limpar o aparelho. */
    await flushUserDataBeforeSignOut();
    stopUserDataSync();
    clearPersonalLocalData();
    await signOutConsumer();
    setUser(null);
    const local = clearFirebaseFromProfile();
    setProfile(local);
    setSession({ status: "offline_guest", localId: local.id });
    // Re-créer session anonyme si possible (sans bloquer)
    try {
      const anon = await ensureAnonymousSession();
      if (anon) {
        setUser(anon);
        const p = applyFirebaseAuthUser(anon);
        setProfile(p);
        setSession(sessionFromUser(anon, p.id));
        void startUserDataSync(anon.uid);
      }
    } catch {
      /* offline_guest ok */
    }
  }, []);

  const deleteAccountAndData = useCallback(async () => {
    setError(null);
    const uid = user?.uid;
    stopUserDataSync();
    if (uid) {
      await deleteUserCloudData(uid);
    }
    try {
      await deleteFirebaseUser();
    } catch (err) {
      // Peut échouer si recent login requis — on nettoie quand même le local
      console.warn("[auth] deleteUser", err);
    }
    clearPersonalLocalData();
    /* Conta apagada: o login já não a oferece. */
    forgetLastAccount();
    setUser(null);
    const local = clearFirebaseFromProfile();
    setProfile(local);
    setSession({ status: "offline_guest", localId: local.id });
  }, [user?.uid]);

  const clearError = useCallback(() => setError(null), []);

  const isAuthenticated = session.status === "authenticated";
  const isAnonymous =
    session.status === "anonymous" || session.status === "offline_guest";

  const value = useMemo<ConsumerAuthContextValue>(
    () => ({
      configured,
      session,
      loading,
      user,
      profile,
      error,
      isAuthenticated,
      isAnonymous,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resetPassword,
      signOut,
      deleteAccountAndData,
      clearError,
      refreshProfile,
    }),
    [
      configured,
      session,
      loading,
      user,
      profile,
      error,
      isAuthenticated,
      isAnonymous,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resetPassword,
      signOut,
      deleteAccountAndData,
      clearError,
      refreshProfile,
    ],
  );

  return (
    <ConsumerAuthContext.Provider value={value}>
      {children}
    </ConsumerAuthContext.Provider>
  );
}

export function useConsumerAuth(): ConsumerAuthContextValue {
  const ctx = useContext(ConsumerAuthContext);
  if (!ctx) {
    throw new Error("useConsumerAuth doit être utilisé sous ConsumerAuthProvider");
  }
  return ctx;
}
