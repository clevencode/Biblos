/**
 * 📁 src/features/consumer-auth/data/lastAccount.ts  (cliente)
 *
 * Última conta usada neste aparelho (padrão « last used » / « Continuer en
 * tant que… »): depois de terminar a sessão, o ecrã de login reconhece a
 * conta e oferece-a em primeiro lugar (no web, o Google abre já nessa conta
 * com `login_hint`). Só neste aparelho — nunca sincronizado nem enviado; o
 * leitor esquece-a com « Oublier » e sai ao apagar a conta.
 */
import {
  persistLocalString,
  removePersistedString,
  STORAGE_PREF_KEYS,
} from "../../../services/storage/StorageAdapter";

const KEY = STORAGE_PREF_KEYS.lastAccount;
const EVENT = "biblos-last-account";

export type LastAccount = {
  method: "google";
  email: string;
  name?: string;
  photo?: string;
  /** Último login (ISO). */
  at: string;
};

type Signed = {
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  isAnonymous: boolean;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+$/;

export function readLastAccount(): LastAccount | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<LastAccount> | null;
    if (!raw || raw.method !== "google" || typeof raw.email !== "string" || !EMAIL_RE.test(raw.email))
      return null;
    return {
      method: "google",
      email: raw.email,
      ...(typeof raw.name === "string" && raw.name.trim() ? { name: raw.name.trim() } : {}),
      ...(typeof raw.photo === "string" && raw.photo.startsWith("https://") ? { photo: raw.photo } : {}),
      at: typeof raw.at === "string" ? raw.at : "",
    };
  } catch {
    return null;
  }
}

function emit() {
  try {
    window.dispatchEvent(new CustomEvent(EVENT));
  } catch {
    /* ignore */
  }
}

/** Sessão com conta (não anónima): passa a ser a última conta usada. */
export function rememberAccount(user: Signed, now = new Date()): void {
  if (user.isAnonymous || !user.email || !EMAIL_RE.test(user.email)) return;
  const prev = readLastAccount();
  const next: LastAccount = {
    method: "google",
    email: user.email,
    ...(user.displayName?.trim() ? { name: user.displayName.trim() } : {}),
    ...(user.photoURL?.startsWith("https://") ? { photo: user.photoURL } : {}),
    at: now.toISOString(),
  };
  /* Mesma conta, mesmo dia: não reescreve (cada arranque passa por aqui). */
  if (
    prev &&
    prev.email === next.email &&
    prev.name === next.name &&
    prev.photo === next.photo &&
    prev.at.slice(0, 10) === next.at.slice(0, 10)
  )
    return;
  persistLocalString(KEY, JSON.stringify(next));
  emit();
}

/** « Ce n'est pas vous ? » / conta apagada: esquece-a neste aparelho. */
export function forgetLastAccount(): void {
  removePersistedString(KEY);
  emit();
}

export function subscribeLastAccount(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
