/**
 * Gaveta lateral do ecrã de conversa IA (aberta pelo ícone de menu), no padrão
 * das apps de chat móveis: título no topo, navegação em lista
 * (Conversations / Études / Archivées), recentes numa linha com menu « ⋯ »
 * (arquivar, apagar) e botão flutuante circular « + » (nova conversa).
 * « Données et mémoire » abre um segundo ecrã na mesma gaveta (drill-down:
 * linha com ›, cabeçalho com ‹ Retour; o voltar do Android regressa à lista):
 * personalização, o que a IA vê, a sua memória (hábitos e notas retidas, cada
 * uma apagável) e a nota de privacidade. « Voix » abre o painel de voz
 * (leitura automática, escolha da voz) da mesma forma. Abrir uma conversa
 * mostra-a no ecrã de conversa.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";
import { YvIcon } from "../../../components/YvIcon";
import { useDismissOnOutsidePress } from "../../../hooks/useDismissOnOutsidePress";
import { useBackLayer } from "../../../hooks/useBackLayer";
import {
  deleteConversation,
  listConversations,
  readAiPersonalization,
  recencyGroup,
  setAiPersonalization,
  setConversationArchived,
  subscribeConversations,
  isPassageConversation,
  type RecencyGroup,
  type StudyConversation,
} from "../data/conversationStore";
import {
  clearAiMemory,
  deleteMemoryNote,
  listMemoryNotes,
  subscribeAiMemory,
  type MemoryNote,
} from "../data/aiMemory";
import {
  buildReaderProfile,
  summarizeReaderProfile,
  type ProfileSummaryItem,
} from "../data/readerProfile";
import {
  clearReadingHabits,
  subscribeReadingHabits,
} from "../../../readingHabits";
import { readBibleTextVersionPref } from "../../../bible/bibleVersions";
import { useVoicePrefs } from "../data/voiceSettings";
import { selectedVoice, voiceName } from "../domain/voicePrefs";
import { AiVoiceSettings } from "./AiVoiceSettings";

const SEEN_COPY: Record<ProfileSummaryItem["key"], UiCopyKey> = {
  readings: "aiHistory.seen.readings",
  opened: "aiHistory.seen.opened",
  highlights: "aiHistory.seen.highlights",
  notes: "aiHistory.seen.notes",
  plans: "aiHistory.seen.plans",
  searches: "aiHistory.seen.searches",
  conversations: "aiHistory.seen.conversations",
  memories: "aiHistory.seen.memories",
};

/** Conversas gerais · estudos de versículos (aba « Étude ») · arquivadas. */
type View = "chats" | "verses" | "archived";

function inView(conversation: StudyConversation, view: View): boolean {
  if (view === "archived") return Boolean(conversation.archived);
  if (conversation.archived) return false;
  return isPassageConversation(conversation) === (view === "verses");
}

const GROUP_COPY: Record<RecencyGroup, UiCopyKey> = {
  today: "aiHistory.group.today",
  week: "aiHistory.group.week",
  month: "aiHistory.group.month",
  older: "aiHistory.group.older",
};
const GROUP_ORDER: readonly RecencyGroup[] = [
  "today",
  "week",
  "month",
  "older",
];

/* Snapshot estável para useSyncExternalStore: só muda quando um store muda
   (conversas, memória da IA, hábitos de leitura). */
let snapshot: {
  list: StudyConversation[];
  personalize: boolean;
  notes: MemoryNote[];
  revision: number;
} | null = null;
let revision = 0;
function readSnapshot() {
  snapshot ??= {
    list: listConversations(),
    personalize: readAiPersonalization(),
    notes: listMemoryNotes(),
    revision,
  };
  return snapshot;
}
function subscribe(onChange: () => void) {
  const changed = () => {
    snapshot = null;
    revision += 1;
    onChange();
  };
  const offs = [
    subscribeConversations(changed),
    subscribeAiMemory(changed),
    subscribeReadingHabits(changed),
  ];
  return () => offs.forEach((off) => off());
}

type Props = {
  /** Gaveta visível; fechada, a vista volta ao início (lista ativa). */
  open: boolean;
  /** Conversa mostrada no ecrã (linha destacada). */
  activeId: string | null;
  onOpenConversation: (conversation: StudyConversation) => void;
  onNewConversation: () => void;
};

