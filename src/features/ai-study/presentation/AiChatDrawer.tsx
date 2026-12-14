/**
 * Gaveta lateral do ecrã de conversa IA (aberta pelo ícone de menu), no padrão
 * das apps de chat móveis: título + pesquisa no topo, navegação em lista
 * (Conversations / Archivées), recentes numa linha com menu « ⋯ » (arquivar,
 * apagar), controlo dos dados no fim e botão flutuante « Nouvelle
 * conversation ». Tudo local ao aparelho (conversationStore). Abrir uma
 * conversa mostra-a no ecrã de conversa.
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
import {
  archiveAllConversations,
  deleteConversation,
  deleteConversations,
  listConversations,
  readAiPersonalization,
  recencyGroup,
  searchConversations,
  setAiPersonalization,
  setConversationArchived,
  subscribeConversations,
  isPassageConversation,
  type RecencyGroup,
  type StudyConversation,
} from "../data/conversationStore";

type View = "active" | "archived";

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

/* Snapshot estável para useSyncExternalStore: só muda quando o store muda. */
let snapshot: { list: StudyConversation[]; personalize: boolean } | null = null;
function readSnapshot() {
  snapshot ??= {
    list: listConversations(),
    personalize: readAiPersonalization(),
  };
  return snapshot;
}
function subscribe(onChange: () => void) {
  return subscribeConversations(() => {
    snapshot = null;
    onChange();
  });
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
  const { list, personalize } = useSyncExternalStore(subscribe, readSnapshot);
  const [view, setView] = useState<View>("active");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  /* Toque fora fecha o menu « ⋯ » (como os outros menus flutuantes). */
  const closeMenu = useCallback(() => setMenuFor(null), []);
  useDismissOnOutsidePress(menuFor !== null, menuRef, closeMenu);

  /* Reabrir a gaveta: começa limpa (lista ativa, sem pesquisa nem menu). */
  useEffect(() => {
    if (open) return;
    setView("active");
    setQuery("");
    setSearchOpen(false);
    setMenuFor(null);
  }, [open]);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus({ preventScroll: true });
  }, [searchOpen]);

  const counts = useMemo(
    () => ({
      active: list.filter((c) => !c.archived).length,
      archived: list.filter((c) => c.archived).length,
    }),
    [list],
  );

  const groups = useMemo(() => {
    const visible = searchConversations(
      list.filter((c) => c.archived === (view === "archived")),
      query,
    );
    const now = Date.now();
    return GROUP_ORDER.map((group) => ({
      group,
      items: visible.filter((c) => recencyGroup(c.updatedAt, now) === group),
    })).filter((entry) => entry.items.length);
  }, [list, view, query]);

  function closeSearch() {
    setSearchOpen(false);
    setQuery("");
  }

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

  function removeAll() {
    if (!window.confirm(t("aiHistory.deleteAllConfirm"))) return;
    deleteConversations("all");
  }

  function archiveAll() {
    if (!window.confirm(t("aiHistory.archiveAllConfirm"))) return;
    archiveAllConversations();
  }

  const total = counts.active + counts.archived;
  const emptyKey: UiCopyKey = query.trim()
    ? "aiHistory.noResults"
    : view === "archived"
      ? "aiHistory.emptyArchived"
      : "aiHistory.empty";

  const navItems: readonly { id: View; icon: string; label: UiCopyKey }[] = [
    { id: "active", icon: "chat", label: "aiHistory.tab.active" },
    { id: "archived", icon: "archive", label: "aiHistory.tab.archived" },
  ];

  return (
    <div className="ai-drawer">
      <header className="ai-drawer-head">
        {searchOpen ? (
          <label className="ai-drawer-search">
            <YvIcon name="search" opsz={20} />
            <span className="sr-only">{t("aiHistory.search")}</span>
            <input
              ref={searchRef}
              type="search"
              value={query}
              placeholder={t("aiHistory.search")}
              enterKeyHint="search"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.stopPropagation();
                closeSearch();
              }}
            />
            <button
              type="button"
              className="ai-drawer-icon-btn"
              aria-label={t("aiHistory.searchClose")}
              onClick={closeSearch}
            >
              <YvIcon name="close" opsz={20} />
            </button>
          </label>
        ) : (
          <>
            <h1 className="ai-drawer-title">{t("aiHistory.title")}</h1>
            {total ? (
              <button
                type="button"
                className="ai-drawer-icon-btn"
                aria-label={t("aiHistory.search")}
                title={t("aiHistory.search")}
                onClick={() => setSearchOpen(true)}
              >
                <YvIcon name="search" />
              </button>
            ) : null}
          </>
        )}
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
      </nav>

      <div className="ai-drawer-list" aria-live="polite">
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
                    ? conversation.exchanges[conversation.exchanges.length - 1]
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
                                conversation.archived ? "unarchive" : "archive"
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

        {searchOpen ? null : (
          <section className="ai-drawer-section">
            <h2 className="ai-drawer-label">{t("aiHistory.data")}</h2>
            <ul>
              <li>
                <button
                  type="button"
                  className="ai-drawer-row"
                  aria-label={`${t("aiHistory.personalize")} — ${t(
                    personalize ? "aiHistory.on" : "aiHistory.off",
                  )}`}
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
              {counts.active ? (
                <li>
                  <button
                    type="button"
                    className="ai-drawer-row"
                    onClick={archiveAll}
                  >
                    <YvIcon
                      name="archive"
                      opsz={20}
                      className="ai-drawer-row-icon"
                    />
                    <span className="ai-drawer-row-label">
                      {t("aiHistory.archiveAll")}
                    </span>
                  </button>
                </li>
              ) : null}
              {total ? (
                <li>
                  <button
                    type="button"
                    className="ai-drawer-row is-danger"
                    onClick={removeAll}
                  >
                    <YvIcon
                      name="delete"
                      opsz={20}
                      className="ai-drawer-row-icon"
                    />
                    <span className="ai-drawer-row-label">
                      {t("aiHistory.deleteAll")}
                    </span>
                  </button>
                </li>
              ) : null}
            </ul>
            <p className="ai-drawer-note">{t("aiHistory.privacy")}</p>
          </section>
        )}
      </div>

      <button
        type="button"
        className="ai-drawer-new"
        onClick={onNewConversation}
      >
        <YvIcon name="add" opsz={20} />
        {t("aiHistory.new")}
      </button>
    </div>
  );
}
