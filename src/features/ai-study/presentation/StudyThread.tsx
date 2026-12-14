/**
 * Lista de trocas pergunta → resposta da IA, partilhada pela aba « Étude » do
 * leitor e pelo ecrã de conversa da secção IA: a pergunta fica sempre
 * visível; depois espera (skeleton), erro por código ou resposta com as
 * referências citadas no texto clicáveis e chips de referências navegáveis.
 */
import { forwardRef } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";
import type {
  StudyErrorCode,
  StudyRef,
  VerseStudyAnswer,
} from "../domain/types";
import type { StudyExchangeRecord } from "../data/conversationStore";
import { StudyLoading } from "./StudyLoading";
import { YvIcon } from "../../../components/YvIcon";
import { splitCitations } from "../domain/citations";

/** Uma troca da conversa. */
export type Exchange = {
  id: number;
  question: string;
  status: "pending" | "error" | "done";
  answer?: VerseStudyAnswer;
  code?: StudyErrorCode;
};

/** Mensagem por tipo de falha (FR/HT). */
const STUDY_ERROR_COPY: Record<StudyErrorCode, UiCopyKey> = {
  unavailable: "study.ai.err.unavailable",
  rate_limited: "study.ai.err.rateLimited",
  invalid: "study.ai.err.invalid",
  network: "study.ai.err.network",
  forbidden: "study.ai.err.forbidden",
  failed: "study.ai.error",
};

/**
 * Trocas guardadas → trocas da UI. Ids negativos: nunca colidem com os das
 * perguntas novas (contador a partir de 0).
 */
export function exchangesFromRecords(
  records: readonly StudyExchangeRecord[],
): Exchange[] {
  return records.map((item, index) => ({
    id: index - records.length,
    question: item.question,
    status: "done",
    answer: item.answer,
  }));
}

/** Contexto enviado à IA: trocas já respondidas, por ordem. */
export function answeredTurns(thread: readonly Exchange[]) {
  return thread.flatMap((item) =>
    item.status === "done" && item.answer
      ? [{ question: item.question, answer: item.answer.text }]
      : [],
  );
}

/** Próximo id livre para uma pergunta nova. */
export function nextExchangeId(thread: readonly Exchange[]): number {
  return thread.reduce((max, item) => Math.max(max, item.id + 1), 0);
}

/** Título de secção de um estudo completo (« 📖 Texte », « 💡 Synthèse »…). */
const SECTION_HEADING = /^\p{Extended_Pictographic}\uFE0F?\s\S[^\n]{0,46}$/u;

type Props = {
  thread: readonly Exchange[];
  onOpenRef: (usfm: string) => void;
  /** Troca falhada → pergunta outra vez (sem a reescrever). */
  onRetry: (exchange: Exchange) => void;
};

/** `ref` aponta para a última troca (scroll até à resposta nova). */
export const StudyThread = forwardRef<HTMLLIElement, Props>(
  function StudyThread({ thread, onOpenRef, onRetry }, lastRef) {
    const { t } = useUiLocale();

    const refChips = (refs: readonly StudyRef[]) =>
      refs.length ? (
        <ul className="ai-study-refs">
          {refs.map((ref) => (
            <li key={ref.usfm}>
              <button
                type="button"
                className="ai-study-ref"
                onClick={() => onOpenRef(ref.usfm)}
              >
                {ref.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null;

    return (
      <ol className="ai-study-thread" aria-live="polite">
        {thread.map((item, index) => (
          <li
            key={item.id}
            ref={index === thread.length - 1 ? lastRef : undefined}
            className="ai-study-exchange"
          >
            <p className="ai-study-question">{item.question}</p>
            {item.status === "pending" ? (
              <StudyLoading />
            ) : item.status === "error" ? (
              <div className="ai-study-error" role="alert">
                <p className="ai-study-muted">
                  {t(STUDY_ERROR_COPY[item.code ?? "failed"])}
                </p>
                {/* Sem acesso, repetir não adianta. */}
                {item.code === "forbidden" ? null : (
                  <button
                    type="button"
                    className="ai-study-retry"
                    onClick={() => onRetry(item)}
                  >
                    <YvIcon name="sync" opsz={20} />
                    {t("study.ai.retry")}
                  </button>
                )}
              </div>
            ) : item.answer ? (
              <div className="ai-study-answer">
                {item.answer.text.split(/\n{2,}/).map((paragraph, i) => (
                  <p
                    key={i}
                    className={
                      SECTION_HEADING.test(paragraph)
                        ? "ai-study-heading"
                        : undefined
                    }
                  >
                    {splitCitations(paragraph, item.answer!.refs).map(
                      (segment, j) =>
                        segment.kind === "ref" ? (
                          <button
                            key={j}
                            type="button"
                            className="ai-study-cite"
                            onClick={() => onOpenRef(segment.usfm)}
                          >
                            {segment.text}
                          </button>
                        ) : (
                          segment.text
                        ),
                    )}
                  </p>
                ))}
                {refChips(item.answer.refs)}
              </div>
            ) : null}
          </li>
        ))}
      </ol>
    );
  },
);