export function AiChatDrawer({
  open,
  activeId,
  onOpenConversation,
  onNewConversation,
}: Props) {
  const { t } = useUiLocale();
  const { list, personalize, notes, revision: storeRevision } =
    useSyncExternalStore(subscribe, readSnapshot);
  const [view, setView] = useState<View>("chats");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  /* Segundo ecrã (por cima da lista, na mesma gaveta): « Données et
     mémoire » ou o painel « Voix ». */
  const [sub, setSub] = useState<"data" | "voice" | null>(null);
  const dataOpen = sub === "data";
  const voicePrefs = useVoicePrefs();
  const backRef = useRef<HTMLButtonElement>(null);
  const dataRowRef = useRef<HTMLButtonElement>(null);
  const voiceRowRef = useRef<HTMLButtonElement>(null);
  const lastSub = useRef<typeof sub>(null);
  useBackLayer(open && sub !== null, () => setSub(null));

  /* Foco segue a navegação: entrar → « Retour »; voltar → a linha de origem. */
  useEffect(() => {
    if (sub) backRef.current?.focus({ preventScroll: true });
    else if (lastSub.current && open) {
      const row = lastSub.current === "voice" ? voiceRowRef : dataRowRef;
      row.current?.focus({ preventScroll: true });
    }
    lastSub.current = sub;
  }, [sub, open]);

  /* Toque fora fecha o menu « ⋯ » (como os outros menus flutuantes). */
  const closeMenu = useCallback(() => setMenuFor(null), []);
  useDismissOnOutsidePress(menuFor !== null, menuRef, closeMenu);

  /* Reabrir a gaveta: começa limpa (conversas, sem menu aberto). */
  useEffect(() => {
    if (open) return;
    setView("chats");
    setMenuFor(null);
    setSub(null);
  }, [open]);

  /* Transparência: o que a IA recebe, em números, e o retrato dos hábitos
     (lido ao abrir a gaveta e quando um store muda). */
  const { seen, habits } = useMemo(() => {
    if (!open || !dataOpen || !personalize) {
      return { seen: [], habits: undefined };
    }
    try {
      const profile = buildReaderProfile(readBibleTextVersionPref());
      return {
        seen: summarizeReaderProfile(profile).filter((item) => item.count > 0),
        habits: profile.habits,
      };
    } catch {
      return { seen: [], habits: undefined };
    }
  }, [open, dataOpen, personalize, storeRevision]);

  function forgetAll() {
    if (!window.confirm(t("aiHistory.memory.clearConfirm"))) return;
    clearAiMemory();
    clearReadingHabits();
  }

  const counts = useMemo(
    () => ({
      chats: list.filter((c) => inView(c, "chats")).length,
      verses: list.filter((c) => inView(c, "verses")).length,
      archived: list.filter((c) => inView(c, "archived")).length,
    }),
    [list],
  );

  const groups = useMemo(() => {
    const visible = list.filter((c) => inView(c, view));
    const now = Date.now();
    return GROUP_ORDER.map((group) => ({
      group,
      items: visible.filter((c) => recencyGroup(c.updatedAt, now) === group),
    })).filter((entry) => entry.items.length);
  }, [list, view]);

  function remove(conversation: StudyConversation) {
    setMenuFor(null);
    if (
      !window.confirm(
        t("aiHistory.deleteConfirm", { ref: conversation.reference }),
      )
    ) {
      return;
    }
    deleteConversation(conversation.id);
  }

  function toggleArchived(conversation: StudyConversation) {
    setMenuFor(null);
    setConversationArchived(conversation.id, !conversation.archived);
  }

  const emptyKey: UiCopyKey =
    view === "archived"
      ? "aiHistory.emptyArchived"
      : view === "verses"
        ? "aiHistory.emptyVerses"
        : "aiHistory.empty";

  const navItems: readonly { id: View; icon: string; label: UiCopyKey }[] = [
    { id: "chats", icon: "chat", label: "aiHistory.tab.active" },
    { id: "verses", icon: "menu_book", label: "aiHistory.tab.verses" },
    { id: "archived", icon: "archive", label: "aiHistory.tab.archived" },
  ];

  if (sub === "voice") {
    return <AiVoiceSettings backRef={backRef} onBack={() => setSub(null)} />;
  }

  if (dataOpen) {
    return (
      <div className="ai-drawer-wrap">
        <div className="ai-drawer is-sub">
          <header className="ai-drawer-head is-sub">
            <button
              ref={backRef}
              type="button"
              className="ai-drawer-icon-btn"
              aria-label={t("common.back")}
              title={t("common.back")}
              onClick={() => setSub(null)}
            >
              <YvIcon name="chevron_left" opsz={24} />
            </button>
            <h2 className="ai-drawer-title is-sub">{t("aiHistory.data")}</h2>
          </header>
          <div className="ai-drawer-list">
            <section className="ai-drawer-section">
              <ul>
                <li>
                  <button
                    type="button"
                    className="ai-drawer-row"
                    role="switch"
                    aria-checked={personalize}
                    onClick={() => setAiPersonalization(!personalize)}
                  >
                    <YvIcon
                      name="person"
                      opsz={20}
                      className="ai-drawer-row-icon"
                    />
                    <span className="ai-drawer-row-label is-wrap">
                      {t("aiHistory.personalize")}
                      <span className="ai-drawer-hint">
                        {t("aiHistory.personalizeHint")}
                      </span>
                    </span>
                    <span
                      className={`ai-drawer-switch${personalize ? " is-on" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                </li>
              </ul>
              {personalize ? (
                <div className="ai-drawer-seen">
                  <h3 className="ai-drawer-seen-title">
                    {t("aiHistory.seen.title")}
                  </h3>
                  {seen.length ? (
                    <ul className="ai-drawer-seen-list">
                      {seen.map((item) => (
                        <li key={item.key}>
                          <span>{t(SEEN_COPY[item.key])}</span>
                          <span className="ai-drawer-count">{item.count}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="ai-drawer-hint">{t("aiHistory.seen.none")}</p>
                  )}
                </div>
              ) : null}
              {personalize ? (
                <div className="ai-drawer-seen ai-drawer-memory">
                  <h3 className="ai-drawer-seen-title">
                    {t("aiHistory.memory.title")}
                  </h3>
                  {habits ? (
                    <p className="ai-drawer-memory-habits">
                      {t("aiHistory.memory.habits", {
                        days: habits.daysActive,
                        streak: habits.streakCurrent,
                        percent: habits.biblePercent.toLocaleString("fr-FR"),
                      })}
                    </p>
                  ) : null}
                  {notes.length ? (
                    <ul className="ai-drawer-memory-list">
                      {notes.map((note) => (
                        <li key={note.id}>
                          <span>{note.text}</span>
                          <button
                            type="button"
                            className="ai-drawer-icon-btn"
                            aria-label={t("aiHistory.memory.forget", {
                              text: note.text,
                            })}
                            title={t("aiHistory.memory.forgetShort")}
                            onClick={() => deleteMemoryNote(note.id)}
                          >
                            <YvIcon name="close" opsz={20} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="ai-drawer-hint">{t("aiHistory.memory.none")}</p>
                  )}
                  {notes.length || habits ? (
                    <button
                      type="button"
                      className="ai-drawer-memory-clear"
                      onClick={forgetAll}
                    >
                      {t("aiHistory.memory.clear")}
                    </button>
                  ) : null}
                </div>
              ) : null}
              <p className="ai-drawer-note">{t("aiHistory.privacy")}</p>
            </section>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ai-drawer-wrap">
      <div className="ai-drawer">
        <header className="ai-drawer-head">
          <h2 className="ai-drawer-title">{t("aiHistory.title")}</h2>
        </header>

        <nav className="ai-drawer-nav" aria-label={t("aiHistory.title")}>
          {navItems.map((item) => {
            const selected = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`ai-drawer-row is-nav${selected ? " is-on" : ""}`}
                aria-pressed={selected}
                onClick={() => setView(item.id)}
              >
                <YvIcon
                  name={item.icon}
                  opsz={20}
                  className="ai-drawer-row-icon"
                />
                <span className="ai-drawer-row-label">{t(item.label)}</span>
                {counts[item.id] ? (
                  <span className="ai-drawer-count">{counts[item.id]}</span>
                ) : null}
              </button>
            );
          })}
          <button
            ref={dataRowRef}
            type="button"
            className="ai-drawer-row is-nav"
            onClick={() => {
              setMenuFor(null);
              setSub("data");
            }}
          >
            <YvIcon name="person" opsz={20} className="ai-drawer-row-icon" />
            <span className="ai-drawer-row-label is-wrap">
              {t("aiHistory.data")}
              <span className="ai-drawer-hint">
                {t(personalize ? "aiHistory.dataOn" : "aiHistory.dataOff")}
              </span>
            </span>
            <YvIcon
              name="chevron_right"
              opsz={20}
              className="ai-drawer-row-chevron"
            />
          </button>
          <button
            ref={voiceRowRef}
            type="button"
            className="ai-drawer-row is-nav"
            onClick={() => {
              setMenuFor(null);
              setSub("voice");
            }}
          >
            <YvIcon name="volume_up" opsz={20} className="ai-drawer-row-icon" />
            <span className="ai-drawer-row-label is-wrap">
              {t("voice.settings")}
              <span className="ai-drawer-hint">
                {t(voicePrefs.autoplay ? "voice.rowAuto" : "voice.rowManual", {
                  name: voiceName(selectedVoice(voicePrefs)),
                })}
              </span>
            </span>
            <YvIcon
              name="chevron_right"
              opsz={20}
              className="ai-drawer-row-chevron"
            />
          </button>
        </nav>

        <div className="ai-drawer-list">
          {groups.length ? (
            groups.map(({ group, items }) => (
              <section key={group} className="ai-drawer-section">
                <h2 className="ai-drawer-label">{t(GROUP_COPY[group])}</h2>
                <ul>
                  {items.map((conversation) => {
                    /* Passagem: título é a referência, a pergunta vem a seguir;
                     conversa geral: o título já é a pergunta. */
                    const passage = isPassageConversation(conversation);
                    const last = passage
                      ? conversation.exchanges[
                          conversation.exchanges.length - 1
                        ]
                      : undefined;
                    const menuOpen = menuFor === conversation.id;
                    const current = conversation.id === activeId;
                    return (
                      <li key={conversation.id} className="ai-drawer-item">
                        <button
                          type="button"
                          className={`ai-drawer-row${current ? " is-on" : ""}`}
                          aria-current={current ? "page" : undefined}
                          onClick={() => onOpenConversation(conversation)}
                        >
                          <YvIcon
                            name={passage ? "menu_book" : "chat"}
                            opsz={20}
                            className="ai-drawer-row-icon"
                          />
                          <span className="ai-drawer-row-label">
                            <span
                              className={passage ? "ai-drawer-ref" : undefined}
                            >
                              {conversation.reference}
                            </span>
                            {last ? (
                              <span className="ai-drawer-snippet">
                                {" "}
                                · {last.question}
                              </span>
                            ) : null}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="ai-drawer-icon-btn is-more"
                          aria-label={t("aiHistory.more", {
                            ref: conversation.reference,
                          })}
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                          onClick={() =>
                            setMenuFor(menuOpen ? null : conversation.id)
                          }
                        >
                          <YvIcon name="more_horiz" opsz={20} />
                        </button>
                        {menuOpen ? (
                          <div
                            ref={menuRef}
                            className="ai-drawer-menu"
                            role="menu"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              className="ai-drawer-menu-item"
                              onClick={() => toggleArchived(conversation)}
                            >
                              <YvIcon
                                name={
                                  conversation.archived
                                    ? "unarchive"
                                    : "archive"
                                }
                                opsz={20}
                              />
                              {t(
                                conversation.archived
                                  ? "aiHistory.unarchive"
                                  : "aiHistory.archive",
                              )}
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              className="ai-drawer-menu-item is-danger"
                              onClick={() => remove(conversation)}
                            >
                              <YvIcon name="delete" opsz={20} />
                              {t("aiHistory.delete")}
                            </button>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          ) : (
            <p className="ai-drawer-empty">{t(emptyKey)}</p>
          )}

        </div>
      </div>

      {/* Fora do contentor com fading: o botão fica sempre nítido. */}
      <button
        type="button"
        className="ai-drawer-new"
        aria-label={t("aiHistory.new")}
        title={t("aiHistory.new")}
        onClick={onNewConversation}
      >
        <YvIcon name="add" />
      </button>
    </div>
  );
}
