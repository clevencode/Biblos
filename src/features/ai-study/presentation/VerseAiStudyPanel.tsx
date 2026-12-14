/**
 * Aba « Étude » do painel do versículo: conversa com a IA sobre a seleção
 * (padrão chat: pergunta e resposta logo abaixo do título). Sem estudo
 * pré-definido — a IA só responde ao que o leitor pergunta. A barra de
 * pergunta é UMA só, do leitor, fixa sobre o navbar; o painel recebe as
 * perguntas por `askRequest`. Dados pela porta `VerseStudyService`.
 *
 * O leitor monta-o com `key` = seleção: mudar de versículos recomeça o estado.
 * Sessão por seleção (memória): conversa e scroll sobrevivem ao salto para
 * uma referência e ao « Retourner » (o painel remonta igual). As trocas
 * respondidas ficam no histórico do aparelho (conversationStore — secção IA:
 * reabrir, arquivar, apagar); apagar lá limpa também a sessão em memória.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";
import {
  studyErrorCode,
  type StudyErrorCode,
  type StudyRef,
  type VerseStudyAnswer,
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
import { studyReferenceLabel } from "../data/mockVerseStudyService";
import {
  getConversation,
  recordExchange,
  subscribeConversations,
  type ConversationMeta,
} from "../data/conversationStore";
import { StudyLoading } from "./StudyLoading";
import {
  studySelectionScope,
  type StudyAskRequest,
} from "../domain/studyScope";

type StudySession = {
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

/* Conversa apagada na secção IA: a sessão em memória também sai (exceto
   pedidos ainda em curso, que voltam a gravá-la ao responder). */
subscribeConversations(() => {
  for (const [scope, session] of sessions) {
    if (getConversation(scope)) continue;
    const pending = session.thread.filter((item) => item.status === "pending");
    if (pending.length === session.thread.length) continue;
    sessions.set(scope, { ...session, thread: pending, scrollTop: 0 });
    threadListeners.get(scope)?.(pending);
  }
});

/** Conversa guardada → trocas do painel (reabrir a partir do histórico). */
function threadFromHistory(scope: string): Exchange[] {
  return (getConversation(scope)?.exchanges ?? []).map((item, index) => ({
    id: index,
    question: item.question,
    status: "done",
    answer: item.answer,
  }));
}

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
  /* Pedidos em curso continuam: a resposta chega pela sessão (settleExchange). */
  const [thread, setThread] = useState<Exchange[]>(
    () => initial?.thread ?? threadFromHistory(scope),
  );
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

  /* Repõe o scroll da sessão ao remontar (uma vez, após o 1.º layout). */
  useEffect(() => {
    const top = initial?.scrollTop ?? 0;
    if (top > 0 && rootRef.current) rootRef.current.scrollTop = top;
  }, [initial]);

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
    const meta: ConversationMeta = {
      id: scope,
      bookId: request.bookId,
      chapterId: request.chapterId,
      verses: [...request.verses],
      versionId: request.versionId,
      reference: studyReferenceLabel(request),
    };
    service
      .ask(request, question, history)
      .then((answer) => {
        /* Demonstração não entra no histórico (não é conversa real). */
        if (!service.demo) recordExchange(meta, { question, answer, at: Date.now() });
        settleExchange(scope, id, { status: "done", answer });
      })
      .catch((error) =>
        settleExchange(scope, id, {
          status: "error",
          code: studyErrorCode(error),
        }),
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
            <StudyLoading />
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
      <header className="ai-study-head">
        <p className="ai-study-kicker">{t("study.ai.kicker")}</p>
        <h3 className="ai-study-title">{studyReferenceLabel(request)}</h3>
        {service.demo ? (
          <p className="ai-study-muted">{t("study.ai.demo")}</p>
        ) : null}
      </header>

      {conversation ?? <p className="ai-study-muted">{t("study.ai.empty")}</p>}
    </div>
  );
}

/** Para `React.lazy` no leitor (chunk à parte, só com acesso à IA). */
export default VerseAiStudyPanel;
