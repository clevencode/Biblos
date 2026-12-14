/** Rótulos partilhados do baralho: título do cartão, versão e unidades. */
import { useMemo } from "react";
import { resolveBookDisplay } from "../../../bible/bibleCatalogRepository";
import { BIBLE_TEXT_VERSIONS } from "../../../bible/bibleVersions";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { flashcardLabel, type Flashcard } from "../domain/flashcard";

export function cardTitle(card: Flashcard): string {
  return flashcardLabel(card, resolveBookDisplay(card.bookId));
}

export function versionAbbr(versionId: string): string {
  return (
    BIBLE_TEXT_VERSIONS.find((v) => v.id === versionId)?.abbreviation ??
    versionId.toUpperCase()
  );
}

export function useIntervalUnits() {
  const { t } = useUiLocale();
  return useMemo(
    () => ({
      min: t("cards.unit.min"),
      hour: t("cards.unit.hour"),
      day: t("cards.unit.day"),
      month: t("cards.unit.month"),
      year: t("cards.unit.year"),
    }),
    [t],
  );
}
