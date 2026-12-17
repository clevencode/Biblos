/**
 * Secção « IA » (menu da app): conversa geral sobre a Bíblia, no padrão das
 * apps de chat móveis — barra de topo (menu · título · sair), a
 * conversa (ou a saudação quando vazia; com 2+ perguntas, traços na margem
 * direita abrem o sumário) e a barra de mensagem no fundo. As
 * conversas ficam numa gaveta lateral aberta pelo ícone de menu
 * (`AiChatDrawer`). Retomar uma conversa da aba « Étude » continua-a aqui,
 * com a referência do passagem como contexto.
 *
 * Estado da conversa no módulo: sobrevive a sair e voltar à secção, e a
 * resposta de um pedido em curso chega mesmo com o ecrã desmontado. Cada
 * pergunta é gravada no histórico no momento do pedido (a conversa aparece
 * logo na gaveta); a resposta, o erro ou a paragem completam-na depois.
 */
import {
  useEffect,
  useLayoutEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { YvIcon } from "../../../components/YvIcon";
import { readBibleTextVersionPref } from "../../../bible/bibleVersions";
import { useBackLayer } from "../../../hooks/useBackLayer";
import { revealLatest } from "./revealLatest";
import { useJumpToLatest } from "./useJumpToLatest";
import { ConversationNav, useActiveExchange } from "./ConversationNav";
import { FastScroller } from "./FastScroller";
import { SelectionAsk } from "./SelectionAsk";
import { composeAskAbout } from "../domain/selectionAsk";
import { voiceLanguage } from "../domain/voiceText";
import {
  answerSpeechKey,
  primeAnswerSpeech,
  stopAnswerSpeech,
  streamAnswerSpeech,
} from "./answerSpeech";
import { readVoicePrefs } from "../data/voiceSettings";
import type { VerseStudyAnswer, VerseStudyService } from "../domain/types";
import { verseStudyService } from "../data/verseStudyService";
import {
  chatTitle,
  getConversation,
  isPassageConversation,
  newChatId,
  newExchangeKey,
  recordExchange,
  removeExchange,
  subscribeConversations,
  truncateConversation,
  updateExchange,
  type ConversationMeta,
  type StudyConversation,
} from "../data/conversationStore";
import { StudyAskBar } from "./StudyAskBar";
import { runStudyExchange } from "./studyExchange";
import {
  afterAnswer,
  contextFor,
  continueWindow,
  storedExchangeRef,
  useNodeDividers,
} from "./contextFlow";
import {
  cancelEdit,
  startEdit,
  stopGeneration,
  useStudyScope,
} from "../data/studyGeneration";
import { AiChatDrawer } from "./AiChatDrawer";
import { AiModeSwitch } from "./AiModeSwitch";
import {
  StudyThread,
  exchangeAnchor,
  threadOutline,
  exchangesFromRecords,
  mergeWithLive,
  nextExchangeId,
  threadBefore,
  type Exchange,
} from "./StudyThread";

type ChatState = {
  /** null = conversa nova, ainda sem pergunta. */
  meta: ConversationMeta | null;
  thread: Exchange[];
  /** Já gravada no histórico (pode ser apagada ou continuada fora daqui). */
  saved: boolean;
};

const EMPTY_CHAT: ChatState = { meta: null, thread: [], saved: false };

let chat: ChatState = EMPTY_CHAT;
const chatListeners = new Set<() => void>();

function setChat(next: ChatState) {
  chat = next;
  chatListeners.forEach((fn) => fn());
}

function subscribeChat(onChange: () => void) {
  chatListeners.add(onChange);
  return () => {
    chatListeners.delete(onChange);
  };
}

/* Histórico mudou (aqui, noutra aba, noutro aparelho): conversa apagada
   (pára a geração e volta a « nova ») ou atualizada — o ecrã segue o
   guardado, mantendo o texto que se está a gerar. */
subscribeConversations(() => {
  if (!chat.meta || !chat.saved) return;
  const stored = getConversation(chat.meta.id);
  if (!stored) {
    stopGeneration(chat.meta.id);
    setChat(EMPTY_CHAT);
    return;
  }
  setChat({ ...chat, thread: mergeWithLive(stored.exchanges, chat.thread) });
});

function metaOf(conversation: StudyConversation): ConversationMeta {
  const { id, bookId, chapterId, verses, versionId, reference } = conversation;
  return { id, bookId, chapterId, verses, versionId, reference };
}

/**
 * Scroll da conversa ao sair do ecrã (ex. referência aberta no leitor): o
 * « Retourner à IA » repõe-o em vez de saltar para a última troca.
 */
let savedScroll: { id: string | null; top: number } | null = null;

function openConversation(conversation: StudyConversation) {
  setChat({
    meta: metaOf(conversation),
    thread: exchangesFromRecords(conversation.exchanges),
    saved: true,
  });
}

/** Resolve uma troca, se a conversa ainda for a do ecrã. */
function settle(conversationId: string, id: number, patch: Partial<Exchange>) {
  if (chat.meta?.id !== conversationId) return;
  setChat({
    ...chat,
    thread: chat.thread.map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    ),
  });
}

