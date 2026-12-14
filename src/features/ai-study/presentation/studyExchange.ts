/**
 * Uma pergunta à IA, do pedido ao fim — partilhado pela aba « Étude » e pelo
 * ecrã de conversa: regista a geração (botão « parar »), mostra o texto em
 * streaming no máximo uma vez por frame e resolve a troca:
 * resposta completa · parada (fica o texto já escrito) · erro por código.
 * Com `record`, a troca (já gravada no pedido como « pending ») é completada
 * no histórico com o mesmo resultado. Devolve a resposta (ou null).
 */
import {
  studyErrorCode,
  type StudyStreamOptions,
  type VerseStudyAnswer,
} from "../domain/types";
import { answerFromText, normalizeAnswerText } from "../domain/answerText";
import {
  beginGeneration,
  endGeneration,
  frameThrottle,
} from "../data/studyGeneration";
import { updateExchange } from "../data/conversationStore";
import type { Exchange } from "./StudyThread";

/** Troca gravada no histórico: conversa + chave. */
export type ExchangeRecordRef = { conversationId: string; key: string };

export async function runStudyExchange(
  scope: string,
  call: (options: StudyStreamOptions) => Promise<VerseStudyAnswer>,
  update: (patch: Partial<Exchange>) => void,
  record?: ExchangeRecordRef,
): Promise<VerseStudyAnswer | null> {
  /* Ecrã primeiro, histórico a seguir (já coincide com o ecrã). */
  const persist = (patch: Parameters<typeof updateExchange>[2]) => {
    if (record) updateExchange(record.conversationId, record.key, patch);
  };
  const signal = beginGeneration(scope);
  let raw = "";
  const frame = frameThrottle((text) =>
    update({
      status: "streaming",
      answer: { text: normalizeAnswerText(text), refs: [] },
    }),
  );
  try {
    const answer = await call({
      signal,
      onText: (text) => {
        raw = text;
        frame.push(text);
      },
    });
    frame.cancel();
    update({ status: "done", answer });
    persist({ answer });
    return answer;
  } catch (error) {
    frame.cancel();
    if (signal.aborted) {
      const partial = answerFromText(raw, true);
      if (partial.text) {
        update({ status: "done", answer: partial });
        persist({ answer: partial });
        return partial;
      }
      update({ status: "stopped", answer: undefined });
      persist({ status: "stopped" });
      return null;
    }
    const code = studyErrorCode(error);
    update({ status: "error", code, answer: undefined });
    persist({ status: "error", code });
    return null;
  } finally {
    endGeneration(scope, signal);
  }
}
