import { useEffect, useId, useRef, useState } from "react";
import { useRememberedScroll } from "../hooks/useRememberedScroll";
import {
  clearBibleReadingHistory,
  formatActivityWhen,
  listBibleReadingHistory,
  type ActivityEvent,
} from "../activityLog";
import {
  toReadingHistoryItem,
  type HistorySelectPayload,
} from "../bible/readingHistoryRepository";
import type { ReadingHistoryItem } from "../bible/readingScope";
import { resolveBookDisplay } from "../bible/bibleCatalogRepository";
import { localBooksForVersion, type LocalVersionId } from "../bible/passageForVersion";
import { useUiLocale } from "../i18n/UiLocaleContext";

export type BibleHistorySelect = HistorySelectPayload;

/** Lista como o painel a mostra (mais recente primeiro) e a posição escolhida. */
export type BibleHistoryQueue = {
  queue: readonly BibleHistorySelect[];
  index: number;
};

export type BibleHistorySheetProps = {
  open: boolean;
  onSelect: (ref: BibleHistorySelect, at: BibleHistoryQueue) => void;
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
/** Títulos dos livros das versões locais (HT98, Apócrifos), por USFM. */
type LocalTitles = ReadonlyMap<LocalVersionId, ReadonlyMap<string, string>>;
const LOCAL_TITLE_VERSIONS: readonly LocalVersionId[] = ["ht98", "apoc"];

/**
 * Nome do livro na versão da leitura (nunca o USFM): catálogo da versão
 * (HT98 « Jenèz », Apócrifos « Hénoch »); S21 = cânone francês. O nome
 * guardado na leitura só serve se não for o próprio USFM (leituras antigas).
 */
function historyBookTitle(item: ReadingHistoryItem, localTitles: LocalTitles): string {
  const usfm = item.usfm.toUpperCase();
  const fromCatalog =
    item.versionId === "s21"
      ? null
      : localTitles.get(item.versionId as LocalVersionId)?.get(usfm)?.trim();
  if (fromCatalog) return fromCatalog;
  const stored = item.localizedBookName?.trim();
  if (stored && stored.toUpperCase() !== usfm) return stored;
  return resolveBookDisplay(usfm);
}

function historyDisplayLabel(item: ReadingHistoryItem, localTitles: LocalTitles): string {
  const book = historyBookTitle(item, localTitles);
  return item.verse != null
    ? `${book} ${item.chapter}.${item.verse}`
    : `${book} ${item.chapter}`;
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
  const [localTitles, setLocalTitles] = useState<LocalTitles>(() => new Map());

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
    void Promise.all(
      LOCAL_TITLE_VERSIONS.map(async (version) => {
        const books = await localBooksForVersion(version).catch(() => []);
        const titles = new Map(
          books.map((book) => [
            String(book.id || "").toUpperCase(),
            String(book.title || "").trim(),
          ]),
        );
        return [version, titles] as const;
      }),
    ).then((entries) => {
      if (!cancelled) setLocalTitles(new Map(entries));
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
              const label = historyDisplayLabel(item, localTitles);
              return (
                <li key={eventId} className="bible-history-row">
                  <button
                    type="button"
                    className="bible-yv-history-panel-item"
                    onClick={() =>
                      onSelect(toSelect(item), {
                        queue: rows.map((row) => toSelect(row.item)),
                        index: rows.findIndex((row) => row.eventId === eventId),
                      })
                    }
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