/**
 * Pergunta modificada: ela e as seguintes saem da conversa (ecrã primeiro,
 * depois o histórico — o ouvinte do histórico não as repõe) e a geração em
 * curso pára.
 */
function dropFrom(exchangeId: number) {
  const meta = chat.meta;
  if (!meta) return;
  cancelEdit(meta.id);
  const { kept, keepRecords } = threadBefore(chat.thread, exchangeId);
  const wasSaved = chat.saved;
  setChat({ ...chat, thread: kept, saved: wasSaved && keepRecords > 0 });
  stopGeneration(meta.id);
  if (wasSaved) truncateConversation(meta.id, keepRecords);
}

function askChat(
  question: string,
  versionId: string,
  service: VerseStudyService,
  editOf?: number,
  /** Nova tentativa: o texto parcial anterior fica até chegar texto novo. */
  keep?: VerseStudyAnswer,
) {
  if (editOf != null) dropFrom(editOf);
  const meta: ConversationMeta = chat.meta ?? {
    id: newChatId(),
    versionId,
    reference: chatTitle(question),
  };
  const id = nextExchangeId(chat.thread);
  /* Gravada já no pedido (demonstração não entra no histórico): ecrã
     primeiro, depois o histórico — o ouvinte encontra a troca viva. */
  const key = service.demo ? undefined : newExchangeKey();
  setChat({
    ...chat,
    meta,
    saved: chat.saved || Boolean(key),
    thread: [
      ...chat.thread,
      { id, key, question, status: "pending", ...(keep ? { answer: keep } : {}) },
    ],
  });
  if (key) {
    recordExchange(meta, {
      key,
      question,
      status: "pending",
      ...(keep ? { answer: keep } : {}),
      at: Date.now(),
    });
  }
  const window = contextFor(meta.id, key, chat.thread);
  void runStudyExchange(
    meta.id,
    (options) =>
      service.chat(
        {
          ...(isPassageConversation(meta) ? { reference: meta.reference } : {}),
          versionId: meta.versionId,
        },
        question,
        window,
        options,
      ),
    (patch) => settle(meta.id, id, patch),
    { record: key ? { conversationId: meta.id, key } : undefined, keep, question },
  ).then((answer) => afterAnswer(meta.id, key, answer, service));
}

/**
 * Pergunta falhada ou interrompida: sai da conversa (e do histórico) e é
 * perguntada outra vez no fim — o texto parcial que já tinha fica visível
 * até a nova resposta começar.
 */
function retryChat(failed: Exchange, service: VerseStudyService) {
  const conversationId = chat.meta?.id;
  setChat({
    ...chat,
    thread: chat.thread.filter((item) => item.id !== failed.id),
  });
  if (conversationId && failed.key) removeExchange(conversationId, failed.key);
  askChat(
    failed.question,
    readBibleTextVersionPref(),
    service,
    undefined,
    failed.answer,
  );
}

/**
 * « Continuer » a última resposta cortada: a suite junta-se à MESMA troca
 * (sem pergunta nova), com a conversa como contexto.
 */
function continueChat(item: Exchange, service: VerseStudyService) {
  const meta = chat.meta;
  const from = item.answer;
  if (!meta || !from?.text) return;
  const window = continueWindow(meta.id, item, chat.thread);
  const record = storedExchangeRef(meta.id, item.key);
  settle(meta.id, item.id, {
    status: "pending",
    continuing: true,
    code: undefined,
    retryAt: undefined,
    wait: undefined,
  });
  if (record) updateExchange(meta.id, record.key, { status: "pending", answer: from });
  void runStudyExchange(
    meta.id,
    (options) =>
      service.chat(
        {
          ...(isPassageConversation(meta) ? { reference: meta.reference } : {}),
          versionId: meta.versionId,
        },
        item.question,
        window,
        { ...options, intent: "continue" },
      ),
    (patch) => settle(meta.id, item.id, patch),
    { record, continueFrom: from },
  ).then((answer) => afterAnswer(meta.id, record?.key, answer, service));
}

