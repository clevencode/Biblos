import { memo, startTransition, useCallback } from "react";
import { useUiLocale } from "../i18n/UiLocaleContext";
import {
  BIBLE_FONT_OPTIONS,
  ensureBibleFontLoaded,
  type BibleFontId,
} from "../typography/bibleFonts";

type BibleTypefaceStripProps = {
  selected: BibleFontId;
  onSelect: (id: BibleFontId) => void;
};

/**
 * Fonte do texto bíblico — mesmo padrão dos outros seletores do menu (Version,
 * Thème): rótulo curto, grelha de opções lisas, activa com fundo. O nome de cada
 * fonte é escrito nela própria (pré-visualização). Seleção em `startTransition`
 * + load lazy da face.
 */
export const BibleTypefaceStrip = memo(function BibleTypefaceStrip({
  selected,
  onSelect,
}: BibleTypefaceStripProps) {
  const { t } = useUiLocale();

  const pick = useCallback(
    (id: BibleFontId) => {
      if (id === selected) return;
      void ensureBibleFontLoaded(id);
      startTransition(() => onSelect(id));
    },
    [onSelect, selected],
  );

  return (
    <div
      className="bible-yv-tools-versions bible-yv-tools-typeface"
      role="group"
      aria-label={t("bible.fontChoose")}
    >
      <span className="bible-yv-layout-col-label">{t("bible.fontChoose")}</span>
      <div className="bible-yv-tools-versions-options">
        {BIBLE_FONT_OPTIONS.map((font) => {
          const active = selected === font.id;
          return (
            <button
              key={font.id}
              type="button"
              data-font={font.id}
              className={`bible-yv-layout-option bible-yv-tools-version-option bible-yv-typeface-option${
                active ? " is-active" : ""
              }`}
              aria-pressed={active}
              onClick={() => pick(font.id)}
            >
              <span className="bible-yv-tools-version-abbr bible-yv-typeface-name">
                {t(font.labelKey)}
              </span>
              <span className="bible-yv-tools-version-title">{t(font.descKey)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
});
