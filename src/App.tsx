import {
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BibleReaderView } from "./components/BibleReaderView";
import { AppShellNav } from "./components/AppShellNav";
import { AiFab } from "./features/ai-study/presentation/AiFab";
import { ProfileSettingsPanel } from "./components/profile/ProfileSettingsPanel";
import {
  PlanDiscoverPanel,
  flattenPlanSteps,
  resumeStepIndex,
  bootReadingPlansFirestore,
} from "./features/reading-plans";
import type { ReadingPlan } from "./features/reading-plans";
import { loadPublishedPlansCache } from "./features/reading-plans/data/readingPlansLocalCache";
import { getUserPlan } from "./features/reading-plans/data/userPlanStore";
import { onOpenPlanRequest } from "./features/reading-plans/data/openPlanRequest";
import { usePlanReadingSession } from "./features/reading-plans/presentation/hooks/usePlanReadingSession";
import { useShellBackHandler } from "./hooks/useShellBackHandler";
import { recordBibleRead, track } from "./activityLog";
import { consumePlanShareFromUrl, consumeShareRefFromUrl } from "./shareVerse";
import { isOverFreeMarkQuota, subscribeVerseMarksRevision } from "./verseMarks";
import {
  completeOnboarding,
  isClevencodeAdminEmail,
  isProfileOnboarded,
  loadOrCreateProfile,
} from "./userProfile";
import {
  ProfileOnboarding,
  SignInModal,
  useConsumerAuth,
} from "./features/consumer-auth";
import {
  AUTO_PROMPT_DELAY_MS,
  markAutoPromptShown,
  recordAutoPromptDismissed,
  shouldAutoPromptSignIn,
} from "./features/consumer-auth/data/signInPrompt";
import { afterBootContent } from "./boot/hideSplash";
import { useUiLocale } from "./i18n/UiLocaleContext";
import { useNarrow } from "./layout";
import { BIBLE_COMPACT_TOOLS_MENU } from "./bible/bibleChromeLayout";
import {
  applyTheme,
  loadThemePref,
  saveThemePref,
  watchSystemTheme,
  type ThemePref,
} from "./theme";
import { syncNativeChrome } from "./nativeChrome";
import { scheduleIdleTask } from "./bible/power-governor/scheduler/idle.scheduler";
import {
  loadShellTab,
  saveShellTab,
  type ShellOverlay,
  type ShellTab,
} from "./shellNav";
import { useAiStudyAccess } from "./features/ai-study/data/aiStudyAccess";
import type { StudyConversation } from "./features/ai-study/data/conversationStore";

type AiPassage = Pick<
  StudyConversation,
  "bookId" | "chapterId" | "verses" | "versionId"
>;
import {
  isBibleTextVersionId,
  type BibleTextVersionId,
} from "./bible/bibleVersions";
import { languageForVersion, versionBadgeFor } from "./bible/readingScope";
import { applyPendingSwUpdate, subscribeSwUpdate } from "./swUpdateManager";
import { InstallBanner } from "./components/InstallBanner";

/* Ecrãs só de admin: chunks à parte, fora do arranque de quem lê. */
const AdminReadingPlansWorkspace = lazy(() =>
  import("./features/reading-plans/presentation/admin/AdminReadingPlansWorkspace").then(
    (m) => ({ default: m.AdminReadingPlansWorkspace }),
  ),
);
/* Secção Cartes: cartões de memorização e revisão espaçada. */
const FlashcardsScreen = lazy(() =>
  import("./features/flashcards/presentation/FlashcardsScreen").then((m) => ({
    default: m.FlashcardsScreen,
  })),
);
/* Texto em estatuto a partir do menu (texto livre). */
const ShareStatusEditor = lazy(() =>
  import("./components/ShareStatusEditor").then((m) => ({
    default: m.ShareStatusEditor,
  })),
);
/* Secção IA (histórico e dados): só para quem tem acesso à IA. */
const AiChatScreen = lazy(
  () => import("./features/ai-study/presentation/AiChatScreen"),
);
const EditorialAdminApp = lazy(() =>
  import("./features/editorial-auth/presentation/EditorialAdminApp").then(
    (m) => ({
      default: m.EditorialAdminApp,
    }),
  ),
);
import { PullToRelaunchIndicator } from "./components/PullToRelaunchIndicator";
import { useApkUpdate } from "./hooks/useApkUpdate";
import { usePwaInstall } from "./hooks/usePwaInstall";
import { bootPowerGovernor } from "./hooks/usePowerGovernor";
import { useAppReadiness } from "./context/AppReadinessContext";

