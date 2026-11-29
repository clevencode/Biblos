import { useEffect, useId, useRef, useState } from "react";
import { useRememberedScroll } from "../hooks/useRememberedScroll";
import {
  clearBibleReadingHistory,
  formatActivityWhen,
  listBibleReadingHistory,
  type ActivityEvent,
} from "../activityLog";
import {
  readingLabelForItem,
  toReadingHistoryItem,
  type HistorySelectPayload,
} from "../bible/readingHistoryRepository";
import type { ReadingHistoryItem } from "../bible/readingScope";
import { ht1998Books } from "../bible/ht1998";
import { useUiLocale } from "../i18n/UiLocaleContext";

export type BibleHistorySelect = HistorySelectPayload;

export type BibleHistorySheetProps = {
  open: boolean;
  onSelect: (ref: BibleHistorySelect) => void;
  onHistoryChange?: () => void;
};

type HistoryRow = {
  eventId: string;
  at: string;
  item: ReadingHistoryItem;
};

function rowsFromEvents(events: ActivityEvent[]): HistoryRow[] {
  const rows: HistoryRow[] = [];
  for (const event of events) {
    const item = toReadingHistoryItem(event);
    if (!item) continue;
    rows.push({ eventId: event.id, at: event.at, item });
  }
  return rows;
}

function toSelect(item: ReadingHistoryItem): BibleHistorySelect {
  return {
    versionId: item.versionId,
    bookId: item.usfm,
    chapterId: String(item.chapter),
    verse: item.verse ?? null,
  };
}

/** HT98: título do livro na língua de origem (ex. Jan, não Jean). */
function historyDisplayLabel(
  item: ReadingHistoryItem,
  htTitles: ReadonlyMap<string, string>,
): string {
  if (item.versionId === "ht98") {
    const title = htTitles.get(item.usfm.toUpperCase())?.trim();
    if (title) {
      return item.verse != null
        ? `${title} ${item.chapter}.${item.verse}`
        : `${title} ${item.chapter}`;
    }
  }
  return readingLabelForItem(item);
}

export function BibleHistorySheet({
  open,
  onSelect,
  onHistoryChange,
}: BibleHistorySheetProps) {
  const { t, dateLocale } = useUiLocale();
  const titleId = useId();
  const [rows, setRows] = useState<HistoryRow[]>([]);
  /* Ao voltar (ex. « Retourner à … » depois de um salto): mesma posição da lista. */
  const bodyRef = useRef<HTMLDivElement | null>(null);
  useRememberedScroll("history", open, rows.length > 0, bodyRef);
  const [htTitles, setHtTitles] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );

  function refresh() {
    /* Todo o histórico guardado (sem corte a 40). */
    setRows(rowsFromEvents(listBibleReadingHistory()));
  }

  useEffect(() => {
    if (!open) return;
    refresh();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void ht1998Books()
      .then((books) => {
        if (cancelled) return;
        setHtTitles(
          new Map(
            books.map((book) => [
              String(book.id || "").toUpperCase(),
              String(book.title || "").trim(),
            ]),
          ),
        );
      })
      .catch(() => {
        if (!cancelled) setHtTitles(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  /* Escape / voltar: pilha de voltar do leitor (subscribeReaderShellBack). */

  function clearAll() {
    if (rows.length === 0) return;
    const ok = window.confirm(t("history.clearAllConfirm"));
    if (!ok) return;
    clearBibleReadingHistory();
    refresh();
    onHistoryChange?.();
  }

  if (!open) return null;

  return (
    <div
      className="bible-yv-history-panel top-floating-sheet is-open"
      role="dialog"
      aria-modal="false"
      aria-label={t("history.title")}
    >
      <header className="bible-yv-history-panel-head is-actions-only">
        <span id={titleId} className="sr-only">
          {t("history.title")}
        </span>
        <div className="bible-yv-history-panel-meta" aria-live="polite">
          {rows.length === 0 ? (
            <span>{t("history.recent")}</span>
          ) : (
            <span>
              {rows.length === 1
                ? t("history.countOne", { n: rows.length })
                : t("history.count", { n: rows.length })}
            </span>
          )}
        </div>
        <div className="bible-yv-history-panel-actions">
          {rows.length > 0 ? (
            <button
              type="button"
              className="bible-yv-history-panel-clear"
              onClick={clearAll}
              aria-label={t("common.clear")}
              title={t("history.clearAll")}
            >
              {t("common.clear")}
            </button>
          ) : null}
        </div>
      </header>

      <div ref={bodyRef} className="bible-yv-history-panel-body">
        <ul className="bible-yv-history-panel-list" aria-label={t("history.title")}>
          {rows.length === 0 ? (
            <li className="bible-yv-history-panel-empty">{t("history.empty")}</li>
          ) : (
            rows.map(({ eventId, at, item }) => {
              const label = historyDisplayLabel(item, htTitles);
              return (
                <li key={eventId} className="bible-history-row">
                  <button
                    type="button"
                    className="bible-yv-history-panel-item"
                    onClick={() => onSelect(toSelect(item))}
                  >
                    <span className="bible-yv-history-panel-ref">
                      <span
                        className="bible-history-version-badge"
                        data-version={item.versionId}
                      >
                        {item.versionBadge}
                      </span>
                      {label}
                    </span>
                    <span className="bible-yv-history-panel-when">
                      {formatActivityWhen(at, dateLocale)}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
