/**
 * Aba « Étude » do painel do versículo: conversa com a IA sobre a seleção
 * (padrão chat: pergunta e resposta logo abaixo do título). Sem estudo
 * pré-definido — a IA só responde ao que o leitor pergunta. A barra de
 * pergunta é UMA só, do leitor, fixa sobre o navbar; o painel recebe as
 * perguntas por `askRequest`. Dados pela porta `VerseStudyService`.
 *
 * UMA conversa por capítulo (pedido do utilizador): o leitor monta-o com
 * `key` = capítulo; escolher outros versículos do mesmo capítulo continua a
 * mesma conversa — cada pergunta guarda os seus versículos (marca no fio,
 * contexto da IA, « Réessayer » / « Continuer » sobre os mesmos versículos).
 * Sessão por capítulo (memória): conversa e scroll sobrevivem ao salto para
 * uma referência e ao « Retourner » (o painel remonta igual).
 * Fechar o painel não pára nada: a geração vive fora dele (módulo), grava no
 * histórico e o painel reaberto mostra a resposta, já pronta ou a escrever. Cada pergunta
 * é gravada no histórico do aparelho no momento do pedido (conversationStore
 * — secção IA: reabrir, continuar, arquivar, apagar) e completada com a
 * resposta, o erro ou a paragem; a sessão em memória segue o histórico.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type {
  VerseStudyAnswer,
  VerseStudyRequest,
  VerseStudyService,
} from "../domain/types";
import { verseStudyService } from "../data/verseStudyService";
import { studyReferenceLabel } from "../data/mockVerseStudyService";
import {
  getConversation,
  newExchangeKey,
  recordExchange,
  removeExchange,
  subscribeConversations,
  truncateConversation,
  updateExchange,
  type ConversationMeta,
} from "../data/conversationStore";
import { cancelEdit, startEdit, stopGeneration } from "../data/studyGeneration";
import { runStudyExchange } from "./studyExchange";
import {
  afterAnswer,
  contextFor,
  continueWindow,
  storedExchangeRef,
  useNodeDividers,
} from "./contextFlow";
import { revealLatest } from "./revealLatest";
import {
  StudyThread,
  exchangesFromRecords,
  mergeWithLive,
  nextExchangeId,
  threadBefore,
  type Exchange,
} from "./StudyThread";
import {
  studyChapterScope,
  type StudyAskRequest,
} from "../domain/studyScope";
import {
  offersParaphrase,
  paraphraseIntent,
  type StudyIntent,
} from "../domain/studyIntent";

type StudySession = {
  thread: Exchange[];
  scrollTop: number;
  /** Último pedido da barra já perguntado (não repetir ao remontar). */
  askedId: number | null;
};

/** Sessões recentes por capítulo (LRU curto, só em memória). */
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

/** Conversa guardada → trocas do painel (reabrir a partir do histórico). */
function threadFromHistory(scope: string): Exchange[] {
  return exchangesFromRecords(getConversation(scope)?.exchanges ?? []);
}

/* Histórico mudou (aqui, na secção IA, noutro aparelho): a sessão em
   memória segue o guardado, mantendo o texto que se está a gerar. Conversa
   apagada: a geração dela pára. */
subscribeConversations(() => {
  for (const [scope, session] of sessions) {
    const stored = getConversation(scope);
    if (!stored && session.thread.some((item) => item.key)) stopGeneration(scope);
    const thread = mergeWithLive(stored?.exchanges ?? [], session.thread);
    sessions.set(scope, { ...session, thread });
    threadListeners.get(scope)?.(thread);
  }
});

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
  /** Texto de outros versículos do capítulo (« Réessayer » / « Continuer »). */
  textOf?: (verses: readonly number[]) => string;
  onOpenRef: (usfm: string) => void;
  service?: VerseStudyService;
};

