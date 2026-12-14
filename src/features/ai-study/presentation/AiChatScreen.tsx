/**
 * Secção « IA » (menu da app): conversa geral sobre a Bíblia, no padrão das
 * apps de chat móveis — barra de topo (menu · título · sair), a
 * conversa (ou a saudação quando vazia) e a barra de mensagem no fundo. As
 * conversas ficam numa gaveta lateral aberta pelo ícone de menu
 * (`AiChatDrawer`). Retomar uma conversa da aba « Étude » continua-a aqui,
 * com a referência do passagem como contexto.
 *
 * Estado da conversa no módulo: sobrevive a sair e voltar à secção, e a
 * resposta de um pedido em curso chega mesmo com o ecrã desmontado (fica no
 * histórico do aparelho).
 */
import {
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { YvIcon } from "../../../components/YvIcon";
import { readBibleTextVersionPref } from "../../../bible/bibleVersions";
import { useBackLayer } from "../../../hooks/useBackLayer";
import { studyErrorCode, type VerseStudyService } from "../domain/types";
import { verseStudyService } from "../data/verseStudyService";
import {
  chatTitle,
  getConversation,
  isPassageConversation,
  newChatId,
  recordExchange,
  subscribeConversations,
  type ConversationMeta,
  type StudyConversation,
} from "../data/conversationStore";
import { StudyAskBar } from "./StudyAskBar";
import { AiChatDrawer } from "./AiChatDrawer";
import {
  StudyThread,
  answeredTurns,
  exchangesFromRecords,
  nextExchangeId,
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
/** Conversas apagadas com pedidos em curso: a resposta não as recria. */
const deletedIds = new Set<string>();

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

/* Histórico mudou fora do ecrã: conversa apagada (volta a « nova ») ou
   continuada na aba « Étude » (o ecrã mostra o guardado + pedidos em curso). */
subscribeConversations(() => {
  if (!chat.meta || !chat.saved) return;
  const stored = getConversation(chat.meta.id);
  if (!stored) {
    deletedIds.add(chat.meta.id);
    setChat(EMPTY_CHAT);
    return;
  }
  const answered = chat.thread.filter((item) => item.status === "done");
  if (stored.exchanges.length === answered.length) return;
  const pending = chat.thread.filter((item) => item.status === "pending");
  setChat({
    ...chat,
    thread: [...exchangesFromRecords(stored.exchanges), ...pending],
  });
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

function askChat(
  question: string,
  versionId: string,
  service: VerseStudyService,
) {
  const meta: ConversationMeta = chat.meta ?? {
    id: newChatId(),
    versionId,
    reference: chatTitle(question),
  };
  const id = nextExchangeId(chat.thread);
  const history = answeredTurns(chat.thread);
  setChat({
    ...chat,
    meta,
    thread: [...chat.thread, { id, question, status: "pending" }],
  });
  service
    .chat(
      {
        ...(isPassageConversation(meta) ? { reference: meta.reference } : {}),
        versionId: meta.versionId,
      },
      question,
      history,
    )
    .then((answer) => {
      /* Ecrã primeiro: o histórico gravado a seguir já coincide com ele.
         Demonstração não entra no histórico (não é conversa real). */
      settle(meta.id, id, { status: "done", answer });
      if (service.demo || deletedIds.has(meta.id)) return;
      recordExchange(meta, { question, answer, at: Date.now() });
      if (chat.meta?.id === meta.id && !chat.saved)
        setChat({ ...chat, saved: true });
    })
    .catch((error) =>
      settle(meta.id, id, { status: "error", code: studyErrorCode(error) }),
    );
}

/** Pergunta falhada: sai da conversa e é perguntada outra vez. */
function retryChat(failed: Exchange, service: VerseStudyService) {
  setChat({
    ...chat,
    thread: chat.thread.filter((item) => item.id !== failed.id),
  });
  askChat(failed.question, readBibleTextVersionPref(), service);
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
  const { t } = useUiLocale();
  const state = useSyncExternalStore(subscribeChat, () => chat);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerId = useId();
  const drawerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const lastExchangeRef = useRef<HTMLLIElement>(null);

  /* « Voltar » (Android / Esc) fecha primeiro a gaveta. */
  useBackLayer(active && drawerOpen, () => setDrawerOpen(false));

  useEffect(() => {
    if (!active) setDrawerOpen(false);
  }, [active]);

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

  /* Pergunta nova ou resposta: traz a última troca para a vista (não ao
     regressar com o scroll reposto). */
  const lastStatus = state.thread[state.thread.length - 1]?.status;
  useEffect(() => {
    if (restoredRef.current) {
      restoredRef.current = false;
      return;
    }
    lastExchangeRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [state.thread.length, lastStatus]);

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
                onOpenRef={onOpenRef}
                onRetry={(failed) => retryChat(failed, service)}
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

        <StudyAskBar
          className="ai-chat-composer"
          placeholder={t("aiChat.placeholder")}
          /* Versão do leitor: perfil de leitura das conversas novas. */
          onSubmit={(question) =>
            askChat(question, readBibleTextVersionPref(), service)
          }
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
