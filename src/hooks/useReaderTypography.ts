import { useCallback, useEffect, useState } from "react";
import {
  bibleFontOption,
  ensureBibleFontLoaded,
  parseBibleFontId,
  type BibleFontId,
} from "../typography/bibleFonts";
import {
  BIBLE_FONT_SIZE_DEFAULT,
  nearestBibleFontSize,
} from "../typography/bibleFontSize";
import {
  parseBibleDisplayMode,
  parseBibleTextAlign,
  type BibleDisplayMode,
  type BibleTextAlign,
} from "../typography/bibleLayout";

/** Valores guardados nas prefs do leitor (podem vir inválidos / antigos). */
export type StoredReaderTypography = {
  fontSize?: unknown;
  bibleFont?: unknown;
  textAlign?: unknown;
  displayMode?: unknown;
};

/**
 * Tipografia do leitor (secção « Texte / Police / Alignement / Affichage » do
 * Menu): estado inicial a partir das prefs guardadas, setters estáveis e
 * carregamento da fonte escolhida. A persistência fica no leitor, junto com
 * o lugar de leitura (um único `writePrefs`).
 */
export function useReaderTypography(stored: StoredReaderTypography) {
  const [fontSize, setFontSize] = useState(() => {
    const n = Number(stored.fontSize);
    return Number.isFinite(n) ? nearestBibleFontSize(n) : BIBLE_FONT_SIZE_DEFAULT;
  });
  const [bibleFont, setBibleFont] = useState<BibleFontId>(() =>
    parseBibleFontId(stored.bibleFont),
  );
  const [textAlign, setTextAlign] = useState<BibleTextAlign>(() =>
    parseBibleTextAlign(stored.textAlign),
  );
  const [displayMode, setDisplayMode] = useState<BibleDisplayMode>(() =>
    parseBibleDisplayMode(stored.displayMode),
  );

  /** Tamanho sempre num degrau válido da escala. */
  const selectFontSize = useCallback((size: number) => {
    setFontSize(nearestBibleFontSize(size));
  }, []);

  useEffect(() => {
    void ensureBibleFontLoaded(bibleFont);
  }, [bibleFont]);

  return {
    fontSize,
    bibleFont,
    bibleFontMeta: bibleFontOption(bibleFont),
    textAlign,
    displayMode,
    selectFontSize,
    /* setState do React já é estável — sem wrappers. */
    selectBibleFont: setBibleFont,
    selectTextAlign: setTextAlign,
    selectDisplayMode: setDisplayMode,
  };
}
