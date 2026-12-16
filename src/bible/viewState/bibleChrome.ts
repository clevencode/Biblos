import type { BibleTextVersionId } from "../bibleVersions";
/** Chrome livre/capítulo: S21 sempre pronto (canon estático); HT98/APOC esperam pelo catálogo local. */
export type BiblePickerChrome = {
  catalogReady: boolean;
  catalogLoading: boolean;
  chipsHydrating: boolean;
  pickerPanelOpenAllowed: boolean;
  controlsDisabled: boolean;
};

export function biblePickerChrome(input: {
  textVersion: BibleTextVersionId;
  localCatalogLoading: boolean;
  localBooksReady: boolean;
  passageInFlight: boolean;
}): BiblePickerChrome {
  const s21 = input.textVersion === "s21";
  const catalogLoading = s21 ? false : input.localCatalogLoading || !input.localBooksReady;
  const catalogReady = s21 ? true : input.localBooksReady && !input.localCatalogLoading;

  const chipsHydrating = catalogLoading || !catalogReady;

  return {
    catalogReady,
    catalogLoading,
    chipsHydrating,
    pickerPanelOpenAllowed: catalogReady && !catalogLoading,
    controlsDisabled: chipsHydrating || input.passageInFlight,
  };
}
