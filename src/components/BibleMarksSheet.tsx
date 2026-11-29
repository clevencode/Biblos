import { useEffect, useId, useState } from "react";
import type { HistorySelectPayload } from "../bible/readingHistoryRepository";
import { offlinePassage } from "../bibleOffline";
import { resolveBookDisplay } from "../bible/bibleCatalogRepository";
import type { BibleTextVersionId } from "../bible/bibleVersions";
import { versionForMarkedBook } from "../bible/markVersion";
import {
  fetchPassageForVersion,
  isLocalVersion,
  localBooksForVersion,
} from "../bible/passageForVersion";
import type { YouVersionBook } from "../youversion/client";
import {
  listAllVerseMarks,
  subscribeVerseMarksRevision,
  type SavedVerseMark,
} from "../verseMarks";
import { useUiLocale } from "../i18n/UiLocaleContext";
import type { ResolvedTheme } from "../theme";
import { verseMarkTone } from "../verseColors";

/** As marcas não guardam a versão: o leitor escolhe-a (HT98 / Apócrifos / S21). */
export type BibleMarksSelect = Omit<HistorySelectPayload, "versionId">;

export type BibleMarksSheetProps = {
  open: boolean;
  onSelect: (ref: BibleMarksSelect) => void;
  /** Versão aberta e o seu catálogo: decidem a versão (e língua) de cada marca. */
  textVersion: BibleTextVersionId;
  currentBooks: readonly YouVersionBook[];
  /** Tema actual: a amostra usa o mesmo tom do marcador do leitor. */
  uiTheme: ResolvedTheme;
};

function markToSelect(mark: SavedVerseMark): BibleMarksSelect {
  return {
    bookId: mark.bookId,
    chapterId: mark.chapterId,
    verse: mark.verse,
  };
}

/** Título e texto de uma marca, na versão (e língua) onde abre. */
type MarkDisplay = { title: string; text: string };

/**
 * Por marca: versão (regra de `versionForMarkedBook`), título do livro do
 * catálogo dessa versão e texto do versículo nessa versão — um pedido por
 * capítulo e versão.
 */
async function loadMarkDisplays(
  marks: SavedVerseMark[],
  textVersion: BibleTextVersionId,
  currentBooks: readonly YouVersionBook[],
): Promise<Record<string, MarkDisplay>> {
  const versions = await Promise.all(
    marks.map((mark) => versionForMarkedBook(mark.bookId, textVersion, currentBooks)),
  );

  const catalogs = new Map<BibleTextVersionId, readonly YouVersionBook[] | null>();
  catalogs.set(textVersion, currentBooks);
  for (const version of new Set(versions)) {
    if (catalogs.has(version)) continue;
    catalogs.set(
      version,
      isLocalVersion(version)
        ? await localBooksForVersion(version).catch(() => null)
        : null /* S21: títulos do cânone (resolveBookDisplay) */,
    );
  }

  type ChapterGroup = {
    version: BibleTextVersionId;
    chapterKey: string;
    marks: SavedVerseMark[];
  };
  const byChapter = new Map<string, ChapterGroup>();
  const out: Record<string, MarkDisplay> = {};
  marks.forEach((mark, i) => {
    const version = versions[i]!;
    out[mark.key] = {
      title: resolveBookDisplay(
        mark.bookId,
        catalogs.get(version) as YouVersionBook[] | null,
      ),
      text: "",
    };
    const chapterKey = `${mark.bookId}.${mark.chapterId}`;
    const groupKey = `${version}:${chapterKey}`;
    const group = byChapter.get(groupKey);
    if (group) group.marks.push(mark);
    else byChapter.set(groupKey, { version, chapterKey, marks: [mark] });
  });

  await Promise.all(
    [...byChapter.values()].map(async ({ version, chapterKey, marks: group }) => {
      try {
        const result =
          version === "s21"
            ? await offlinePassage(chapterKey)
            : await fetchPassageForVersion(version, chapterKey);
        if (!result.ok || !result.passage) return;
        const byNumber = new Map(
          (result.passage.verses ?? []).map((verse) => [
            verse.number,
            String(verse.text || "").trim(),
          ]),
        );
        for (const mark of group) {
          const text = byNumber.get(mark.verse);
          if (text) out[mark.key]!.text = text;
        }
      } catch {
        /* ignore chapter */
      }
    }),
  );
  return out;
}

/** Full-bleed surlignages — mesmo contrato visual que search/history. */
export function BibleMarksSheet({
  open,
  onSelect,
  textVersion,
  currentBooks,
  uiTheme,
}: BibleMarksSheetProps) {
  const { t } = useUiLocale();
  const titleId = useId();
  const [marks, setMarks] = useState<SavedVerseMark[]>([]);
  const [displays, setDisplays] = useState<Record<string, MarkDisplay>>({});
  const [textsBusy, setTextsBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMarks(listAllVerseMarks());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    return subscribeVerseMarksRevision(() => {
      setMarks(listAllVerseMarks());
    });
  }, [open]);

  useEffect(() => {
    if (!open || marks.length === 0) {
      setDisplays({});
      setTextsBusy(false);
      return;
    }
    let cancelled = false;
    setTextsBusy(true);
    void loadMarkDisplays(marks, textVersion, currentBooks).then((map) => {
      if (cancelled) return;
      setDisplays(map);
      setTextsBusy(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, marks, textVersion, currentBooks]);

  /* Escape / voltar: pilha de voltar do leitor (subscribeReaderShellBack). */

  if (!open) return null;

  return (
    <div
      className="bible-yv-marks-panel bible-yv-history-panel top-floating-sheet is-open"
      role="dialog"
      aria-modal="false"
      aria-label={t("profile.marks")}
    >
      <span id={titleId} className="sr-only">
        {t("profile.marks")}
      </span>
      {marks.length > 0 ? (
        <div className="bible-yv-history-panel-meta" aria-live="polite">
          <span>{marks.length}</span>
        </div>
      ) : null}

      <div className="bible-yv-history-panel-body">
        {marks.length === 0 ? (
          <p className="bible-yv-history-panel-empty">{t("profile.marksEmpty")}</p>
        ) : (
          <ul
            className="bible-yv-history-panel-list"
            aria-label={t("profile.marks")}
          >
            {marks.map((mark) => {
              const display = displays[mark.key];
              /* Título e texto na língua da versão onde a marca abre. */
              const refLabel = `${display?.title || mark.bookId} ${mark.chapterId}.${mark.verse}`;
              const text = display?.text;
              return (
                <li key={mark.key} className="bible-history-row">
                  <button
                    type="button"
                    className="bible-yv-history-panel-item"
                    onClick={() => onSelect(markToSelect(mark))}
                  >
                    <span className="bible-yv-history-panel-ref">
                      <span
                        className="bible-history-mark-swatch"
                        style={{ background: verseMarkTone(mark.color, uiTheme).fill }}
                        aria-hidden
                      />
                      {refLabel}
                    </span>
                    <span className="bible-yv-history-panel-verse">
                      {text ||
                        (textsBusy ? t("common.loading") : "…")}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