export function VerseAiStudyPanel({
  bookId,
  chapterId,
  verses,
  versionId,
  verseText,
  askRequest,
  textOf,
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
  const scope = studyChapterScope(bookId, chapterId);
  /** Pedido sobre os versículos de uma troca (podem não ser os selecionados). */
  function requestFor(item: Pick<Exchange, "verses">): VerseStudyRequest {
    const own = item.verses;
    if (!own?.length || own.join(",") === request.verses.join(",")) return request;
    return { ...request, verses: [...own], verseText: textOf?.(own) || request.verseText };
  }
  /* Nós de contexto (10 trocas cada): « Contexte renouvelé » no fio. */
  const nodes = useNodeDividers(scope);
  /* Remontagem (Retourner): estado lido da sessão da seleção, sem piscar. */
  const [initial] = useState(() => readSession(scope));
  /* Pedidos em curso continuam: a resposta chega pela sessão (settleExchange). */
  const [thread, setThread] = useState<Exchange[]>(
    () => initial?.thread ?? threadFromHistory(scope),
  );
  const nextIdRef = useRef(nextExchangeId(thread));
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

  /* Pergunta falhada ou interrompida: sai da conversa (e do histórico) e é
     perguntada outra vez no fim. */
  function retry(failed: Exchange) {
    const rest = (readSession(scope)?.thread ?? thread).filter(
      (item) => item.id !== failed.id,
    );
    writeSession(scope, { thread: rest });
    setThread(rest);
    if (failed.key) removeExchange(scope, failed.key);
    ask(failed.question, undefined, failed.answer, failed.intent, requestFor(failed));
  }

  /**
   * Pergunta modificada: ela e as seguintes saem (sessão primeiro, depois o
   * histórico — o ouvinte não as repõe) e a geração em curso pára.
   */
  function dropFrom(exchangeId: number) {
    cancelEdit(scope);
    const { kept, keepRecords } = threadBefore(
      readSession(scope)?.thread ?? thread,
      exchangeId,
    );
    writeSession(scope, { thread: kept });
    setThread(kept);
    stopGeneration(scope);
    truncateConversation(scope, keepRecords);
  }

  /**
   * « Continuer »: a suite junta-se à MESMA troca (sem pergunta nova); no
   * histórico fica « em curso » com o texto já escrito até acabar.
   */
  function continueAnswer(item: Exchange) {
    const from = item.answer;
    if (!from?.text) return;
    const current = readSession(scope)?.thread ?? thread;
    const window = continueWindow(scope, item, current);
    const record = storedExchangeRef(scope, item.key);
    settleExchange(scope, item.id, {
      status: "pending",
      continuing: true,
      code: undefined,
      retryAt: undefined,
      wait: undefined,
    });
    if (record) updateExchange(scope, record.key, { status: "pending", answer: from });
    void runStudyExchange(
      scope,
      (options) =>
        service.ask(requestFor(item), item.question, window, { ...options, intent: "continue" }),
      (patch) => settleExchange(scope, item.id, patch),
      { record, continueFrom: from },
    ).then((answer) => afterAnswer(scope, record?.key, answer, service));
  }

  /** Rótulo da pergunta guiada no fio (o prompt completo é do servidor). */
  function intentQuestion(intent: StudyIntent, about: VerseStudyRequest = request): string {
    const ref = studyReferenceLabel(about);
    return intent === "explain"
      ? t("study.ai.chip.explainQuestion", { ref })
      : t("study.ai.chip.paraphraseQuestion", { ref });
  }

  /**
   * `keep`: parcial de uma tentativa anterior (fica até chegar texto novo).
   * `intent`: chip — « paraphrase » resolve-se com a janela (sem a análise
   * nela → explicação com o passo da paráfrase).
   */
  function ask(
    question: string,
    editOf?: number,
    keep?: VerseStudyAnswer,
    intent?: StudyIntent,
    about: VerseStudyRequest = request,
  ) {
    if (editOf != null) dropFrom(editOf);
    const ref = studyReferenceLabel(about);
    const verses = [...about.verses];
    const id = nextIdRef.current++;
    const previous = readSession(scope)?.thread ?? thread;
    /* Gravada já no pedido (demonstração não entra no histórico): sessão
       primeiro, depois o histórico — o ouvinte encontra a troca viva. */
    const key = service.demo ? undefined : newExchangeKey();
    const next: Exchange[] = [
      ...previous,
      {
        id,
        key,
        question,
        status: "pending",
        ...(keep ? { answer: keep } : {}),
        ...(intent ? { intent } : {}),
        verses,
        ref,
      },
    ];
    writeSession(scope, { thread: next });
    setThread(next);
    /* Título: o capítulo; `verses` = a última seleção (reabrir no leitor). */
    const meta: ConversationMeta = {
      id: scope,
      bookId: about.bookId,
      chapterId: about.chapterId,
      verses,
      versionId: about.versionId,
      reference: studyReferenceLabel({ ...about, verses: [] }),
    };
    if (key) {
      recordExchange(meta, {
        key,
        question,
        status: "pending",
        ...(keep ? { answer: keep } : {}),
        ...(intent ? { intent } : {}),
        verses,
        ref,
        at: Date.now(),
      });
    }
    const window = contextFor(scope, key, previous);
    const sent =
      intent === "paraphrase" ? paraphraseIntent(window.turns) : intent;
    void runStudyExchange(
      scope,
      (options) =>
        service.ask(about, question, window, {
          ...options,
          ...(sent ? { intent: sent } : {}),
        }),
      (patch) => settleExchange(scope, id, patch),
      {
        record: key ? { conversationId: scope, key } : undefined,
        keep,
        /* Chip falhado: não volta ao campo como texto livre (perderia o
           prompt guiado) — « Réessayer » repete-o. */
        ...(intent ? {} : { question }),
      },
    ).then((answer) => afterAnswer(scope, key, answer, service));
  }

  /* Cada pedido da barra é perguntado uma vez, só no capítulo a que se destina
     (StrictMode-safe; remontar — Retourner — não repete). Pergunta editada:
     sobre os versículos da original; nova: sobre a seleção atual. */
  const askedIdRef = useRef<number | null>(initial?.askedId ?? null);
  useEffect(() => {
    if (!askRequest || askRequest.scope !== scope) return;
    if (askedIdRef.current === askRequest.id) return;
    askedIdRef.current = askRequest.id;
    writeSession(scope, { askedId: askRequest.id });
    const { intent, editOf } = askRequest;
    const edited =
      editOf != null
        ? (readSession(scope)?.thread ?? thread).find((item) => item.id === editOf)
        : undefined;
    const about = edited ? requestFor(edited) : request;
    ask(
      intent ? intentQuestion(intent, about) : askRequest.question,
      editOf,
      undefined,
      intent,
      about,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askRequest, scope]);

  /* Pergunta nova: sobe ao topo e a resposta escreve-se por baixo, sem
     seguir cada palavra do streaming (não ao remontar com o scroll reposto). */
  const lengthRef = useRef(thread.length);
  useLayoutEffect(() => {
    const grew = thread.length > lengthRef.current;
    lengthRef.current = thread.length;
    if (grew) revealLatest(rootRef.current, lastExchangeRef.current);
  }, [thread.length]);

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

      {thread.length ? (
        <StudyThread
          ref={lastExchangeRef}
          thread={thread}
          versionId={request.versionId}
          onOpenRef={onOpenRef}
          dividers={nodes.dividers}
          trailingDivider={nodes.trailingDivider}
          onRetry={retry}
          onEdit={(exchange) => startEdit(scope, exchange.id, exchange.question)}
          /* Pills no fim: « Paraphraser » depois do chip 1 (mesma conversa)
             + as perguntas que a IA sugere para a resposta. */
          leadChip={
            offersParaphrase(thread[thread.length - 1])
              ? {
                  label: t("study.ai.chip.paraphrase"),
                  icon: "edit",
                  /* Paráfrase dos versículos explicados (não da seleção nova). */
                  onSelect: () => {
                    const about = requestFor(thread[thread.length - 1]!);
                    ask(intentQuestion("paraphrase", about), undefined, undefined, "paraphrase", about);
                  },
                }
              : null
          }
          /* Sugestões da última resposta: sobre os versículos dela. */
          onSuggest={(question) =>
            ask(question, undefined, undefined, undefined, requestFor(thread[thread.length - 1]!))
          }
          onContinue={continueAnswer}
        />
      ) : (
        <p className="ai-study-muted">{t("study.ai.empty")}</p>
      )}
    </div>
  );
}

/** Para `React.lazy` no leitor (chunk à parte, só com acesso à IA). */
export default VerseAiStudyPanel;
