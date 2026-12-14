/**
 * Secção « IA » (menu da app): controlo dos dados da conversa com a IA,
 * no padrão das apps de IA — histórico por data, pesquisa, arquivar, apagar,
 * apagar tudo e personalização desligável. Tudo local ao aparelho
 * (conversationStore). Abrir uma conversa leva ao passagem, aba « Étude ».
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";
import { YvIcon } from "../../../components/YvIcon";
import { SettingsGroup } from "../../../components/profile/SettingsGroup";
import { SettingsRow } from "../../../components/profile/SettingsRow";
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
const GROUP_ORDER: readonly RecencyGroup[] = ["today", "week", "month", "older"];

/* Snapshot estável para useSyncExternalStore: só muda quando o store muda. */
let snapshot: { list: StudyConversation[]; personalize: boolean } | null = null;
function readSnapshot() {
  snapshot ??= { list: listConversations(), personalize: readAiPersonalization() };
  return snapshot;
}
function subscribe(onChange: () => void) {
  return subscribeConversations(() => {
    snapshot = null;
    onChange();
  });
}

export type AiHistoryPanelProps = {
  active: boolean;
  onOpenConversation: (conversation: StudyConversation) => void;
};

export function AiHistoryPanel({ active, onOpenConversation }: AiHistoryPanelProps) {
  const { t, dateLocale } = useUiLocale();
  const { list, personalize } = useSyncExternalStore(subscribe, readSnapshot);
  const [view, setView] = useState<View>("active");
  const [query, setQuery] = useState("");

  /* Reabrir a secção: começa limpa (lista ativa, sem filtro). */
  useEffect(() => {
    if (active) return;
    setView("active");
    setQuery("");
  }, [active]);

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

  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(dateLocale, { day: "numeric", month: "short" }),
    [dateLocale],
  );
  const timeFormat = useMemo(
    () => new Intl.DateTimeFormat(dateLocale, { hour: "2-digit", minute: "2-digit" }),
    [dateLocale],
  );

  function remove(conversation: StudyConversation) {
    if (!window.confirm(t("aiHistory.deleteConfirm", { ref: conversation.reference }))) {
      return;
    }
    deleteConversation(conversation.id);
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

  return (
    <div className="profile-settings ai-history">
      <header className="ai-history-head">
        <h1 className="ai-history-title">{t("aiHistory.title")}</h1>
        <p className="ai-history-lead">{t("aiHistory.lead")}</p>
      </header>

      {total ? (
        <label className="ai-history-search">
          <YvIcon name="search" className="ai-history-search-icon" opsz={20} />
          <span className="sr-only">{t("aiHistory.search")}</span>
          <input
            type="search"
            value={query}
            placeholder={t("aiHistory.search")}
            enterKeyHint="search"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query) {
                event.stopPropagation();
                setQuery("");
              }
            }}
          />
        </label>
      ) : null}

      <div className="profile-settings-tabs" role="tablist" aria-label={t("aiHistory.title")}>
        {(["active", "archived"] as const).map((id) => {
          const selected = view === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`ai-history-tab-${id}`}
              className={`profile-settings-tab${selected ? " is-active" : ""}`}
              aria-selected={selected}
              aria-controls="ai-history-list"
              tabIndex={selected ? 0 : -1}
              onClick={() => setView(id)}
            >
              {t(id === "active" ? "aiHistory.tab.active" : "aiHistory.tab.archived")}
              {counts[id] ? <span className="ai-history-count">{counts[id]}</span> : null}
            </button>
          );
        })}
      </div>

      <div
        id="ai-history-list"
        role="tabpanel"
        aria-labelledby={`ai-history-tab-${view}`}
        className="ai-history-list"
      >
        {groups.length ? (
          groups.map(({ group, items }) => (
            <section key={group} className="ai-history-group" aria-label={t(GROUP_COPY[group])}>
              <h2 className="settings-group-title">{t(GROUP_COPY[group])}</h2>
              <ul>
                {items.map((conversation) => {
                  const last = conversation.exchanges[conversation.exchanges.length - 1];
                  const when = new Date(conversation.updatedAt);
                  const stamp =
                    group === "today" ? timeFormat.format(when) : dateFormat.format(when);
                  const count = conversation.exchanges.length;
                  return (
                    <li key={conversation.id} className="ai-history-item">
                      <button
                        type="button"
                        className="ai-history-open"
                        onClick={() => onOpenConversation(conversation)}
                      >
                        <span className="ai-history-ref">{conversation.reference}</span>
                        {last ? (
                          <span className="ai-history-snippet">{last.question}</span>
                        ) : null}
                        <span className="ai-history-meta">
                          {t(count === 1 ? "aiHistory.questionsOne" : "aiHistory.questions", {
                            n: count,
                          })}
                          {" · "}
                          {stamp}
                        </span>
                      </button>
                      <div className="ai-history-actions">
                        <button
                          type="button"
                          className="ai-history-action"
                          aria-label={t(
                            conversation.archived ? "aiHistory.unarchive" : "aiHistory.archive",
                          )}
                          title={t(
                            conversation.archived ? "aiHistory.unarchive" : "aiHistory.archive",
                          )}
                          onClick={() =>
                            setConversationArchived(conversation.id, !conversation.archived)
                          }
                        >
                          <YvIcon
                            name={conversation.archived ? "unarchive" : "archive"}
                            opsz={20}
                          />
                        </button>
                        <button
                          type="button"
                          className="ai-history-action is-danger"
                          aria-label={t("aiHistory.delete")}
                          title={t("aiHistory.delete")}
                          onClick={() => remove(conversation)}
                        >
                          <YvIcon name="delete" opsz={20} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        ) : (
          <p className="ai-history-empty">{t(emptyKey)}</p>
        )}
      </div>

      <SettingsGroup title={t("aiHistory.data")}>
        <SettingsRow
          icon="person"
          label={t("aiHistory.personalize")}
          value={t("aiHistory.personalizeHint")}
          onClick={() => setAiPersonalization(!personalize)}
          aria-label={`${t("aiHistory.personalize")} — ${t(
            personalize ? "aiHistory.on" : "aiHistory.off",
          )}`}
          trailing={
            <span
              className={`ai-history-switch${personalize ? " is-on" : ""}`}
              aria-hidden="true"
            />
          }
        />
        {counts.active ? (
          <SettingsRow icon="archive" label={t("aiHistory.archiveAll")} onClick={archiveAll} />
        ) : null}
        {total ? (
          <SettingsRow
            icon="delete"
            danger
            label={t("aiHistory.deleteAll")}
            onClick={removeAll}
          />
        ) : null}
      </SettingsGroup>

      <p className="ai-history-note">{t("aiHistory.privacy")}</p>
    </div>
  );
}

/** Para `React.lazy` na shell (chunk à parte, só com acesso à IA). */
export default AiHistoryPanel;
