import { useEffect, useId, useRef, useState } from "react";
import { useRememberedScroll } from "../hooks/useRememberedScroll";
import type { HistorySelectPayload } from "../bible/readingHistoryRepository";
import { resolveBookDisplay } from "../bible/bibleCatalogRepository";
import type { BibleTextVersionId } from "../bible/bibleVersions";
import { versionForMarkedBook } from "../bible/markVersion";
import { isLocalVersion, localBooksForVersion } from "../bible/passageForVersion";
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

/**
 * Título do livro de cada marca no catálogo da versão onde abre (regra de
 * `versionForMarkedBook`): Jenèz na HT98, Hénoch nos Apócrifos, Genèse na S21.
 */
async function loadMarkTitles(
  marks: SavedVerseMark[],
  textVersion: BibleTextVersionId,
  currentBooks: readonly YouVersionBook[],
): Promise<Record<string, string>> {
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
  const out: Record<string, string> = {};
  marks.forEach((mark, i) => {
    out[mark.key] = resolveBookDisplay(
      mark.bookId,
      catalogs.get(versions[i]!) as YouVersionBook[] | null,
    );
  });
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
  /* Ao voltar (ex. « Retourner à … » depois de um salto): mesma posição da lista. */
  const bodyRef = useRef<HTMLDivElement | null>(null);
  useRememberedScroll("marks", open, marks.length > 0, bodyRef);
  const [titles, setTitles] = useState<Record<string, string>>({});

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
      setTitles({});
      return;
    }
    let cancelled = false;
    void loadMarkTitles(marks, textVersion, currentBooks).then((map) => {
      if (!cancelled) setTitles(map);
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

      <div ref={bodyRef} className="bible-yv-history-panel-body">
        {marks.length === 0 ? (
          <p className="bible-yv-history-panel-empty">{t("profile.marksEmpty")}</p>
        ) : (
          <ul
            className="bible-yv-history-panel-list"
            aria-label={t("profile.marks")}
          >
            {marks.map((mark) => {
              /* Título na língua da versão onde a marca abre. */
              const refLabel = `${titles[mark.key] || mark.bookId} ${mark.chapterId}.${mark.verse}`;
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
