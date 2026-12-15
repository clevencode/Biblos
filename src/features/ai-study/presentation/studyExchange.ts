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
 *
 * « Continuer » (`continueFrom` = resposta cortada): o texto novo junta-se
 * ao já escrito na MESMA troca — no streaming, no fim, ao parar e se falhar
 * (falha sem texto novo → fica a resposta como estava, com o erro).
 *
 * Entre aparelhos: enquanto gera, o canal ao vivo (documento pequeno, à
 * parte do histórico) recebe o texto já escrito a cada HEARTBEAT_MS, só se
 * mudou; sem texto novo, só um sinal de vida a cada BEAT_IDLE_MS; com
 * « Économie de données », nunca o texto. Os outros aparelhos mostram
 * « en cours sur un autre appareil » com esse texto. O histórico (grande)
 * só é escrito no pedido e no fim.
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
import { joinContinuation } from "../domain/studyIntent";
import {
  beginGeneration,
  endGeneration,
  restoreDraft,
  streamBatcher,
} from "../data/studyGeneration";
import { HEARTBEAT_MS, updateExchange } from "../data/conversationStore";
import { endLive, publishLive, saveDataOn } from "../data/liveGenerations";
import type { Exchange } from "./StudyThread";

/** Troca gravada no histórico: conversa + chave. */
export type ExchangeRecordRef = { conversationId: string; key: string };

/** Sem texto novo durante este tempo: aviso de demora (rede ou modelo: o cliente não distingue). */
export const SLOW_MS = 8_000;
/** Sem texto novo: sinal de vida no histórico só a cada isto (menos envios). */
const BEAT_IDLE_MS = 15_000;
/** Esperas seguidas pela rede numa só pergunta (rede que vai e vem). */
const MAX_OFFLINE_WAITS = 5;

type RunOptions = {
  record?: ExchangeRecordRef;
  /** Resposta parcial de uma tentativa anterior (nunca se perde). */
  keep?: VerseStudyAnswer;
  /** Pergunta: se o pedido falhar, volta ao campo da barra. */
  question?: string;
  /** Resposta cortada a continuar: o texto novo junta-se a ela. */
  continueFrom?: VerseStudyAnswer;
};

/** Continuação concluída → resposta única (citações de todo o texto). */
function continuedAnswer(
  before: VerseStudyAnswer,
  after: VerseStudyAnswer,
): VerseStudyAnswer {
  const joined = answerFromText(
    joinContinuation(before.text, after.text),
    Boolean(after.stopped),
  );
  return {
    ...joined,
    ...(after.suggestions?.length ? { suggestions: after.suggestions } : {}),
    ...(after.truncated ? { truncated: true } : {}),
  };
}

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
  { record, keep, question, continueFrom }: RunOptions = {},
): Promise<VerseStudyAnswer | null> {
  /** Texto a mostrar: o já escrito (se continuar) + o que chega. */
  const shown = (text: string) =>
    continueFrom ? joinContinuation(continueFrom.text, text) : text;
  /* Continuar: o texto já escrito fica até chegar o novo. */
  if (continueFrom) keep = continueFrom;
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
      answer: { text: normalizeAnswerText(shown(text)), refs: [] },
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
    if (fromRaw.text) {
      return continueFrom
        ? answerFromText(joinContinuation(continueFrom.text, fromRaw.text), true)
        : fromRaw;
    }
    /* Continuação sem texto novo: a resposta fica como estava. */
    if (continueFrom) return continueFrom;
    return keep?.text ? { ...keep, stopped: true } : undefined;
  };

  /* Canal ao vivo para os outros aparelhos (só trocas gravadas). */
  let beatText = continueFrom?.text ?? keep?.text ?? "";
  let beatAt = 0;
  const beat = () => {
    if (!record) return;
    const now = Date.now();
    const text = raw && !saveDataOn() ? normalizeAnswerText(shown(raw)) : "";
    const changed = Boolean(text) && text !== beatText;
    if (!changed && now - beatAt < BEAT_IDLE_MS) return;
    if (changed) beatText = text;
    beatAt = now;
    publishLive({
      conversationId: record.conversationId,
      key: record.key,
      ...(beatText && !saveDataOn() ? { text: beatText } : {}),
    });
  };
  beat();
  const beatTimer = record ? setInterval(beat, HEARTBEAT_MS) : undefined;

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
    /* Continuação: nunca abre um assunto novo (o nó é o da pergunta). */
    if (continueFrom) answer = continuedAnswer(continueFrom, answer);
    update({ status: "done", slow: false, continuing: false, answer });
    persist({ answer });
    return answer;
  } catch (error) {
    frame.cancel();
    const kept = partial();
    if (signal.aborted) {
      if (kept) {
        update({ status: "done", slow: false, continuing: false, answer: kept });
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
      continuing: false,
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
    clearInterval(beatTimer);
    if (record) endLive(record.key);
    endGeneration(scope, signal);
  }
}
