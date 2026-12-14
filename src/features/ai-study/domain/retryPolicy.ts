/**
 * Política de novas tentativas automáticas de um pedido à IA (antes de
 * qualquer texto — depois do 1.º texto nunca se repete sozinho):
 * - só falhas transitórias: rede, serviço ocupado (502/503/504), limite
 *   (429) e falha genérica do servidor; nunca acesso/pedido inválido;
 * - `Retry-After` do servidor manda (ele sabe quando o limite abre);
 *   sem ele, espera exponencial com « jitter » (para muitos clientes não
 *   voltarem todos ao mesmo tempo) e com teto;
 * - no máximo MAX_AUTO_RETRIES; uma espera maior que MAX_WAIT_MS não se
 *   faz sozinha — vira erro com o tempo indicado ao leitor.
 * Sem rede (`navigator.onLine` falso) não conta: a pergunta espera pela
 * rede (fila offline) e parte quando ela volta.
 * Padrões: AWS Well-Architected REL05-BP03 (backoff + jitter + limite),
 * RFC 9110 § 10.2.3 (Retry-After).
 */
import { StudyServiceError, type StudyErrorCode } from "./types";

export const MAX_AUTO_RETRIES = 2;
/** Base da espera exponencial (1.ª ≈ 0,75–1,5 s; 2.ª ≈ 1,5–3 s). */
export const RETRY_BASE_MS = 1_500;
/** Mais do que isto, o leitor decide (erro com o tempo). */
export const MAX_WAIT_MS = 20_000;

const TRANSIENT: ReadonlySet<StudyErrorCode> = new Set([
  "network",
  "busy",
  "rate_limited",
  "failed",
]);

export function isTransient(code: StudyErrorCode): boolean {
  return TRANSIENT.has(code);
}

/** `Retry-After` (segundos ou data HTTP) → ms; inválido → undefined. */
export function parseRetryAfter(
  value: string | null | undefined,
  now = Date.now(),
): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

/**
 * Espera antes da tentativa `attempt` (0 = a 1.ª nova tentativa) ou null
 * se não se deve tentar sozinho.
 */
export function retryDelay(
  error: unknown,
  attempt: number,
  random: () => number = Math.random,
): number | null {
  const code: StudyErrorCode =
    error instanceof StudyServiceError ? error.code : "failed";
  if (!isTransient(code) || attempt >= MAX_AUTO_RETRIES) return null;
  const hinted =
    error instanceof StudyServiceError ? error.retryAfterMs : undefined;
  /* « Equal jitter »: metade fixa + metade aleatória do degrau exponencial. */
  const step = RETRY_BASE_MS * 2 ** attempt;
  const delay = hinted ?? Math.round(step / 2 + (random() * step) / 2);
  return delay > MAX_WAIT_MS ? null : delay;
}

/** Sem rede segundo o aparelho (WebView/browser). */
export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Resolve quando a rede volta (evento `online`) ou o pedido é parado. */
export function waitForOnline(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (!isOffline() || signal.aborted || typeof window === "undefined") {
      resolve();
      return;
    }
    const done = () => {
      window.removeEventListener("online", done);
      signal.removeEventListener("abort", done);
      resolve();
    };
    window.addEventListener("online", done);
    signal.addEventListener("abort", done, { once: true });
  });
}
