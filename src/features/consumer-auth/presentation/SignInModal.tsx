import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { YvIcon } from "../../../components/YvIcon";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { useConsumerAuth } from "./hooks/useConsumerAuth";
import { mapAuthErrorToMessage } from "./mapAuthErrorToMessage";
import {
  forgetLastAccount,
  readLastAccount,
  subscribeLastAccount,
  type LastAccount,
} from "../data/lastAccount";

/** Snapshot estável (useSyncExternalStore compara por referência). */
let lastSnapshot: { raw: string; value: LastAccount | null } = { raw: "", value: null };
function lastAccountSnapshot(): LastAccount | null {
  const value = readLastAccount();
  const raw = JSON.stringify(value);
  if (raw !== lastSnapshot.raw) lastSnapshot = { raw, value };
  return lastSnapshot.value;
}

/** Avatar da última conta: foto do Google ou a inicial (sem rede / erro). */
function AccountAvatar({ account }: { account: LastAccount }) {
  const [failed, setFailed] = useState(false);
  const initial = (account.name ?? account.email).trim().charAt(0).toUpperCase();
  return account.photo && !failed ? (
    <img
      className="auth-last-avatar"
      src={account.photo}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <span className="auth-last-avatar is-initial" aria-hidden="true">
      {initial}
    </span>
  );
}

