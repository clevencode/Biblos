/**
 * Transições PassageViewState (anti-CLS via stale + barra topbar).
 * Usage: npx tsx scripts/test-passage-viewstate.ts
 */
import assert from "node:assert/strict";
import { buildPassageLayoutSchema } from "../src/bible/viewState/schema.ts";
import {
  displayPassageFromViewState,
  initialPassageViewState,
  passageReducer,
} from "../src/bible/viewState/passageReducer.ts";
import { passagePresentation, showOfflineChapterGate } from "../src/bible/viewState/selectors.ts";
import {
  overlayDismissTarget,
  readerSurfaceChrome,
} from "../src/bible/viewState/readerSurfaceChrome.ts";
import { pickerVerseNumberOptions } from "../src/bible/viewState/pickerVerseOptions.ts";
import { planReaderOnStep } from "../src/bible/viewState/planReaderChrome.ts";
import type { YouVersionPassage } from "../src/youversion/client.ts";

const jhn1 = buildPassageLayoutSchema({
  bookId: "JHN",
  chapterId: "1",
  bookTitle: "Jean",
  verseCount: 51,
});

const jhn2 = buildPassageLayoutSchema({
  bookId: "JHN",
  chapterId: "2",
  bookTitle: "Jean",
  verseCount: 25,
});

const sample: YouVersionPassage = {
  id: "JHN.1",
  reference: "Jean 1",
  content: "…",
  verses: [{ number: 1, text: "Au commencement…" }],
};

let state = initialPassageViewState;
state = passageReducer(state, { type: "NAVIGATE", schema: jhn1 });
assert.equal(state.status, "loading");
assert.equal(displayPassageFromViewState(state), null);

state = passageReducer(state, {
  type: "RESOLVE_OK",
  schema: jhn1,
  passage: sample,
});
assert.equal(state.status, "success");

state = passageReducer(state, { type: "NAVIGATE", schema: jhn1 });
assert.equal(state.status, "loading");
assert.equal(state.reload, true);
assert.equal(displayPassageFromViewState(state)?.id, "JHN.1");

state = passageReducer(state, { type: "NAVIGATE", schema: jhn2 });
assert.equal(state.reload, false);
/** Troca de capítulo mantém texto anterior (anti-CLS); barra no topbar. */
assert.equal(displayPassageFromViewState(state)?.id, "JHN.1");

/** Troca de capítulo que falha: o texto antigo NÃO fica (não é o capítulo pedido). */
{
  const failedSwap = passageReducer(state, {
    type: "RESOLVE_ERR",
    schema: jhn2,
    errorKind: "generic",
    message: "x",
  });
  assert.equal(failedSwap.status, "error");
  assert.equal(displayPassageFromViewState(failedSwap), null);
}

/** Reload do mesmo capítulo que falha: o texto fica no ecrã sob o erro. */
{
  let s = passageReducer(initialPassageViewState, { type: "NAVIGATE", schema: jhn1 });
  s = passageReducer(s, { type: "RESOLVE_OK", schema: jhn1, passage: sample });
  s = passageReducer(s, { type: "NAVIGATE", schema: jhn1 });
  s = passageReducer(s, {
    type: "RESOLVE_ERR",
    schema: jhn1,
    errorKind: "offline_not_cached",
    message: "x",
  });
  assert.equal(s.status, "error");
  assert.equal(displayPassageFromViewState(s)?.id, "JHN.1");
  /* Com o texto em memória o gate de download não aparece (a barra mostra o erro). */
  assert.equal(
    showOfflineChapterGate({
      passageErrorKind: "offline_not_cached",
      localBundledAvailable: false,
      versesInMemory: Boolean(displayPassageFromViewState(s)?.verses?.length),
    }),
    false,
  );
  /* Novo retry a partir do erro continua a ser um reload com o mesmo texto. */
  s = passageReducer(s, { type: "NAVIGATE", schema: jhn1 });
  assert.equal(s.status, "loading");
  assert.equal(s.reload, true);
  assert.equal(displayPassageFromViewState(s)?.id, "JHN.1");
}

const openingIdle = passagePresentation({
  viewState: { status: "idle", schema: null },
  loading: true,
});
assert.equal(openingIdle.isOpening, true);
assert.equal(openingIdle.inFlight, true);
assert.equal(openingIdle.statusLine, "opening");

const openingCold = passagePresentation({
  viewState: { status: "loading", schema: jhn2, reload: false, stalePassage: null },
  loading: true,
});
assert.equal(openingCold.isOpening, true);
assert.equal(openingCold.statusLine, "opening");
assert.equal(openingCold.ariaBusy, true);

const openingSwap = passagePresentation({
  viewState: {
    status: "loading",
    schema: jhn2,
    reload: false,
    stalePassage: sample,
  },
  loading: true,
});
assert.equal(openingSwap.isOpening, false);
assert.equal(openingSwap.statusLine, "opening");

const reloading = passagePresentation({
  viewState: {
    status: "loading",
    schema: jhn1,
    reload: true,
    stalePassage: sample,
  },
  loading: true,
});
assert.equal(reloading.isReloading, true);
assert.equal(reloading.statusLine, "reload");

