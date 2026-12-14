/**
 * Uma pergunta à IA, do pedido ao fim — partilhado pela aba « Étude » e pelo
 * ecrã de conversa: regista a geração (botão « parar »), mostra o texto em
 * streaming no máximo uma vez por frame e resolve a troca:
 * resposta completa · parada (fica o texto já escrito) · erro por código.
 * Devolve a resposta a guardar no histórico (ou null).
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
import type { Exchange } from "./StudyThread";

export async function runStudyExchange(
  scope: string,
  call: (options: StudyStreamOptions) => Promise<VerseStudyAnswer>,
  update: (patch: Partial<Exchange>) => void,
): Promise<VerseStudyAnswer | null> {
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
    return answer;
  } catch (error) {
    frame.cancel();
    if (signal.aborted) {
      const partial = answerFromText(raw, true);
      if (partial.text) {
        update({ status: "done", answer: partial });
        return partial;
      }
      update({ status: "stopped", answer: undefined });
      return null;
    }
    update({ status: "error", code: studyErrorCode(error), answer: undefined });
    return null;
  } finally {
    endGeneration(scope, signal);
  }
}
