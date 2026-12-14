/**
 * Espera da resposta da IA (10–15 s): skeleton da resposta + etapa que
 * avança, para a demora parecer progresso e não um ecrã parado.
 * `prefers-reduced-motion`: sem shimmer (CSS); as etapas continuam.
 * `slow` (nada chegou há 8 s): o aviso de demora SUBSTITUI a etapa — não
 * dizer « a redigir » quando nada está a chegar.
 */
import { useEffect, useState } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";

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

export function StudyLoading({ slow = false }: { slow?: boolean }) {
  const { t } = useUiLocale();
  const stage = useStage(ANSWER_STAGES.length);
  return (
    <div className="ai-study-loading" role="status" aria-live="polite">
      <p className="ai-study-muted ai-study-stage">
        {slow ? t("study.ai.slow") : t(ANSWER_STAGES[stage]!)}
      </p>
      <div className="ai-study-skeleton" aria-hidden="true">
        <span className="ai-study-skel" />
        <span className="ai-study-skel" />
        <span className="ai-study-skel is-short" />
      </div>
    </div>
  );
}
