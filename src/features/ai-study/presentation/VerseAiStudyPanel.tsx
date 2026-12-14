/**
 * Aba « Étude » do painel do versículo (MVP de UI): estudo investigativo da
 * seleção — língua original, contexto histórico e cultural, pistas com
 * versículos — e conversa com a IA (padrão chat: pergunta e resposta logo
 * abaixo do título). A barra de pergunta é UMA só, do leitor, fixa sobre o
 * navbar; o painel recebe as perguntas por `askRequest`.
 * Dados pela porta `VerseStudyService` (mock hoje, IA na cloud depois).
 *
 * O leitor monta-o com `key` = seleção: mudar de versículos recomeça o estado.
 * Sessão por seleção (memória): conversa, estudo e scroll sobrevivem ao salto
 * para uma referência e ao « Retourner » (o painel remonta igual).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";
import {
  studyErrorCode,
  type StudyErrorCode,
  type StudyRef,
  type VerseStudyAnswer,
  type VerseStudyInsight,
  type VerseStudyRequest,
  type VerseStudyService,
} from "../domain/types";

/** Mensagem por tipo de falha (loading → sucesso → erro do bottom sheet). */
const STUDY_ERROR_COPY: Record<StudyErrorCode, UiCopyKey> = {
  unavailable: "study.ai.err.unavailable",
  rate_limited: "study.ai.err.rateLimited",
  invalid: "study.ai.err.invalid",
  network: "study.ai.err.network",
  forbidden: "study.ai.err.forbidden",
  failed: "study.ai.error",
};
import { verseStudyService } from "../data/verseStudyService";
import { cachedStudy, readCachedStudy, studyCacheKey } from "../data/studyCache";
import { StudyLoading } from "./StudyLoading";
import { studySelectionScope, type StudyAskRequest } from "../domain/studyScope";

type StudySession = {
  insight: VerseStudyInsight | null;
  thread: Exchange[];
  scrollTop: number;
  /** Último pedido da barra já perguntado (não repetir ao remontar). */
  askedId: number | null;
};

/** Sessões recentes por seleção (LRU curto, só em memória). */
const SESSION_LIMIT = 12;
const sessions = new Map<string, StudySession>();

function readSession(scope: string): StudySession | undefined {
  return sessions.get(scope);
}

function writeSession(scope: string, patch: Partial<StudySession>) {
  const prev = sessions.get(scope) ?? {
    insight: null,
    thread: [],
    scrollTop: 0,
    askedId: null,
  };
  sessions.delete(scope);
  sessions.set(scope, { ...prev, ...patch });
  while (sessions.size > SESSION_LIMIT) {
    sessions.delete(sessions.keys().next().value as string);
  }
}

/** Painel montado por seleção: recebe respostas que chegam após remontar. */
const threadListeners = new Map<string, (thread: Exchange[]) => void>();

/** Resolve uma troca na sessão (painel montado ou não) e avisa o painel. */
function settleExchange(scope: string, id: number, patch: Partial<Exchange>) {
  const thread = (readSession(scope)?.thread ?? []).map((item) =>
    item.id === id ? { ...item, ...patch } : item,
  );
  writeSession(scope, { thread });
  threadListeners.get(scope)?.(thread);
}

type Props = VerseStudyRequest & {
  askRequest?: StudyAskRequest | null;
  onOpenRef: (usfm: string) => void;
  service?: VerseStudyService;
};

type Load =
  | { status: "loading" }
  | { status: "error"; code: StudyErrorCode }
  | { status: "ready"; insight: VerseStudyInsight };

/** Uma troca da conversa: a pergunta fica sempre visível. */
type Exchange = {
  id: number;
  question: string;
  status: "pending" | "error" | "done";
  answer?: VerseStudyAnswer;
  code?: StudyErrorCode;
};