type PassageConversation = Pick<
  StudyConversation,
  "bookId" | "chapterId" | "verses" | "versionId"
>;

export type AiChatScreenProps = {
  /** Secção visível (a gaveta fecha ao sair). */
  active: boolean;
  /** Chip de referência de uma resposta → abre no leitor. */
  onOpenRef: (usfm: string) => void;
  /** Conversa de passagem → abre o passagem no leitor, aba « Étude ». */
  onOpenPassage: (passage: PassageConversation) => void;
  /** ✕ do topo: sai da secção IA para a Bíblia (a conversa fica guardada). */
  onExit: () => void;
  service?: VerseStudyService;
};

export function AiChatScreen({
  active,
  onOpenRef,
  onOpenPassage,
  onExit,
  service = verseStudyService,
}: AiChatScreenProps) {
  const { t, locale } = useUiLocale();
  const state = useSyncExternalStore(subscribeChat, () => chat);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerId = useId();
  const drawerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const lastExchangeRef = useRef<HTMLLIElement>(null);
  /* Barra: « parar » enquanto a resposta desta conversa é escrita; edição. */
  const scope = state.meta?.id ?? null;
  const generation = useStudyScope(scope);
  /* Nós de contexto (geridos pela IA): divisores discretos no fio. */
  const nodes = useNodeDividers(state.saved ? scope : null);

  /* « Voltar » (Android / Esc) fecha primeiro a gaveta. */
  useBackLayer(active && drawerOpen, () => setDrawerOpen(false));


  useEffect(() => {
    if (!active) setDrawerOpen(false);
  }, [active]);

  function jumpTo(exchangeId: number) {
    const target = document.getElementById(exchangeAnchor(anchors, exchangeId));
    if (!target) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }

  /* Foco: entra na gaveta ao abrir e volta ao botão de menu ao fechar. */
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (drawerOpen) drawerRef.current?.focus({ preventScroll: true });
    else if (wasOpenRef.current)
      menuButtonRef.current?.focus({ preventScroll: true });
    wasOpenRef.current = drawerOpen;
  }, [drawerOpen]);

  /* Regresso (« Retourner à IA »): repõe o scroll da mesma conversa antes
     da pintura, uma vez. */
  const bodyRef = useRef<HTMLDivElement>(null);
  const restoredRef = useRef(false);
  useLayoutEffect(() => {
    const saved = savedScroll;
    if (!saved || saved.id !== (chat.meta?.id ?? null) || !bodyRef.current)
      return;
    bodyRef.current.scrollTop = saved.top;
    restoredRef.current = true;
  }, []);

  /* Pergunta nova: sobe ao topo da conversa e a resposta escreve-se por
     baixo, sem o ecrã seguir cada palavra (lê-se do início; padrão das apps
     de chat atuais). Não ao regressar com o scroll reposto. */
  const lengthRef = useRef(state.thread.length);
  useLayoutEffect(() => {
    const grew = state.thread.length > lengthRef.current;
    lengthRef.current = state.thread.length;
    if (restoredRef.current) {
      restoredRef.current = false;
      return;
    }
    if (grew) revealLatest(bodyRef.current, lastExchangeRef.current);
  }, [state.thread.length]);

  /* Sumário: barra lateral (um traço por pergunta, scroll-spy) → painel. */
  const anchors = `ai-chat${useId().replace(/:/g, "")}`;
  const outline = useMemo(() => threadOutline(state.thread), [state.thread]);
  const activeExchange = useActiveExchange(bodyRef, outline, anchors);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [scrubberShown, setScrubberShown] = useState(false);
  /* « Demander à propos »: texto selecionado → citação na barra. */
  const [selecting, setSelecting] = useState(false);
  const [quote, setQuote] = useState<string | null>(null);
  /* Voz (ditar / ouvir): língua da interface; sair do ecrã cala a leitura. */
  const voice = voiceLanguage(locale);
  useEffect(() => {
    if (!active) stopAnswerSpeech();
  }, [active]);
  useEffect(() => stopAnswerSpeech, []);

  /* Auto-scroll inteligente: segue a resposta só com o leitor na base. */
  const last = state.thread[state.thread.length - 1];

  /* Leitura automática (painel « Voix »): a resposta pedida AQUI começa a
     ser lida enquanto é escrita (por partes, desde o 1.º parágrafo) — não
     as antigas ao abrir uma conversa. `armedRef`: ligado no envio. */
  const lastPhaseRef = useRef<{ id: number; status: string } | null>(null);
  const armedRef = useRef(false);
  const speakingRef = useRef<number | null>(null);
  useEffect(() => {
    const previous = lastPhaseRef.current;
    lastPhaseRef.current = last ? { id: last.id, status: last.status } : null;
    if (!last?.answer?.text) return;
    const final = last.status !== "streaming" && last.status !== "pending";
    const key = answerSpeechKey(anchors, last.id);
    if (speakingRef.current === last.id) {
      streamAnswerSpeech(key, last.answer.text, final, voice, false);
      if (final) speakingRef.current = null;
      return;
    }
    const observedLive =
      previous?.id === last.id &&
      (previous.status === "streaming" || previous.status === "pending");
    if (!armedRef.current || !observedLive || !active) return;
    armedRef.current = false;
    if (!readVoicePrefs().autoplay) return;
    speakingRef.current = final ? null : last.id;
    streamAnswerSpeech(key, last.answer.text, final, voice, true);
  }, [last, active, anchors, voice]);
  const live = Boolean(
    last &&
      (last.status === "pending" || last.status === "streaming" || generation.generating),
  );
  const liveSignature = live
    ? `${last?.id}:${last?.status}:${last?.answer?.text.length ?? 0}`
    : `idle:${last?.id ?? ""}:${last?.status ?? ""}`;
  /* Fim do TEXTO: o último parágrafo (referências, « Écouter » e rodapé
     chegam no fim e não são texto novo). */
  const stick = useJumpToLatest(
    bodyRef,
    () => {
      const blocks = lastExchangeRef.current?.querySelectorAll(
        ".ai-study-answer > [data-speech]",
      );
      return blocks?.length
        ? blocks[blocks.length - 1]!
        : (lastExchangeRef.current?.querySelector(".ai-study-answer") ?? null);
    },
    liveSignature,
    live,
    last?.id ?? null,
    /* O seletor de estilo flutua sobre o fundo da conversa. */
    () =>
      bodyRef.current
        ?.closest(".ai-chat-main")
        ?.querySelector(".ai-mode-switch")
        ?.getBoundingClientRect().top ?? Infinity,
  );
  const resetStick = stick.reset;
  useEffect(() => {
    resetStick();
    setQuote(null); /* a citação é da conversa anterior */
  }, [state.meta?.id, resetStick]);

  const meta = state.meta;
  const passage = meta && isPassageConversation(meta) ? meta : null;

  return (
    <div className="ai-chat">
      {/* Gaveta aberta: o resto do ecrã fica inerte (foco preso na gaveta). */}
      <div className="ai-chat-main" inert={drawerOpen}>
        <header className="ai-chat-top">
          <button
            ref={menuButtonRef}
            type="button"
            className="ai-drawer-icon-btn"
            aria-label={t("aiChat.menu")}
            title={t("aiChat.menu")}
            aria-expanded={drawerOpen}
            aria-controls={drawerId}
            onClick={() => setDrawerOpen(true)}
          >
            <YvIcon name="menu" />
          </button>
          <h1 className="ai-chat-top-title">
            {meta?.reference ?? t("aiHistory.title")}
          </h1>
          {/* Nova conversa: « + » na gaveta. */}
          <button
            type="button"
            className="ai-drawer-icon-btn"
            aria-label={t("common.close")}
            title={t("common.close")}
            onClick={onExit}
          >
            <YvIcon name="close" />
          </button>
        </header>

        <div
          ref={bodyRef}
          className="ai-chat-body"
          onScroll={(event) => {
            savedScroll = {
              id: chat.meta?.id ?? null,
              top: event.currentTarget.scrollTop,
            };
          }}
        >
          {state.thread.length ? (
            <>
              {passage ? (
                <button
                  type="button"
                  className="ai-chat-passage"
                  onClick={() => onOpenPassage(passage)}
                >
                  <YvIcon name="menu_book" opsz={20} />
                  {t("aiChat.openPassage", { ref: passage.reference })}
                </button>
              ) : null}
              <StudyThread
                ref={lastExchangeRef}
                thread={state.thread}
                anchors={anchors}
                versionId={meta?.versionId ?? readBibleTextVersionPref()}
                voice={voice}
                onOpenRef={onOpenRef}
                dividers={nodes.dividers}
                trailingDivider={nodes.trailingDivider}
                onRetry={(failed) => retryChat(failed, service)}
                onContinue={(item) => continueChat(item, service)}
                /* Pill sugerida pela IA no fim da resposta → pergunta nova. */
                onSuggest={(question) =>
                  askChat(question, readBibleTextVersionPref(), service)
                }
                onEdit={(exchange) => {
                  if (chat.meta)
                    startEdit(chat.meta.id, exchange.id, exchange.question);
                }}
              />
            </>
          ) : (
            <div className="ai-chat-empty">
              <YvIcon name="chat" filled className="ai-chat-empty-icon" />
              <p className="ai-chat-greeting">{t("aiChat.greeting")}</p>
              <p className="ai-chat-hint">{t("aiChat.greetingHint")}</p>
              {service.demo ? (
                <p className="ai-chat-hint">{t("study.ai.demo")}</p>
              ) : null}
            </div>
          )}
        </div>

        {/* Fast scroller: alça na borda direita + balão da pergunta. */}
        <FastScroller
          scroller={bodyRef}
          entries={outline}
          anchors={anchors}
          enabled={active && !drawerOpen && !outlineOpen && !selecting}
          onOpenOutline={() => setOutlineOpen(true)}
          onShownChange={setScrubberShown}
        />
        {/* Sumário: traços na margem direita → painel com as perguntas. */}
        <ConversationNav
          entries={outline}
          active={activeExchange}
          onJump={jumpTo}
          visible={active && !drawerOpen}
          open={outlineOpen}
          onOpenChange={setOutlineOpen}
          yielding={scrubberShown || selecting}
        />
        {/* Texto selecionado: « Demander à propos » por baixo da seleção. */}
        <SelectionAsk
          scroller={bodyRef}
          enabled={active && !drawerOpen && !outlineOpen}
          onActiveChange={setSelecting}
          onAsk={(text) => {
            if (generation.edit && scope) cancelEdit(scope);
            setQuote(text);
          }}
        />
        {/* « ↓ Nouvelle réponse »: o leitor subiu enquanto a resposta chega. */}
        <div className="ai-chat-jump-wrap">
          {stick.showJump && state.thread.length ? (
            <button
              type="button"
              className="ai-chat-jump"
              onClick={stick.jumpToBottom}
            >
              <YvIcon name="keyboard_arrow_down" opsz={20} />
              {t("aiChat.jumpLatest")}
            </button>
          ) : null}
        </div>
        <StudyAskBar
          className="ai-chat-composer"
          placeholder={t("aiChat.placeholder")}
          /* Versão do leitor: perfil de leitura das conversas novas. */
          onSubmit={(question, editOf) => {
            const asked =
              quote && editOf == null
                ? composeAskAbout(
                    quote,
                    question,
                    t("aiChat.askAboutPrompt"),
                    t("aiChat.askAboutDefault"),
                  )
                : question;
            setQuote(null);
            /* No gesto de enviar: deixa a resposta tocar sozinha no fim. */
            if (readVoicePrefs().autoplay) {
              primeAnswerSpeech();
              armedRef.current = true;
            }
            askChat(asked, readBibleTextVersionPref(), service, editOf);
          }}
          quote={quote}
          onClearQuote={() => setQuote(null)}
          voice={voice}
          modeSwitch={<AiModeSwitch />}
          busy={generation.generating}
          onStop={() => {
            if (scope) stopGeneration(scope);
          }}
          edit={generation.edit}
          draft={generation.draft}
          onCancelEdit={() => {
            if (scope) cancelEdit(scope);
          }}
        />
      </div>

      <div
        className={`ai-chat-scrim${drawerOpen ? " is-open" : ""}`}
        aria-hidden="true"
        onClick={() => setDrawerOpen(false)}
      />
      <aside
        ref={drawerRef}
        id={drawerId}
        className={`ai-chat-drawer${drawerOpen ? " is-open" : ""}`}
        aria-label={t("aiChat.menu")}
        tabIndex={-1}
        inert={!drawerOpen}
      >
        <AiChatDrawer
          open={drawerOpen}
          activeId={meta?.id ?? null}
          onOpenConversation={(conversation) => {
            openConversation(conversation);
            setDrawerOpen(false);
          }}
          onNewConversation={() => {
            setChat(EMPTY_CHAT);
            setDrawerOpen(false);
          }}
        />
      </aside>
    </div>
  );
}

/** Para `React.lazy` na shell (chunk à parte, só com acesso à IA). */
export default AiChatScreen;
