/**
 * Rodapé de uma resposta da IA: só o essencial —
 * - Copier (texto da resposta, citações incluídas);
 * - Régénérer (só a última resposta: pergunta outra vez, o texto atual fica
 *   esbatido até chegar o novo);
 * - 2–3 sugestões curtas de continuação (só na última resposta);
 * - nota discreta: versão bíblica da conversa e « réponse générée par IA ».
 */
import { useEffect, useState } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";
import { YvIcon } from "../../../components/YvIcon";
import { bibleVersionTitle } from "../../../bible/bibleVersions";
import { SCRIPTURE_PREFIX } from "../domain/answerText";
import type { VerseStudyAnswer } from "../domain/types";

/** Sugestões de continuação: rótulo curto → pergunta enviada. */
type FollowUp = { label: UiCopyKey; question: UiCopyKey };

const HISTORY: FollowUp = {
  label: "study.ai.follow.history",
  question: "study.ai.follow.historyQ",
};
const TRANSLATION: FollowUp = {
  label: "study.ai.follow.translation",
  question: "study.ai.follow.translationQ",
};
const TODAY: FollowUp = {
  label: "study.ai.follow.today",
  question: "study.ai.follow.todayQ",
};

/** Contextuais: « autre traduction » só quando a resposta cita versículos. */
export function followUpsFor(answer: VerseStudyAnswer): FollowUp[] {
  return answer.refs.length ? [HISTORY, TRANSLATION, TODAY] : [HISTORY, TODAY];
}

/** Texto para copiar: sem as marcas « > » das citações. */
export function answerPlainText(answer: VerseStudyAnswer): string {
  return answer.text
    .split(/\n{2,}/)
    .map((p) => (p.startsWith(SCRIPTURE_PREFIX) ? p.slice(SCRIPTURE_PREFIX.length) : p))
    .join("\n\n");
}

type Props = {
  answer: VerseStudyAnswer;
  versionId?: string;
  /** Última resposta: Régénérer e sugestões. */
  latest: boolean;
  onCopy: (text: string) => Promise<boolean>;
  onRegenerate: () => void;
  onFollowUp?: (question: string) => void;
};

export function AnswerActions({
  answer,
  versionId,
  latest,
  onCopy,
  onRegenerate,
  onFollowUp,
}: Props) {
  const { t } = useUiLocale();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className="ai-study-actions">
      <div className="ai-study-actions-row">
        <button
          type="button"
          className="ai-study-action"
          aria-label={t(copied ? "study.ai.copied" : "study.ai.copyAnswer")}
          title={t(copied ? "study.ai.copied" : "study.ai.copyAnswer")}
          onClick={() => {
            void onCopy(answerPlainText(answer)).then(setCopied);
          }}
        >
          <YvIcon name={copied ? "check" : "content_copy"} opsz={20} />
        </button>
        {latest ? (
          <button
            type="button"
            className="ai-study-action"
            aria-label={t("study.ai.regenerate")}
            title={t("study.ai.regenerate")}
            onClick={onRegenerate}
          >
            <YvIcon name="sync" opsz={20} />
          </button>
        ) : null}
        <span className="ai-study-meta">
          {t("study.ai.meta", { version: bibleVersionTitle(versionId ?? "s21") })}
        </span>
      </div>
      {latest && onFollowUp ? (
        <ul className="ai-study-follow" aria-label={t("study.ai.followLabel")}>
          {followUpsFor(answer).map((item) => (
            <li key={item.label}>
              <button
                type="button"
                className="ai-study-ref ai-study-follow-chip"
                onClick={() => onFollowUp(t(item.question))}
              >
                {t(item.label)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
