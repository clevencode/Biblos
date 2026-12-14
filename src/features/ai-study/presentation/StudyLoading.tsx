/**
 * Espera da IA (10–15 s): skeleton com a forma do resultado + etapa que
 * avança, para a demora parecer progresso e não um ecrã parado.
 * `prefers-reduced-motion`: sem shimmer (CSS); as etapas continuam.
 */
import { useEffect, useState } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";

const STUDY_STAGES: readonly UiCopyKey[] = [
  "study.ai.stage.original",
  "study.ai.stage.context",
  "study.ai.stage.refs",
];
const ANSWER_STAGES: readonly UiCopyKey[] = [
  "study.ai.stage.reading",
  "study.ai.stage.scripture",
  "study.ai.stage.writing",
];
const STAGE_MS = 3500;

/** Etapa atual: avança e fica na última (nunca volta ao início). */
function useStage(count: number): number {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const timer = setInterval(
      () => setStage((n) => Math.min(n + 1, count - 1)),
      STAGE_MS,
    );
    return () => clearInterval(timer);
  }, [count]);
  return stage;
}

export function StudyLoading({ kind }: { kind: "study" | "answer" }) {
  const { t } = useUiLocale();
  const stages = kind === "study" ? STUDY_STAGES : ANSWER_STAGES;
  const stage = useStage(stages.length);
  return (
    <div className={`ai-study-loading is-${kind}`} role="status" aria-live="polite">
      <p className="ai-study-muted ai-study-stage">{t(stages[stage]!)}</p>
      <div className="ai-study-skeleton" aria-hidden="true">
        {kind === "study" ? (
          <>
            <span className="ai-study-skel is-title" />
            <span className="ai-study-skel is-word" />
            <span className="ai-study-skel is-word" />
            <span className="ai-study-skel" />
            <span className="ai-study-skel is-short" />
          </>
        ) : (
          <>
            <span className="ai-study-skel" />
            <span className="ai-study-skel" />
            <span className="ai-study-skel is-short" />
          </>
        )}
      </div>
    </div>
  );
}