export function VerseAiStudyPanel({
  bookId,
  chapterId,
  verses,
  versionId,
  verseText,
  askRequest,
  onOpenRef,
  service = verseStudyService,
}: Props) {
  const { t } = useUiLocale();
  const versesKey = [...verses].sort((a, b) => a - b).join(",");
  const request = useMemo<VerseStudyRequest>(
    () => ({
      bookId,
      chapterId,
      verses: versesKey.split(",").map(Number),
      versionId,
      verseText,
    }),
    [bookId, chapterId, versesKey, versionId, verseText],
  );
  const scope = studySelectionScope(bookId, chapterId, verses);
  /* Remontagem (Retourner): estado lido da sessão da seleção, sem piscar. */
  const [initial] = useState(() => readSession(scope));
  /* Sessão (Retourner) ou cache persistente: estudo já pronto, sem espera. */
  const [cachedInsight] = useState(
    () => initial?.insight ?? readCachedStudy(studyCacheKey(service, request)),
  );
  const [load, setLoad] = useState<Load>(() =>
    cachedInsight ? { status: "ready", insight: cachedInsight } : { status: "loading" },
  );
  const [retry, setRetry] = useState(0);
  /* Pedidos em curso continuam: a resposta chega pela sessão (settleExchange). */
  const [thread, setThread] = useState<Exchange[]>(() => initial?.thread ?? []);
  const nextIdRef = useRef(
    thread.reduce((max, item) => Math.max(max, item.id + 1), 0),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const lastExchangeRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    threadListeners.set(scope, setThread);
    return () => {
      if (threadListeners.get(scope) === setThread)
        threadListeners.delete(scope);
    };
  }, [scope]);

  useEffect(() => {
    if (load.status === "ready") writeSession(scope, { insight: load.insight });
  }, [scope, load]);

  /* Repõe o scroll da sessão ao remontar (uma vez, após o 1.º layout). */
  useEffect(() => {
    const top = initial?.scrollTop ?? 0;
    if (top > 0 && rootRef.current) rootRef.current.scrollTop = top;
  }, [initial]);

  useEffect(() => {
    if (retry === 0 && cachedInsight) return;
    let stale = false;
    setLoad({ status: "loading" });
    /* Deduplicado (StrictMode/remontar = 1 pedido); Réessayer ignora a cache. */
    cachedStudy(service, request, { force: retry > 0 })
      .then((insight) => !stale && setLoad({ status: "ready", insight }))
      .catch((error) => !stale && setLoad({ status: "error", code: studyErrorCode(error) }));
    return () => {
      stale = true;
    };
    // cachedInsight: só decide no 1.º carregamento (sessão/cache já têm o estudo).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, service, retry]);

  function ask(question: string) {
    const id = nextIdRef.current++;
    const previous = readSession(scope)?.thread ?? thread;
    /* Contexto da conversa: trocas já respondidas, por ordem. */
    const history = previous.flatMap((item) =>
      item.status === "done" && item.answer
        ? [{ question: item.question, answer: item.answer.text }]
        : [],
    );
    const next: Exchange[] = [...previous, { id, question, status: "pending" }];
    writeSession(scope, { thread: next });
    setThread(next);
    service
      .ask(request, question, history)
      .then((answer) => settleExchange(scope, id, { status: "done", answer }))
      .catch((error) =>
        settleExchange(scope, id, { status: "error", code: studyErrorCode(error) }),
      );
  }

  /* Cada pedido da barra é perguntado uma vez, só na seleção a que se destina
     (StrictMode-safe; remontar — outra seleção ou Retourner — não repete). */
  const askedIdRef = useRef<number | null>(initial?.askedId ?? null);
  useEffect(() => {
    if (!askRequest || askRequest.scope !== scope) return;
    if (askedIdRef.current === askRequest.id) return;
    askedIdRef.current = askRequest.id;
    writeSession(scope, { askedId: askRequest.id });
    ask(askRequest.question);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askRequest, scope]);

  /* Nova troca ou resposta: traz a última para a vista (não ao remontar). */
  const lastStatus = thread[thread.length - 1]?.status;
  const restoredRef = useRef(true);
  useEffect(() => {
    if (restoredRef.current) {
      restoredRef.current = false;
      return;
    }
    lastExchangeRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [thread.length, lastStatus]);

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
            <StudyLoading kind="answer" />
          ) : item.status === "error" ? (
            <p className="ai-study-muted" role="alert">
              {t(STUDY_ERROR_COPY[item.code ?? "failed"])}
            </p>
          ) : item.answer ? (
            <>
              {item.answer.text.split(/\n{2,}/).map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
              {refChips(item.answer.refs)}
            </>
          ) : null}
        </li>
      ))}
    </ol>
  ) : null;

  return (
    <div
      ref={rootRef}
      className="ai-study"
      onScroll={(event) =>
        writeSession(scope, { scrollTop: event.currentTarget.scrollTop })
      }
    >
      {load.status === "ready" ? (
        <header className="ai-study-head">
          <p className="ai-study-kicker">{t("study.ai.kicker")}</p>
          <h3 className="ai-study-title">{load.insight.reference}</h3>
          {service.demo ? <p className="ai-study-muted">{t("study.ai.demo")}</p> : null}
        </header>
      ) : null}

      {conversation}

      {load.status === "loading" ? (
        <div className="ai-study-status">
          <StudyLoading kind="study" />
        </div>
      ) : load.status === "error" ? (
        <div className="ai-study-status" role="alert">
          <p className="ai-study-muted">{t(STUDY_ERROR_COPY[load.code])}</p>
          <button
            type="button"
            className="ai-study-ref"
            onClick={() => setRetry((n) => n + 1)}
          >
            {t("study.ai.retry")}
          </button>
        </div>
      ) : (
        renderInsight(load.insight)
      )}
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

/** Para `React.lazy` no leitor (chunk à parte, só com acesso à IA). */
export default VerseAiStudyPanel;
