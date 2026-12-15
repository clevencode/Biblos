/**
 * 📁 src/features/consumer-auth/data/signInPrompt.ts  (cliente)
 *
 * Modal de login automático para quem não tem sessão com conta (padrão
 * Google One Tap): aparece sozinho ao abrir a app, uma vez por abertura,
 * depois da leitura aparecer, só com rede e sem outro ecrã por cima.
 * « Plus tard » → espera crescente antes de voltar a aparecer sozinho
 * (COOLDOWN_DAYS: 1, 3, 7 dias…); entrar numa conta repõe tudo. O botão
 * « Se connecter » funciona sempre.
 */
import {
  persistLocalString,
  removePersistedString,
  STORAGE_PREF_KEYS,
} from "../../../services/storage/StorageAdapter";

const KEY = STORAGE_PREF_KEYS.signInPrompt;
const DAY = 24 * 60 * 60 * 1000;
/** Espera depois do 1.º, 2.º, 3.º+ « Plus tard » seguidos. */
export const COOLDOWN_DAYS = [1, 3, 7] as const;
/** Depois do 1.º ecrã: a leitura aparece antes do modal. */
export const AUTO_PROMPT_DELAY_MS = 1_500;

type State = { dismissals: number; lastDismissedAt: number };

function readState(): State {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<State> | null;
    const dismissals = Number(raw?.dismissals);
    const lastDismissedAt = Number(raw?.lastDismissedAt);
    return Number.isFinite(dismissals) && dismissals > 0 && Number.isFinite(lastDismissedAt)
      ? { dismissals: Math.floor(dismissals), lastDismissedAt }
      : { dismissals: 0, lastDismissedAt: 0 };
  } catch {
    return { dismissals: 0, lastDismissedAt: 0 };
  }
}

/** Quando o modal pode voltar a aparecer sozinho (ms; 0 = já). */
export function nextAutoPromptAt(): number {
  const { dismissals, lastDismissedAt } = readState();
  if (!dismissals) return 0;
  const days = COOLDOWN_DAYS[Math.min(dismissals, COOLDOWN_DAYS.length) - 1]!;
  return lastDismissedAt + days * DAY;
}

let shownThisLaunch = false;

export type AutoPromptInput = {
  /** Firebase configurado (sem ele não há login). */
  configured: boolean;
  /** Sessão: só « anonymous » / « offline_guest » não têm conta. */
  status: "initializing" | "offline_guest" | "anonymous" | "authenticated";
  online: boolean;
  /** Outro ecrã / modal aberto: não interromper. */
  busy: boolean;
  now?: number;
};

export function shouldAutoPromptSignIn({
  configured,
  status,
  online,
  busy,
  now = Date.now(),
}: AutoPromptInput): boolean {
  if (!configured || !online || busy || shownThisLaunch) return false;
  if (status !== "anonymous" && status !== "offline_guest") return false;
  return now >= nextAutoPromptAt();
}

/** O modal abriu sozinho: não volta nesta abertura da app. */
export function markAutoPromptShown(): void {
  shownThisLaunch = true;
}

/** « Plus tard » / fechar sem entrar no modal automático. */
export function recordAutoPromptDismissed(now = Date.now()): void {
  const { dismissals } = readState();
  persistLocalString(KEY, JSON.stringify({ dismissals: dismissals + 1, lastDismissedAt: now }));
}

/** Entrou numa conta: a espera recomeça do zero. */
export function resetAutoPrompt(): void {
  removePersistedString(KEY);
}

/** Testes: nova abertura da app. */
export function resetLaunchForTests(): void {
  shownThisLaunch = false;
}
