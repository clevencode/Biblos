/**
 * Aba « Étude » do painel do versículo (MVP de UI): estudo investigativo da
 * seleção — língua original, contexto histórico e cultural, pistas com
 * versículos — e conversa com a IA (padrão chat: pergunta e resposta logo
 * abaixo do título, barra de pergunta fixa no mesmo sítio da barra flutuante).
 * Dados pela porta `VerseStudyService` (mock hoje, IA na cloud depois).
 *
 * O leitor monta-o com `key` = seleção: mudar de versículos recomeça o estado.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type {
  StudyRef,
  VerseStudyAnswer,
  VerseStudyInsight,
  VerseStudyRequest,
  VerseStudyService,
} from "../domain/types";
import { mockVerseStudyService } from "../data/mockVerseStudyService";
import { StudyAskBar } from "./StudyAskBar";

type Props = VerseStudyRequest & {
  /** Pergunta enviada pela barra flutuante: perguntada uma vez ao montar. */
  initialQuestion?: string | null;
  onOpenRef: (usfm: string) => void;
  service?: VerseStudyService;
};

type Load =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; insight: VerseStudyInsight };

/** Uma troca da conversa: a pergunta fica sempre visível. */
type Exchange = {
  id: number;
  question: string;
  status: "pending" | "error" | "done";
  answer?: VerseStudyAnswer;
};

export function VerseAiStudyPanel({
  bookId,
  chapterId,
  verses,
  versionId,
  initialQuestion,
  onOpenRef,
  service = mockVerseStudyService,
}: Props) {
  const { t } = useUiLocale();
  const versesKey = [...verses].sort((a, b) => a - b).join(",");
  const request = useMemo<VerseStudyRequest>(
    () => ({ bookId, chapterId, verses: versesKey.split(",").map(Number), versionId }),
    [bookId, chapterId, versesKey, versionId],
  );
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [retry, setRetry] = useState(0);
  const [thread, setThread] = useState<Exchange[]>([]);
  const nextIdRef = useRef(0);
  const mountedRef = useRef(true);
  const lastExchangeRef = useRef<HTMLLIElement>(null);
  const pending = thread.some((item) => item.status === "pending");

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let stale = false;
    setLoad({ status: "loading" });
    service
      .study(request)
      .then((insight) => !stale && setLoad({ status: "ready", insight }))
      .catch(() => !stale && setLoad({ status: "error" }));
    return () => {
      stale = true;
    };
  }, [request, service, retry]);

  function ask(question: string) {
    const id = nextIdRef.current++;
    setThread((items) => [...items, { id, question, status: "pending" }]);
    const settle = (patch: Partial<Exchange>) =>
      mountedRef.current &&
      setThread((items) => items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    service
      .ask(request, question)
      .then((answer) => settle({ status: "done", answer }))
      .catch(() => settle({ status: "error" }));
  }

  /* Pergunta da barra flutuante: uma única vez por montagem (StrictMode-safe). */
  const askedInitialRef = useRef(false);
  useEffect(() => {
    const question = initialQuestion?.trim();
    if (!question || askedInitialRef.current) return;
    askedInitialRef.current = true;
    ask(question);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Nova troca ou resposta: traz a última para a vista. */
  const lastStatus = thread[thread.length - 1]?.status;
  useEffect(() => {
    lastExchangeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [thread.length, lastStatus]);

  const refChips = (refs: readonly StudyRef[]) =>
    refs.length ? (
      <ul className="ai-study-refs">
        {refs.map((ref) => (
          <li key={ref.usfm}>
            <button type="button" className="ai-study-ref" onClick={() => onOpenRef(ref.usfm)}>
              {ref.label}
            </button>
          </li>
        ))}
      </ul>
    ) : null;

  const conversation = thread.length ? (
    <ol className="ai-study-thread" aria-live="polite">
      {thread.map((item, index) => (
        <li
          key={item.id}
          ref={index === thread.length - 1 ? lastExchangeRef : undefined}
          className="ai-study-exchange"
        >
          <p className="ai-study-question">{item.question}</p>
          {item.status === "pending" ? (
            <p className="ai-study-muted" role="status">
              {t("study.ai.asking")}
            </p>
          ) : item.status === "error" ? (
            <p className="ai-study-muted" role="alert">
              {t("study.ai.error")}
            </p>
          ) : item.answer ? (
            <>
              <p>{item.answer.text}</p>
              {refChips(item.answer.refs)}
            </>
          ) : null}
        </li>
      ))}
    </ol>
  ) : null;

  return (
    <div className="ai-study">
      {load.status === "ready" ? (
        <header className="ai-study-head">
          <p className="ai-study-kicker">{t("study.ai.kicker")}</p>
          <h3 className="ai-study-title">{load.insight.reference}</h3>
          <p className="ai-study-muted">{t("study.ai.demo")}</p>
        </header>
      ) : null}

      {conversation}

      {load.status === "loading" ? (
        <p className="ai-study-muted ai-study-status" role="status">
          {t("study.ai.loading")}
        </p>
      ) : load.status === "error" ? (
        <div className="ai-study-status" role="alert">
          <p className="ai-study-muted">{t("study.ai.error")}</p>
          <button type="button" className="ai-study-ref" onClick={() => setRetry((n) => n + 1)}>
            {t("study.ai.retry")}
          </button>
        </div>
      ) : (
        renderInsight(load.insight)
      )}

      {/* Mesmo sítio da barra flutuante do painel « Verset ». */}
      <StudyAskBar className="is-docked" onSubmit={ask} busy={pending} />
    </div>
  );

  function renderInsight(insight: VerseStudyInsight) {
    return (
      <>
        <section className="ai-study-section">
          <h4>{t(`study.ai.lang.${insight.language}`)}</h4>
          {insight.words.length ? (
            <dl className="ai-study-words">
              {insight.words.map((word) => (
                <div key={word.original} className="ai-study-word">
                  <dt>
                    <span
                      className="ai-study-original"
                      lang={insight.language === "greek" ? "grc" : "hbo"}
                    >
                      {word.original}
                    </span>
                    <span className="ai-study-translit">
                      {word.transliteration}
                      {word.strong ? ` · ${word.strong}` : ""}
                    </span>
                  </dt>
                  <dd>{word.gloss}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="ai-study-muted">{t("study.ai.noWords")}</p>
          )}
        </section>

        <section className="ai-study-section">
          <h4>{t("study.ai.historical")}</h4>
          <p>{insight.historical}</p>
        </section>

        <section className="ai-study-section">
          <h4>{t("study.ai.cultural")}</h4>
          <p>{insight.cultural}</p>
        </section>

        <section className="ai-study-section">
          <h4>{t("study.ai.questions")}</h4>
          <ul className="ai-study-questions">
            {insight.questions.map((item) => (
              <li key={item.question}>
                <p>{item.question}</p>
                {refChips(item.refs)}
              </li>
            ))}
          </ul>
        </section>

        {insight.related.length ? (
          <section className="ai-study-section">
            <h4>{t("study.ai.related")}</h4>
            {refChips(insight.related)}
          </section>
        ) : null}
      </>
    );
  }
}