const surfaceTools = readerSurfaceChrome({
  pickerOpen: false,
  pickerPanelOpenAllowed: true,
  toolsMenuOpen: true,
  historyOpen: false,
  shareSheetOpen: false,
  verseActionsOpen: false,
});
assert.equal(surfaceTools.passageInputBlocked, true);
assert.equal(surfaceTools.passageSurfaceScrimOpen, false);
assert.equal(surfaceTools.toolsMenuPassThroughDismiss, false);
assert.equal(surfaceTools.scrimIsTools, true);
assert.equal(surfaceTools.scrimIsPickerDismiss, true);
assert.equal(surfaceTools.rootClassPassageRollOpen, false);

const surfaceWordSearch = readerSurfaceChrome({
  pickerOpen: false,
  pickerPanelOpenAllowed: true,
  wordSearchOpen: true,
  toolsMenuOpen: false,
  historyOpen: false,
  shareSheetOpen: false,
  verseActionsOpen: false,
});
assert.equal(surfaceWordSearch.passageInputBlocked, true);
assert.equal(surfaceWordSearch.passageSurfaceScrimOpen, false);
assert.equal(surfaceWordSearch.rootClassPassageRollOpen, true);

const surfaceBookPicker = readerSurfaceChrome({
  pickerOpen: true,
  pickerPanelOpenAllowed: true,
  toolsMenuOpen: false,
  historyOpen: false,
  shareSheetOpen: false,
  verseActionsOpen: false,
});
assert.equal(surfaceBookPicker.passageInputBlocked, true);
assert.equal(surfaceBookPicker.passageSurfaceScrimOpen, false);
assert.equal(surfaceBookPicker.rootClassPassageRollOpen, true);
assert.equal(surfaceBookPicker.passagePickerRollOpen, true);

const surfaceHistory = readerSurfaceChrome({
  pickerOpen: false,
  pickerPanelOpenAllowed: true,
  toolsMenuOpen: false,
  historyOpen: true,
  shareSheetOpen: false,
  verseActionsOpen: false,
});
assert.equal(surfaceHistory.passageInputBlocked, true);
assert.equal(surfaceHistory.passageSurfaceScrimOpen, false);
assert.equal(surfaceHistory.scrimIsTools, true);

const surfaceMarks = readerSurfaceChrome({
  pickerOpen: false,
  pickerPanelOpenAllowed: true,
  toolsMenuOpen: false,
  historyOpen: false,
  marksOpen: true,
  shareSheetOpen: false,
  verseActionsOpen: false,
});
assert.equal(surfaceMarks.passageInputBlocked, true);
assert.equal(surfaceMarks.passageSurfaceScrimOpen, false);

const surfaceShare = readerSurfaceChrome({
  pickerOpen: false,
  pickerPanelOpenAllowed: true,
  toolsMenuOpen: false,
  historyOpen: false,
  shareSheetOpen: true,
  verseActionsOpen: false,
});
assert.equal(surfaceShare.passageInputBlocked, true);
assert.equal(surfaceShare.passageSurfaceScrimOpen, false);
assert.equal(
  overlayDismissTarget({
    pickerOpen: false,
    pickerPanelOpenAllowed: true,
    toolsMenuOpen: false,
    historyOpen: false,
    shareSheetOpen: true,
    verseActionsOpen: false,
  }),
  "share",
);
assert.equal(
  overlayDismissTarget({
    pickerOpen: false,
    pickerPanelOpenAllowed: true,
    toolsMenuOpen: false,
    historyOpen: false,
    marksOpen: true,
    shareSheetOpen: false,
    verseActionsOpen: false,
  }),
  "marks",
);

const surfacePickerNoCatalog = readerSurfaceChrome({
  pickerOpen: true,
  pickerPanelOpenAllowed: false,
  toolsMenuOpen: false,
  historyOpen: false,
  shareSheetOpen: false,
  verseActionsOpen: false,
});
assert.equal(surfacePickerNoCatalog.passageInputBlocked, false);
assert.equal(surfacePickerNoCatalog.rootClassPassageRollOpen, false);

assert.equal(
  overlayDismissTarget({
    pickerOpen: true,
    pickerPanelOpenAllowed: true,
    toolsMenuOpen: true,
    historyOpen: false,
    shareSheetOpen: false,
    verseActionsOpen: false,
  }),
  "picker",
);

const versesStale = pickerVerseNumberOptions({
  bookId: "JHN",
  chapterId: "2",
  schema: jhn2,
  passageUsfm: "JHN.1",
  passageVerseNumbers: [1, 2, 3],
});
assert.equal(versesStale.length, 25);
assert.equal(versesStale[0], 1);

const versesReady = pickerVerseNumberOptions({
  bookId: "JHN",
  chapterId: "1",
  schema: jhn1,
  passageUsfm: "JHN.1",
  passageVerseNumbers: [1, 2, 51],
});
assert.deepEqual(versesReady, [1, 2, 51]);

assert.equal(
  planReaderOnStep({
    planFocusRef: "Jean 3.16",
    planLabel: "Jean 3",
    bookId: "JHN",
    chapterId: "3",
  }),
  true,
);

assert.equal(
  showOfflineChapterGate({
    passageErrorKind: "offline_not_cached",
    localBundledAvailable: false,
    versesInMemory: false,
  }),
  true,
);

console.log("passage-viewstate: ok");