type MarkPayload = {
  color: string;
  verses: number[];
  bookId: string;
  chapterId: string;
  bookTitle: string;
};

function isEditorialAdminRoute(): boolean {
  const hash = window.location.hash.replace(/^#/, "");
  return hash === "admin" || hash.startsWith("admin/");
}

export function App() {
  useEffect(() => bootPowerGovernor(), []);
  const { markShellReady, markContentReady } = useAppReadiness();
  const [editorialAdmin, setEditorialAdmin] = useState(() =>
    isEditorialAdminRoute(),
  );
  useEffect(() => {
    const onHash = () => setEditorialAdmin(isEditorialAdminRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useLayoutEffect(() => {
    if (!editorialAdmin) return;
    markShellReady();
    markContentReady();
  }, [editorialAdmin, markShellReady, markContentReady]);

  if (editorialAdmin) {
    return (
      <Suspense fallback={null}>
        <EditorialAdminApp
          onExit={() => {
            window.location.hash = "";
            setEditorialAdmin(false);
          }}
        />
      </Suspense>
    );
  }

  return <BiblosConsumerApp />;
}

function BiblosConsumerApp() {
  const narrow = useNarrow();
  const { t } = useUiLocale();
  const { markShellReady, markContentReady } = useAppReadiness();
  const { profile, refreshProfile, isAuthenticated, session, user, configured } =
    useConsumerAuth();
  const showAdminNav = isAuthenticated && isClevencodeAdminEmail(user?.email);
  const pwaInstall = usePwaInstall({ allowApkDownload: showAdminNav });
  const apkUpdate = useApkUpdate({ enabled: showAdminNav });
  const [tab, setTab] = useState<ShellTab>(() => loadShellTab());
  const [bibleMounted, setBibleMounted] = useState(
    () => loadShellTab() === "bible",
  );
  const [navHidden, setNavHidden] = useState(false);
  const [themePref, setThemePref] = useState<ThemePref>(() => loadThemePref());
  const [bibleFocusRef, setBibleFocusRef] = useState<string | null>(null);
  const [bibleFocusVersion, setBibleFocusVersion] =
    useState<BibleTextVersionId | null>(null);
  const [bibleFocusSeq, setBibleFocusSeq] = useState(0);
  const [activityTick, setActivityTick] = useState(0);
  /** Conta, IA ou admin — ecrã por cima das abas, aberto a partir do menu. */
  const [overlay, setOverlay] = useState<ShellOverlay | null>(null);
  const accountOpen = overlay === "account";
  const aiOpen = overlay === "ai";
  const adminOpen = overlay === "admin";
  const cardsOpen = overlay === "cards";
  /* « Texte » (editor em estatuto) abre por cima do ecrã atual, que fica
     visível e montado por baixo: não conta como ecrã do menu aberto. */
  const statusOpen = overlay === "status";
  const overlayOpen = overlay !== null && !statusOpen;
  const aiStudyAllowed = useAiStudyAccess();
  /** Abrir uma conversa do histórico IA: versículos a selecionar (aba Étude). */
  const [bibleFocusStudyVerses, setBibleFocusStudyVerses] = useState<
    readonly number[] | null
  >(null);
  const [workspacePlan, setWorkspacePlan] = useState<ReadingPlan | null>(null);
  const [workspaceJour, setWorkspaceJour] = useState<number | undefined>();
  const [workspaceResumeSeq, setWorkspaceResumeSeq] = useState(0);
  const [offlineToast, setOfflineToast] = useState(false);
  const [markSavedToast, setMarkSavedToast] = useState(false);
  const [swUpdatePending, setSwUpdatePending] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [signInVariant, setSignInVariant] = useState<"upgrade" | "soft_gate">(
    "upgrade",
  );
  const [showWelcomeOnboarding, setShowWelcomeOnboarding] = useState(false);
  const [authorizedMarkSeq, setAuthorizedMarkSeq] = useState(0);
  const [authorizedMark, setAuthorizedMark] = useState<MarkPayload | null>(
    null,
  );
  const [markQuotaHit, setMarkQuotaHit] = useState(() => isOverFreeMarkQuota());
  const pendingMarkRef = useRef<MarkPayload | null>(null);
  const offlineToastSeen = useRef(false);
  const shareBooted = useRef(false);
  const pendingPlanShareId = useRef<string | null>(null);
  const welcomeShownRef = useRef(false);
  /** Modal aberto sozinho (sem conta): fechar sem entrar conta como « Plus tard ». */
  const autoSignInRef = useRef(false);
  const signedInRef = useRef(false);

  /** Soft gate: após cota, guest precisa de conta — nunca durante boot auth. */
  const authReady = session.status !== "initializing";
  const requireAccountToMark = authReady && !isAuthenticated && markQuotaHit;

  /* Sem conta → modal de login sozinho (padrão One Tap): depois da leitura
     aparecer, uma vez por abertura, só com rede e sem nada por cima;
     « Plus tard » adia-o (data/signInPrompt). */
  const promptBusyRef = useRef(false);
  promptBusyRef.current = overlayOpen || signInOpen || showWelcomeOnboarding;
  useEffect(() => {
    if (!authReady) return;
    const input = () => ({
      configured,
      status: session.status,
      online: typeof navigator === "undefined" || navigator.onLine,
      busy: promptBusyRef.current,
    });
    if (!shouldAutoPromptSignIn(input())) return;
    let cancelled = false;
    let timer: number | undefined;
    afterBootContent(() => {
      timer = window.setTimeout(() => {
        if (cancelled || !shouldAutoPromptSignIn(input())) return;
        markAutoPromptShown();
        autoSignInRef.current = true;
        setSignInVariant("upgrade");
        setSignInOpen(true);
      }, AUTO_PROMPT_DELAY_MS);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [authReady, configured, session.status]);

  const bibleMode = tab === "bible";
  const bibleCompactTools = BIBLE_COMPACT_TOOLS_MENU && narrow && bibleMode;

  useEffect(() => subscribeSwUpdate(setSwUpdatePending), []);

  /** Antes do paint seguinte — shell conta como estável para hideSplash. */
  useLayoutEffect(() => {
    markShellReady();
  }, [markShellReady]);

  /*
   * O logo de arranque espera pelo 1.º capítulo só se o leitor é o ecrã
   * visível (ele avisa: markContentReady). Plan / conta / admin, ou sair do
   * leitor a meio da carga → liberta já.
   */
  const bibleReaderVisible = tab === "bible" && !overlayOpen;
  useLayoutEffect(() => {
    if (!bibleReaderVisible) markContentReady();
  }, [bibleReaderVisible, markContentReady]);

  useEffect(() => {
    if (tab === "bible") setBibleMounted(true);
    saveShellTab(tab);
  }, [tab]);

  useEffect(() => {
    const apply = () => void syncNativeChrome(applyTheme(themePref));
    apply();
    /* Com pref "system", a troca de tema do SO também atualiza as barras. */
    return watchSystemTheme(apply);
  }, [themePref]);

  useEffect(() => {
    if (shareBooted.current) return;
    shareBooted.current = true;
    const planId = consumePlanShareFromUrl();
    if (planId) {
      pendingPlanShareId.current = planId;
    }
    const ref = consumeShareRefFromUrl();
    if (ref) {
      setTab("bible");
      setBibleFocusRef(ref);
      setBibleFocusSeq((n) => n + 1);
    }
  }, []);

  useEffect(() => {
    function onOffline() {
      if (offlineToastSeen.current) return;
      offlineToastSeen.current = true;
      setOfflineToast(true);
      window.setTimeout(() => setOfflineToast(false), 4200);
    }
    window.addEventListener("offline", onOffline);
    return () => window.removeEventListener("offline", onOffline);
  }, []);

  useEffect(() => {
    if (!bibleMode) setNavHidden(false);
  }, [bibleMode]);

  /** Leitor aberto a partir da conversa IA: « Retourner à IA » no topo. */
  const [aiReturn, setAiReturn] = useState(false);

  const openBible = useCallback(
    (
      ref?: string,
      versionId?: BibleTextVersionId,
      studyVerses?: readonly number[],
      fromAi = false,
    ) => {
      setOverlay(null);
      setAiReturn(fromAi);
      if (ref) {
        setBibleFocusRef(ref);
        setBibleFocusVersion(versionId ?? null);
        setBibleFocusStudyVerses(studyVerses?.length ? studyVerses : null);
        setBibleFocusSeq((n) => n + 1);
      }
      setTab("bible");
    },
    [],
  );

  const { openPlanAtJour, planReading, clearPlan } = usePlanReadingSession({
    onNavigate: (ref) => openBible(ref),
  });

  const openPlanWorkspace = useCallback((plan: ReadingPlan) => {
    const flat = flattenPlanSteps(plan);
    const idx = resumeStepIndex(plan);
    setWorkspacePlan(plan);
    setWorkspaceJour(flat[idx]?.jour ?? flat[0]?.jour);
  }, []);

  const leavePlanWorkspace = useCallback(() => {
    startTransition(() => {
      setWorkspacePlan(null);
      setWorkspaceJour(undefined);
    });
  }, []);

  const returnFromPlanReading = useCallback(() => {
    startTransition(() => {
      const jour = clearPlan();
      if (typeof jour === "number") setWorkspaceJour(jour);
      setTab("plan");
      setWorkspaceResumeSeq((n) => n + 1);
    });
  }, [clearPlan]);

  /** X do leitor: sai do plano e volta ao hub (não ao workspace). */
  const exitPlanReadingToHub = useCallback(() => {
    startTransition(() => {
      clearPlan();
      leavePlanWorkspace();
      setTab("plan");
    });
  }, [clearPlan, leavePlanWorkspace]);

  const selectTab = useCallback(
    (next: ShellTab) => {
      setOverlay(null);
      if (next === "plan" && planReading) {
        const jour = clearPlan();
        if (typeof jour === "number") setWorkspaceJour(jour);
        setWorkspaceResumeSeq((n) => n + 1);
      }
      setTab(next);
    },
    [planReading, clearPlan],
  );

  const toggleOverlay = useCallback((next: ShellOverlay) => {
    /* Já de volta à IA pelo menu: o retorno no leitor deixa de fazer sentido. */
    if (next === "ai") setAiReturn(false);
    setOverlay((current) => (current === next ? null : next));
  }, []);

  /** Menu: overlays disponíveis (admin só com acesso). A IA abre pelo botão
   *  flutuante ✦ (AiFab), não pelo menu. */
  const availableOverlays = useMemo<ShellOverlay[]>(
    () => [
      "cards",
      "status",
      "account",
      ...(showAdminNav ? (["admin"] as const) : []),
    ],
    [showAdminNav],
  );

  /** Conversa de passagem (secção IA) → passagem no leitor, aba « Étude ». */
  const openAiPassage = useCallback(
    ({ bookId, chapterId, verses, versionId }: AiPassage) => {
      if (!bookId || !chapterId || !verses?.length) return;
      openBible(
        `${bookId}.${chapterId}.${Math.min(...verses)}`,
        isBibleTextVersionId(versionId) ? versionId : undefined,
        verses,
        true,
      );
    },
    [openBible],
  );

  const graphPaneBodyRef = useRef<HTMLDivElement>(null);

  /** Micro: fade/slide da tela ao escolher um destino no menu radial. */
  const bumpShellEnter = useCallback(() => {
    const el = graphPaneBodyRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.classList.remove("is-shell-enter");
    void el.offsetWidth;
    el.classList.add("is-shell-enter");
    const clear = () => el.classList.remove("is-shell-enter");
    el.addEventListener("animationend", clear, { once: true });
  }, []);

  useEffect(() => {
    /* Perdeu o acesso (sessão mudou): fecha o ecrã que deixou de existir. */
    setOverlay((current) =>
      current && current !== "account" && !availableOverlays.includes(current)
        ? null
        : current,
    );
  }, [availableOverlays]);

  useEffect(() => {
    const id = pendingPlanShareId.current;
    if (!id) return;

    function applyPlan(plan: ReadingPlan | undefined) {
      if (!plan) return false;
      pendingPlanShareId.current = null;
      openPlanWorkspace(plan);
      setOverlay(null);
      setTab("plan");
      return true;
    }

    const cached = loadPublishedPlansCache()?.plans.find((p) => p.id === id);
    if (applyPlan(cached)) return;

    let cancelled = false;
    void (async () => {
      await bootReadingPlansFirestore();
      if (cancelled) return;
      const again = loadPublishedPlansCache()?.plans.find((p) => p.id === id);
      if (!applyPlan(again)) {
        pendingPlanShareId.current = null;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [openPlanWorkspace]);

  /* Cartão « Plan créé » numa resposta da IA → separador Plans, nesse plano. */
  useEffect(
    () =>
      onOpenPlanRequest((id) => {
        const plan =
          getUserPlan(id) ?? loadPublishedPlansCache()?.plans.find((p) => p.id === id);
        if (!plan) return;
        openPlanWorkspace(plan);
        setOverlay(null);
        setTab("plan");
      }),
    [openPlanWorkspace],
  );

  /** Botão ✦: abre a IA (a última conversa). */
  const openAi = useCallback(() => {
    setAiReturn(false);
    bumpShellEnter();
    setOverlay("ai");
  }, [bumpShellEnter]);

  /** Volta à conversa IA (a conversa e o scroll ficam como estavam). */
  const returnToAi = useCallback(() => {
    setAiReturn(false);
    setOverlay("ai");
  }, []);

  useShellBackHandler({
    overlayOpen,
    onCloseOverlay: () => setOverlay(null),
    hasAppReturn: aiReturn && tab === "bible" && !overlayOpen,
    onAppReturn: returnToAi,
    hasPlanReading: Boolean(planReading),
    onReturnFromPlanReading: returnFromPlanReading,
    hasWorkspacePlan: Boolean(workspacePlan),
    onLeaveWorkspace: leavePlanWorkspace,
  });

  const startPlanReadingFromWorkspace = useCallback(
    (jour: number, passage?: string) => {
      if (!workspacePlan) return;
      setOverlay(null);
      openPlanAtJour(workspacePlan, jour, passage);
      setTab("bible");
    },
    [openPlanAtJour, workspacePlan],
  );

  const setTheme = useCallback(
    (pref: ThemePref) => {
      setThemePref(pref);
      saveThemePref(pref);
      track("theme.change", { pref }, profile.id);
      setActivityTick((n) => n + 1);
    },
    [profile.id],
  );

  function handleVerseMarked(payload: {
    color: string | null;
    verses: number[];
    bookId: string;
    chapterId: string;
    bookTitle: string;
  }) {
    const { color, verses } = payload;
    if (!verses.length) return;
    // Persistência + store: já feitos no leitor (`applyMarks`); o journal
    // grava em lote (idle), sem I/O no gesto.
    if (color) track("verse.mark", { color, verseCount: verses.length }, profile.id);
  }

  function authorizeMark(payload: MarkPayload) {
    setAuthorizedMark(payload);
    setAuthorizedMarkSeq((value) => value + 1);
    setTab("bible");
  }

  function requestAccountForMark(payload: MarkPayload) {
    pendingMarkRef.current = payload;
    setSignInVariant("soft_gate");
    setSignInOpen(true);
  }

  function finishOnboarding(input: {
    firstName: string;
    lastName: string;
    preferredName: string;
  }) {
    completeOnboarding(input);
    refreshProfile();
    setShowWelcomeOnboarding(false);
  }

  function handleSignInClose() {
    setSignInOpen(false);
    if (autoSignInRef.current && !signedInRef.current) recordAutoPromptDismissed();
    autoSignInRef.current = false;
    signedInRef.current = false;
    // « Plus tard » après cote : ne pas appliquer la marque
    if (!isAuthenticated) {
      pendingMarkRef.current = null;
    }
  }

  function handleSignedIn() {
    signedInRef.current = true;
    const pendingMark = pendingMarkRef.current;
    pendingMarkRef.current = null;
    if (pendingMark) {
      authorizeMark(pendingMark);
      setMarkSavedToast(true);
      window.setTimeout(() => setMarkSavedToast(false), 3200);
    }
    setMarkQuotaHit(false);
    refreshProfile();
    const latest = loadOrCreateProfile();
    /* Só pede nome se ainda não houver nenhum (ex. Google sem displayName). */
    if (!isProfileOnboarded(latest) && !welcomeShownRef.current) {
      welcomeShownRef.current = true;
      setShowWelcomeOnboarding(true);
    }
  }

  /*
   * Marcar um versículo emite a revisão de forma síncrona, no meio do toque.
   * Re-renderizar aqui o App inteiro (leitor incluído) nesse instante trava o
   * scroll logo a seguir — quota e tick ficam para quando o browser estiver
   * ocioso, numa transição e agrupados (várias revisões → 1 render).
   */
  useEffect(() => {
    let cancel: (() => void) | null = null;
    const unsubscribe = subscribeVerseMarksRevision(() => {
      if (cancel) return;
      cancel = scheduleIdleTask(
        () => {
          cancel = null;
          const hit = isOverFreeMarkQuota();
          startTransition(() => {
            setMarkQuotaHit(hit);
            setActivityTick((n) => n + 1);
          });
        },
        { timeoutMs: 600 },
      );
    });
    return () => {
      cancel?.();
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    const pendingMark = pendingMarkRef.current;
    if (!pendingMark) return;
    pendingMarkRef.current = null;
    authorizeMark(pendingMark);
    setMarkQuotaHit(false);
  }, [isAuthenticated]);

  return (
    <div
      className={`app biblos-shell${
        narrow ? " is-narrow" : ""
      }${bibleMode ? " is-bible-mode" : ""}${bibleCompactTools ? " is-bible-compact-tools" : ""}`}
    >
      <a className="skip" href="#workspace">
        Aller au contenu
      </a>
      {showWelcomeOnboarding ? (
        <ProfileOnboarding
          initialFullName={profile.preferredName || ""}
          onComplete={finishOnboarding}
          onCancel={() => setShowWelcomeOnboarding(false)}
        />
      ) : null}
      <SignInModal
        open={signInOpen}
        variant={signInVariant}
        onClose={handleSignInClose}
        onSignedIn={handleSignedIn}
      />
      {offlineToast ? (
        <div className="offline-toast" role="status" aria-live="polite">
          <p>{t("toast.offline")}</p>
          <button
            type="button"
            className="offline-toast-dismiss"
            aria-label={t("common.close")}
            onClick={() => setOfflineToast(false)}
          >
            ×
          </button>
        </div>
      ) : null}
      {markSavedToast ? (
        <div className="offline-toast" role="status" aria-live="polite">
          <p>{t("toast.markSaved")}</p>
          <button
            type="button"
            className="offline-toast-dismiss"
            aria-label={t("common.close")}
            onClick={() => setMarkSavedToast(false)}
          >
            ×
          </button>
        </div>
      ) : null}
      {swUpdatePending && !bibleMode ? (
        <div className="sw-update-banner" role="status" aria-live="polite">
          <div className="sw-update-banner-copy">
            <p className="sw-update-banner-title">{t("swUpdate.title")}</p>
            <p className="sw-update-banner-meta">{t("swUpdate.lead")}</p>
          </div>
          <button
            type="button"
            className="sw-update-banner-cta"
            onClick={() => void applyPendingSwUpdate()}
          >
            {t("swUpdate.cta")}
          </button>
        </div>
      ) : null}
      {!swUpdatePending && showAdminNav && apkUpdate.available && !bibleMode ? (
        <div className="sw-update-banner" role="status" aria-live="polite">
          <div className="sw-update-banner-copy">
            <p className="sw-update-banner-title">{t("swUpdate.title")}</p>
            <p className="sw-update-banner-meta">{t("swUpdate.lead")}</p>
          </div>
          <button
            type="button"
            className="sw-update-banner-cta"
            disabled={apkUpdate.busy}
            onClick={() => void apkUpdate.update()}
          >
            {apkUpdate.busy ? t("pwaInstall.busy") : t("swUpdate.cta")}
          </button>
          <button
            type="button"
            className="sw-update-banner-dismiss"
            aria-label={t("auth.later")}
            disabled={apkUpdate.busy}
            onClick={apkUpdate.dismiss}
          >
            ×
          </button>
        </div>
      ) : null}
      {!swUpdatePending && !apkUpdate.available && !bibleMode ? (
        <InstallBanner install={pwaInstall} />
      ) : null}
      {/* Puxar no topo para relançar — igual no navegador, PWA e APK. */}
      <PullToRelaunchIndicator />

      <main
        id="workspace"
        className={`workspace${narrow ? " is-mobile-vista" : ""}`}
      >
        <div className="note-shell">
          <div className="note-shell-main">
            <section className="graph-pane" aria-label={t("shell.nav")}>
              <div ref={graphPaneBodyRef} className="graph-pane-body">
                {accountOpen ? (
                  <div
                    id="panel-account"
                    role="region"
                    aria-labelledby="shell-label-account"
                    className="pane-body account-shell-panel"
                  >
                    <ProfileSettingsPanel
                      active={accountOpen}
                      activityTick={activityTick}
                      appUpdates={{
                        pwaInstall,
                        apkUpdate,
                        swUpdatePending,
                      }}
                      onRequestSignIn={() => {
                        setSignInVariant("upgrade");
                        setSignInOpen(true);
                      }}
                    />
                  </div>
                ) : null}
                {adminOpen ? (
                  <div
                    id="panel-admin"
                    role="region"
                    aria-labelledby="shell-label-admin"
                    className="pane-body account-shell-panel admin-shell-panel"
                  >
                    <Suspense fallback={null}>
                      <AdminReadingPlansWorkspace
                        embedded
                        userEmail={user?.email ?? null}
                      />
                    </Suspense>
                  </div>
                ) : null}
                {aiOpen ? (
                  <div
                    id="panel-ai"
                    role="region"
                    aria-labelledby="shell-label-ai"
                    className="pane-body account-shell-panel"
                  >
                    <Suspense fallback={null}>
                      <AiChatScreen
                        active={aiOpen}
                        onOpenRef={(usfm) =>
                          openBible(usfm, undefined, undefined, true)
                        }
                        onOpenPassage={openAiPassage}
                        onExit={() => selectTab("bible")}
                      />
                    </Suspense>
                  </div>
                ) : null}
                {cardsOpen ? (
                  <div
                    id="panel-cards"
                    role="region"
                    aria-labelledby="shell-label-cards"
                    className="pane-body account-shell-panel"
                  >
                    <Suspense fallback={null}>
                      <FlashcardsScreen
                        active={cardsOpen}
                        onOpenRef={(usfm, versionId) =>
                          openBible(usfm, versionId as BibleTextVersionId)
                        }
                        onExit={() => setOverlay(null)}
                      />
                    </Suspense>
                  </div>
                ) : null}
                <PlanDiscoverPanel
                  active={tab === "plan" && !overlayOpen}
                  workspacePlan={workspacePlan}
                  workspaceJour={workspaceJour}
                  workspaceResumeSeq={workspaceResumeSeq}
                  onOpenBible={() => selectTab("bible")}
                  onSelectPlan={openPlanWorkspace}
                  onLeaveWorkspace={leavePlanWorkspace}
                  onStartPlanReading={startPlanReadingFromWorkspace}
                  onMarkRead={() => {
                    setActivityTick((n) => n + 1);
                  }}
                  onRestartPlan={() => {
                    setActivityTick((n) => n + 1);
                  }}
                />
                <div
                  id="panel-bible"
                  role="region"
                  aria-labelledby="shell-label-bible"
                  hidden={!bibleMode || overlayOpen}
                  className="pane-body"
                >
                  {bibleMounted ? (
                    <BibleReaderView
                      initialRef="Jean 3.16"
                      themePref={themePref}
                      onSetTheme={setTheme}
                      focusRef={bibleFocusRef}
                      focusVersionId={bibleFocusVersion}
                      focusSeq={bibleFocusSeq}
                      focusStudyVerses={bibleFocusStudyVerses}
                      appReturn={
                        aiReturn && aiStudyAllowed
                          ? {
                              label: t("shell.ai"),
                              onReturn: returnToAi,
                              onDismiss: () => setAiReturn(false),
                            }
                          : null
                      }
                      active={bibleMode && !overlayOpen}
                      compactViewport={narrow}
                      planReading={
                        bibleMode && !overlayOpen ? planReading : null
                      }
                      onBack={planReading ? returnFromPlanReading : undefined}
                      onExitPlanToHub={
                        planReading ? exitPlanReadingToHub : undefined
                      }
                      requireAccountToMark={requireAccountToMark}
                      onRequestAccountToMark={requestAccountForMark}
                      authorizedMarkSeq={authorizedMarkSeq}
                      authorizedMark={authorizedMark}
                      onAuthorizedMarkConsumed={() => setAuthorizedMark(null)}
                      onVerseMarked={handleVerseMarked}
                      onBibleRead={(payload) => {
                        const versionId = payload.versionId ?? "s21";
                        const logged = recordBibleRead({
                          ...payload,
                          versionId,
                          language:
                            payload.language || languageForVersion(versionId),
                          versionBadge:
                            payload.versionBadge || versionBadgeFor(versionId),
                          localizedBookName: payload.localizedBookName,
                          userId: profile.id,
                        });
                        if (logged) setActivityTick((n) => n + 1);
                      }}
                      onReadingHistoryChange={() =>
                        setActivityTick((n) => n + 1)
                      }
                      onReadingChromeChange={narrow ? setNavHidden : undefined}
                      compactToolsMenu={bibleCompactTools}
                      allowApkDownload={showAdminNav}
                    />
                  ) : null}
                </div>
              </div>
            </section>
          </div>
          {/* Fora de .note-shell-main: scrim/radial não empilham dentro do main */}
          <AppShellNav
            active={tab}
            onSelect={selectTab}
            immersiveHidden={
              /* Ecrã do plano (não a leitura do plano: aí o pill Bible fica). */
              (Boolean(workspacePlan) && !bibleMode) ||
              (bibleMode && !overlayOpen && navHidden)
            }
            overlay={overlay}
            overlays={availableOverlays}
            onToggleOverlay={toggleOverlay}
            onOpenScreen={bumpShellEnter}
          />
          {/* IA: botão flutuante arrastável em todas as secções (o menu já não
              tem « IA »). Sai na própria IA e, na Bíblia, com um painel do
              leitor aberto (a navbar também sai). */}
          {aiStudyAllowed &&
          overlay !== "ai" &&
          !(bibleMode && !overlayOpen && navHidden) ? (
            <AiFab onOpen={openAi} />
          ) : null}
          {statusOpen ? (
            <Suspense fallback={null}>
              <ShareStatusEditor
                initialText=""
                title="Biblos"
                onClose={() => setOverlay(null)}
              />
            </Suspense>
          ) : null}
        </div>
      </main>
    </div>
  );
}
