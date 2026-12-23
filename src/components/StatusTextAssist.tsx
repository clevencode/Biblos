/**
 * IA do editor de texto em estatuto: lê o texto escrito e mostra
 *  - o que entendeu (o leitor confirma que a mensagem passa),
 *  - notas concretas (ortografia, mistura de línguas, citação inexata…),
 *  - versões prontas: um toque aplica-a ao texto (o editor oferece « Annuler »).
 * Um campo livre pede outra coisa (« plus court », « en créole »…) e repete
 * a leitura com esse pedido. Ao abrir lê logo o texto atual. Fechar cancela
 * o pedido em curso. Erros com a mesma mensagem da IA de estudo + Réessayer.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useUiLocale } from "../i18n/UiLocaleContext";
import { YvIcon } from "./YvIcon";
import {
  assistStatusText,
  TEXT_ASSIST_REQUEST_MAX,
  type TextAssistResult,
} from "../features/ai-study/data/textAssistService";
import { STUDY_ERROR_COPY } from "../features/ai-study/domain/studyErrorCopy";
import { studyErrorCode } from "../features/ai-study/domain/types";

type Props = {
  text: string;
  onApply: (text: string) => void;
  onClose: () => void;
};

type Phase =
  | { kind: "loading" }
  | { kind: "ready"; result: TextAssistResult }
  | { kind: "error"; message: string };

export function StatusTextAssist({ text, onApply, onClose }: Props) {
  const { t } = useUiLocale();
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [request, setRequest] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  /* O texto lido é o do momento do pedido (escrever depois não o muda). */
  const textRef = useRef(text);
  textRef.current = text;

  const run = useCallback(
    (ask: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setPhase({ kind: "loading" });
      assistStatusText(textRef.current, ask, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setPhase({ kind: "ready", result });
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          setPhase({ kind: "error", message: t(STUDY_ERROR_COPY[studyErrorCode(error)]) });
        });
    },
    [t],
  );

  useEffect(() => {
    run("");
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (phase.kind === "loading") return;
    run(request);
  }

  const result = phase.kind === "ready" ? phase.result : null;

  return (
    <section className="status-assist" aria-label={t("status.ai.title")} aria-busy={phase.kind === "loading" || undefined}>
      <header className="status-assist-head">
        <span className="status-assist-title">
          <YvIcon name="sparkle" filled opsz={20} />
          {t("status.ai.title")}
        </span>
        <button type="button" className="status-assist-close" aria-label={t("status.ai.close")} onClick={onClose}>
          <YvIcon name="close" opsz={20} />
        </button>
      </header>

      <div className="status-assist-body">
        {phase.kind === "loading" ? (
          <p className="status-assist-status" role="status">
            <span className="ai-study-dictation-spinner" aria-hidden="true" />
            {t("status.ai.reading")}
          </p>
        ) : phase.kind === "error" ? (
          <div className="status-assist-status" role="alert">
            <span>{phase.message}</span>
            <button type="button" className="status-assist-retry" onClick={() => run(request)}>
              {t("status.ai.retry")}
            </button>
          </div>
        ) : result ? (
          <>
            {result.meaning ? (
              <div className="status-assist-block">
                <h3 className="status-assist-label">{t("status.ai.meaning")}</h3>
                <p className="status-assist-meaning">{result.meaning}</p>
              </div>
            ) : null}
            <div className="status-assist-block">
              <h3 className="status-assist-label">{t("status.ai.notes")}</h3>
              {result.notes.length ? (
                <ul className="status-assist-notes">
                  {result.notes.map((note, i) => (
                    <li key={i}>{note}</li>
                  ))}
                </ul>
              ) : (
                <p className="status-assist-muted">{t("status.ai.nothing")}</p>
              )}
            </div>
            {result.suggestions.length ? (
              <div className="status-assist-block">
                <h3 className="status-assist-label">{t("status.ai.suggestions")}</h3>
                <ul className="status-assist-suggestions">
                  {result.suggestions.map((s, i) => {
                    const same = s.text === text.trim();
                    return (
                      <li key={i}>
                        <button
                          type="button"
                          className="status-assist-suggestion"
                          disabled={same}
                          aria-label={`${t("status.ai.apply")} · ${s.label || String(i + 1)}`}
                          onClick={() => onApply(s.text)}
                        >
                          <span className="status-assist-suggestion-head">
                            <span>{s.label || String(i + 1)}</span>
                            <span className="status-assist-suggestion-cta">
                              {same ? t("status.ai.current") : t("status.ai.apply")}
                            </span>
                          </span>
                          <span className="status-assist-suggestion-text">{s.text}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      <form className="status-assist-ask" onSubmit={submit}>
        <input
          type="text"
          value={request}
          maxLength={TEXT_ASSIST_REQUEST_MAX}
          placeholder={t("status.ai.ask")}
          aria-label={t("status.ai.ask")}
          enterKeyHint="send"
          onChange={(e) => setRequest(e.target.value)}
        />
        <button
          type="submit"
          className="status-assist-send"
          aria-label={t("status.ai.send")}
          disabled={phase.kind === "loading"}
        >
          <YvIcon name="arrow_forward" opsz={20} />
        </button>
      </form>
    </section>
  );
}
