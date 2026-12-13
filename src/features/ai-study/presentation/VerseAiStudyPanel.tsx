/**
 * Aba « Étude » do painel do versículo (MVP de UI): estudo investigativo da
 * seleção — língua original, contexto histórico e cultural, perguntas com
 * versículos e uma pergunta livre. Dados pela porta `VerseStudyService`
 * (mock hoje, IA na cloud depois).
 */
import { useEffect, useId, useState, type FormEvent } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type {
  StudyRef,
  VerseStudyAnswer,
  VerseStudyInsight,
  VerseStudyRequest,
  VerseStudyService,
} from "../domain/types";
import { mockVerseStudyService } from "../data/mockVerseStudyService";

/** Montado só com a aba « Étude » aberta (carrega ao montar). */
type Props = VerseStudyRequest & {
  onOpenRef: (usfm: string) => void;
  service?: VerseStudyService;
};

type Load =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; insight: VerseStudyInsight };

export function VerseAiStudyPanel({
  bookId,
  chapterId,
  verses,
  versionId,
  onOpenRef,
  service = mockVerseStudyService,
}: Props) {
  const { t } = useUiLocale();
  const askId = useId();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [retry, setRetry] = useState(0);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<VerseStudyAnswer | null>(null);
  const versesKey = [...verses].sort((a, b) => a - b).join(",");

  useEffect(() => {
    if (!versesKey) return;
    let stale = false;
    setLoad({ status: "loading" });
    setAnswer(null);
    service
      .study({ bookId, chapterId, verses: versesKey.split(",").map(Number), versionId })
      .then((insight) => !stale && setLoad({ status: "ready", insight }))
      .catch(() => !stale && setLoad({ status: "error" }));
    return () => {
      stale = true;
    };
  }, [bookId, chapterId, versesKey, versionId, service, retry]);

  async function onAsk(event: FormEvent) {
    event.preventDefault();
    const q = question.trim();
    if (!q || asking) return;
    setAsking(true);
    try {
      setAnswer(
        await service.ask(
          { bookId, chapterId, verses: versesKey.split(",").map(Number), versionId },
          q,
        ),
      );
    } catch {
      setAnswer({ text: t("study.ai.error"), refs: [] });
    } finally {
      setAsking(false);
    }
  }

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

  if (load.status === "loading") {
    return (
      <div className="ai-study is-loading" role="status" aria-live="polite">
        <p className="ai-study-muted">{t("study.ai.loading")}</p>
      </div>
    );
  }
  if (load.status === "error") {
    return (
      <div className="ai-study" role="alert">
        <p className="ai-study-muted">{t("study.ai.error")}</p>
        <button type="button" className="ai-study-ref" onClick={() => setRetry((n) => n + 1)}>
          {t("study.ai.retry")}
        </button>
      </div>
    );
  }

  const { insight } = load;
  return (
    <div className="ai-study" aria-live="polite">
      <header className="ai-study-head">
        <p className="ai-study-kicker">{t("study.ai.kicker")}</p>
        <h3 className="ai-study-title">{insight.reference}</h3>
        <p className="ai-study-muted">{t("study.ai.demo")}</p>
      </header>

      <section className="ai-study-section">
        <h4>{t(`study.ai.lang.${insight.language}`)}</h4>
        {insight.words.length ? (
          <dl className="ai-study-words">
            {insight.words.map((word) => (
              <div key={word.original} className="ai-study-word">
                <dt>
                  <span className="ai-study-original" lang={insight.language === "greek" ? "grc" : "hbo"}>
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

      <form className="ai-study-ask" onSubmit={onAsk}>
        <label htmlFor={askId}>{t("study.ai.askLabel")}</label>
        <textarea
          id={askId}
          rows={2}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder={t("study.ai.askPlaceholder")}
        />
        <button type="submit" disabled={!question.trim() || asking}>
          {asking ? t("study.ai.asking") : t("study.ai.ask")}
        </button>
      </form>
      {answer ? (
        <section className="ai-study-section ai-study-answer" aria-live="polite">
          <p>{answer.text}</p>
          {refChips(answer.refs)}
        </section>
      ) : null}
    </div>
  );
}