type SignInModalProps = {
  open: boolean;
  title?: string;
  lead?: string;
  /** Soft gate après cote de marques. */
  variant?: "upgrade" | "soft_gate";
  onClose: () => void;
  onSignedIn?: () => void;
};

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Auth público (consumer): Google only.
 * Admin (#admin) permanece e-mail/senha em editorial-auth.
 * Última conta deste aparelho (padrão « last used »): cartão com a conta e
 * « Continuer en tant que … » em primeiro lugar (web: Google abre já nessa
 * conta), « Utiliser un autre compte » e « Oublier » (só neste aparelho).
 */
export function SignInModal({
  open,
  title,
  lead,
  variant = "upgrade",
  onClose,
  onSignedIn,
}: SignInModalProps) {
  const { t } = useUiLocale();
  const { signInWithGoogle, error, clearError } = useConsumerAuth();
  const titleId = useId();
  const leadId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const googleBtnRef = useRef<HTMLButtonElement>(null);
  const busyRef = useRef(false);
  const lastAccount = useSyncExternalStore(
    subscribeLastAccount,
    lastAccountSnapshot,
    () => null,
  );
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [offline, setOffline] = useState(
    () => typeof navigator !== "undefined" && !navigator.onLine,
  );

  busyRef.current = busy;

  useEffect(() => {
    if (!open) return;

    const prev =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    restoreFocusRef.current = prev;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    setLocalError(null);
    setBusy(false);
    clearError();

    const focusTimer = window.requestAnimationFrame(() => {
      googleBtnRef.current?.focus();
    });

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (busyRef.current) return;
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const root = cardRef.current;
      if (!root) return;
      const nodes = root.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!nodes.length) return;
      const first = nodes[0]!;
      const last = nodes[nodes.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function syncOnline() {
      setOffline(!navigator.onLine);
    }
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
      document.body.style.overflow = prevOverflow;
      const restore = restoreFocusRef.current;
      restoreFocusRef.current = null;
      if (restore && document.contains(restore)) {
        restore.focus();
      }
    };
  }, [open, onClose, clearError]);

  if (!open) return null;

  const resolvedTitle =
    title ??
    (variant === "soft_gate" ? t("auth.titleSoftGate") : t("auth.titleUpgrade"));
  const resolvedLead =
    lead ??
    (variant === "soft_gate" ? t("auth.leadSoftGate") : t("auth.leadUpgrade"));

  const displayError = localError || error;

  function requestClose() {
    if (busyRef.current) return;
    onClose();
  }

  async function finishOk() {
    onSignedIn?.();
    onClose();
  }

  async function handleGoogle(loginHint?: string) {
    if (busy) return;
    clearError();
    setLocalError(null);
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setLocalError(t("auth.offlineRequired"));
      return;
    }
    setBusy(true);
    try {
      await signInWithGoogle(loginHint ? { loginHint } : undefined);
      await finishOk();
    } catch (err) {
      setLocalError(mapAuthErrorToMessage(err) || t("auth.loginFailed"));
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="sign-in-modal" role="presentation">
      <button
        type="button"
        className="profile-onboarding-backdrop"
        aria-label={t("common.close")}
        disabled={busy}
        onClick={requestClose}
      />
      <div
        ref={cardRef}
        className="profile-onboarding-card sign-in-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={leadId}
      >
        <button
          type="button"
          className="sign-in-modal-close"
          aria-label={t("common.close")}
          disabled={busy}
          onClick={requestClose}
        >
          <YvIcon name="close" className="sign-in-modal-close-icon" />
        </button>

        <p className="profile-onboarding-brand">Biblos</p>
        <h2 id={titleId} className="profile-onboarding-title type-title">
          {resolvedTitle}
        </h2>
        <p id={leadId} className="profile-onboarding-lead muted">
          {resolvedLead}
        </p>
        {offline ? (
          <p className="profile-onboarding-warn" role="status">
            {t("auth.offlineRequired")}
          </p>
        ) : null}
        {displayError ? (
          <div className="profile-onboarding-error-block" role="alert">
            <p className="profile-onboarding-error-title">{t("auth.loginFailed")}</p>
            <p className="profile-onboarding-error">{displayError}</p>
          </div>
        ) : null}

        {lastAccount ? (
          <div className="auth-last-account">
            <AccountAvatar account={lastAccount} />
            <div className="auth-last-text">
              <p className="auth-last-label">{t("auth.lastUsed")}</p>
              {lastAccount.name ? (
                <p className="auth-last-name">{lastAccount.name}</p>
              ) : null}
              <p className="auth-last-email">{lastAccount.email}</p>
            </div>
            <button
              type="button"
              className="auth-last-forget"
              aria-label={t("auth.forgetAccount")}
              title={t("auth.forgetAccount")}
              disabled={busy}
              onClick={() => {
                forgetLastAccount();
                googleBtnRef.current?.focus();
              }}
            >
              <YvIcon name="close" opsz={20} />
            </button>
          </div>
        ) : null}

        <button
          ref={googleBtnRef}
          type="button"
          className="auth-google-btn"
          disabled={busy || offline}
          aria-busy={busy}
          onClick={() => void handleGoogle(lastAccount?.email)}
        >
          <span className="auth-google-icon" aria-hidden="true">
            <svg viewBox="0 0 48 48" width="20" height="20">
              <path
                fill="#FFC107"
                d="M43.611 20.083H42V20H24v8h11.303C33.654 32.657 29.083 36 24 36c-5.514 0-10-4.486-10-10s4.486-10 10-10c2.836 0 5.413 1.172 7.267 3.062l5.657-5.657C33.64 10.894 28.963 8 24 8 14.523 8 6.5 16.523 6.5 26S14.523 44 24 44c9.242 0 17-6.687 17-16 0-1.083-.117-2.134-.328-3.167z"
              />
              <path
                fill="#FF3D00"
                d="M6.306 14.691l6.571 4.819C14.655 16.108 18.961 13 24 13c2.836 0 5.413 1.172 7.267 3.062l5.657-5.657C33.64 10.894 28.963 8 24 8 16.318 8 9.656 13.337 6.306 20.691z"
              />
              <path
                fill="#4CAF50"
                d="M24 44c4.963 0 9.204-1.637 12.28-4.453l-5.688-4.805C29.083 36 24.514 32 24 32c-5.186 0-9.606-3.328-11.197-7.967l-6.52 5.02C8.5 39.556 15.682 44 24 44z"
              />
              <path
                fill="#1976D2"
                d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 5.688 4.805C36.504 39.203 44 34 44 26c0-1.083-.117-2.134-.328-3.167z"
              />
            </svg>
          </span>
          {busy
            ? t("common.loading")
            : lastAccount
              ? t("auth.continueAs", {
                  name: (lastAccount.name ?? lastAccount.email).split(/\s+/)[0]!,
                })
              : t("auth.google")}
        </button>

        {lastAccount ? (
          <button
            type="button"
            className="auth-other-account"
            disabled={busy || offline}
            onClick={() => void handleGoogle()}
          >
            {t("auth.otherAccount")}
          </button>
        ) : null}

        <button
          type="button"
          className="profile-onboarding-cancel"
          disabled={busy}
          onClick={requestClose}
        >
          {t("auth.later")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
