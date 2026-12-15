/**
 * Uma pergunta à IA, do pedido ao fim — partilhado pela aba « Étude » e pelo
 * ecrã de conversa: regista a geração (botão « parar »), mostra o texto em
 * streaming agrupado (no máximo a cada ~40 ms) e resolve a troca:
 * resposta completa · parada (fica o texto já escrito) · erro por código.
 *
 * Texto já gerado nunca se apaga:
 * - falha a meio (rede, servidor): o texto recebido fica, marcado incompleto,
 *   com o erro e « Réessayer » por baixo;
 * - nova tentativa (`keep` = resposta parcial anterior): continua visível até
 *   chegar texto novo; se esta também falhar sem texto, volta a ser a parcial.
 * Rede e servidor antes do 1.º texto (`domain/retryPolicy`):
 * - sem rede: a pergunta fica « en attente du réseau » (fila offline) e parte
 *   sozinha quando a rede volta; « parar » cancela;
 * - falha transitória (rede, ocupado, limite): até 2 novas tentativas
 *   automáticas, com espera exponencial + jitter ou o `Retry-After` do
 *   servidor, visível (« Nouvelle tentative dans 3 s… »);
 * depois do 1.º texto nunca se repete sozinho (o texto fica + « Réessayer »).
 * Sem texto novo durante SLOW_MS: `slow` (« Cela prend plus de temps… »).
 * Com `record`, a troca (já gravada no pedido como « pending ») é completada
 * no histórico com o mesmo resultado. Devolve a resposta (ou null).
 */
import {
  StudyServiceError,
  studyErrorCode,
  type StudyErrorCode,
  type StudyStreamOptions,
  type VerseStudyAnswer,
} from "../domain/types";
import { answerFromText, normalizeAnswerText } from "../domain/answerText";
import { isOffline, retryDelay, waitForOnline } from "../domain/retryPolicy";
import {
  beginGeneration,
  endGeneration,
  restoreDraft,
  streamBatcher,
} from "../data/studyGeneration";
import { updateExchange } from "../data/conversationStore";
import type { Exchange } from "./StudyThread";

/** Troca gravada no histórico: conversa + chave. */
export type ExchangeRecordRef = { conversationId: string; key: string };

/** Sem texto novo durante este tempo: aviso de demora (rede ou modelo: o cliente não distingue). */
export const SLOW_MS = 8_000;
/** Esperas seguidas pela rede numa só pergunta (rede que vai e vem). */
const MAX_OFFLINE_WAITS = 5;

type RunOptions = {
  record?: ExchangeRecordRef;
  /** Resposta parcial de uma tentativa anterior (nunca se perde). */
  keep?: VerseStudyAnswer;
  /** Pergunta: se o pedido falhar, volta ao campo da barra. */
  question?: string;
};

/** Escala das esperas entre tentativas (1 na app; testes encurtam-na). */
let retryTimeScale = 1;

/** Testes: mesmas tentativas e ordem, sem segundos reais. A app nunca o chama. */
export function setRetryTimeScale(scale: number): void {
  retryTimeScale = scale;
}

/** Espera `ms`, ou acaba logo se `signal` abortar. */
function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms * retryTimeScale);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done, { once: true });
  });
}

export async function runStudyExchange(
  scope: string,
  call: (options: StudyStreamOptions) => Promise<VerseStudyAnswer>,
  update: (patch: Partial<Exchange>) => void,
  { record, keep, question }: RunOptions = {},
): Promise<VerseStudyAnswer | null> {
  /* Ecrã primeiro, histórico a seguir (já coincide com o ecrã). */
  const persist = (patch: Parameters<typeof updateExchange>[2]) => {
    if (record) updateExchange(record.conversationId, record.key, patch);
  };
  const signal = beginGeneration(scope);
  let raw = "";
  let slow = false;
  let slowTimer: ReturnType<typeof setTimeout> | undefined;
  const watchSlow = () => {
    clearTimeout(slowTimer);
    slowTimer = setTimeout(() => {
      slow = true;
      update({ slow: true });
    }, SLOW_MS);
  };
  const frame = streamBatcher((text) =>
    update({
      status: "streaming",
      slow: false,
      answer: { text: normalizeAnswerText(text), refs: [] },
    }),
  );
  const options: StudyStreamOptions = {
    signal,
    onText: (text) => {
      raw = text;
      if (slow) slow = false;
      watchSlow();
      frame.push(text);
    },
    /* Sinal de vida sem texto (a IA raciocina): não é demora — o aviso
       « lento » fica só para quando nada chega de todo. */
    onActivity: () => {
      if (slow) {
        slow = false;
        update({ slow: false });
      }
      watchSlow();
    },
  };
  /** Texto que fica no ecrã quando a geração acaba sem resposta completa. */
  const partial = (): VerseStudyAnswer | undefined => {
    const fromRaw = answerFromText(raw, true);
    if (fromRaw.text) return fromRaw;
    return keep?.text ? { ...keep, stopped: true } : undefined;
  };

  /** Pausa visível (sem aviso de demora durante a espera). */
  const pause = async (wait: Exchange["wait"], until: Promise<void>) => {
    clearTimeout(slowTimer);
    update({ wait, slow: false });
    await until;
    update({ wait: undefined });
    watchSlow();
  };
  let retries = 0;
  let offlineWaits = 0;
  try {
    let answer: VerseStudyAnswer;
    for (;;) {
      if (isOffline() && offlineWaits < MAX_OFFLINE_WAITS) {
        offlineWaits += 1;
        await pause({ reason: "offline" }, waitForOnline(signal));
        if (signal.aborted) throw new DOMException("Arrêté", "AbortError");
      }
      watchSlow();
      try {
        answer = await call(options);
        break;
      } catch (error) {
        if (signal.aborted || raw) throw error;
        /* Caiu a rede: espera por ela (não gasta as novas tentativas). */
        if (
          studyErrorCode(error) === "network" &&
          isOffline() &&
          offlineWaits < MAX_OFFLINE_WAITS
        ) {
          continue;
        }
        const delay = retryDelay(error, retries);
        if (delay == null) throw error;
        retries += 1;
        await pause(
          { reason: "retry", until: Date.now() + delay },
          wait(delay, signal),
        );
        if (signal.aborted) throw error;
      }
    }
    frame.cancel();
    update({ status: "done", slow: false, answer });
    persist({ answer });
    return answer;
  } catch (error) {
    frame.cancel();
    const kept = partial();
    if (signal.aborted) {
      if (kept) {
        update({ status: "done", slow: false, answer: kept });
        persist({ answer: kept });
        return kept;
      }
      update({
        status: "stopped",
        slow: false,
        wait: undefined,
        answer: undefined,
      });
      persist({ status: "stopped" });
      return null;
    }
    const code: StudyErrorCode = studyErrorCode(error);
    /* Falha com texto já escrito: o texto fica (incompleto) com o erro. */
    const retryAt =
      error instanceof StudyServiceError && error.retryAfterMs
        ? Date.now() + error.retryAfterMs
        : undefined;
    update({
      status: "error",
      code,
      slow: false,
      wait: undefined,
      answer: kept,
      ...(retryAt ? { retryAt } : {}),
    });
    if (question) restoreDraft(scope, question);
    persist({
      status: "error",
      code,
      ...(kept ? { answer: kept } : {}),
      ...(retryAt ? { retryAt } : {}),
    });
    return null;
  } finally {
    clearTimeout(slowTimer);
    endGeneration(scope, signal);
  }
}
