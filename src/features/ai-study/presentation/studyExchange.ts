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
 * Falha de rede antes do 1.º texto: uma nova tentativa automática (o pedido
 * ainda não produziu nada; padrão « retry com espera »). Sem texto novo
 * durante SLOW_MS: `slow` (« Cela prend plus de temps… »), sem cancelar.
 * Com `record`, a troca (já gravada no pedido como « pending ») é completada
 * no histórico com o mesmo resultado. Devolve a resposta (ou null).
 */
import {
  studyErrorCode,
  type StudyErrorCode,
  type StudyStreamOptions,
  type VerseStudyAnswer,
} from "../domain/types";
import { answerFromText, normalizeAnswerText } from "../domain/answerText";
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
/** Espera antes da nova tentativa automática (falha de rede sem texto). */
export const AUTO_RETRY_MS = 1_500;

type RunOptions = {
  record?: ExchangeRecordRef;
  /** Resposta parcial de uma tentativa anterior (nunca se perde). */
  keep?: VerseStudyAnswer;
  /** Pergunta: se o pedido falhar, volta ao campo da barra. */
  question?: string;
};

/** Espera `ms`, ou acaba logo se `signal` abortar. */
function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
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
  };
  /** Texto que fica no ecrã quando a geração acaba sem resposta completa. */
  const partial = (): VerseStudyAnswer | undefined => {
    const fromRaw = answerFromText(raw, true);
    if (fromRaw.text) return fromRaw;
    return keep?.text ? { ...keep, stopped: true } : undefined;
  };

  watchSlow();
  try {
    let answer: VerseStudyAnswer;
    try {
      answer = await call(options);
    } catch (error) {
      if (
        signal.aborted ||
        raw ||
        studyErrorCode(error) !== "network"
      ) {
        throw error;
      }
      /* Rede caiu antes de qualquer texto: tentar outra vez, uma vez. */
      await wait(AUTO_RETRY_MS, signal);
      if (signal.aborted) throw error;
      watchSlow();
      answer = await call(options);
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
      update({ status: "stopped", slow: false, answer: undefined });
      persist({ status: "stopped" });
      return null;
    }
    const code: StudyErrorCode = studyErrorCode(error);
    /* Falha com texto já escrito: o texto fica (incompleto) com o erro. */
    update({ status: "error", code, slow: false, answer: kept });
    if (question) restoreDraft(scope, question);
    persist(kept ? { status: "error", code, answer: kept } : { status: "error", code });
    return null;
  } finally {
    clearTimeout(slowTimer);
    endGeneration(scope, signal);
  }
}
