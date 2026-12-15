/**
 * Espera da resposta da IA (10–15 s): skeleton da resposta + etapa que
 * avança, para a demora parecer progresso e não um ecrã parado.
 * `prefers-reduced-motion`: sem shimmer (CSS); as etapas continuam.
 * `slow` (nada chegou há 8 s, nem sinal de vida): o aviso de demora SUBSTITUI
 * a etapa — não dizer « a redigir » quando nada está a chegar.
 * Espera longa com a IA a raciocinar (pedidos longos): etapa « réflexion
 * approfondie » e tempo decorrido a partir de 10 s (espera visível, não um
 * ecrã parado).
 */
import { useEffect, useState } from "react";
import { YvIcon } from "../../../components/YvIcon";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";

const ANSWER_STAGES: readonly UiCopyKey[] = [
  "study.ai.stage.reading",
  "study.ai.stage.scripture",
  "study.ai.stage.writing",
  "study.ai.stage.deep",
];
const STAGE_MS = 3500;
/** A partir daqui a etapa mostra os segundos decorridos. */
const ELAPSED_FROM_S = 10;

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

/** Segundos até `until` (atualizado a cada segundo). */
function useCountdown(until: number | undefined): number {
  const left = () =>
    until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0;
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    if (!until) return;
    setSeconds(left());
    const timer = setInterval(() => setSeconds(left()), 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [until]);
  return seconds;
}

/** Segundos desde que a espera começou (atualizado a cada segundo). */
function useElapsed(): number {
  const [started] = useState(() => Date.now());
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [started]);
  return seconds;
}

type Wait = { reason: "offline" } | { reason: "retry"; until: number };

export function StudyLoading({
  slow = false,
  wait,
}: {
  slow?: boolean;
  /** Sem rede (fila) ou nova tentativa marcada: substitui a etapa. */
  wait?: Wait;
}) {
  const { t } = useUiLocale();
  const stage = useStage(ANSWER_STAGES.length);
  const seconds = useCountdown(
    wait?.reason === "retry" ? wait.until : undefined,
  );
  const elapsed = useElapsed();
  const note = wait
    ? wait.reason === "offline"
      ? t("study.ai.waitOffline")
      : t("study.ai.retryIn", { seconds: String(Math.max(1, seconds)) })
    : slow
      ? t("study.ai.slow")
      : t(ANSWER_STAGES[stage]!);
  /* Tempo decorrido só na espera normal (a nova tentativa já tem contagem). */
  const showElapsed = !wait && elapsed >= ELAPSED_FROM_S;
  return (
    <div
      className={`ai-study-loading${wait ? " is-waiting" : ""}`}
      role="status"
      aria-live="polite"
    >
      <p className="ai-study-muted ai-study-stage">
        {wait?.reason === "offline" ? (
          <YvIcon name="cloud_off" opsz={20} className="ai-study-wait-icon" />
        ) : null}
        {note}
        {showElapsed ? (
          <span className="ai-study-elapsed" aria-hidden="true">
            {` · ${t("study.ai.elapsed", { seconds: String(elapsed) })}`}
          </span>
        ) : null}
      </p>
      <div className="ai-study-skeleton" aria-hidden="true">
        <span className="ai-study-skel" />
        <span className="ai-study-skel" />
        <span className="ai-study-skel is-short" />
      </div>
    </div>
  );
}
