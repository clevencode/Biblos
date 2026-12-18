import {
  lazy,
  memo,
  Suspense,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { HeaderTriggerButton } from "./HeaderTriggerButton";
import { YvIcon } from "./YvIcon";
import { usePwaInstall } from "../hooks/usePwaInstall";
import {
  adjacentChapter,
  chapterUsfm,
  parseUsfmParts,
  LSG_BIBLE_ID,
  type BibleSearchHit,
  type YouVersionBook,
} from "../youversion/client";
import { parseUsfmLocation, type ParsedPassage } from "../youversion/usfm";
import {
  BIBLE_TEXT_VERSIONS,
  bibleVersionDef,
  bibleVersionTitle,
  isBibleTextVersionId,
  readBibleTextVersionPref,
  type BibleTextVersionId,
} from "../bible/bibleVersions";
import {
  isLocalVersion,
  localBibleMeta,
  localBooksForVersion,
  versionedBibleId,
} from "../bible/passageForVersion";
import { isLocalBibleOfflineError } from "../bible/localBible";
import { invalidateHt1998CatalogCache } from "../bible/ht1998";
import type { VerseShareImageInput } from "../shareVerseImage";
import { VerseTabsHub, type VerseTab } from "./VerseTabsHub";
import {
  studyChapterScope,
  sameVerses,
  type StudyAskRequest,
} from "../features/ai-study/domain/studyScope";
import { StudyAskBar } from "../features/ai-study/presentation/StudyAskBar";
import { AiModeSwitch } from "../features/ai-study/presentation/AiModeSwitch";
import {
  cancelEdit as cancelStudyEdit,
  readStudyScope,
  stopGeneration as stopStudyGeneration,
  useStudyScope,
} from "../features/ai-study/data/studyGeneration";
import { useAiStudyAccess } from "../features/ai-study/data/aiStudyAccess";
import {
  getConversation,
  subscribeConversations,
} from "../features/ai-study/data/conversationStore";
import { afterBootContent } from "../boot/hideSplash";
import { versionForMarkedBook } from "../bible/markVersion";

/* Painel « Étude » (IA) num chunk à parte: só descarregado por quem o abre. */
const VerseAiStudyPanel = lazy(
  () => import("../features/ai-study/presentation/VerseAiStudyPanel"),
);
import {
  historySkipNeighbors,
  markSkipKey,
  markSkipHasTarget,
  markSkipNeighbors,
  type MarkSkipRef,
} from "../bible/viewState/markSkip";
import {
  readerBottomScope,
  readerBottomShowsReadingControls,
} from "../bible/viewState/readerBottomScope";
import {
  readerBackTarget,
  readerCloseTarget,
  readerJourneyOpen,
  readerTopBar,
  type ReaderNavInput,
} from "../bible/viewState/readerNav";
import {
  listAllVerseMarks,
  subscribeVerseMarksRevision,
  type SavedVerseMark,
} from "../verseMarks";
import {
  clearHt1998Offline,
  downloadHt1998Offline,
  isHt1998OfflineReady,
  warmHt1998Offline,
} from "../bible/ht1998Offline";
import {
  fetchBibleAudioCatalog,
  loadAudioPositions,
  loadCachedAudioCatalog,
  saveAudioPosition,
  type BibleAudioEpisode,
} from "../youversion/audio";
import { ChapterHeader } from "./ChapterHeader";
import { BibleBookSearchField } from "./BibleBookSearchField";
import { estimateReadingMinutes, estimateReadingSeconds } from "../bible/readingTime";
import {
  formatVerseRange,
  measureVisibleVerses,
  readingText,
  registerReadingProbe,
} from "../bible/currentReading";
import { useChapterEngagement } from "../hooks/useChapterEngagement";
import { BibleAudioFloat } from "./BibleAudioFloat";
import { useAudioTimeStore } from "../store/useAudioTimeStore";
import {
  BibleHistorySheet,
  type BibleHistoryQueue,
  type BibleHistorySelect,
} from "./BibleHistorySheet";
import { BibleMarksSheet } from "./BibleMarksSheet";
import { BibleShareSheet } from "./BibleShareSheet";
import { SearchBooksModal } from "./SearchBooksModal";
import {
  VerseStudyPanel,
  getRefsListScroll,
  setRefsListScroll,
} from "./VerseStudyDrawer";
import { BiblePassageScrollPicker } from "./BiblePassageScrollPicker";
import { BiblePassageChip } from "./BiblePassageChip";
import {
  languageForVersion,
  verseStudyKey,
  versionBadgeFor,
} from "../bible/readingScope";
import {
  studyJumpReturnOverlay,
  studyJumpSelection,
  useStudyJumpStack,
  type PendingStudyReturn,
  type StudyJumpReturnTo,
} from "../bible/viewState/studyJumpStack";
import { useUiLocale } from "../i18n/UiLocaleContext";
import { notifyUiLocale, subscribeUiLocale } from "../i18n/uiLocale";
import { subscribeShellRadial } from "../shellRadial";
import { subscribeReaderShellBack } from "../shellBackStack";
import {
  formatPassagePillRef,
  isPassagePillUnified,
} from "../bible/passagePillLayout";
import { passagePickerSkipsVerseStep } from "../bible/passagePickerFlow";
import { passageBarSkipIcons } from "../bible/passageBarSkipIcons";
import { isPassageBarPanelCompactTopbar } from "../bible/passageBarPanelLayout";
import { BiblePassageWordSearchPanel } from "./BiblePassageWordSearchPanel";
import { BibleOfflineChapterGate } from "./BibleOfflineChapterGate";
import type { DiscoveryJump } from "../bible/passageDiscovery/types";
import {
  OVERLAY_DISMISS_SWALLOW_MS,
  biblePickerChrome,
  bibleReaderErrorMessage,
  mergeBibleReaderErrors,
  overlayDismissTarget,
  passageLiveStatusLabel,
  passagePickerChromeFromPresentation,
  pickerVerseNumberOptions,
  planReaderOnStep,
  readerSurfaceChrome,
  showOfflineChapterGate,
} from "../bible/viewState";
import { usePassageViewModel } from "../hooks/usePassageViewModel";
import { useBibleOverlayController } from "../hooks/useBibleOverlayController";
import { usePassageBarController } from "../hooks/usePassageBarController";
import { CircularColorEditor } from "./CircularColorEditor";
import { ACTIVITY_UI_ENABLED } from "../activityLog";
import type { PlanReadingChrome } from "../features/reading-plans/presentation/hooks/usePlanReadingSession";
import { PlanStageNotePanel } from "../features/reading-plans/presentation/PlanStageNotePanel";
import {
  bindBibleAudioControls,
  clearBibleAudioControls,
  syncBibleAudioControls,
} from "../bibleAudioControls";
import {
  destroyNativeBibleAudio,
  ensureNativeAudioNotificationPermission,
  getNativeActiveAudioId,
  getNativeBibleAudioTime,
  getNativePreparedUrl,
  isNativeBibleAudio,
  isNativeBibleAudioPlaying,
  isNativeBibleAudioReady,
  pauseNativeBibleAudio,
  playNativeBibleAudio,
  prepareNativeBibleAudio,
  seekNativeBibleAudio,
} from "../bibleNativeAudio";
import { formatSelectedVersesForShare } from "../shareVerse";
import { downloadOfflineBible, isS21SavedOffline, warmS21Offline } from "../bibleOffline";
import {
  BIBLE_READER_PREFS_KEY,
  writeReadingPrefs,
  resolveBookDisplay,
} from "../bible/bibleCatalogRepository";
import { preloadBibleFonts } from "../typography/bibleFonts";
import type { BibleDisplayMode, BibleTextAlign } from "../typography/bibleLayout";
import { useReaderTypography } from "../hooks/useReaderTypography";
import { useResolvedUiTheme } from "../hooks/useResolvedUiTheme";
import { useBookHero } from "../hooks/useBookHero";
import { useAppReadinessOptional } from "../context/AppReadinessContext";
import { BibleTypefaceStrip } from "./BibleTypefaceStrip";
import { BibleFontSizeSlider } from "./BibleFontSizeSlider";
import { BibleLayoutOptions } from "./BibleLayoutOptions";
import { useBibleCatalog } from "../hooks/useBibleCatalog";
import { useLocalBundledBible } from "../bibleEngine";
import {
  adaptVerseColorForTheme,
  loadPreferredVerseColor,
  normalizeVerseColor,
  savePreferredVerseColor,
  verseMarkVars,
} from "../verseColors";
import type { ResolvedTheme, ThemePref } from "../theme";
import { useReaderChromeStore } from "../store/useReaderChromeStore";
import {
  useVerseMarkNeighbors,
  useVerseMarksStore,
} from "../store/useVerseMarksStore";
import { useShallow } from "zustand/react/shallow";
import {
  mapPassageBetweenVersions,
  resolveVersionSwitchTarget,
  type VersionLastPlace,
  type VersionPassage,
} from "../bible/versionPassageMap";
import { useNavigationFlow } from "../hooks/useNavigationFlow";
import {
  bookCodeToId,
  encodeUsfmId,
} from "../bible/navigation-flow";
import {
  useChapterFlashcardVerses,
  useVerseFlashcard,
} from "../features/flashcards/presentation/useFlashcards";
import { FlashcardButton } from "../features/flashcards/presentation/FlashcardButton";

const STORAGE_KEY = BIBLE_READER_PREFS_KEY;

/**
 * Lista vazia estável enquanto o catálogo HT98 carrega. Um `[]` novo a cada
 * render recriava o manifesto (fallback do cânone) e o motor de navegação,
 * cujo subscribe faz setState → ciclo "Maximum update depth" e leitor preso.
 */
const NO_BOOKS: YouVersionBook[] = [];

/** Destino de um salto (marca, histórico, link) — aberto tal e qual. */
type VersionJump = {
  bookId: string;
  chapterId: string;
  verse: number | null;
  verseEnd?: number | null;
};

/**
 * Título do capítulo: estado discreto + histerese (anti-tremedeira).
 * Sem CSS variable por pixel — evita reflow/layout thrash no scroll.
 */
const BIBLE_HEAD_COMPACT_ENTER_PX = 52;
/** Folga do espaço pós-painel acima da altura do painel (navbar + safe-area). */
const VERSE_TAIL_HOLD_EXTRA_PX = 200;
const BIBLE_HEAD_COMPACT_EXIT_PX = 14;

/**
 * Scroll parado há este tempo → trabalho que não precisa de correr a cada
 * frame (aparar o espaço reservado, versículo do topo para o motor).
 */
const SCROLL_IDLE_MS = 120;
/** Após scroll programático: o 1.º « scroll » não conta como gesto do utilizador. */
const CHROME_PROGRAMMATIC_LOCK_MS = 320;
/** Scroll do utilizador (px) para desligar o texto opaco do verso focado. */
const FOCUS_DIM_CLEAR_PX = 6;

/** Abas do painel do versículo escondidas sem acesso à IA. */
const HIDDEN_AI_TABS: readonly VerseTab[] = ["study"];
const EMPTY_VERSES: number[] = [];

/** UI atom: hero ↔ compacto no topo (histerese). Devolve o próximo estado — React controla a classe. */
function nextHeadCompact(compact: boolean, scrollTop: number): boolean {
  if (!compact && scrollTop >= BIBLE_HEAD_COMPACT_ENTER_PX) return true;
  if (compact && scrollTop <= BIBLE_HEAD_COMPACT_EXIT_PX) return false;
  return compact;
}

/** Sélection multi-versets (toggle, pas forcément contigus). */
type VerseSelection = number[];

function sortVerses(verses: Iterable<number>): number[] {
  return [...new Set(verses)].sort((a, b) => a - b);
}

function verseInSelection(sel: VerseSelection | null, number: number): boolean {
  return Boolean(sel?.includes(number));
}

function selectionEdgeClassFromSet(
  sel: ReadonlySet<number>,
  number: number,
): string {
  if (!sel.has(number)) return "";
  const prev = sel.has(number - 1);
  const next = sel.has(number + 1);
  if (!prev && !next) return "is-sel-single";
  if (!prev && next) return "is-sel-start";
  if (prev && !next) return "is-sel-end";
  return "is-sel-mid";
}

/** Extremidade de uma run de marca (versos contíguos com a mesma cor). */
type MarkRunEdge = "start" | "mid" | "end" | "single";

/**
 * Deriva a run a partir de n-1 / n / n+1.
 * Cores em `byVerse` já vêm normalizadas no write — comparação por ===.
 */
function markRunEdgeFromNeighbors(
  raw: string | undefined,
  prevRaw: string | undefined,
  nextRaw: string | undefined,
): MarkRunEdge | null {
  if (!raw) return null;
  const prevSame = prevRaw === raw;
  const nextSame = nextRaw === raw;
  if (!prevSame && !nextSame) return "single";
  if (!prevSame && nextSame) return "start";
  if (prevSame && !nextSame) return "end";
  return "mid";
}

function markRunEdgeClass(edge: MarkRunEdge | null): string {
  if (!edge) return "";
  if (edge === "single") return "is-mark-run-start is-mark-run-end";
  if (edge === "start") return "is-mark-run-start";
  if (edge === "end") return "is-mark-run-end";
  return "is-mark-run-mid";
}

/** Regroupe 7,8,9,12 → [{7,9},{12,12}]. */
function verseRuns(verses: number[]): Array<{ start: number; end: number }> {
  const sorted = sortVerses(verses);
  if (!sorted.length) return [];
  const runs: Array<{ start: number; end: number }> = [];
  let start = sorted[0]!;
  let end = start;
  for (let i = 1; i < sorted.length; i += 1) {
    const n = sorted[i]!;
    if (n === end + 1) {
      end = n;
      continue;
    }
    runs.push({ start, end });
    start = end = n;
  }
  runs.push({ start, end });
  return runs;
}

function formatVerseList(verses: number[]): string {
  return verseRuns(verses)
    .map(({ start, end }) => (start === end ? String(start) : `${start}-${end}`))
    .join(" · ");
}

/**
 * Referência da seleção (« Genèse 2.24 ») — formato único: pill do painel,
 * título e texto da partilha. Mesma capitalização do pill do livro.
 */
function formatSelectionRef(bookTitle: string, chapter: string | number, verses: number[]): string {
  const book = String(bookTitle || "").trim();
  const list = formatVerseList(verses);
  return list ? `${book} ${chapter}.${list}` : book;
}

/** Rótulo de origem do estudo (barra Retour) — título de leitura, sem ALL CAPS. */
function formatStudyOriginLabel(
  bookTitle: string,
  chapter: string | number,
  verse: number,
): string {
  const book = String(bookTitle || "").trim() || "—";
  const ch = String(chapter ?? "").trim();
  if (!ch) return book;
  return `${book} ${ch}.${verse}`;
}

function selectionUsfm(bookId: string, chapterId: string, verses: number[]): string {
  const base = chapterUsfm(bookId, chapterId);
  const list = formatVerseList(verses).replace(/ · /g, ".");
  return list ? `${base}.${list}` : base;
}

type BibleVerseButtonProps = {
  verse: { number: number; text: string };
  selected: boolean;
  selectionEdge: string;
  hasSelection: boolean;
  isFocus: boolean;
  isRangeAnchor: boolean;
  focusVerseLo: number | null;
  focusVerseHi: number | null;
  deeplinkEnabled: boolean;
  planRangeActive: boolean;
  planVerseRangeFull: boolean;
  /** Versets du pas du plan (ensemble « 16, 18, 21 » ou plage). */
  planVerses: ReadonlySet<number> | null;
  /** Tema para adaptar a cor da marca (selector Zustand por versículo). */
  uiTheme: ResolvedTheme;
  hasFlashcard: boolean;
  /**
   * Espaço real até ao versículo seguinte (modo parágrafo: quebra de linha,
   * cópia e leitor de ecrã). Fora da tinta; numa run de marca leva a cor.
   */
  trailingGap: boolean;
  highlightRef: { current: HTMLElement | null };
  onSelect: (number: number) => void;
};

const VerseSelectMarkButton = memo(function VerseSelectMarkButton({
  verseNumber,
  preview,
  selected,
  uiTheme,
  trailingGap,
  onSelect,
}: {
  verseNumber: number;
  preview: string;
  selected: boolean;
  uiTheme: ResolvedTheme;
  /** Espaço até ao versículo seguinte (= leitor, modo parágrafo). */
  trailingGap: boolean;
  onSelect: (number: number) => void;
}) {
  const { raw, prev, next } = useVerseMarkNeighbors(verseNumber);
  const markRunEdge = markRunEdgeFromNeighbors(raw, prev, next);
  const markDisplay = useMemo(
    () => (raw ? adaptVerseColorForTheme(raw, uiTheme) : null),
    [raw, uiTheme],
  );
  const titleLike = isLikelyVerseTitle(preview, verseNumber);
  /* V. 1 = capitular, como no leitor (sem número). */
  const dropCap = useMemo(
    () => (verseNumber === 1 && !titleLike ? splitDropCap(preview) : null),
    [verseNumber, preview, titleLike],
  );
  /* Cada versículo mostra a SUA marca (= leitor): selecionar outro não lhe
   * empresta a cor do primeiro marcado da seleção. */
  const markStyle = useMemo(
    () => verseMarkVars(markDisplay, uiTheme) as CSSProperties | undefined,
    [markDisplay, uiTheme],
  );
  const runClass = markRunEdgeClass(markRunEdge);
  /*
   * `span` (não `button`): um botão é sempre uma caixa atómica, mesmo com
   * `display: inline`; no modo parágrafo o versículo tem de correr no texto
   * como no leitor (`span role="button"`).
   */
  return (
    <span
      role="option"
      tabIndex={0}
      data-verse-select={verseNumber}
      aria-selected={selected}
      className={[
        "bible-verse-select-item",
        selected ? "is-on" : "",
        markDisplay ? "is-marked" : "",
        runClass,
        titleLike ? "is-title" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={markStyle}
      onClick={() => onSelect(verseNumber)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onSelect(verseNumber);
      }}
    >
      <span className="bible-verse-select-ink">
        {dropCap ? null : (
          <span className="bible-verse-select-num" aria-hidden>
            {verseNumber}
          </span>
        )}
        {dropCap ? (
          <span className="bible-verse-select-text">
            <DropCapText initial={dropCap.initial} rest={dropCap.rest} />
          </span>
        ) : (
          <span className="bible-verse-select-text">
            {preview || `v. ${verseNumber}`}
          </span>
        )}
      </span>
      {trailingGap ? <span className="bible-verse-gap"> </span> : null}
    </span>
  );
});

/**
 * Capitular (drop cap / lettrine) do 1.º versículo: pontuação de abertura
 * («, —, …) fica colada à letra, como em `::first-letter`.
 */
const DROP_CAP_RE = /^([\s«»"“”'‘’(\[–—-]*)(\p{L})/u;

function splitDropCap(text: string): { initial: string; rest: string } | null {
  const match = DROP_CAP_RE.exec(text);
  if (!match) return null;
  const initial = `${match[1]!.trim()}${match[2]!}`;
  return { initial, rest: text.slice(match[0].length) };
}

/**
 * Capitular acessível: a letra separada da palavra (« A » + « u … ») fica
 * `aria-hidden`; o leitor de ecrã ouve a 1.ª palavra inteira (texto sr-only,
 * fora da seleção para a cópia não a duplicar).
 */
function DropCapText({ initial, rest }: { initial: string; rest: string }) {
  const tail = /^\S*/.exec(rest)![0];
  return (
    <>
      <span className="sr-only bible-verse-dropcap-sr">{`${initial}${tail}`}</span>
      <span aria-hidden="true">
        <span className="bible-verse-dropcap">{initial}</span>
        {tail}
      </span>
      {rest.slice(tail.length)}
    </>
  );
}

/** Versets du pas (Set estável par pas — évite de re-rendre chaque verset). */
const planVerseSets = new WeakMap<object, ReadonlySet<number> | null>();
function planVerseSet(plan: PlanReadingChrome): ReadonlySet<number> | null {
  if (planVerseSets.has(plan)) return planVerseSets.get(plan)!;
  let set: ReadonlySet<number> | null = null;
  if (plan.verses?.length) set = new Set(plan.verses);
  else if (plan.verseStart != null) {
    const lo = Math.min(plan.verseStart, plan.verseEnd ?? plan.verseStart);
    const hi = Math.max(plan.verseStart, plan.verseEnd ?? plan.verseStart);
    set = new Set(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i));
  }
  planVerseSets.set(plan, set);
  return set;
}

const BibleVerseButton = memo(function BibleVerseButton({
  verse,
  selected,
  selectionEdge,
  hasSelection,
  isFocus,
  isRangeAnchor,
  focusVerseLo,
  focusVerseHi,
  deeplinkEnabled,
  planRangeActive,
  planVerseRangeFull,
  planVerses,
  uiTheme,
  hasFlashcard,
  trailingGap,
  highlightRef,
  onSelect,
}: BibleVerseButtonProps) {
  const { raw, prev, next } = useVerseMarkNeighbors(verse.number);
  const markRunEdge = markRunEdgeFromNeighbors(raw, prev, next);
  const markDisplay = useMemo(
    () => (raw ? adaptVerseColorForTheme(raw, uiTheme) : null),
    [raw, uiTheme],
  );
  const inPlanRange = Boolean(
    planRangeActive &&
      (planVerseRangeFull || Boolean(planVerses?.has(verse.number))),
  );
  const inDeeplink = Boolean(
    !hasSelection &&
      focusVerseLo != null &&
      focusVerseHi != null &&
      verse.number >= focusVerseLo &&
      verse.number <= focusVerseHi &&
      deeplinkEnabled,
  );
  const inRange = inPlanRange || inDeeplink;
  const titleLike = isLikelyVerseTitle(verse.text, verse.number);
  const runClass = markRunEdgeClass(markRunEdge);
  const dropCap = useMemo(
    () => (verse.number === 1 && !titleLike ? splitDropCap(verse.text) : null),
    [verse.number, verse.text, titleLike],
  );
  const markStyle = useMemo(
    () => verseMarkVars(markDisplay, uiTheme) as CSSProperties | undefined,
    [markDisplay, uiTheme],
  );

  return (
    <span
      role="button"
      tabIndex={0}
      className={[
        "bible-verse",
        isFocus ? "is-focus" : "",
        inRange ? "is-in-range" : "",
        selected ? "is-selected" : "",
        markDisplay ? "is-marked" : "",
        runClass,
        hasFlashcard ? "has-card" : "",
        selectionEdge,
        titleLike ? "is-title" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-verse={verse.number}
      style={markStyle}
      aria-label={
        hasFlashcard
          ? `Verset ${verse.number}, carte de mémorisation`
          : `Verset ${verse.number}`
      }
      aria-pressed={selected}
      aria-current={inRange && !selected ? "true" : undefined}
      ref={
        isRangeAnchor
          ? (element) => {
              highlightRef.current = element;
            }
          : undefined
      }
      onClick={() => onSelect(verse.number)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onSelect(verse.number);
      }}
    >
      {/* Contrato: tinta de marca só em .bible-verse-ink (inline), nunca no shell. */}
      <span className="bible-verse-ink">
        {dropCap ? null : (
          <sup className="bible-verse-num">{verse.number}</sup>
        )}
        {hasFlashcard ? (
          <span className="bible-verse-card-icon" aria-hidden="true">
            <YvIcon name="cards" />
          </span>
        ) : null}
        {dropCap ? (
          <span className="bible-verse-text">
            <DropCapText initial={dropCap.initial} rest={dropCap.rest} />
          </span>
        ) : (
          <span className="bible-verse-text">{verse.text}</span>
        )}
      </span>
      {trailingGap ? <span className="bible-verse-gap"> </span> : null}
    </span>
  );
});

type ReaderPrefs = {
  bookId?: string;
  chapterId?: string;
  fontSize?: number;
  bibleFont?: string;
  textAlign?: BibleTextAlign;
  displayMode?: BibleDisplayMode;
  textVersion?: BibleTextVersionId;
  lastPlaceByVersion?: Partial<Record<BibleTextVersionId, VersionLastPlace>>;
};

type BibleReaderViewProps = {
  /** Référence initiale (ex. Jean 3.16). */
  initialRef?: string;
  /** Tema (mesma preferência do Profil) — secção « Thème » do Menu. */
  themePref?: ThemePref;
  onSetTheme?: (pref: ThemePref) => void;
  /** Navigation externe (rappel → Lecture). */
  focusRef?: string | null;
  /** Força a versão ativa antes de aplicar `focusRef` (histórico isolado). */
  focusVersionId?: BibleTextVersionId | null;
  focusSeq?: number;
  /** Com `focusRef`: seleciona estes versículos e abre a aba Étude (histórico IA). */
  focusStudyVerses?: readonly number[] | null;
  /** Onglet Lecture visible (le panneau peut être `hidden` au montage). */
  active?: boolean;
  onBack?: () => void;
  /** X canto superior: sair totalmente do plano → hub de planos. */
  onExitPlanToHub?: () => void;
  /**
   * Veio de outro ecrã da app (conversa IA): [‹ Retourner à …] no topo volta
   * lá; [✕] fica no leitor.
   */
  appReturn?: { label: string; onReturn: () => void; onDismiss: () => void } | null;
  /** Mode lecture de plan : un pas = un chapitre, › = chapitre suivant. */
  /** Leitura de plano (sessão `usePlanReadingSession`): uma só forma. */
  planReading?: PlanReadingChrome | null;
  /** Navbar shell: hide só com modal ativo (não ao scroll). */
  onReadingChromeChange?: (hidden: boolean) => void;
  /** Soft gate: exige compte après cota de marques guest. */
  requireAccountToMark?: boolean;
  /** Demande login antes de marcar; retoma via authorizedMark*. */
  onRequestAccountToMark?: (payload: {
    color: string;
    verses: number[];
    bookId: string;
    chapterId: string;
    bookTitle: string;
  }) => void;
  /** Marquage autorisé après saisie du nom. */
  authorizedMarkSeq?: number;
  authorizedMark?: {
    color: string;
    verses: number[];
    bookId: string;
    chapterId: string;
    bookTitle: string;
  } | null;
  onAuthorizedMarkConsumed?: () => void;
  /** Activité + sync VerseMark : versets surlignés (color null = effacer). */
  onVerseMarked?: (payload: {
    color: string | null;
    verses: number[];
    bookId: string;
    chapterId: string;
    bookTitle: string;
  }) => void;
  /** Activité : chapitre lu / ouvert. */
  onBibleRead?: (payload: {
    bookId: string;
    chapterId: string;
    verse: number | null;
    label: string;
    versionId: BibleTextVersionId;
    language: string;
    versionBadge: string;
    localizedBookName: string;
  }) => void;
  /** Historique de lecture modifié (suppression). */
  onReadingHistoryChange?: () => void;
  /** Mobile : hamburger à droite (outils Bible uniquement). */
  compactToolsMenu?: boolean;
  /** Viewport compact (sincronizado com `app.is-narrow`). */
  compactViewport?: boolean;
  /** Download APK no menu — só admin Clevencode. */
  allowApkDownload?: boolean;
};

/** Ids USFM (JHN, 1SA) — ignore un livre fantôme type VERSECARD. */
function isUsfmBookId(id: string): boolean {
  return /^[1-3]?[A-Z]{2,3}$/i.test(String(id || "").trim());
}

function readPrefs(): ReaderPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as ReaderPrefs;
  } catch {
    return {};
  }
}

function writePrefs(prefs: ReaderPrefs) {
  writeReadingPrefs(prefs);
}

function isLikelyVerseTitle(text: string, number: number): boolean {
  if (number !== 1) return false;
  const t = text.trim();
  return t.length > 0 && t.length < 48 && !/[.!?…]$/.test(t);
}

type VerseScrollMode = "start" | "nearest" | "top";
type PendingVerseScroll = { number: number; mode: VerseScrollMode; seq: number };

function overlayReserve(scroller: HTMLElement, reader: HTMLElement): { top: number; bottom: number } {
  const sRect = scroller.getBoundingClientRect();
  let top = 8;
  const topBar = reader.querySelector(".bible-yv-top");
  if (topBar) {
    const t = topBar.getBoundingClientRect();
    top = Math.max(top, t.bottom - sRect.top + 8);
  }
  let bottom = 16;
  const selectors = [
    ".bible-verse-actions",
    ".bible-yv-dock",
    ".bible-yv-passage-scroll-panel.is-open",
  ];
  for (const sel of selectors) {
    const el = reader.querySelector(sel);
    if (!el || !(el instanceof HTMLElement)) continue;
    const r = el.getBoundingClientRect();
    if (r.bottom <= sRect.top || r.top >= sRect.bottom) continue;
    bottom = Math.max(bottom, sRect.bottom - r.top + 12);
  }
  return { top, bottom };
}

/**
 * 1.º versículo cujo fundo passa `topLimit` (px de cliente). Os versículos
 * estão em ordem de documento, com fundos não decrescentes (blocos e spans
 * em parágrafo): pesquisa binária — O(log n) leituras de layout por frame em
 * vez de percorrer o capítulo (Salmo 119 = 176 rects).
 */
function topVisibleVerseNumber(root: HTMLElement, topLimit: number): number | null {
  const nodes = root.querySelectorAll<HTMLElement>(".bible-verse[data-verse]");
  let lo = 0;
  let hi = nodes.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (nodes[mid]!.getBoundingClientRect().bottom > topLimit) {
      found = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  if (found < 0) return null;
  const n = Number(nodes[found]!.dataset.verse);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function alignVerseInScroller(
  scroller: HTMLElement,
  reader: HTMLElement,
  verseEl: HTMLElement | null,
  mode: VerseScrollMode,
) {
  if (mode === "top" || !verseEl) {
    scroller.scrollTop = 0;
    return;
  }
  const reserve = overlayReserve(scroller, reader);
  const sRect = scroller.getBoundingClientRect();
  const vRect = verseEl.getBoundingClientRect();
  const visibleTop = sRect.top + reserve.top;
  const visibleBottom = sRect.bottom - reserve.bottom;
  const visibleHeight = Math.max(64, visibleBottom - visibleTop);

  let delta = 0;
  if (mode === "start") {
    delta = vRect.top - visibleTop;
  } else if (vRect.top < visibleTop - 1) {
    delta = vRect.top - visibleTop;
  } else if (vRect.bottom > visibleBottom + 1) {
    // Preferir topo do versículo se for mais alto que a área útil (painel Marquer).
    delta =
      vRect.height > visibleHeight * 0.85
        ? vRect.top - visibleTop
        : vRect.bottom - visibleBottom;
  }
  if (Math.abs(delta) < 1) return;
  scroller.scrollTop += delta;
}

export function BibleReaderView({
  initialRef = "Jean 3.16",
  themePref,
  onSetTheme,
  focusRef = null,
  focusVersionId = null,
  focusSeq = 0,
  focusStudyVerses = null,
  active = true,
  onBack,
  onExitPlanToHub,
  appReturn = null,
  planReading = null,
  onReadingChromeChange,
  requireAccountToMark = false,
  onRequestAccountToMark,
  authorizedMarkSeq = 0,
  authorizedMark = null,
  onAuthorizedMarkConsumed,
  onVerseMarked,
  onBibleRead,
  onReadingHistoryChange,
  compactToolsMenu = false,
  compactViewport = false,
  allowApkDownload = false,
}: BibleReaderViewProps) {
  const { t } = useUiLocale();
  const pwaInstall = usePwaInstall({ allowApkDownload });
  /* Prefs e lugar inicial lidos 1× na montagem (antes: localStorage +
   * JSON.parse a cada render). Só alimentam estados iniciais e o arranque. */
  const [prefs] = useState(readPrefs);
  const [initialParts] = useState(() => {
    const prefsBookOk = isUsfmBookId(prefs.bookId || "");
    return parseUsfmParts(
      prefsBookOk && prefs.chapterId
        ? chapterUsfm(prefs.bookId!, prefs.chapterId)
        : initialRef,
    );
  });

  const {
    books: catalogBooks,
    bible,
    setBible,
    isOffline: catalogOffline,
  } = useBibleCatalog();
  const [textVersion, setTextVersion] = useState<BibleTextVersionId>(() => {
    const fromPrefs = prefs.textVersion;
    if (isBibleTextVersionId(fromPrefs)) return fromPrefs;
    return readBibleTextVersionPref();
  });
  /** Idioma do texto bíblico (da versão, não da UI): hifenização e leitor de ecrã. */
  const textLang = bibleVersionDef(textVersion).languageCode;
  /** Catálogos das versões locais em JSON (HT98, Apocryphes), por versão. */
  const [localBooks, setLocalBooks] = useState<
    Partial<Record<BibleTextVersionId, YouVersionBook[]>>
  >({});
  /** Versão local cujo catálogo está a carregar (botão da versão ocupado). */
  const [localCatalogLoading, setLocalCatalogLoading] =
    useState<BibleTextVersionId | null>(null);
  const [localCatalogError, setLocalCatalogError] = useState<string | null>(null);
  /** Último lugar lido em cada versão (persistido nas prefs: sobrevive ao reload). */
  const lastPlaceByVersionRef = useRef<
    Partial<Record<BibleTextVersionId, VersionLastPlace>>
  >(prefs.lastPlaceByVersion ?? {});
  /** Última versão pedida: trocas rápidas — só a última aplica (catálogo assíncrono). */
  const versionSwitchRequestRef = useRef<BibleTextVersionId | null>(null);
  /**
   * Aviso no leitor ligado à versão: livro ausente no destino (troca feita) ou
   * versão indisponível num salto (marca, histórico, link) — fora do menu,
   * onde o erro do catálogo não se vê.
   */
  const [versionNotice, setVersionNotice] = useState<
    | { kind: "book_missing"; book: string; version: string; place: string; seq: number }
    | { kind: "unavailable"; version: string; seq: number }
    | null
  >(null);
  const textVersionRef = useRef<BibleTextVersionId>(textVersion);
  /** Tela cheia do shell: mostra o pill « capítulo seguinte » no fim do texto. */
  const readerFullscreen = useReaderChromeStore((st) => st.fullscreen);
  /** Troca de versão à espera do render da nova versão (ver efeito em switchTextVersion). */
  /** A troca de versão pendente acabou de carregar o capítulo (ver efeitos abaixo). */
  const versionSwitchAppliedRef = useRef(false);
  const pendingVersionSwitchRef = useRef<{
    from: BibleTextVersionId;
    to: BibleTextVersionId;
    passage: VersionPassage;
    sourceBookOrder: string[];
    /** Nome do livro de origem (aviso quando não existe no destino). */
    sourceBookTitle: string;
    /** Salto (marca, histórico, link): abre este destino tal e qual, sem mapear. */
    jump?: VersionJump;
  } | null>(null);
  const switchTextVersionRef = useRef<
    (next: BibleTextVersionId, jump?: VersionJump) => Promise<boolean>
  >(async () => false);
  const booksForVersion = (version: BibleTextVersionId): YouVersionBook[] =>
    version === "s21" ? catalogBooks : (localBooks[version] ?? NO_BOOKS);
  const books = booksForVersion(textVersion);
  const resolveBookTitleActive = useCallback(
    (id: string) => resolveBookDisplay(id, books),
    [books],
  );
  const [, setBibleId] = useState<number | null>(() => bible.id ?? LSG_BIBLE_ID);
  const [bookId, setBookId] = useState(initialParts.bookId);
  const [chapterId, setChapterId] = useState(initialParts.chapterId);
  const [highlightVerse, setHighlightVerse] = useState<number | null>(
    initialParts.verse ?? null,
  );
  const [highlightVerseEnd, setHighlightVerseEnd] = useState<number | null>(null);
  /** Título compacto no topo — estado React (não classList) para sobreviver a re-renders. */
  const [headCompact, setHeadCompact] = useState(false);
  /** Texto opaco (foco YouVersion) após escolher livro/capítulo/verso — some no 1.º scroll. */
  const [focusDimActive, setFocusDimActive] = useState(
    () => initialParts.verse != null,
  );
  const focusDimActiveRef = useRef(initialParts.verse != null);
  /** Salto no picker: prioriza o verso saltado sobre a janela do plano. */
  const preferJumpFocusRef = useRef(false);
  const [selection, setSelection] = useState<VerseSelection | null>(null);
  const selectionRef = useRef<VerseSelection | null>(null);
  selectionRef.current = selection;
  const [passageUiError, setPassageUiError] = useState<string | null>(null);
  const {
    fontSize,
    bibleFont,
    bibleFontMeta,
    textAlign,
    displayMode,
    selectFontSize,
    selectBibleFont,
    selectTextAlign,
    selectDisplayMode,
  } = useReaderTypography(prefs);
  const [narrowChrome, setNarrowChrome] = useState(false);
  const [cardColor, setCardColor] = useState(() => loadPreferredVerseColor());
  const hydrateChapterMarks = useVerseMarksStore((s) => s.hydrateChapter);
  const applyChapterMarks = useVerseMarksStore((s) => s.applyMarks);
  /** Fade do texto ao trocar de capítulo. */
  const [passageFadeIn, setPassageFadeIn] = useState(false);
  const passageFadeTimerRef = useRef(0);
  useEffect(() => () => window.clearTimeout(passageFadeTimerRef.current), []);
  /** Test: entrada cold open — esvanecimento gradual do passage. */
  const [entryFadeIn, setEntryFadeIn] = useState(false);
  const entryFadePlayedRef = useRef(false);
  const [audioByUsfm, setAudioByUsfm] = useState<Record<string, BibleAudioEpisode>>(
    () => loadCachedAudioCatalog()?.books ?? {},
  );
  const [audioPodcast, setAudioPodcast] = useState(
    () => loadCachedAudioCatalog()?.podcast ?? "Bible | Podcast.s21",
  );
  /** Catálogo confirmado pela API nesta sessão (senão o play tenta de novo). */
  const [audioCatalogFresh, setAudioCatalogFresh] = useState(false);
  const audioCatalogRef = useRef(audioByUsfm);
  audioCatalogRef.current = audioByUsfm;
  const audioCatalogLoadRef = useRef<Promise<Record<string, BibleAudioEpisode>> | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioActiveUsfm, setAudioActiveUsfm] = useState<string | null>(null);
  /* Tempo do áudio numa store própria: os ticks (~4×/s) só re-renderizam a
   * pill do áudio, não o leitor inteiro (scroll fluido a ouvir). */
  const setAudioTime = useAudioTimeStore((s) => s.setTime);
  const [audioDuration, setAudioDuration] = useState(0);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [shareMode] = useState<"verse" | "plan">("verse");
  /** Tabs do modal de seleção: Verset | Référence */
  const [verseActionsTab, setVerseActionsTab] = useState<VerseTab>(
    "verse",
  );
  /** IA (aba Étude + barra): só admin; o servidor também o exige. */
  const aiStudyAllowed = useAiStudyAccess();
  /** Última pergunta da barra da IA → a aba « Étude » pergunta-a (uma vez). */
  const [studyAsk, setStudyAsk] = useState<StudyAskRequest | null>(null);
  const studyAskIdRef = useRef(0);
  /** Mount lazy do painel Référence (evita trabalho até a 1.ª visita). */
  const [refsPanelMounted, setRefsPanelMounted] = useState(false);
  /** Pilha LIFO de estudo (Aller au verset) — só pop / × a limpam. */
  const {
    top: studyJumpTop,
    depth: studyJumpDepth,
    push: pushStudyJump,
    pop: popStudyJump,
    clear: clearStudyJump,
  } = useStudyJumpStack();
  const [pendingStudyReturn, setPendingStudyReturn] =
    useState<PendingStudyReturn | null>(null);
  /** Marca aberta a partir de Surlignages: cursor dos skips ‹ › entre marcas. */
  const [markCursorKey, setMarkCursorKey] = useState<string | null>(null);
  const markCursorIndexRef = useRef(-1);
  const [markSkipList, setMarkSkipList] = useState<SavedVerseMark[]>([]);
  /** Leitura aberta a partir do Histórico: fotografia da lista + posição (skips ‹ ›). */
  const [historySkip, setHistorySkip] = useState<BibleHistoryQueue | null>(null);
  /** Scroll da lista Référence a forçar após pop (até Options fechar). */
  const [refsRestoreScrollTop, setRefsRestoreScrollTop] = useState<
    number | null
  >(null);
  /** Sticky: aba de Options (Référence / Étude) a abrir após retorno da pilha. */
  const preferTabOnOpenRef = useRef<VerseTab | null>(null);
  const [dayNoteOpen, setDayNoteOpen] = useState(false);
  /** Fin d’étape / fin de plan → retour plans après la note. */
  const [dayNoteReturnsToPlans, setDayNoteReturnsToPlans] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const verseSelectListRef = useRef<HTMLUListElement | null>(null);
  const verseSelectAnchoredRef = useRef(false);
  /** Altura (no ecrã) do versículo no instante do toque no leitor. */
  const verseTapTopRef = useRef<{ verse: number; top: number } | null>(null);
  const restoreHistoryFocusRef = useRef(true);
  const historyWasOpenRef = useRef(false);
  const restoreToolsFocusRef = useRef(true);
  /** Micro: próxima tela aberta a partir do menu hamburger. */
  const sheetEnterFromMenuRef = useRef(false);
  /**
   * Origem estável de history/marks — não limpar ao escolher um verso.
   * `back` devolve à origem; `dismiss` (✕) fecha a jornada.
   */
  const libraryOverlayOriginRef = useRef<"menu" | null>(null);
  const toolsWasOpenRef = useRef(false);
  const overlayDismissSwallowRef = useRef(false);
  const overlayDismissSwallowTimerRef = useRef<number | undefined>(undefined);

  const markOverlayDismissSwallow = useCallback(() => {
    overlayDismissSwallowRef.current = true;
    window.clearTimeout(overlayDismissSwallowTimerRef.current);
    overlayDismissSwallowTimerRef.current = window.setTimeout(() => {
      overlayDismissSwallowRef.current = false;
    }, OVERLAY_DISMISS_SWALLOW_MS);
  }, []);

  const takeOverlayDismissSwallow = useCallback((): boolean => {
    if (!overlayDismissSwallowRef.current) return false;
    overlayDismissSwallowRef.current = false;
    window.clearTimeout(overlayDismissSwallowTimerRef.current);
    return true;
  }, []);

  /**
   * Fechar Options para navegar (Référence chip → DiscoveryJump): o clear da
   * seleção não pode apagar pendingScroll/highlight que loadChapter define.
   * NÃO consumir aqui — leaveVerseActions no updater pode reentrar (Strict Mode);
   * o adaptador do jump desliga o flag só depois do navigate + close.
   */
  const preservePassageNavRef = useRef(false);

  const clearVerseSelectionUi = useCallback(() => {
    if (!preservePassageNavRef.current) {
      preferJumpFocusRef.current = false;
      pendingScrollVerse.current = null;
      lastAppliedVerseScroll.current = "";
      setHighlightVerse(null);
      setHighlightVerseEnd(null);
      setFocusDim(false);
      preferTabOnOpenRef.current = null;
      setRefsRestoreScrollTop(null);
    }
    setSelection(null);
    setCardColor(loadPreferredVerseColor());
    setColorEditorOpen(false);
  }, []);

  const {
    activeOverlay,
    hasActiveModal,
    openOverlay,
    closeOverlay,
    toggleOverlay,
  } = useBibleOverlayController({
    onClearVerseSelection: clearVerseSelectionUi,
  });

  const pickerOpen = activeOverlay.type === "passage_picker";
  const wordSearchOpen = activeOverlay.type === "word_search";
  const bookSearchOpen = activeOverlay.type === "book_search";
  const toolsMenuOpen = activeOverlay.type === "reader_settings";
  /** Para callbacks assíncronos: o menu ainda está aberto agora? */
  const toolsMenuOpenRef = useRef(toolsMenuOpen);
  toolsMenuOpenRef.current = toolsMenuOpen;
  const historyOpen = activeOverlay.type === "history";
  const marksOpen = activeOverlay.type === "marks";

  useEffect(() => {
    if (!wordSearchOpen) sheetEnterFromMenuRef.current = false;
  }, [wordSearchOpen]);

  /** WAI: ao fechar histórico, focus no hamburger (histórico saiu da topbar). */
  useLayoutEffect(() => {
    if (historyOpen) {
      historyWasOpenRef.current = true;
      return;
    }
    if (!historyWasOpenRef.current) return;
    historyWasOpenRef.current = false;
    if (!restoreHistoryFocusRef.current) {
      restoreHistoryFocusRef.current = true;
      return;
    }
    const trigger = toolsMenuRef.current?.querySelector(
      "button.bible-yv-tools-menu-btn",
    ) as HTMLButtonElement | null;
    trigger?.focus({ preventScroll: true });
  }, [historyOpen]);

  /** WAI: ao fechar menu, focus no trigger hamburger. */
  useLayoutEffect(() => {
    if (toolsMenuOpen) {
      toolsWasOpenRef.current = true;
      return;
    }
    if (!toolsWasOpenRef.current) return;
    toolsWasOpenRef.current = false;
    if (!restoreToolsFocusRef.current) {
      restoreToolsFocusRef.current = true;
      return;
    }
    const trigger = toolsMenuRef.current?.querySelector(
      "button.bible-yv-tools-menu-btn",
    ) as HTMLButtonElement | null;
    trigger?.focus({ preventScroll: true });
  }, [toolsMenuOpen]);

  /** Pré-aquece faces Aa em idle quando o menu abre. */
  useEffect(() => {
    if (!toolsMenuOpen) return;
    preloadBibleFonts();
  }, [toolsMenuOpen]);

  const requestOpenPassagePicker = useCallback(() => {
    setShareSheetOpen(false);
    openOverlay({ type: "passage_picker" });
  }, [openOverlay]);

  const requestClosePicker = useCallback(() => {
    closeOverlay();
  }, [closeOverlay]);

  const requestCloseWordSearch = useCallback(() => {
    closeOverlay();
  }, [closeOverlay]);

  const requestToggleWordSearch = useCallback(() => {
    setShareSheetOpen(false);
    sheetEnterFromMenuRef.current = false;
    toggleOverlay("word_search");
  }, [toggleOverlay]);

  const closeToolsMenu = useCallback(
    (options?: { restoreFocus?: boolean }) => {
      restoreToolsFocusRef.current = options?.restoreFocus !== false;
      closeOverlay();
    },
    [closeOverlay],
  );

  /**
   * Fecha history/marks:
   * - back → menu do leitor
   * - dismiss → saída total (sem reabrir origem)
   */
  const leaveHistoryOrMarks = useCallback(
    (mode: "back" | "dismiss" = "back") => {
      if (mode === "back") {
        libraryOverlayOriginRef.current = null;
        restoreHistoryFocusRef.current = false;
        openOverlay({ type: "reader_settings" });
        return;
      }
      libraryOverlayOriginRef.current = null;
      restoreHistoryFocusRef.current = true;
      closeOverlay();
    },
    [closeOverlay, openOverlay],
  );

  const [offlineReady, setOfflineReady] = useState(false);
  const [htOfflineReady, setHtOfflineReady] = useState(false);
  const {
    passage,
    error: passageLoadError,
    passageErrorKind,
    loadChapter: commitPassageLoad,
    retryChapter,
    presentation,
    viewState: passageViewState,
    activeSchema,
  } = usePassageViewModel({
    active,
    textVersion,
    books,
    catalogOffline,
    offlineReady:
      textVersion === "apoc" ? true : textVersion === "ht98" ? htOfflineReady : offlineReady,
    resolveBookTitle: resolveBookTitleActive,
    onResolved: (outcome) => {
      if (outcome.bible) setBible(outcome.bible);
      if (outcome.bibleId) setBibleId(outcome.bibleId);
      else setBibleId(versionedBibleId(textVersionRef.current));
      const vId = textVersionRef.current;
      const localizedBookName =
        resolveBookTitleActive(outcome.bookId) || outcome.bookId;
      onBibleRead?.({
        bookId: outcome.bookId,
        chapterId: outcome.chapterId,
        verse: outcome.verse,
        label: outcome.label,
        versionId: vId,
        language: languageForVersion(vId),
        versionBadge: versionBadgeFor(vId),
        localizedBookName,
      });
    },
  });

  const readingEstimate = useMemo(() => {
    const texts = passage?.verses?.length
      ? passage.verses.map((verse) => verse.text)
      : passage?.content
        ? [passage.content]
        : [];
    const languageCode =
      BIBLE_TEXT_VERSIONS.find((version) => version.id === textVersion)
        ?.languageCode ?? "fr";
    return {
      minutes: estimateReadingMinutes(texts, languageCode),
      seconds: estimateReadingSeconds(texts, languageCode),
    };
  }, [passage?.verses, passage?.content, textVersion]);
  const readingMinutes = readingEstimate.minutes;

  const pickerChrome = useMemo(
    () =>
      biblePickerChrome({
        textVersion,
        localCatalogLoading: localCatalogLoading === textVersion,
        localBooksReady: Boolean(localBooks[textVersion]?.length),
        passageInFlight: presentation.inFlight,
      }),
    [
      textVersion,
      localCatalogLoading,
      localBooks,
      presentation.inFlight,
    ],
  );

  const {
    discoverySplitSearch,
    passageStep,
    setPassageStep,
    pickerBookId,
    setPickerBookId,
    passageRollOpen,
    bookSearchQuery,
    setBookSearchQuery,
    clearBookSearch,
    wordSearchQuery,
    setWordSearchQuery,
    wordSearchScopeFilter,
    setWordSearchScopeFilter,
    wordSearchSelectedBookIds,
    setWordSearchSelectedBookIds,
    wordSearchFacets,
    wordSearchScopeCounts,
    discoverySession,
    passageDiscovery,
    passageDiscoveryBusy,
    wordDiscovery,
    wordDiscoveryBusy,
    wordVerseHits,
    wordVerseTotal,
    wordSearchPage,
    wordSearchPageCount,
    setWordSearchPage,
    wordSearchPaging,
    wordMatchMode,
    wordMatchedTerms,
    passageRollRef,
    wordSearchPanelId,
    passagePickerPanelId,
    armPendingVerseStep,
    patchDiscoverySession,
    setPickGridScroll,
    getPickGridScroll,
    setDiscoveryExpandedBook,
    setDiscoveryVerseListScroll,
    clearWordSearch,
    closeWordSearch,
    closePicker,
    closeAll,
    togglePassagePicker,
    togglePassagePickerRef,
  } = usePassageBarController({
    pickerPanelOpenAllowed: pickerChrome.pickerPanelOpenAllowed,
    pickerOpen,
    wordSearchOpen,
    requestOpenPassagePicker,
    requestClosePicker,
    requestToggleWordSearch,
    requestCloseWordSearch,
    books,
    textVersion,
    bookId,
    chapterId,
    passageId: passage?.id,
    presentationInFlight: presentation.inFlight,
    markOverlayDismissSwallow,
  });

  /** Seletor de livros: pesquisa aberta na topbar (esconde o pill de retorno). */
  const [bookSearchInTopbar, setBookSearchInTopbar] = useState(false);
  const bookSearchTopbarActive =
    bookSearchInTopbar && passageRollOpen && passageStep === "book";
  useEffect(() => {
    if (!passageRollOpen || passageStep !== "book") setBookSearchInTopbar(false);
  }, [passageRollOpen, passageStep]);

  const pickerPassageChrome = useMemo(
    () => passagePickerChromeFromPresentation(presentation, activeSchema),
    [presentation, activeSchema],
  );

  const surfaceError = useMemo(
    () =>
      mergeBibleReaderErrors(passageLoadError, passageErrorKind, passageUiError),
    [passageLoadError, passageErrorKind, passageUiError],
  );
  const error = bibleReaderErrorMessage(surfaceError);

  const [offlineBusy, setOfflineBusy] = useState(false);
  /** Progresso real do download da versão (livros / ficheiros guardados). */
  const [offlineProgress, setOfflineProgress] = useState<{ done: number; total: number } | null>(null);
  const offlineAbortRef = useRef<AbortController | null>(null);
  const [colorEditorOpen, setColorEditorOpen] = useState(false);
  const uiTheme = useResolvedUiTheme();
  const statusId = useId();
  const highlightRef = useRef<HTMLElement | null>(null);
  const passageScrollRef = useRef<HTMLElement | null>(null);
  /** « Aberto » ≠ « lido »: só o tempo ativo real promove a abertura a leitura. */
  useChapterEngagement({
    usfm: passage?.verses?.length ? passage.id : null,
    versionId: textVersion,
    estimatedMs: readingEstimate.seconds == null ? null : readingEstimate.seconds * 1000,
    scrollRoot: passageScrollRef,
    active,
    listening:
      audioPlaying && !!passage?.id && audioActiveUsfm?.toUpperCase() === passage.id.toUpperCase(),
  });

  const {
    bookHero,
    hasHero,
    phase: heroPhase,
    rendered: heroRendered,
    loadedSrc: heroLoadedSrc,
    onImageReady: setHeroLoadedSrc,
    onLeaveEnd: onHeroLeaveEnd,
  } = useBookHero({
    active,
    bookId,
    chapterId,
    readerFullscreen,
    scrollRef: passageScrollRef,
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioBookRef = useRef<string>("");
  const lastScrollTop = useRef(0);
  /** Bloqueia limpar focus-dim durante scroll programático (independente do chrome). */
  const suppressFocusDimClearUntil = useRef(0);
  const scrollRaf = useRef(0);
  const readerRef = useRef<HTMLElement | null>(null);
  const verseActionsSheetRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollVerse = useRef<PendingVerseScroll | null>(null);
  /** Offset exacto do scroller ao Retourner (depois do sheet Options abrir). */
  const pendingPassageScrollRestoreRef = useRef<number | null>(null);
  const verseScrollSeq = useRef(0);
  const lastAppliedVerseScroll = useRef("");
  const booted = useRef(false);
  /** 1.º alinhamento de scroll (ou gate offline) feito — pára as re-tentativas. */
  const bootAlignReadyRef = useRef(false);
  const [bootAlignNudge, setBootAlignNudge] = useState(0);
  const skipNextChapterFadeRef = useRef(true);

  useLayoutEffect(() => {
    if (!active) {
      setNarrowChrome(false);
      return;
    }
    const mq = window.matchMedia("(max-width: 860px)");
    const sync = () => setNarrowChrome(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [active]);

  const setFocusDim = (active: boolean) => {
    focusDimActiveRef.current = active;
    setFocusDimActive(active);
  };

  const clearFocusDimOnUserScroll = () => {
    if (!focusDimActiveRef.current) return;
    focusDimActiveRef.current = false;
    preferJumpFocusRef.current = false;
    setFocusDimActive(false);
  };

  /* Espelho do estado: o scroll corre a cada frame e só deve marcar render
   * quando o cabeçalho realmente muda (histerese enter/exit). */
  const headCompactRef = useRef(headCompact);
  headCompactRef.current = headCompact;
  const syncHeadCompact = (scrollTop: number) => {
    const next = nextHeadCompact(headCompactRef.current, scrollTop);
    if (next === headCompactRef.current) return;
    headCompactRef.current = next;
    setHeadCompact(next);
  };

  /** Catálogo de áudio: um pedido de cada vez; falha → fica o último bom. */
  const loadAudioCatalog = useCallback((): Promise<Record<string, BibleAudioEpisode>> => {
    if (audioCatalogLoadRef.current) return audioCatalogLoadRef.current;
    const run = (async () => {
      const result = await fetchBibleAudioCatalog();
      if (result.ok && result.books) {
        audioCatalogRef.current = result.books;
        setAudioByUsfm(result.books);
        if (result.podcast) setAudioPodcast(result.podcast);
        setAudioCatalogFresh(true);
      }
      return audioCatalogRef.current;
    })();
    audioCatalogLoadRef.current = run;
    void run.finally(() => {
      audioCatalogLoadRef.current = null;
    });
    return run;
  }, []);

  useEffect(() => {
    void loadAudioCatalog();
  }, [loadAudioCatalog]);

  /* Sem catálogo (arranque offline / API lenta): tenta de novo ao voltar a rede. */
  useEffect(() => {
    if (audioCatalogFresh) return;
    const retry = () => void loadAudioCatalog();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [audioCatalogFresh, loadAudioCatalog]);

  useEffect(() => {
    /* Android: ExoPlayer nativo — sem HTMLAudio / Capgo. */
    if (isNativeBibleAudio()) {
      /* Permissão de notificação fora do tap Play (anti-delay). */
      void ensureNativeAudioNotificationPermission();
      void bindBibleAudioControls({
        onPlay: () => undefined,
        onPause: () => undefined,
        onSkipBackward: () => undefined,
        onSkipForward: () => undefined,
      });
      return () => {
        void (async () => {
          const usfm = audioBookRef.current;
          if (usfm) {
            const t = await getNativeBibleAudioTime();
            if (Number.isFinite(t)) saveAudioPosition(usfm, t);
          }
          await destroyNativeBibleAudio();
        })();
      };
    }

    const audio = audioRef.current ?? new Audio();
    audioRef.current = audio;
    audio.preload = "none";

    const onPlay = () => setAudioPlaying(true);
    const onPause = () => {
      setAudioPlaying(false);
      if (audioBookRef.current && Number.isFinite(audio.currentTime)) {
        saveAudioPosition(audioBookRef.current, audio.currentTime);
      }
    };
    const onEnded = () => {
      setAudioPlaying(false);
      if (audioBookRef.current) saveAudioPosition(audioBookRef.current, 0);
      setAudioTime(0);
      void clearBibleAudioControls();
    };
    const onWaiting = () => setAudioBusy(true);
    const onCanPlay = () => setAudioBusy(false);
    const onTime = () => {
      setAudioTime(audio.currentTime || 0);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setAudioDuration(audio.duration);
      }
    };
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setAudioDuration(audio.duration);
      }
    };

    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("durationchange", onMeta);

    let unbindNative: (() => void) | undefined;
    void bindBibleAudioControls({
      onPlay: () => {
        void audio.play().catch(() => undefined);
      },
      onPause: () => {
        audio.pause();
      },
      onSkipBackward: () => {
        const next = Math.max(0, (audio.currentTime || 0) - 15);
        audio.currentTime = next;
        setAudioTime(next);
      },
      onSkipForward: () => {
        const max = Number.isFinite(audio.duration) ? audio.duration : (audio.currentTime || 0) + 30;
        const next = Math.min(max, (audio.currentTime || 0) + 30);
        audio.currentTime = next;
        setAudioTime(next);
      },
      onSeekTo: (seconds) => {
        const max = Number.isFinite(audio.duration) ? audio.duration : seconds;
        const next = Math.max(0, Math.min(max, seconds));
        audio.currentTime = next;
        setAudioTime(next);
      },
      onDestroy: () => {
        audio.pause();
        void clearBibleAudioControls();
      },
    }).then((unbind) => {
      unbindNative = unbind;
    });

    return () => {
      unbindNative?.();
      void clearBibleAudioControls();
      audio.pause();
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("durationchange", onMeta);
      if (audioBookRef.current && Number.isFinite(audio.currentTime)) {
        saveAudioPosition(audioBookRef.current, audio.currentTime);
      }
    };
  }, []);

  /* Web only: sync MediaSession shim (no-op no Android nativo). */
  useEffect(() => {
    if (isNativeBibleAudio()) return;
    const usfm = (audioActiveUsfm || audioBookRef.current || "").toUpperCase();
    const episode = usfm ? audioByUsfm[usfm] : null;
    if (!episode) {
      if (!audioPlaying) void clearBibleAudioControls();
      return;
    }
    void syncBibleAudioControls({
      track: episode.title,
      artist: audioPodcast,
      album: "Segond 21",
      isPlaying: audioPlaying,
      duration: audioDuration,
      /* Sem dependência do tempo: re-sync a cada tick era desnecessário (o
       * intervalo abaixo mantém o tempo decorrido durante a reprodução). */
      elapsed: useAudioTimeStore.getState().time,
    });
  }, [audioPlaying, audioActiveUsfm, audioDuration, audioPodcast, audioByUsfm]);

  useEffect(() => {
    if (isNativeBibleAudio() || !audioPlaying) return;
    const id = window.setInterval(() => {
      const audio = audioRef.current;
      const usfm = (audioActiveUsfm || audioBookRef.current || "").toUpperCase();
      const episode = usfm ? audioByUsfm[usfm] : null;
      if (!audio || !episode) return;
      void syncBibleAudioControls({
        track: episode.title,
        artist: audioPodcast,
        album: "Segond 21",
        isPlaying: !audio.paused,
        duration: Number.isFinite(audio.duration) ? audio.duration : audioDuration,
        elapsed: audio.currentTime || 0,
      });
    }, 2500);
    return () => window.clearInterval(id);
  }, [audioPlaying, audioActiveUsfm, audioByUsfm, audioPodcast, audioDuration]);

  useEffect(() => {
    if (isNativeBibleAudio()) return;
    const onVisibility = () => {
      if (document.visibilityState !== "hidden") return;
      const audio = audioRef.current;
      if (!audio || audio.paused) return;
      const usfm = (audioActiveUsfm || audioBookRef.current || "").toUpperCase();
      const episode = usfm ? audioByUsfm[usfm] : null;
      if (!episode) return;
      void syncBibleAudioControls({
        track: episode.title,
        artist: audioPodcast,
        album: "Segond 21",
        isPlaying: true,
        duration: Number.isFinite(audio.duration) ? audio.duration : audioDuration,
        elapsed: audio.currentTime || 0,
      });
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [audioActiveUsfm, audioByUsfm, audioPodcast, audioDuration]);

  useEffect(() => {
    const usfm = bookId.toUpperCase();
    if (audioBookRef.current === usfm && getNativeActiveAudioId() === usfm) {
      return;
    }

    if (isNativeBibleAudio()) {
      let cancelled = false;
      void (async () => {
        if (audioBookRef.current && audioBookRef.current !== usfm) {
          const t = await getNativeBibleAudioTime();
          if (Number.isFinite(t)) saveAudioPosition(audioBookRef.current, t);
          await destroyNativeBibleAudio();
          if (cancelled) return;
          audioBookRef.current = "";
          setAudioActiveUsfm(null);
          setAudioPlaying(false);
          setAudioBusy(false);
          setAudioTime(0);
          setAudioDuration(0);
        }

        if (!active || textVersion !== "s21") return;
        const episode = audioByUsfm[usfm];
        if (!episode?.audioUrl) return;
        if (
          getNativeActiveAudioId() === usfm &&
          getNativePreparedUrl() === episode.audioUrl &&
          isNativeBibleAudioReady()
        ) {
          return;
        }

        try {
          const resume = loadAudioPositions()[usfm];
          await prepareNativeBibleAudio(
            {
              audioId: usfm,
              url: episode.audioUrl,
              title: episode.title,
              artist: audioPodcast,
              albumTitle: "Segond 21",
              resumeAt: resume && resume > 2 ? resume : undefined,
            },
            {
              onReady: (duration) => {
                if (Number.isFinite(duration) && duration > 0) {
                  setAudioDuration(duration);
                }
              },
              onStatus: (status) => {
                setAudioPlaying(status === "playing");
                if (status === "paused" || status === "stopped") {
                  void getNativeBibleAudioTime().then((t) => {
                    if (audioBookRef.current && Number.isFinite(t)) {
                      saveAudioPosition(audioBookRef.current, t);
                    }
                  });
                }
              },
              onTime: (currentTime) => {
                setAudioTime(currentTime);
              },
              onEnd: () => {
                setAudioPlaying(false);
                if (audioBookRef.current) saveAudioPosition(audioBookRef.current, 0);
                setAudioTime(0);
              },
            },
          );
          if (cancelled) return;
          audioBookRef.current = usfm;
          setAudioActiveUsfm(usfm);
        } catch {
          /* prepare-ahead: falha silenciosa — Play tenta de novo */
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    if (audioBookRef.current === usfm) return;
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
    }
    audio.removeAttribute("src");
    audio.load();
    audioBookRef.current = "";
    setAudioActiveUsfm(null);
    setAudioPlaying(false);
    setAudioBusy(false);
    setAudioTime(0);
    setAudioDuration(0);
    void clearBibleAudioControls();
  }, [bookId, audioByUsfm, audioPodcast, active, textVersion]);

  useEffect(() => {
    let cancelled = false;
    void isS21SavedOffline().then((ready) => {
      if (!cancelled) setOfflineReady(ready);
    });
    void isHt1998OfflineReady().then((ready) => {
      if (!cancelled) setHtOfflineReady(ready);
    });
    /* Guarda a S21 e a HT98 no aparelho em segundo plano (sem as ler), uma a
     * seguir à outra, para a leitura e a troca de versão funcionarem sem rede. */
    const warm = window.setTimeout(() => {
      void warmS21Offline()
        .then((ready) => {
          if (!cancelled && ready) setOfflineReady(true);
        })
        .then(() => warmHt1998Offline())
        .then((ready) => {
          if (!cancelled && ready) setHtOfflineReady(true);
        });
    }, 8000);
    return () => {
      cancelled = true;
      window.clearTimeout(warm);
      offlineAbortRef.current?.abort();
    };
  }, []);

  const versionOfflineReady =
    textVersion === "apoc" ? true : textVersion === "ht98" ? htOfflineReady : offlineReady;

  useEffect(() => {
    textVersionRef.current = textVersion;
  }, [textVersion]);

  /** Prefs → idioma (perfil) atualiza a versão bíblica se o leitor já estiver montado. */
  useEffect(() => {
    return subscribeUiLocale((_locale, versionId) => {
      if (versionId === textVersionRef.current) return;
      void switchTextVersionRef.current(versionId);
    });
  }, []);

  /** Warm-up silencioso do índice de busca (IDB → RAM / worker) — só depois
   *  do 1.º capítulo visível, para não disputar o IDB com o texto no splash. */
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    afterBootContent(() => {
      if (cancelled) return;
      void import("../bible/verseSearchClient").then(({ warmSearchIndexInWorker }) => {
        warmSearchIndexInWorker(textVersion);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [active, textVersion]);

  /** Aviso de livro ausente na troca de versão: informativo, some sozinho. */
  useEffect(() => {
    if (!versionNotice) return;
    const timer = window.setTimeout(() => setVersionNotice(null), 7000);
    return () => window.clearTimeout(timer);
  }, [versionNotice]);

  useEffect(() => {
    if (!isLocalVersion(textVersion) || localBooks[textVersion]) return;
    void loadLocalCatalog(textVersion);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao mudar de versão
  }, [textVersion]);

  useEffect(() => {
    const id = isLocalVersion(textVersion)
      ? versionedBibleId(textVersion)
      : (bible.id ?? LSG_BIBLE_ID);
    setBibleId(id);
    if (isLocalVersion(textVersion)) setBible(localBibleMeta(textVersion));
  }, [bible.id, setBible, textVersion]);

  useEffect(() => {
    const base = {
      ...readPrefs(),
      fontSize,
      bibleFont,
      textAlign,
      displayMode,
      textVersion,
    };
    if (isUsfmBookId(bookId)) {
      /* Lugar por versão: só quando o livro pertence à versão actual (durante a
       * troca, o render já tem a nova versão com o livro antigo). */
      const id = bookId.toUpperCase();
      if (
        !pendingVersionSwitchRef.current &&
        books.some((b) => b.id.toUpperCase() === id)
      ) {
        lastPlaceByVersionRef.current = {
          ...lastPlaceByVersionRef.current,
          [textVersion]: { bookId: id, chapter: Number(chapterId) || 1 },
        };
      }
      writePrefs({
        ...base,
        bookId,
        chapterId,
        lastPlaceByVersion: lastPlaceByVersionRef.current,
      });
      return;
    }
    writePrefs(base);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- books só valida o lugar
  }, [bookId, chapterId, fontSize, bibleFont, textAlign, displayMode, textVersion]);

  useEffect(() => {
    hydrateChapterMarks(bookId, chapterId);
  }, [bookId, chapterId, hydrateChapterMarks]);

  useEffect(() => {
    if (!active) return;
    const known = books.some((b) => b.id.toUpperCase() === bookId.toUpperCase());
    if (known) return;
    const fallback = books[0];
    if (!fallback) return;
    void loadChapter(fallback.id, fallback.chapters?.[0]?.id ?? "1", null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [books, bookId, active]);

  useEffect(() => {
    if (!active) return;
    /* Não usar presentation.inFlight: idle também é inFlight na UI (barra),
     * mas o 1.º loadChapter tem de correr a partir de idle — senão deadlock. */
    if (passageViewState.status === "loading") return;
    if (passage?.verses?.length || passage?.content) return;
    if (!isUsfmBookId(bookId)) return;
    if (!booted.current) {
      booted.current = true;
      void loadChapter(
        initialParts.bookId,
        initialParts.chapterId,
        initialParts.verse ?? null,
      );
      return;
    }
    void loadChapter(
      bookId,
      chapterId,
      highlightVerse ?? null,
      highlightVerseEnd ?? null,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    active,
    bookId,
    chapterId,
    passageViewState.status,
    passage?.id,
    passage?.verses?.length,
    passage?.content,
  ]);

  /* Test entrada: 1.º texto visível → fade gradual (não o chapter-fade curto). */
  useEffect(() => {
    if (!active || entryFadePlayedRef.current) return;
    if (presentation.isOpening) return;
    if (!passage?.verses?.length && !passage?.content) return;
    entryFadePlayedRef.current = true;
    setEntryFadeIn(true);
    const t = window.setTimeout(() => setEntryFadeIn(false), 560);
    return () => window.clearTimeout(t);
  }, [
    active,
    presentation.isOpening,
    passage?.verses?.length,
    passage?.content,
  ]);

  useEffect(() => {
    if (!focusSeq || !focusRef?.trim() || !active) return;
    const parts = parseUsfmParts(focusRef);
    if (!isUsfmBookId(parts.bookId)) return;
    const start = parts.verse ?? planReading?.verseStart ?? null;
    const end =
      planReading?.verseStart != null && planReading.verseEnd != null
        ? planReading.verseEnd
        : parts.verse != null && focusRef.includes("-")
          ? (() => {
              const match = focusRef.match(/[.:](\d+)\s*[-–—]\s*(\d+)/);
              return match ? Number(match[2]) : null;
            })()
          : null;
    const linkVersion =
      focusVersionId && isBibleTextVersionId(focusVersionId)
        ? focusVersionId
        : textVersionRef.current;
    const studyVerses = focusStudyVerses?.length ? [...focusStudyVerses] : null;
    void jumpToReference(linkVersion, {
      bookId: parts.bookId,
      chapterId: parts.chapterId,
      verse: start,
      verseEnd: end,
    }).then(() => {
      if (!studyVerses) return;
      /* Conversa do histórico IA: reabre Options → Étude com a seleção, quando
         o capítulo estiver pronto (mesmo caminho do « Retourner »). */
      setPendingStudyReturn({
        step: {
          bookId: parts.bookId,
          chapterId: parts.chapterId,
          verse: Math.min(...studyVerses),
          label: "",
          refsScrollTop: 0,
          passageScrollTop: 0,
          returnTo: "study",
          verses: studyVerses,
        },
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSeq, focusRef, focusVersionId, active]);

  /**
   * Salto para uma referência (marca, histórico, link) na versão indicada:
   * mesma versão → abre já; outra → troca de versão e abre o destino exato.
   */
  async function jumpToReference(versionId: BibleTextVersionId, jump: VersionJump) {
    if (versionId !== textVersionRef.current) {
      const ok = await switchTextVersion(versionId, jump);
      /* Falhou (catálogo indisponível) sem outra troca por cima: o salto não
       * pode acontecer em silêncio. */
      if (!ok && versionSwitchRequestRef.current == null) {
        setVersionNotice({
          kind: "unavailable",
          version: bibleVersionDef(versionId).title,
          seq: Date.now(),
        });
      }
      return;
    }
    void loadChapter(jump.bookId, jump.chapterId, jump.verse, jump.verseEnd ?? null);
  }

  function loadChapter(
    nextBook: string,
    nextChapter: string,
    verse: number | null = null,
    verseEnd: number | null = null,
  ) {
    pendingScrollVerse.current =
      verse != null
        ? { number: verse, mode: "start", seq: ++verseScrollSeq.current }
        : { number: 0, mode: "top", seq: ++verseScrollSeq.current };
    preferJumpFocusRef.current = false;
    lastAppliedVerseScroll.current = "";
    const skipFade = skipNextChapterFadeRef.current;
    if (skipFade) skipNextChapterFadeRef.current = false;
    else setPassageFadeIn(true);
    /* Navegação rápida: o timer do capítulo anterior não corta o fade deste. */
    window.clearTimeout(passageFadeTimerRef.current);
    setBookId(nextBook);
    setChapterId(nextChapter);
    setHighlightVerse(verse);
    setHighlightVerseEnd(
      verse != null && verseEnd != null && verseEnd !== verse ? verseEnd : null,
    );
    setFocusDim(verse != null);
    setSelection(null);
    setPassageUiError(null);
    void commitPassageLoad(nextBook, nextChapter, verse, verseEnd);
    if (!skipFade) {
      passageFadeTimerRef.current = window.setTimeout(
        () => setPassageFadeIn(false),
        200,
      );
    }
  }

  const { engine: navEngine } = useNavigationFlow({
    enabled: active,
    books,
    version: textVersion,
    bookId,
    chapterId,
    verse: highlightVerse,
  });
  const navEngineRef = useRef(navEngine);
  navEngineRef.current = navEngine;

  function goAdjacent(delta: -1 | 1) {
    const next = adjacentChapter(books, bookId, chapterId, delta);
    if (!next) return;
    void navEngineRef.current?.stepChapter(delta > 0 ? "next" : "prev");
    void loadChapter(next.bookId, next.chapterId, null);
  }

  const selectVerse = useCallback((number: number) => {
    if (takeOverlayDismissSwallow()) return;
    /* Primeiro toque (sem seleção): guarda a altura do versículo no ecrã para a
     * lista do painel abrir alinhada com ele. */
    if (!selectionRef.current?.length) {
      const tapped = passageScrollRef.current?.querySelector(
        `.bible-verse[data-verse="${number}"]`,
      ) as HTMLElement | null;
      verseTapTopRef.current = tapped
        ? { verse: number, top: tapped.getBoundingClientRect().top }
        : null;
    }
    if (
      hasActiveModal &&
      activeOverlay.type !== "verse_actions"
    ) {
      return;
    }
    if (shareSheetOpen || historyOpen) return;
    // Side-effects fora do updater (React pode correr updaters na fase de render).
    preferJumpFocusRef.current = false;
    const current = selectionRef.current;
    const next = new Set(current ?? []);
    if (next.has(number)) {
      /* Mesma lógica do pai: desmarcar o último fecha o Options full-bleed. */
      next.delete(number);
    } else {
      next.add(number);
    }

    if (!next.size) {
      pendingScrollVerse.current = null;
      lastAppliedVerseScroll.current = "";
      setHighlightVerse(null);
      setHighlightVerseEnd(null);
      setFocusDim(false);
      setSelection(null);
      closeOverlay();
    } else {
      const sorted = sortVerses(next);
      const stillOn = next.has(number);
      const anchor = stillOn ? number : sorted[sorted.length - 1]!;
      /* O leitor fica onde foi tocado (painel full-bleed por cima): sem scroll
       * ao abrir nem ao fechar. A lista do painel alinha-se ao toque. */
      pendingScrollVerse.current = null;
      setHighlightVerse(anchor);
      setHighlightVerseEnd(null);
      setFocusDim(false);
      if (!current?.length) setCardColor(loadPreferredVerseColor());
      setSelection(sorted);
      setShareSheetOpen(false);
      openOverlay({
        type: "verse_actions",
        selectedVerseIds: sorted.map(String),
      });
    }
  }, [
    activeOverlay.type,
    closeOverlay,
    hasActiveModal,
    historyOpen,
    openOverlay,
    shareSheetOpen,
    takeOverlayDismissSwallow,
  ]);

  function jumpToVerse(number: number) {
    preferJumpFocusRef.current = true;
    pendingScrollVerse.current = { number, mode: "start", seq: ++verseScrollSeq.current };
    setSelection(null);
    setHighlightVerse(number);
    setHighlightVerseEnd(null);
    setFocusDim(true);
    closePicker({ restoreFocus: false });
  }

  const onPlanStep = Boolean(
    planReading &&
      planReaderOnStep({
        planFocusRef: planReading.focusRef,
        planLabel: planReading.label,
        bookId,
        chapterId,
      }),
  );

  function finishPlanDayNote() {
    const backToPlans = dayNoteReturnsToPlans;
    setDayNoteOpen(false);
    setDayNoteReturnsToPlans(false);
    if (backToPlans) {
      onBack?.();
      return;
    }
    planReading?.onAdvanceAfterNote?.();
  }

  function resyncToPlanStep() {
    if (!planReading) return false;
    const parts = parseUsfmParts(planReading.focusRef || planReading.label);
    if (!isUsfmBookId(parts.bookId)) return false;
    const start = parts.verse ?? planReading.verseStart ?? null;
    const end = planReading.verseEnd ?? start;
    void loadChapter(parts.bookId, parts.chapterId, start, end);
    return true;
  }

  function planOrChapterSkip(delta: -1 | 1) {
    if (pickerOpen) setPassageStep("book");
    // Escopo plan : skips = uniquement le flux du plan (jamais chapitres libres).
    // Chip = lecture libre ; hors pas → d’abord revenir au passage du plan.
    if (planReading) {
      if (!onPlanStep) {
        resyncToPlanStep();
        return;
      }
      if (delta < 0) {
        if (!planReading.isFirst) planReading.onPrev();
      } else if (planReading.onNextPassage) {
        /* Dia com várias passagens: › abre a seguinte; o dia fecha na última. */
        planReading.onNextPassage();
      } else {
        const returnToPlans = Boolean(
          planReading.isStageLast || planReading.isLast,
        );
        planReading.onAdvance();
        /* Sem ecrã de nota pessoal no avanço — nota opcional só no workspace. */
        if (returnToPlans) {
          onBack?.();
        } else {
          planReading.onAdvanceAfterNote?.();
        }
      }
      return;
    }
    goAdjacent(delta);
  }

  function adjacentPassageLabel(delta: -1 | 1): string | null {
    const next = adjacentChapter(books, bookId, chapterId, delta);
    if (!next) return null;
    const title =
      books.find((b) => b.id.toUpperCase() === next.bookId.toUpperCase())
        ?.title || next.bookId;
    return formatPassagePillRef(title, next.chapterId);
  }

  /** Skip de capítulo/plano — FAB lateral, centrado na vertical do ecrã. */
  function renderChapterFab(delta: -1 | 1, hideVisual: boolean) {
    const chapterSkipIcons = passageBarSkipIcons();
    const planSkips = Boolean(planReading);
    const stageComplete = Boolean(planSkips && planReading?.isStageLast);
    const isPrev = delta === -1;
    const disabled = planSkips
      ? (isPrev ? planReading!.isFirst : false) || presentation.inFlight
      : (isPrev ? !canPrev : !canNext) || pickerChrome.controlsDisabled;
    const nextIsCheck = !isPrev && stageComplete;
    const stageTitle = planReading?.stageName?.trim();
    const destLabel = planSkips ? null : adjacentPassageLabel(delta);
    const actionLabel = planSkips
      ? isPrev
        ? t("bible.planPrev")
        : stageComplete
          ? planReading!.isLast
            ? stageTitle
              ? `Terminer · ${stageTitle}`
              : "Terminer"
            : stageTitle
              ? `Terminer · ${stageTitle}`
              : t("bible.planNext")
          : t("bible.planNext")
      : isPrev
        ? t("bible.prevChapter")
        : t("bible.nextChapter");
    const iconName = isPrev
      ? chapterSkipIcons.previous
      : nextIsCheck
        ? "check"
        : chapterSkipIcons.next;
    return (
      <button
        key={isPrev ? "prev" : "next"}
        type="button"
        className={`bible-chapter-fab${isPrev ? " is-prev" : " is-next"}${
          nextIsCheck ? " is-stage-complete" : ""
        }${hideVisual ? " is-hidden" : ""}`}
        onClick={() => planOrChapterSkip(delta)}
        disabled={disabled || hideVisual}
        tabIndex={hideVisual ? -1 : undefined}
        aria-hidden={hideVisual || undefined}
        aria-label={
          hideVisual
            ? undefined
            : destLabel
              ? `${actionLabel} · ${destLabel}`
              : actionLabel
        }
        title={
          hideVisual
            ? undefined
            : destLabel
              ? `${actionLabel} · ${destLabel}`
              : actionLabel
        }
      >
        <YvIcon name={iconName} className="bible-chapter-fab-icon" />
      </button>
    );
  }

  /**
   * Painel do versículo: o pill dos skips [‹ | ›] passa a
   * [Marquer | Carte | Partager] (mesma geometria e superfície). Marquer abre
   * a roda de cor e marca com a cor escolhida; com a seleção já marcada, abre
   * a roda em modo edição (Modifier / Démarquer). Carte cria / retira o cartão
   * de memorização da seleção. O ícone cheio indica o estado ativo.
   */
  function renderVerseActionFabs() {
    const markLabel = selectionHasMark ? t("verse.editMark") : t("verse.mark");
    return (
      <>
        <button
          key="mark"
          type="button"
          className="bible-chapter-fab is-prev is-verse-action"
          aria-haspopup="dialog"
          aria-label={markLabel}
          title={markLabel}
          onClick={() => setColorEditorOpen(true)}
        >
          <YvIcon name="bookmark" filled={selectionHasMark} className="bible-chapter-fab-icon" />
        </button>
        <FlashcardButton
          key="card"
          className="bible-chapter-fab is-mid is-verse-action"
          iconClassName="bible-chapter-fab-icon"
          reference={formatSelectionRef(bookTitle, chapterId, selectedVerses)}
          flashcard={selectionFlashcard}
        />
        <button
          key="share"
          type="button"
          className="bible-chapter-fab is-next is-verse-action"
          disabled={!canShareVerse}
          aria-label={t("verse.share")}
          title={t("verse.share")}
          onClick={() => setShareSheetOpen(true)}
        >
          <YvIcon name="ios_share" className="bible-chapter-fab-icon" />
        </button>
      </>
    );
  }

  /**
   * Fim do capítulo em tela cheia (sem FABs nem chrome): pill « seguir » com
   * seta — mesma superfície do botão de tela cheia.
   */
  function renderChapterEndNext() {
    if (!readerFullscreen || pickerOpen || hasActiveModal) return null;
    const planSkips = Boolean(planReading);
    if (!planSkips && !canNext) return null;
    const stageComplete = Boolean(planSkips && planReading?.isStageLast);
    const actionLabel = planSkips
      ? stageComplete
        ? "Terminer"
        : t("bible.planNext")
      : t("bible.nextChapter");
    const destLabel = planSkips ? null : adjacentPassageLabel(1);
    const fullLabel = destLabel ? `${actionLabel} · ${destLabel}` : actionLabel;
    return (
      /* Visibilidade (is-near-end, aria-hidden, tabIndex) gerida no DOM pelo
       * IntersectionObserver abaixo — sem re-render do leitor no fim do
       * capítulo. Os props aqui são o estado inicial (escondido). */
      <div className="bible-chapter-end-next-wrap" aria-hidden="true">
        <button
          type="button"
          className="bible-chapter-end-next"
          tabIndex={-1}
          disabled={
            planSkips ? presentation.inFlight : pickerChrome.controlsDisabled
          }
          aria-label={fullLabel}
          title={fullLabel}
          onClick={(event) => {
            /* O article revela o chrome no tap — aqui só avança. */
            event.stopPropagation();
            planOrChapterSkip(1);
          }}
        >
          <span className="bible-chapter-end-next-text">
            <span className="bible-chapter-end-next-action">{actionLabel}</span>
            {destLabel ? (
              <span className="bible-chapter-end-next-dest">{destLabel}</span>
            ) : null}
          </span>
          <YvIcon
            name={stageComplete ? "check" : "arrow_forward"}
            className="bible-chapter-end-next-icon"
          />
        </button>
      </div>
    );
  }

  /** Topbar: pill book picker (skips ← → são FABs laterais) */
  function renderPassageSkipPickerCluster() {
    return renderPassageRoll();
  }

  function renderTopPassageNav(extraClass = "", rollOpen = false) {
    const compactBar = extraClass.includes("is-plan-chrome");
    const splitChrome = isPassageBarPanelCompactTopbar() && !compactBar;
    const unifiedRefPill = isPassagePillUnified();
    const passageRefLabel = formatPassagePillRef(bookTitle, chapterId);
    const showPickReturnPill =
      rollOpen &&
      (passageStep === "book" ||
        passageStep === "chapter" ||
        passageStep === "verse");
    /** Pill Menu-style: ← + nome do livro sob consulta (+ capítulo no passo verso). */
    const pickBackLabel =
      passageStep === "verse"
        ? formatPassagePillRef(browsingBookTitle, chapterId)
        : passageStep === "chapter"
          ? browsingBookTitle.trim() || bookTitle.trim() || passageRefLabel
          : bookTitle.trim() || passageRefLabel;

    /* Modo pesquisa (botão 🔍 da topbar): campo no lugar do pill ← livro. */
    if (showPickReturnPill && bookSearchTopbarActive) {
      return (
        <nav
          className={`bible-yv-compact-ref bible-yv-top-passage is-pick-back-nav is-book-search${extraClass}${
            splitChrome ? " is-split-chrome" : ""
          }`.trim()}
          aria-label={t("searchBooks.search")}
        >
          <BibleBookSearchField
            value={bookSearchQuery}
            onChange={setBookSearchQuery}
            onClear={clearBookSearch}
            placeholder={t("searchBooks.placeholder")}
            label={t("searchBooks.search")}
            clearLabel={t("common.clear")}
            autoFocus
            onCancel={() => setBookSearchInTopbar(false)}
            cancelLabel={t("common.cancel")}
          />
        </nav>
      );
    }

    /* Picker aberto: pill ← + livro (sem campo de pesquisa). */
    if (showPickReturnPill) {
      return (
        <nav
          className={`bible-yv-compact-ref bible-yv-top-passage is-pick-back-nav${extraClass}${
            splitChrome ? " is-split-chrome" : ""
          }`.trim()}
          aria-label={t("bible.bookChapter")}
        >
          <button
            type="button"
            className="bible-yv-section-return"
            onClick={
              passageStep === "book" ? () => closePicker() : handlePickBack
            }
            aria-label={
              passageStep === "book"
                ? `Replier le passage · ${pickBackLabel}`
                : passageStep === "verse"
                  ? `Retour à la liste des livres · ${browsingBookTitle}`
                  : "Retour à la liste des livres"
            }
            title={pickBackLabel}
          >
            <YvIcon
              name="chevron_left"
              className="bible-yv-section-return-icon"
            />
            <span className="bible-yv-section-return-label">{pickBackLabel}</span>
          </button>
        </nav>
      );
    }

    return (
      <nav
        className={`bible-yv-compact-ref bible-yv-top-passage${extraClass}${
          splitChrome ? " is-split-chrome" : ""
        }`.trim()}
        aria-label={t("bible.bookChapter")}
      >
        <div
          className={`bible-yv-top-passage-bar${compactBar ? " is-compact" : ""}${
            unifiedRefPill ? " is-passage-ref-unified" : ""
          }${
            rollOpen
              ? " is-roll-head is-roll-chrome-active is-pick-flow"
              : pickerOpen
                ? " is-roll-chrome-active"
                : ""
          } is-skips-external${
            pickerChrome.chipsHydrating ? " is-hydrating" : ""
          }`}
        >
          <div
            className={`bible-yv-top-passage-segments${
              unifiedRefPill ? " is-passage-ref-unified" : ""
            }${rollOpen ? " is-roll-open" : ""}`}
          >
            {unifiedRefPill ? (
              <BiblePassageChip
                variant="ref"
                label={bookTitle}
                chapterLabel={chapterId}
                loading={pickerChrome.chipsHydrating}
                open={
                  passageRollOpen &&
                  (passageStep === "book" ||
                    passageStep === "chapter" ||
                    passageStep === "verse")
                }
                disabled={pickerChrome.controlsDisabled}
                ariaLabel={
                  passageRollOpen &&
                  (passageStep === "book" ||
                    passageStep === "chapter" ||
                    passageStep === "verse")
                    ? `Replier le passage · ${passageRefLabel}`
                    : `Choisir un passage · ${passageRefLabel}`
                }
                title={passageRefLabel}
                panelId={passagePickerPanelId}
                onClick={togglePassagePickerRef}
              />
            ) : (
              <>
                <BiblePassageChip
                  variant="book"
                  label={bookTitle}
                  loading={pickerChrome.chipsHydrating}
                  open={passageRollOpen && passageStep === "book"}
                  disabled={pickerChrome.controlsDisabled}
                  ariaLabel={
                    passageRollOpen && passageStep === "book"
                      ? `Replier · livre ${bookTitle}`
                      : `Choisir un livre · ${bookTitle}`
                  }
                  title={bookTitle}
                  panelId={passagePickerPanelId}
                  onClick={() => togglePassagePicker("book")}
                />
                <span className="bible-yv-top-passage-divider" aria-hidden />
                <BiblePassageChip
                  variant="chapter"
                  label={chapterId}
                  loading={pickerChrome.chipsHydrating}
                  open={passageRollOpen && passageStep === "chapter"}
                  disabled={pickerChrome.controlsDisabled}
                  ariaLabel={
                    passageRollOpen && passageStep === "chapter"
                      ? `Replier · chapitre ${chapterId}`
                      : `Choisir un chapitre · ${chapterId}`
                  }
                  title={t("bible.chapterN", { n: chapterId })}
                  panelId={passagePickerPanelId}
                  onClick={() => togglePassagePicker("chapter")}
                />
              </>
            )}
          </div>
        </div>
      </nav>
    );
  }

  /**
   * Chip/roll só — o sheet do livro fica IRMÃO (como word-search), nunca filho do
   * `.passage-roll.is-open` (z=12), senão o scrim z60 cobre o modal com blur.
   */
  function renderPassageRoll(extraClass = "") {
    const rollOpen = passageRollOpen;
    return (
      <div
        ref={passageRollRef}
        className={`bible-yv-passage-roll${rollOpen ? " is-open" : ""}${
          pickerChrome.chipsHydrating ? " is-hydrating" : ""
        }`}
        onPointerDownCapture={(event) => {
          if (!overlayDismissSwallowRef.current) return;
          event.preventDefault();
          event.stopPropagation();
          takeOverlayDismissSwallow();
        }}
        onClickCapture={(event) => {
          if (!takeOverlayDismissSwallow()) return;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {renderTopPassageNav(extraClass, rollOpen)}
      </div>
    );
  }

  function renderPassageBookSheet() {
    const sheetBookId =
      passageStep === "book" ? bookId : browsingBookId;
    const sheetBookTitle =
      passageStep === "book" ? bookTitle : browsingBookTitle;
    const sheetChapterId =
      passageStep === "chapter" ? pickChapterHighlightId : chapterId;
    return (
      <BiblePassageScrollPicker
        id={passagePickerPanelId}
        open={passageRollOpen}
        step={passageStep}
        bookId={sheetBookId}
        bookTitle={sheetBookTitle}
        chapterId={sheetChapterId}
        bookSearchQuery={bookSearchQuery}
        books={books}
        discovery={passageDiscovery}
        discoveryBusy={passageDiscoveryBusy}
        textVersion={textVersion}
        discoverySession={discoverySession}
        getPickGridScroll={getPickGridScroll}
        setPickGridScroll={setPickGridScroll}
        onDiscoveryExpandedBookChange={setDiscoveryExpandedBook}
        onDiscoveryVerseListScroll={setDiscoveryVerseListScroll}
        chapters={chapters}
        verseOptions={verseOptions}
        passageChrome={pickerPassageChrome}
        highlightVerse={highlightVerse}
        verseSelected={(n) => verseInSelection(selection, n)}
        onPickBook={pickBook}
        onPickJump={pickDiscoveryJump}
        onPickVerse={pickVerseSearchHit}
        onPickChapter={pickChapter}
        onPickChapterFromBook={pickChapterFromBook}
        onJumpVerse={jumpToVerse}
        discoveryBooksOnly={discoverySplitSearch}
      />
    );
  }

  function handlePickBack() {
    if (passageStep === "verse") {
      const target = (pickerBookId ?? bookId).trim() || bookId;
      setPickerBookId(target);
      setDiscoveryExpandedBook(target);
      setPassageStep("book");
      return;
    }
    if (passageStep === "chapter") {
      setPickerBookId(null);
      setPassageStep("book");
      return;
    }
    closePicker();
  }

  /** Expandir acordeão de capítulos (sem ecrã chapter). */
  function pickBook(nextBook: string) {
    armPendingVerseStep(false);
    setPickerBookId(nextBook);
    setDiscoveryExpandedBook(nextBook);
    setPassageStep("book");
  }

  function pickChapterFromBook(nextBook: string, nextChapter: string) {
    setPickerBookId(nextBook);
    pickChapter(nextChapter, nextBook);
  }

  function pickVerseSearchHit(hit: BibleSearchHit) {
    const parts = parseUsfmParts(hit.usfm);
    armPendingVerseStep(false);
    patchDiscoverySession({
      expandedBookId: parts.bookId.toUpperCase(),
      anchorVerseUsfm: hit.usfm.toUpperCase(),
    });
    closePicker({ restoreFocus: false });
    pushStudyOriginFromCurrent({
      returnTo: "word_search",
      dest: {
        bookId: parts.bookId,
        chapterId: String(hit.chapter),
        verse: hit.verse ?? null,
      },
    });
    preferJumpFocusRef.current = true;
    if (hit.verse != null) setFocusDim(true);
    void loadChapter(parts.bookId, String(hit.chapter), hit.verse, null);
  }

  /** Núcleo polimórfico: DiscoveryJump (picker) e chips Référence partilham este salto. */
  function navigateToParsedPassage(passage: ParsedPassage) {
    const chapter = String(passage.chapter);
    const verse = passage.verse;
    const verseEnd =
      verse != null &&
      passage.verseEnd != null &&
      passage.verseEnd !== verse
        ? passage.verseEnd
        : null;
    loadChapter(passage.bookId, chapter, verse, verseEnd);
    preferJumpFocusRef.current = true;
    if (verse != null) setFocusDim(true);
    suppressFocusDimClearUntil.current =
      performance.now() + CHROME_PROGRAMMATIC_LOCK_MS * 2;
  }

  /** Adaptador picker — dismiss roll + estado discovery, depois o núcleo. */
  function pickDiscoveryJump(jump: DiscoveryJump) {
    closePicker({ restoreFocus: false });
    armPendingVerseStep(jump.passage.verse != null);
    patchDiscoverySession({
      expandedBookId: jump.passage.bookId.toUpperCase(),
      anchorVerseUsfm: jump.passage.usfm || null,
    });
    setPassageStep("book");
    navigateToParsedPassage(jump.passage);
  }

  /**
   * Empilha a origem actual (LIFO) antes de um salto de estudo.
   * Usado por Référence, histórico, marcas e pesquisa.
   * @returns verse de origem, ou null se não houve push
   */
  function pushStudyOriginFromCurrent(opts?: {
    refsScrollTop?: number;
    returnTo?: StudyJumpReturnTo;
    /** Seleção completa a repor no retorno (Étude). */
    verses?: readonly number[];
    dest?: { bookId: string; chapterId: string; verse?: number | null };
  }): number | null {
    const returnTo = opts?.returnTo ?? "refs";
    /** Histórico / marcas / pesquisa: barra de retorno sempre (mesmo livro activo). */
    const alwaysPushReturn =
      returnTo === "history" ||
      returnTo === "marks" ||
      returnTo === "word_search";

    const fromVerse =
      selection?.[0] ??
      highlightVerse ??
      passage?.verses?.[0]?.number ??
      (alwaysPushReturn ? 1 : null);
    if (fromVerse == null) return null;

    const dest = opts?.dest;
    /* Só em Référence: evita push inútil no mesmo versículo exacto. */
    if (
      !alwaysPushReturn &&
      dest &&
      dest.bookId.toUpperCase() === bookId.toUpperCase() &&
      String(dest.chapterId) === String(chapterId) &&
      dest.verse != null &&
      dest.verse === fromVerse
    ) {
      return null;
    }

    const originBook = (bookId || dest?.bookId || "").trim() || "GEN";
    const originChapter = String(chapterId || dest?.chapterId || "1");
    const originTitle =
      resolveBookTitleActive(originBook) ||
      books.find((b) => b.id.toUpperCase() === originBook.toUpperCase())
        ?.title ||
      originBook;
    const label = formatStudyOriginLabel(
      originTitle,
      originChapter,
      fromVerse,
    );
    const scrollKey = verseStudyKey(
      textVersion,
      originBook,
      originChapter,
      fromVerse,
    );
    const refsScrollTop =
      opts?.refsScrollTop ?? getRefsListScroll(scrollKey);
    setRefsListScroll(scrollKey, refsScrollTop);
    pushStudyJump({
      bookId: originBook,
      chapterId: originChapter,
      verse: fromVerse,
      label,
      refsScrollTop,
      passageScrollTop: passageScrollRef.current?.scrollTop ?? 0,
      returnTo,
      verses: opts?.verses?.length ? [...opts.verses] : undefined,
    });
    return fromVerse;
  }

  /**
   * Aller au verset — botão do RefTextModal: push LIFO + DiscoveryJump sticky.
   * `meta.refsScrollTop` = posição da lista no momento do salto (Retourner).
   */
  function openRefFromStudyModal(
    usfm: string,
    meta?: { refsScrollTop?: number; returnTo?: "refs" | "study" },
  ) {
    const loc = parseUsfmLocation(usfm);
    if (!loc || !isUsfmBookId(loc.bookId)) return;

    const returnTo = meta?.returnTo ?? "refs";
    pushStudyOriginFromCurrent({
      returnTo,
      verses: returnTo === "study" ? selectedVerses : undefined,
      refsScrollTop: meta?.refsScrollTop,
      dest: {
        bookId: loc.bookId,
        chapterId: String(loc.chapter),
        verse: loc.verse ?? null,
      },
    });

    const destBookNum = bookCodeToId(loc.bookId);
    if (destBookNum != null) {
      void navEngineRef.current?.jumpTo(
        encodeUsfmId(destBookNum, loc.chapter, loc.verse ?? 1),
        { pushHistory: true, label: usfm },
      );
    }

    preservePassageNavRef.current = true;
    navigateToParsedPassage(loc);
    closeCreateCard();
    queueMicrotask(() => {
      preservePassageNavRef.current = false;
    });
  }

  /** Pop da pilha → navega; Options abre só quando o capítulo origem está pronto. */
  function returnFromStudyJump() {
    const step = popStudyJump();
    if (!step) return;
    setMarkCursorKey(null);
    setHistorySkip(null);
    setPendingStudyReturn({ step });
    setShareSheetOpen(false);
    setPassageUiError(null);
    preferJumpFocusRef.current = false;
    setFocusDim(false);
    setSelection(null);
    /* Após o sheet Options abrir, repõe o scroll de passagem memorizado. */
    pendingPassageScrollRestoreRef.current = step.passageScrollTop;
    void loadChapter(step.bookId, step.chapterId, step.verse, null);
  }

  function dismissStudyJumpStack() {
    setMarkCursorKey(null);
    setHistorySkip(null);
    clearStudyJump();
    setPendingStudyReturn(null);
    setRefsRestoreScrollTop(null);
    pendingPassageScrollRestoreRef.current = null;
  }

  function pickChapter(nextChapter: string, bookOverride?: string) {
    const targetBook =
      (bookOverride ?? pickerBookId ?? bookId).trim() || bookId;
    const sameBook = targetBook.toUpperCase() === bookId.toUpperCase();
    if (passagePickerSkipsVerseStep()) {
      if (!sameBook || nextChapter !== chapterId || !passage?.verses?.length) {
        void loadChapter(targetBook, nextChapter, null);
      }
      closePicker({ restoreFocus: false });
      return;
    }
    if (sameBook && nextChapter === chapterId && passage?.verses?.length) {
      setPassageStep("verse");
      return;
    }
    armPendingVerseStep(true);
    void loadChapter(targetBook, nextChapter, null);
  }

  /*
   * Appliquer da roda de cor: marca e conclui o percurso (roda e painel
   * fecham, volta à leitura); com conta exigida segue o fluxo de login.
   * Callback estável (padrão « latest ref »): a roda é memo e não re-renderiza
   * a cada render do leitor (áudio, scroll, catálogo…).
   */
  const colorEditorConfirmRef = useRef<(hex: string) => void>(() => {});
  colorEditorConfirmRef.current = (hex: string) => {
    setColorEditorOpen(false);
    if (requestMarkSelection(hex)) closeCreateCard();
  };
  const onColorEditorConfirm = useCallback(
    (hex: string) => colorEditorConfirmRef.current(hex),
    [],
  );
  /* Démarquer (modo edição da roda): remove a marca e volta à leitura. */
  const colorEditorRemoveRef = useRef<() => void>(() => {});
  colorEditorRemoveRef.current = () => {
    setColorEditorOpen(false);
    clearSelectionMarks();
    closeCreateCard();
  };
  const onColorEditorRemove = useCallback(() => colorEditorRemoveRef.current(), []);

  function closeCreateCard() {
    setShareSheetOpen(false);
    if (activeOverlay.type === "verse_actions") {
      closeOverlay();
      return;
    }
    clearVerseSelectionUi();
  }

  async function toggleOfflineBible() {
    if (useLocalBundledBible() && textVersion === "s21") return;

    if (offlineBusy) {
      offlineAbortRef.current?.abort();
      return;
    }

    if (textVersion === "ht98") {
      if (htOfflineReady) {
        const ok = window.confirm(
          "Supprimer la Bible haïtienne hors ligne (~8 Mo) de cet appareil ?",
        );
        if (!ok) return;
        await clearHt1998Offline();
        setHtOfflineReady(false);
        return;
      }

      const ac = new AbortController();
      offlineAbortRef.current = ac;
      setOfflineBusy(true);
      setOfflineProgress({ done: 0, total: 2 });
      setPassageUiError(null);
      try {
        await downloadHt1998Offline((p) => {
          setOfflineProgress({ done: p.done, total: p.total });
        }, ac.signal);
        invalidateHt1998CatalogCache();
        void import("../bible/verseSearchClient").then(
          ({ invalidateSearchIndexInWorker }) => {
            invalidateSearchIndexInWorker("ht98");
          },
        );
        setHtOfflineReady(true);
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          setPassageUiError(
            err instanceof Error ? err.message : "Échec du téléchargement HAT98.",
          );
        }
      } finally {
        setOfflineBusy(false);
        setOfflineProgress(null);
        offlineAbortRef.current = null;
      }
      return;
    }

    /* S21 (web): guarda os livros que faltam na cache; já completa → nada a apagar
       aqui (« Vider le cache » em Stockage faz isso). */
    const ac = new AbortController();
    offlineAbortRef.current = ac;
    setOfflineBusy(true);
    setPassageUiError(null);
    try {
      await downloadOfflineBible((p) => setOfflineProgress({ done: p.done, total: p.total }), ac.signal);
      setOfflineReady(true);
      retryChapter(bookId, chapterId);
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setPassageUiError(
          err instanceof Error ? err.message : "Échec du téléchargement hors ligne.",
        );
      }
    } finally {
      setOfflineBusy(false);
      setOfflineProgress(null);
      offlineAbortRef.current = null;
    }
  }

  const selectedBook = books.find((b) => b.id.toUpperCase() === bookId.toUpperCase());
  const browsingBookId = (pickerBookId ?? bookId).trim() || bookId;
  const browsingBook = books.find(
    (b) => b.id.toUpperCase() === browsingBookId.toUpperCase(),
  );
  const chapters =
    browsingBook?.chapters?.length
      ? browsingBook.chapters.map((c) => c.id)
      : selectedBook?.chapters?.length
        ? selectedBook.chapters.map((c) => c.id)
        : Array.from({ length: 50 }, (_, i) => String(i + 1));
  const browsingSameAsReader =
    browsingBookId.toUpperCase() === bookId.toUpperCase();
  /** Destaque na grelha só quando o livro sob consulta é o do leitor. */
  const pickChapterHighlightId = browsingSameAsReader ? chapterId : "";
  const browsingBookTitle =
    resolveBookTitleActive(browsingBookId) ||
    browsingBook?.title ||
    browsingBookId;

  const canPrev = Boolean(adjacentChapter(books, bookId, chapterId, -1));
  const canNext = Boolean(adjacentChapter(books, bookId, chapterId, 1));
  const bookTitle = resolveBookTitleActive(bookId);
  /* Capítulo atual para a IA, em qualquer conversa: versículos visíveis medidos
   * ao fim do scroll (o painel fica `hidden` com o chat aberto) e lidos pela
   * sonda só no momento do pedido. */
  const visibleVersesRef = useRef<{ usfm: string; from: number; to: number } | null>(null);
  const readingProbeRef = useRef({ passage, textVersion, bookTitle, chapterId, active });
  readingProbeRef.current = { passage, textVersion, bookTitle, chapterId, active };
  useEffect(() => {
    const usfm = passage?.verses?.length ? passage.id : null;
    const root = passageScrollRef.current;
    if (!usfm || !root || !active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const measure = () => {
      const range = measureVisibleVerses(passageScrollRef.current);
      if (range) visibleVersesRef.current = { usfm, ...range };
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(measure, 150);
    };
    schedule();
    root.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      clearTimeout(timer);
      root.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [passage, active]);
  useEffect(
    () =>
      registerReadingProbe(() => {
        const { passage: p, textVersion: v, bookTitle: book, chapterId: ch, active: on } =
          readingProbeRef.current;
        if (!p?.verses?.length || !p.id) return null;
        const live = on ? measureVisibleVerses(passageScrollRef.current) : null;
        const kept = visibleVersesRef.current;
        const range = live ?? (kept && kept.usfm === p.id ? kept : null);
        const reference = `${String(book || "").trim()} ${String(ch ?? "").trim()}`.trim();
        if (!reference) return null;
        return {
          usfm: p.id,
          reference,
          version: bibleVersionTitle(v),
          visible: formatVerseRange(range),
          text: readingText(p.verses, range),
        };
      }),
    [],
  );
  /** Offline de navegador — não depende só da fonte do catálogo (evita salto de chrome). */
  const catalogOfflineHint = catalogOffline;
  const localBundledBible = useLocalBundledBible();
  const showOfflineChapterGateUi = showOfflineChapterGate({
    passageErrorKind,
    localBundledAvailable: localBundledBible,
    versesInMemory: Boolean(passage?.verses?.length),
  });

  /**
   * Tela cheia: o pill « capítulo seguinte » aparece quando o último
   * versículo entra no ecrã (capítulo prestes a terminar), sem esperar
   * pelo fundo do scroll; volta a esconder-se se o leitor subir.
   */
  const chapterEndNextShown =
    readerFullscreen && !pickerOpen && !hasActiveModal && (Boolean(planReading) || canNext);
  useEffect(() => {
    if (!chapterEndNextShown) return;
    const root = passageScrollRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const wrap = root.querySelector<HTMLElement>(".bible-chapter-end-next-wrap");
    const button = wrap?.querySelector<HTMLButtonElement>(".bible-chapter-end-next");
    const target = root.querySelector(".bible-verses > :last-child, .bible-text");
    if (!wrap || !button || !target) return;
    /*
     * Direto no DOM (sem estado React): antes, cada entrada/saída do último
     * versículo re-renderizava o leitor inteiro — com scroll lento sobre a
     * borda isso repetia-se e travava o fim do capítulo em tela cheia.
     */
    let near = false;
    const setNear = (next: boolean) => {
      if (next === near) return;
      near = next;
      wrap.classList.toggle("is-near-end", next);
      if (next) wrap.removeAttribute("aria-hidden");
      else wrap.setAttribute("aria-hidden", "true");
      button.tabIndex = next ? 0 : -1;
    };
    setNear(false);
    const passedTop = (entry: IntersectionObserverEntry) =>
      entry.rootBounds != null && entry.boundingClientRect.bottom < entry.rootBounds.top;
    /* Histerese: aparece quando o último versículo entra no ecrã; só esconde
     * quando volta a ficar 80 px abaixo da borda (não oscila na borda). */
    const showObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry && (entry.isIntersecting || passedTop(entry))) setNear(true);
      },
      { root, threshold: 0 },
    );
    const hideObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry && !entry.isIntersecting && !passedTop(entry)) setNear(false);
      },
      { root, threshold: 0, rootMargin: "0px 0px 80px 0px" },
    );
    showObserver.observe(target);
    hideObserver.observe(target);
    return () => {
      showObserver.disconnect();
      hideObserver.disconnect();
    };
  }, [chapterEndNextShown, passage, bookId, chapterId, displayMode]);

  /** Gate / erro sem versos: não esperar scroll para marcar alinhamento inicial. */
  useEffect(() => {
    if (!active || bootAlignReadyRef.current) return;
    const hasPassageSurface = Boolean(
      passage?.verses?.length || passage?.content,
    );
    if (
      showOfflineChapterGateUi ||
      (Boolean(passageLoadError) && !hasPassageSurface)
    ) {
      bootAlignReadyRef.current = true;
    }
  }, [
    active,
    passage?.verses?.length,
    passage?.content,
    passageLoadError,
    showOfflineChapterGateUi,
  ]);

  const locationLabel = selection?.length
    ? `${bookTitle} ${chapterId}.${formatVerseList(selection)}`
    : `${bookTitle} ${chapterId}`;

  function handlePlanBack() {
    if (!planReading) {
      onBack?.();
      return;
    }
    // Hors du chapitre du pas → revenir au chapitre du plan en cours.
    if (!onPlanStep) {
      const parts = parseUsfmParts(planReading.focusRef || planReading.label);
      if (isUsfmBookId(parts.bookId)) {
        const start = parts.verse ?? planReading.verseStart ?? null;
        const end = planReading.verseEnd ?? start;
        void loadChapter(parts.bookId, parts.chapterId, start, end);
        return;
      }
    }
    // Sur le pas courant → toujours l’écran d’origine (‹ dock = chapitre précédent).
    onBack?.();
  }

  const verseOptions = pickerVerseNumberOptions({
    bookId,
    chapterId,
    schema: activeSchema,
    passageUsfm: passage?.id ?? null,
    passageVerseNumbers: passage?.verses?.map((verse) => verse.number),
  });
  const selectedVerses = selection ?? EMPTY_VERSES;
  /** Conversa da aba Étude deste capítulo (uma só para todas as seleções):
   *  « parar » e edição na barra. */
  const studyScopeKey = selectedVerses.length
    ? studyChapterScope(bookId, chapterId)
    : null;
  const studyGeneration = useStudyScope(studyScopeKey);
  /* Chip « Expliquer »: some quando estes versículos já têm pergunta. */
  const studyStarted = useSyncExternalStore(subscribeConversations, () =>
    Boolean(
      studyScopeKey &&
        getConversation(studyScopeKey)?.exchanges.some((exchange) =>
          sameVerses(exchange.verses, selectedVerses),
        ),
    ),
  );
  const selectedVerseSet = useMemo(
    () => new Set(selectedVerses),
    [selectedVerses],
  );
  const selectedVerseText =
    selectedVerses.length && passage?.verses
      ? formatSelectedVersesForShare(
          passage.verses.filter((item) => selectedVerses.includes(item.number)),
        )
      : "";

  /** Texto de outros versículos do capítulo (troca antiga da conversa). */
  const studyTextOf = (verses: readonly number[]) =>
    passage?.verses
      ? formatSelectedVersesForShare(
          passage.verses.filter((item) => verses.includes(item.number)),
        )
      : "";

  const shareRefLabel = selectedVerses.length
    ? formatSelectionRef(selectedBook?.title ?? bookId, chapterId, selectedVerses)
    : "";
  const shareUsfm = selectedVerses.length
    ? selectionUsfm(bookId, chapterId, selectedVerses)
    : "";
  const shareVerseText = selectedVerseText;
  /** Imagem de partilha: preferências atuais do leitor, sem opções na folha. */
  const shareVerseCard = useMemo<VerseShareImageInput | null>(() => {
    if (!selectedVerses.length || !passage?.verses) return null;
    return {
      bookTitle: selectedBook?.title ?? bookId,
      chapter: chapterId,
      verses: passage.verses
        .filter((v) => selectedVerses.includes(v.number))
        .map((v) => ({ number: v.number, text: v.text })),
      theme: uiTheme,
      fontFamily: bibleFontMeta.cssFamily,
      fontSizePx: fontSize,
      lineHeight: bibleFontMeta.lineHeight,
      align: textAlign,
      display: displayMode,
      lang: textLang,
      moreLabel: (n, range) =>
        t(n > 1 ? "share.cardMore" : "share.cardMoreOne", { n, range }),
    };
  }, [
    selectedVerses,
    passage?.verses,
    selectedBook?.title,
    bookId,
    chapterId,
    uiTheme,
    bibleFontMeta,
    fontSize,
    textAlign,
    displayMode,
    textVersion,
    t,
  ]);
  const canShareVerse = Boolean(shareUsfm && shareVerseText);
  /* Partager vive da seleção e do leitor em cena: o leitor fica montado ao
   * sair para o plano (✕) e o salto de referência ao voltar limpa a seleção —
   * sem isto a folha reaparecia vazia com « Impossible de générer l’image ». */
  useLayoutEffect(() => {
    if (shareSheetOpen && (!active || !canShareVerse)) setShareSheetOpen(false);
  }, [shareSheetOpen, active, canShareVerse]);
  /* Cartão de memorização da seleção (botão « Carte » do painel) e
     versículos do capítulo que já têm cartão (marcador no texto). */
  const flashcardSelection = useMemo(
    () =>
      selectedVerses.length
        ? { versionId: textVersion, bookId, chapterId, verses: selectedVerses }
        : null,
    [textVersion, bookId, chapterId, selectedVerses],
  );
  const selectionFlashcard = useVerseFlashcard(flashcardSelection);
  const existingVerseCard = Boolean(selectionFlashcard.card);
  const chapterCardVerses = useChapterFlashcardVerses(textVersion, bookId, chapterId);

  function pickVerseColor(hex: string) {
    const next = adaptVerseColorForTheme(normalizeVerseColor(hex), uiTheme);
    setCardColor(next);
    savePreferredVerseColor(next);
  }

  function markSelection(hex: string) {
    if (!selection?.length) return;
    const next = adaptVerseColorForTheme(normalizeVerseColor(hex), uiTheme);
    pickVerseColor(next);
    applyChapterMarks(bookId, chapterId, selection, next);
    const verses = [...selection];
    const bookTitle = selectedBook?.title ?? bookId;
    /* Marcar não sai do percurso: a roda fecha e o painel fica, já marcado
     * (como ao desmarcar). */
    startTransition(() => {
      onVerseMarked?.({
        color: next,
        verses,
        bookId,
        chapterId,
        bookTitle,
      });
    });
  }

  /** true = marcado já (false: sem seleção ou à espera de conta). */
  function requestMarkSelection(hex: string): boolean {
    if (!selection?.length) return false;
    const next = adaptVerseColorForTheme(normalizeVerseColor(hex), uiTheme);
    if (requireAccountToMark && onRequestAccountToMark) {
      onRequestAccountToMark({
        color: next,
        verses: [...selection],
        bookId,
        chapterId,
        bookTitle: selectedBook?.title ?? bookId,
      });
      return false;
    }
    markSelection(next);
    return true;
  }

  useEffect(() => {
    if (!authorizedMarkSeq || !authorizedMark) return;
    if (
      authorizedMark.bookId.toUpperCase() !== bookId.toUpperCase() ||
      String(authorizedMark.chapterId) !== String(chapterId)
    ) {
      onAuthorizedMarkConsumed?.();
      return;
    }
    const verses = authorizedMark.verses.filter((n) => Number.isFinite(n));
    if (!verses.length) {
      onAuthorizedMarkConsumed?.();
      return;
    }
    setSelection(verses);
    const next = adaptVerseColorForTheme(
      normalizeVerseColor(authorizedMark.color),
      uiTheme,
    );
    pickVerseColor(next);
    applyChapterMarks(bookId, chapterId, verses, next);
    onVerseMarked?.({
      color: next,
      verses,
      bookId,
      chapterId,
      bookTitle: authorizedMark.bookTitle || selectedBook?.title || bookId,
    });
    onAuthorizedMarkConsumed?.();
    closeCreateCard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authorizedMarkSeq]);

  function clearSelectionMarks() {
    if (!selection?.length) return;
    const verses = [...selection];
    const bookTitle = selectedBook?.title ?? bookId;
    applyChapterMarks(bookId, chapterId, selection, null);
    startTransition(() => {
      onVerseMarked?.({
        color: null,
        verses,
        bookId,
        chapterId,
        bookTitle,
      });
    });
  }

  const activeVerseColor = adaptVerseColorForTheme(normalizeVerseColor(cardColor), uiTheme);
  const { selectionHasMark, selectionMarkRaw } = useVerseMarksStore(
    useShallow((s) => {
      let raw: string | null = null;
      let has = false;
      for (const n of selectedVerses) {
        const hex = s.byVerse[n];
        if (!hex) continue;
        has = true;
        if (!raw) raw = hex;
      }
      return { selectionHasMark: has, selectionMarkRaw: raw };
    }),
  );
  const selectionMarkColor = useMemo(
    () =>
      selectionMarkRaw
        ? adaptVerseColorForTheme(normalizeVerseColor(selectionMarkRaw), uiTheme)
        : null,
    [selectionMarkRaw, uiTheme],
  );
  /* Cor inicial do editor: a da marca ou a preferida, já adaptada ao tema. */
  const pickerColor = selectionMarkColor ?? activeVerseColor;
  /** Accent marque (cartão PNG) — or brand, pas la couleur de surlignage. */

  const showCreateCard = Boolean(
    activeOverlay.type === "verse_actions" &&
      selectedVerses.length &&
      selectedVerseText &&
      !shareSheetOpen,
  );
  /*
   * Troca navbar ↔ hub das abas do versículo sem animação: ao abrir o painel a
   * navbar do shell some de imediato e o pill « Verset » ocupa o mesmo lugar;
   * ao fechar, a navbar volta de imediato (classe mantida um instante).
   */
  /* Percurso do versículo = painel ou partilha (a navbar do shell não anima em nenhum). */
  const verseJourneyOpen = showCreateCard || shareSheetOpen;
  const [verseHubSwap, setVerseHubSwap] = useState(verseJourneyOpen);
  const [prevVerseJourneyOpen, setPrevVerseJourneyOpen] = useState(verseJourneyOpen);
  /* Ajuste durante a render (padrão React « estado do render anterior »): a
   * classe já está no DOM no commit em que o percurso abre ou fecha. */
  if (prevVerseJourneyOpen !== verseJourneyOpen) {
    setPrevVerseJourneyOpen(verseJourneyOpen);
    setVerseHubSwap(true);
  }
  /* Tela cheia: o percurso do versículo usa o chrome normal (suspende a imersão). */
  const setFullscreenSuspended = useReaderChromeStore((s) => s.setFullscreenSuspended);
  useLayoutEffect(() => {
    setFullscreenSuspended(verseJourneyOpen);
  }, [verseJourneyOpen, setFullscreenSuspended]);
  useEffect(() => () => setFullscreenSuspended(false), [setFullscreenSuspended]);
  /* Pilha do hub « Verset » (controlada aqui: Esc / voltar fecha só ela). */
  const [verseHubOpen, setVerseHubOpen] = useState(false);
  /* A roda de cor e a pilha do hub só existem com o painel: fecham com ele. */
  useEffect(() => {
    if (showCreateCard) return;
    setColorEditorOpen(false);
    setVerseHubOpen(false);
  }, [showCreateCard]);
  useEffect(() => {
    if (!verseHubSwap || verseJourneyOpen) return;
    /* Cai quando o utilizador já voltou a fazer scroll (ex. depois de marcar):
     * render do leitor inteiro em transição para não bloquear o gesto. */
    const id = window.setTimeout(
      () => startTransition(() => setVerseHubSwap(false)),
      400,
    );
    return () => window.clearTimeout(id);
  }, [verseHubSwap, verseJourneyOpen]);
  /** Estado de navegação: entrada única das regras de voltar / ✕ / topo. */
  const navInput: ReaderNavInput = {
    colorEditorOpen,
    verseHubOpen,
    dayNoteOpen,
    shareOpen: shareSheetOpen,
    historyOpen,
    marksOpen,
    wordSearchOpen,
    pickerOpen,
    bookSearchOpen,
    toolsMenuOpen,
    versePanelOpen: showCreateCard,
    studyJumpOpen: studyJumpDepth > 0,
    planReading: Boolean(planReading),
  };
  /* Rodapé: uma só superfície dona da linha de baixo (Partager, painel,
   * overlay do leitor, retorno de estudo, retorno ao plano ou leitura). Com
   * um overlay aberto (seletor, pesquisa, menu, Histórico, Surlignages) não
   * há barras de retorno por cima: o fluxo dele tem a sua própria saída. */
  const bottomScope = readerBottomScope({
    shareOpen: shareSheetOpen,
    versePanelOpen: showCreateCard,
    overlayOpen: hasActiveModal,
    studyReturnReady: studyJumpDepth > 0 && !pendingStudyReturn,
    planReturnReady: Boolean(planReading && onBack),
  });
  const showStudyReturnNav = bottomScope === "study_return";
  /** Skips entre marcas: só no fluxo « Retourner à Surlignages ». */
  const markSkipActive =
    showStudyReturnNav && studyJumpTop?.returnTo === "marks" && markCursorKey != null;
  /* Layout effect: a lista chega antes da pintura — a pill (só com destino)
   * não aparece um frame depois a fazer saltar a largura da barra. */
  useLayoutEffect(() => {
    if (!markSkipActive) return;
    const load = () => setMarkSkipList(listAllVerseMarks());
    load();
    return subscribeVerseMarksRevision(load);
  }, [markSkipActive]);
  const markSkips = markSkipNeighbors(
    markSkipList,
    markCursorKey,
    markCursorIndexRef.current,
  );
  if (markSkips.index >= 0) markCursorIndexRef.current = markSkips.index;
  /** Pill [‹ | ›] visível só com destino: uma marca sozinha não ocupa a linha. */
  const markSkipsShown = markSkipActive && markSkipHasTarget(markSkips);
  /** Skips entre leituras: só no fluxo « Retourner à l’historique ». */
  const historySkips =
    showStudyReturnNav && studyJumpTop?.returnTo === "history" && historySkip
      ? historySkipNeighbors(historySkip.queue, historySkip.index)
      : null;
  const historySkipsShown = historySkips != null && markSkipHasTarget(historySkips);
  /** Ranges pré-calculados — evita min/max por verso no map. */
  const planVerseRangeFull = Boolean(
    planReading &&
      onPlanStep &&
      (planReading.verseStart == null || planReading.verseEnd == null),
  );
  const planVerseRangeLo =
    planReading?.verseStart != null
      ? Math.min(
          planReading.verseStart,
          planReading.verseEnd ?? planReading.verseStart,
        )
      : null;
  const planVerses = planReading ? planVerseSet(planReading) : null;
  const focusVerseLo =
    highlightVerse != null
      ? Math.min(highlightVerse, highlightVerseEnd ?? highlightVerse)
      : null;
  const focusVerseHi =
    highlightVerse != null
      ? Math.max(highlightVerse, highlightVerseEnd ?? highlightVerse)
      : null;
  const jumpFocus = preferJumpFocusRef.current;
  const planRangeActive = Boolean(
    planReading && onPlanStep && !jumpFocus && !selection?.length,
  );
  const rangeStart =
    planReading && onPlanStep && !jumpFocus && planReading.verseStart != null
      ? planVerseRangeLo
      : highlightVerse;
  const deeplinkEnabled = jumpFocus || !planReading || !onPlanStep;

  useEffect(() => {
    if (!showCreateCard) {
      setRefsPanelMounted(false);
      return;
    }
    const preferTab = preferTabOnOpenRef.current;
    if (preferTab) {
      /* Não consumir o flag aqui: o reload do capítulo pode piscar showCreateCard. */
      if (preferTab === "refs") setRefsPanelMounted(true);
      setVerseActionsTab(preferTab);
      return;
    }
    /* A IA ainda responde nesta conversa do capítulo (o leitor tinha saído do
       painel): volta direto à aba Étude, com a resposta a escrever-se. */
    if (aiStudyAllowed && readStudyScope(studyChapterScope(bookId, chapterId)).generating) {
      setVerseActionsTab("study");
      return;
    }
    setVerseActionsTab("verse");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCreateCard]);

  /* Sem acesso (sessão mudou): sai da aba Étude. */
  useEffect(() => {
    if (!aiStudyAllowed && verseActionsTab === "study") setVerseActionsTab("verse");
  }, [aiStudyAllowed, verseActionsTab]);

  useEffect(() => {
    if (verseActionsTab === "refs") setRefsPanelMounted(true);
    /* Pergunta consumida: voltar à aba não a repete. */
    if (verseActionsTab !== "study") setStudyAsk(null);
  }, [verseActionsTab]);

  /* Após pop: reabrir a superfície de origem só com capítulo carregado. */
  useEffect(() => {
    const pending = pendingStudyReturn;
    if (!pending) return;
    if (presentation.inFlight) return;
    if (
      bookId.toUpperCase() !== pending.step.bookId.toUpperCase() ||
      String(chapterId) !== String(pending.step.chapterId)
    ) {
      return;
    }
    const verseReady = passage?.verses?.some(
      (v) => v.number === pending.step.verse,
    );
    if (!verseReady) return;

    const returnTo = pending.step.returnTo;
    setShareSheetOpen(false);
    setHighlightVerse(pending.step.verse);
    setHighlightVerseEnd(null);

    if (returnTo === "refs") {
      const scrollKey = verseStudyKey(
        textVersion,
        pending.step.bookId,
        pending.step.chapterId,
        pending.step.verse,
      );
      setRefsListScroll(scrollKey, pending.step.refsScrollTop);
      setRefsRestoreScrollTop(pending.step.refsScrollTop);
      preferTabOnOpenRef.current = "refs";
      setVerseActionsTab("refs");
      setSelection([pending.step.verse]);
    } else if (returnTo === "study") {
      /* Étude: a conversa e o scroll vêm da sessão do painel (por seleção). */
      preferTabOnOpenRef.current = "study";
      setVerseActionsTab("study");
      setSelection(studyJumpSelection(pending.step));
    } else {
      setSelection(null);
    }

    openOverlay(studyJumpReturnOverlay(pending.step));
    setPendingStudyReturn(null);
  }, [
    pendingStudyReturn,
    presentation.inFlight,
    bookId,
    chapterId,
    passage?.verses,
    openOverlay,
    textVersion,
  ]);

  /** Lista Verset: sempre exibir o verso clicado (highlight) no scroller do modal. */
  useLayoutEffect(() => {
    const panelOpen = showCreateCard && verseActionsTab === "verse";
    if (!panelOpen) {
      verseSelectAnchoredRef.current = false;
      verseSelectListRef.current?.style.removeProperty("padding-top");
      return;
    }
    const anchor = highlightVerse;
    if (anchor == null) return;
    const list = verseSelectListRef.current;
    if (!list) return;

    const scrollToAnchor = () => {
      const row = list.querySelector(
        `[data-verse-select="${anchor}"]`,
      ) as HTMLElement | null;
      if (!row) return false;
      const firstPaint = !verseSelectAnchoredRef.current;
      verseSelectAnchoredRef.current = true;
      if (firstPaint) {
        /* Sem salto: o versículo tocado fica na mesma altura em que estava no
         * leitor (o texto não « rola » ao abrir o painel). */
        const tap = verseTapTopRef.current;
        verseTapTopRef.current = null;
        const readerTop = tap?.verse === anchor ? tap.top : null;
        if (readerTop != null && readerTop >= 0 && readerTop < window.innerHeight) {
          const target = list.scrollTop + row.getBoundingClientRect().top - readerTop;
          /* Início do capítulo: completa a diferença de topo entre o leitor e a
           * lista (o cabeçalho já é o mesmo) em vez de « subir » o versículo. */
          if (target < 0) list.style.paddingTop = `${-target}px`;
          list.scrollTop = Math.max(0, target);
          return true;
        }
      }
      row.scrollIntoView({
        block: firstPaint ? "center" : "nearest",
        inline: "nearest",
      });
      return true;
    };

    if (scrollToAnchor()) return;
    const raf = requestAnimationFrame(() => {
      scrollToAnchor();
    });
    return () => cancelAnimationFrame(raf);
  }, [showCreateCard, verseActionsTab, highlightVerse]);

  /*
   * Fecho do painel sem salto: com o painel, a passagem tem clearance extra em
   * baixo (altura do painel). Tirá-la de uma vez no fecho encolhe o conteúdo e
   * o browser prende o scroll se o versículo estava no fim do capítulo — o
   * texto saltava logo depois de marcar. `--verse-tail-hold` (medido com o
   * painel aberto) vira um espaço no fim da passagem no MESMO recálculo de
   * estilo em que a clearance sai (CSS `:not(.has-verse-actions)`), por isso
   * nada encolhe. Depois é aparado só na parte fora do ecrã (logo a seguir e
   * a cada scroll): nunca se vê mais espaço vazio do que já se via.
   */
  const verseTailHoldPxRef = useRef(0);
  const showCreateCardRef = useRef(showCreateCard);
  showCreateCardRef.current = showCreateCard;
  const releaseVerseTailHold = () => {
    verseTailHoldPxRef.current = 0;
    readerRef.current?.style.removeProperty("--verse-tail-hold");
  };
  /** Painel fechado: corta a parte do espaço que está abaixo do ecrã. */
  const maybeReleaseVerseTailHold = (root: HTMLElement) => {
    const hold = verseTailHoldPxRef.current;
    if (!hold || showCreateCardRef.current) return;
    const slack = root.scrollHeight - root.scrollTop - root.clientHeight;
    if (slack < 1) return;
    const next = Math.ceil(hold - slack);
    if (next <= 0) {
      releaseVerseTailHold();
      return;
    }
    verseTailHoldPxRef.current = next;
    readerRef.current?.style.setProperty("--verse-tail-hold", `${next}px`);
  };

  /** Altura do sheet → clearance da passagem; rAF + observe estável (sem recriar a cada select). */
  useLayoutEffect(() => {
    const reader = readerRef.current;
    const sheet = verseActionsSheetRef.current;
    if (!reader) return;
    if (!showCreateCard || !sheet) {
      reader.style.removeProperty("--verse-actions-sheet-h");
      if (!verseTailHoldPxRef.current) return;
      /* Logo após o fecho (layout já com o espaço): aparar o que não se vê. */
      const trim = requestAnimationFrame(() => {
        const root = passageScrollRef.current;
        if (root) maybeReleaseVerseTailHold(root);
      });
      return () => cancelAnimationFrame(trim);
    }
    let raf = 0;
    let lastH = -1;
    const apply = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        raf = 0;
        const h = sheet.offsetHeight;
        if (h === lastH) return;
        lastH = h;
        reader.style.setProperty("--verse-actions-sheet-h", `${h}px`);
        /* Cota superior da clearance do painel (altura + navbar/safe-area):
         * no fecho o espaço é ≥ ao que sai → o scroll nunca é preso. */
        const hold = h + VERSE_TAIL_HOLD_EXTRA_PX;
        verseTailHoldPxRef.current = hold;
        reader.style.setProperty("--verse-tail-hold", `${hold}px`);
      });
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(sheet);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      reader.style.removeProperty("--verse-actions-sheet-h");
    };
  }, [showCreateCard]);
  /* Outro capítulo / leitor escondido / desmontar: sem clearance pendurada. */
  useEffect(() => {
    if (!active) releaseVerseTailHold();
    return () => releaseVerseTailHold();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helper de ref
  }, [active, bookId, chapterId]);
  const surfaceChrome = useMemo(
    () =>
      readerSurfaceChrome({
        pickerOpen,
        pickerPanelOpenAllowed: pickerChrome.pickerPanelOpenAllowed,
        wordSearchOpen,
        bookSearchOpen,
        toolsMenuOpen,
        historyOpen,
        marksOpen,
        shareSheetOpen,
        verseActionsOpen: showCreateCard,
      }),
    [
      pickerOpen,
      pickerChrome.pickerPanelOpenAllowed,
      wordSearchOpen,
      bookSearchOpen,
      toolsMenuOpen,
      historyOpen,
      marksOpen,
      shareSheetOpen,
      showCreateCard,
    ],
  );

  function dismissPassageSurfaceOverlay() {
    markOverlayDismissSwallow();
    const target = overlayDismissTarget({
      pickerOpen,
      pickerPanelOpenAllowed: pickerChrome.pickerPanelOpenAllowed,
      wordSearchOpen,
      bookSearchOpen,
      toolsMenuOpen,
      historyOpen,
      marksOpen,
      shareSheetOpen,
      verseActionsOpen: showCreateCard,
    });
    if (target === "picker") {
      closePicker();
      return;
    }
    if (target === "wordSearch") {
      closeWordSearch();
      return;
    }
    if (target === "history" || target === "marks") {
      leaveHistoryOrMarks("dismiss");
      return;
    }
    if (target === "bookSearch") {
      restoreHistoryFocusRef.current = false;
      closeOverlay();
      return;
    }
    if (target === "tools") {
      closeToolsMenu({ restoreFocus: true });
      return;
    }
    if (target === "share") {
      setShareSheetOpen(false);
    }
  }


  useEffect(() => {
    if (!toolsMenuOpen) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || !(target instanceof Element)) return;
      if (toolsMenuRef.current?.contains(target)) return;
      if (target.closest(".bible-yv-tools-popover")) return;
      /*
       * Topbar: fechar só pelo pill (hamburger ✕). Resto do `.bible-yv-top`
       * não dismissa — evita fecho ao tocar no chrome vazio.
       */
      if (target.closest(".bible-yv-top")) return;
      if (target.closest(".top-sheet-layer")) return;
      event.preventDefault();
      event.stopPropagation();
      markOverlayDismissSwallow();
      closeToolsMenu();
    };
    /* Escape: voltar único da shell (`readerBack`), não um listener próprio. */
    window.addEventListener("pointerdown", onPointer, true);
    return () => window.removeEventListener("pointerdown", onPointer, true);
  }, [toolsMenuOpen, closeToolsMenu, markOverlayDismissSwallow]);

  /**
   * Radial da shell tem precedência sobre chrome flutuante do leitor:
   * fecha overlays / share / discovery e mostra a nav (hub sempre alcançável).
   */
  useEffect(() => {
    return subscribeShellRadial((radialOpen) => {
      if (!radialOpen) return;
      setShareSheetOpen(false);
      closeAll();
      closeOverlay();
    });
  }, [closeAll, closeOverlay]);

  /**
   * Voltar um nível (Android, navegador, Escape, pill ‹ do topo): a camada de
   * cima fecha primeiro — ordem em `readerBackTarget`. Devolve false sem nada
   * a fechar (a shell segue para conta / plano / workspace).
   */
  function readerBack(): boolean {
    const target = readerBackTarget(navInput);
    switch (target) {
      case "colorEditor":
        setColorEditorOpen(false);
        return true;
      case "verseHub":
        setVerseHubOpen(false);
        return true;
      case "dayNote":
        finishPlanDayNote();
        return true;
      case "share":
        setShareSheetOpen(false);
        return true;
      case "historyOrMarks":
        leaveHistoryOrMarks("back");
        return true;
      case "wordSearch":
        /* Submenu do menu: voltar regressa ao menu. */
        restoreHistoryFocusRef.current = false;
        openOverlay({ type: "reader_settings" });
        return true;
      case "picker":
        closePicker();
        return true;
      case "bookSearch":
        restoreHistoryFocusRef.current = false;
        closeOverlay();
        return true;
      case "tools":
        closeToolsMenu({ restoreFocus: true });
        return true;
      case "versePanel":
        closeCreateCard();
        return true;
      case "studyJump":
        /* Pop LIFO (igual à pill de retorno); ✕ da pill = dismissStudyJumpStack. */
        returnFromStudyJump();
        return true;
      case "plan":
        handlePlanBack();
        return true;
      default:
        return false;
    }
  }

  /** ✕ do topo numa jornada: saída total — ordem em `readerCloseTarget`. */
  function readerClose() {
    switch (readerCloseTarget(navInput)) {
      case "verseJourney":
        closeCreateCard();
        return;
      case "historyOrMarks":
        leaveHistoryOrMarks("dismiss");
        return;
      case "wordSearch":
        closeWordSearch();
        return;
      case "tools":
        closeToolsMenu({ restoreFocus: true });
        return;
    }
  }

  const readerBackRef = useRef(readerBack);
  readerBackRef.current = readerBack;

  /** Back / Esc da shell → `readerBack` (sempre o estado da render actual). */
  useEffect(() => {
    if (!active) return undefined;
    return subscribeReaderShellBack(() => readerBackRef.current());
  }, [active]);

  function stopBibleAudio() {
    if (isNativeBibleAudio()) {
      void (async () => {
        if (audioBookRef.current) {
          const t = await getNativeBibleAudioTime();
          if (Number.isFinite(t)) saveAudioPosition(audioBookRef.current, t);
        }
        await destroyNativeBibleAudio();
      })();
      audioBookRef.current = "";
      setAudioActiveUsfm(null);
      setAudioPlaying(false);
      setAudioBusy(false);
      setAudioTime(0);
      setAudioDuration(0);
      return;
    }

    const audio = audioRef.current;
    if (audio) {
      if (
        !audio.paused &&
        audioBookRef.current &&
        Number.isFinite(audio.currentTime)
      ) {
        saveAudioPosition(audioBookRef.current, audio.currentTime);
      }
      if (!audio.paused) audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    audioBookRef.current = "";
    setAudioActiveUsfm(null);
    setAudioPlaying(false);
    setAudioBusy(false);
    setAudioTime(0);
    setAudioDuration(0);
    void clearBibleAudioControls();
  }

  /** Versículo no topo do ecrã (para manter o lugar ao trocar de versão). */
  function firstVisibleVerse(): number | null {
    const root = passageScrollRef.current;
    if (!root) return null;
    const topLimit =
      (readerRef.current?.querySelector(".bible-yv-top")?.getBoundingClientRect()
        .bottom ?? root.getBoundingClientRect().top) + 4;
    const n = topVisibleVerseNumber(root, topLimit);
    return n != null && n > 1 ? n : null;
  }

  /**
   * Troca de versão. Com `jump` (salto para uma referência noutra versão), o
   * capítulo que abre é esse destino — não a posição actual mapeada, que se
   * sobreporia ao salto (o capítulo só carrega depois de a versão mudar).
   * Devolve true se a versão `next` ficou activa (false: falhou ou foi
   * ultrapassada por outra troca).
   */
  async function switchTextVersion(
    next: BibleTextVersionId,
    jump?: VersionJump,
  ): Promise<boolean> {
    if (next === textVersionRef.current) {
      versionSwitchRequestRef.current = null;
      return true;
    }
    versionSwitchRequestRef.current = next;
    /* Troca transacional: o catálogo da versão local carrega ANTES de mudar
     * versão, prefs e idioma da UI. Se falhar, o leitor fica onde estava (erro
     * visível no menu) em vez de abrir uma versão vazia. */
    if (isLocalVersion(next) && !localBooks[next]) {
      const ok = await loadLocalCatalog(next);
      if (versionSwitchRequestRef.current !== next) return false; // outra troca entretanto
      if (!ok) {
        versionSwitchRequestRef.current = null;
        return false;
      }
    }
    versionSwitchRequestRef.current = null;
    if (next === textVersionRef.current) return true;
    const from = textVersionRef.current;
    setVersionNotice(null);
    /* Ref já na nova versão ANTES de notifyUiLocale: o próprio leitor ouve o
     * evento (subscribeUiLocale) e, com a ref ainda antiga, chamaria
     * switchTextVersion de novo em ciclo até estourar a pilha. */
    textVersionRef.current = next;
    /* O capítulo só é carregado depois de a nova versão estar no render
     * (efeito abaixo): carregar já usaria a versão antiga no view model. */
    if (books.some((b) => b.id.toUpperCase() === bookId.toUpperCase())) {
      lastPlaceByVersionRef.current = {
        ...lastPlaceByVersionRef.current,
        [from]: { bookId: bookId.toUpperCase(), chapter: Number(chapterId) || 1 },
      };
    }
    pendingVersionSwitchRef.current = {
      from,
      to: next,
      passage: {
        bookId,
        chapter: Number(chapterId) || 1,
        verse: firstVisibleVerse(),
      },
      sourceBookOrder: books.map((b) => b.id),
      sourceBookTitle: resolveBookDisplay(bookId, books),
      jump,
    };
    stopBibleAudio();
    setTextVersion(next);
    writePrefs({
      ...readPrefs(),
      textVersion: next,
      bookId,
      chapterId,
      fontSize,
      bibleFont,
      textAlign,
      displayMode,
      lastPlaceByVersion: lastPlaceByVersionRef.current,
    });
    notifyUiLocale(next);
    return true;
  }
  switchTextVersionRef.current = switchTextVersion;

  /** Carrega o catálogo de uma versão local (HT98, Apocryphes). true = pronto. */
  async function loadLocalCatalog(version: BibleTextVersionId): Promise<boolean> {
    if (!isLocalVersion(version)) return true;
    setLocalCatalogLoading(version);
    setLocalCatalogError(null);
    try {
      const list = await localBooksForVersion(version);
      if (!list.length) throw new Error("empty catalog");
      setLocalBooks((prev) => ({ ...prev, [version]: list }));
      return true;
    } catch (err) {
      const title = bibleVersionDef(version).title;
      setLocalCatalogError(
        isLocalBibleOfflineError(err)
          ? t("bible.versionOffline", { version: title })
          : t("bible.versionUnavailable", { version: title }),
      );
      return false;
    } finally {
      setLocalCatalogLoading((cur) => (cur === version ? null : cur));
    }
  }

  /*
   * Troca de versão pendente: corre quando o render já tem a nova versão e o
   * catálogo dela. Mapeia livro/capítulo/versículo (Joel/Malaquias, livros só
   * da HT98, capítulos a mais) e volta ao versículo que estava no topo.
   * Trocas rápidas: só a última fica pendente.
   */
  useEffect(() => {
    const pending = pendingVersionSwitchRef.current;
    if (!pending || pending.to !== textVersion || !books.length) return;
    pendingVersionSwitchRef.current = null;
    /* O efeito « passagem que não existe » corre a seguir nesta mesma render,
     * ainda com o livro antigo: não pode sobrepor-se a este carregamento. */
    versionSwitchAppliedRef.current = true;
    if (pending.jump) {
      const { bookId: jumpBook, chapterId: jumpChapter, verse, verseEnd } = pending.jump;
      loadChapter(jumpBook, jumpChapter, verse, verseEnd ?? null);
      return;
    }
    const targetBooks = books.map((b) => ({
      id: b.id,
      chapterCount: b.chapters?.length ?? 0,
    }));
    const mapped = mapPassageBetweenVersions({
      from: pending.from,
      to: pending.to,
      passage: pending.passage,
      sourceBookOrder: pending.sourceBookOrder,
      targetBooks,
    });
    // Livro que não existe na versão de destino (Hénoch ↔ S21, Tobit → S21):
    // volta ao último lugar lido nessa versão, senão livro substituto — e avisa.
    const target = resolveVersionSwitchTarget({
      mapped,
      sourceBookId: pending.passage.bookId,
      lastPlace: lastPlaceByVersionRef.current[pending.to],
      targetBooks,
    });
    if (target.outcome === "last_place" || target.outcome === "book_substituted") {
      setVersionNotice({
        kind: "book_missing",
        book: pending.sourceBookTitle,
        version: bibleVersionDef(pending.to).abbreviation,
        place: `${resolveBookDisplay(target.bookId, books)} ${target.chapter}`,
        seq: Date.now(),
      });
    }
    loadChapter(target.bookId, String(target.chapter), null);
    if (target.verse != null && target.verse > 1) {
      // Só scroll (sem realce): o leitor continua onde estava.
      pendingScrollVerse.current = {
        number: target.verse,
        mode: "start",
        seq: ++verseScrollSeq.current,
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadChapter é desta render
  }, [textVersion, books]);

  /*
   * Passagem que não existe nesta versão (prefs antigas, histórico, plano com a
   * numeração da outra versão — ex.: HT98 Jowèl 4): em vez do erro « Passage
   * introuvable », abre o equivalente, como se viesse da outra versão.
   */
  useEffect(() => {
    if (versionSwitchAppliedRef.current) {
      versionSwitchAppliedRef.current = false;
      return;
    }
    if (!books.length || pendingVersionSwitchRef.current) return;
    const id = bookId.toUpperCase();
    const chapter = Number(chapterId) || 1;
    const book = books.find((b) => b.id.toUpperCase() === id);
    const count = book?.chapters?.length ?? 0;
    if (book && (count === 0 || chapter <= count)) return;
    const other: BibleTextVersionId = textVersion === "s21" ? "ht98" : "s21";
    const target = mapPassageBetweenVersions({
      from: other,
      to: textVersion,
      passage: { bookId: id, chapter, verse: null },
      sourceBookOrder: booksForVersion(other).map((b) => b.id),
      targetBooks: books.map((b) => ({
        id: b.id,
        chapterCount: b.chapters?.length ?? 0,
      })),
    });
    if (target.bookId === id && String(target.chapter) === String(chapter)) return;
    loadChapter(target.bookId, String(target.chapter), null);
    if (target.verse != null && target.verse > 1) {
      pendingScrollVerse.current = {
        number: target.verse,
        mode: "start",
        seq: ++verseScrollSeq.current,
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadChapter é desta render
  }, [books, bookId, chapterId, textVersion]);

  function openWordSearchFromMenu() {
    restoreToolsFocusRef.current = false;
    libraryOverlayOriginRef.current = "menu";
    setShareSheetOpen(false);
    sheetEnterFromMenuRef.current = true;
    openOverlay({ type: "word_search" });
  }

  function openHistoryFromMenu() {
    restoreToolsFocusRef.current = false;
    libraryOverlayOriginRef.current = "menu";
    setShareSheetOpen(false);
    sheetEnterFromMenuRef.current = true;
    openOverlay({ type: "history" });
  }

  function openMarksFromMenu() {
    restoreToolsFocusRef.current = false;
    libraryOverlayOriginRef.current = "menu";
    setShareSheetOpen(false);
    sheetEnterFromMenuRef.current = true;
    openOverlay({ type: "marks" });
  }

  /** Abre uma marca (lista Surlignages ou skips ‹ ›) e guarda-a como cursor. */
  async function openMarkedVerse(ref: {
    bookId: string;
    chapterId: string;
    verse: number | null;
  }) {
    if (ref.verse != null) {
      setMarkCursorKey(
        markSkipKey({ bookId: ref.bookId, chapterId: ref.chapterId, verse: ref.verse }),
      );
    }
    /* A marca não guarda a versão: decide aqui (HT98 / Apócrifos / S21). */
    const markVersion = await versionForMarkedBook(
      ref.bookId,
      textVersionRef.current,
      books,
    );
    preferJumpFocusRef.current = ref.verse != null;
    if (ref.verse != null) setFocusDim(true);
    await jumpToReference(markVersion, ref);
  }

  /** Abre uma leitura do Histórico (lista ou skips ‹ ›). */
  function openHistoryReading(ref: BibleHistorySelect) {
    preferJumpFocusRef.current = ref.verse != null;
    if (ref.verse != null) setFocusDim(true);
    void jumpToReference(ref.versionId, {
      bookId: ref.bookId,
      chapterId: ref.chapterId,
      verse: ref.verse,
    });
  }

  function markSkipLabel(mark: MarkSkipRef): string {
    return `${resolveBookTitleActive(mark.bookId)} ${mark.chapterId}.${mark.verse}`;
  }

  /** Um skip ‹ / › do pill do rodapé com destino próprio (marca, leitura). */
  function renderSkipFab(delta: -1 | 1, label: string, onGo: (() => void) | null) {
    return (
      <button
        key={delta < 0 ? "prev" : "next"}
        type="button"
        className={`bible-chapter-fab${delta < 0 ? " is-prev" : " is-next"}`}
        disabled={!onGo}
        aria-label={label}
        title={label}
        onClick={() => onGo?.()}
      >
        <YvIcon
          name={delta < 0 ? "chevron_left" : "chevron_right"}
          className="bible-chapter-fab-icon"
        />
      </button>
    );
  }

  /**
   * Retorno às Surlignages: o pill dos skips do rodapé [‹ | ›] salta entre as
   * marcas (mesma ordem do painel) em vez de entre capítulos — mesma
   * geometria, como o [Marquer | Partager] do painel do versículo.
   */
  function renderMarkSkipFabs() {
    const fab = (delta: -1 | 1, target: SavedVerseMark | null) => {
      const action = t(delta < 0 ? "study.prevMark" : "study.nextMark");
      return renderSkipFab(
        delta,
        target ? `${action} · ${markSkipLabel(target)}` : action,
        target
          ? () =>
              void openMarkedVerse({
                bookId: target.bookId,
                chapterId: target.chapterId,
                verse: target.verse,
              })
          : null,
      );
    };
    return (
      <>
        {fab(-1, markSkips.prev)}
        {fab(1, markSkips.next)}
      </>
    );
  }

  /**
   * Retorno ao Histórico: o mesmo pill [‹ | ›] avança e recua entre as
   * leituras da lista (‹ = anterior, mais antiga; › = seguinte, mais recente).
   */
  function renderHistorySkipFabs() {
    if (!historySkip || !historySkips) return null;
    const fab = (
      delta: -1 | 1,
      target: (BibleHistorySelect & { index: number }) | null,
    ) => {
      const action = t(delta < 0 ? "study.prevReading" : "study.nextReading");
      const ref = target
        ? `${resolveBookTitleActive(target.bookId)} ${target.chapterId}${
            target.verse != null ? `.${target.verse}` : ""
          }`
        : null;
      return renderSkipFab(
        delta,
        ref ? `${action} · ${ref}` : action,
        target
          ? () => {
              setHistorySkip({ queue: historySkip.queue, index: target.index });
              openHistoryReading(target);
            }
          : null,
      );
    };
    return (
      <>
        {fab(-1, historySkips.prev)}
        {fab(1, historySkips.next)}
      </>
    );
  }

  function studyReturnSurfaceLabel(returnTo: StudyJumpReturnTo): string {
    switch (returnTo) {
      case "history":
        return t("history.title");
      case "marks":
        return t("profile.marks");
      case "word_search":
        return t("word.short");
      case "study":
        return t("verse.tabStudy");
      case "refs":
      default:
        return t("verse.tabRefs");
    }
  }

  /**
   * Retorno de estudo no topo (Histórico / Marcas / Pesquisa / refs): o mesmo
   * padrão das jornadas — [‹ Retourner à …] à esquerda (pop LIFO) · [✕] à
   * direita (sai da cadeia). Regra: `readerTopBar` → « studyReturn ».
   */
  function renderStudyReturnTop() {
    if (!studyJumpTop) return null;
    const fullLabel = t("study.returnToLabel", {
      label: studyReturnSurfaceLabel(studyJumpTop.returnTo),
    });
    const depthLabel =
      studyJumpDepth > 1
        ? t("study.returnStackDepth", { n: studyJumpDepth })
        : null;
    return (
      <div className="bible-yv-tools-menu is-section-flow">
        <button
          type="button"
          className="bible-yv-section-return"
          onClick={returnFromStudyJump}
          aria-label={depthLabel ? `${fullLabel}. ${depthLabel}` : fullLabel}
        >
          <YvIcon name="chevron_left" className="bible-yv-section-return-icon" />
          <span className="bible-yv-section-return-label">{fullLabel}</span>
          {depthLabel ? (
            <span className="bible-yv-section-return-badge" aria-hidden="true">
              {studyJumpDepth}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          className="bible-yv-top-passage-arrow is-next is-pick-side is-shown"
          onClick={dismissStudyJumpStack}
          aria-label={t("study.dismissStudyJump")}
          title={t("study.dismissStudyJump")}
        >
          <YvIcon name="close" className="bible-yv-top-passage-arrow-icon" />
        </button>
      </div>
    );
  }

  /**
   * Retorno ao plano no topo — o mesmo padrão do retorno de estudo:
   * [‹ Retourner à <plano>] (ecrã do plano) · [✕] (sai do plano). O
   * progresso do plano vive no filete do navbar (sem badge).
   * Regra: `readerTopBar` → « planReturn ».
   */
  function renderPlanReturnTop() {
    if (!planReading) return null;
    const planLabel =
      planReading.planName?.trim() || t("plan.returnToPlans");
    const fullLabel = t("study.returnToLabel", { label: planLabel });
    const exit = onExitPlanToHub ?? onBack;
    return (
      <div className="bible-yv-tools-menu is-section-flow">
        <button
          type="button"
          className="bible-yv-section-return"
          onClick={() => (onBack ?? exit)?.()}
          aria-label={fullLabel}
        >
          <YvIcon name="chevron_left" className="bible-yv-section-return-icon" />
          <span className="bible-yv-section-return-label">{fullLabel}</span>
        </button>
        <button
          type="button"
          className="bible-yv-top-passage-arrow is-next is-pick-side is-shown"
          onClick={() => exit?.()}
          aria-label={t("common.close")}
          title={t("common.close")}
        >
          <YvIcon name="close" className="bible-yv-top-passage-arrow-icon" />
        </button>
      </div>
    );
  }

  /**
   * Retorno a outro ecrã da app (conversa IA) — mesmo padrão do plano:
   * [‹ Retourner à IA] volta ao ecrã · [✕] fica no leitor sem retorno.
   * Regra: `readerTopBar` → « appReturn ».
   */
  function renderAppReturnTop() {
    if (!appReturn) return null;
    const fullLabel = t("study.returnToLabel", { label: appReturn.label });
    return (
      <div className="bible-yv-tools-menu is-section-flow">
        <button
          type="button"
          className="bible-yv-section-return"
          onClick={appReturn.onReturn}
          aria-label={fullLabel}
        >
          <YvIcon name="chevron_left" className="bible-yv-section-return-icon" />
          <span className="bible-yv-section-return-label">{fullLabel}</span>
        </button>
        <button
          type="button"
          className="bible-yv-top-passage-arrow is-next is-pick-side is-shown"
          onClick={appReturn.onDismiss}
          aria-label={t("common.close")}
          title={t("common.close")}
        >
          <YvIcon name="close" className="bible-yv-top-passage-arrow-icon" />
        </button>
      </div>
    );
  }

  /** Cabeçalho do capítulo — o mesmo no leitor e no topo da lista do painel. */
  function renderChapterHeader() {
    return (
      <ChapterHeader
        className="bible-passage-head"
        titulo={`${bookTitle} ${chapterId}`}
        tempoLeitura={
          readingMinutes != null
            ? t("bible.readingMinutes", { n: readingMinutes })
            : undefined
        }
      />
    );
  }

  /** Full-bleed na top-sheet-layer — mesmo contrato que search / history / menu. */
  function renderVerseActionsSheet() {
    return (
      <div
        ref={verseActionsSheetRef}
        className="bible-verse-actions top-floating-sheet is-open"
        role="dialog"
        aria-modal="true"
        aria-label={t("verse.actions")}
      >
        <div className="bible-verse-actions-body">
          <div className="bible-verse-actions-panels">
            <div
              id="verse-actions-panel-verse"
              role="region"
              aria-label={t("verse.tabVerse")}
              hidden={verseActionsTab !== "verse"}
              className={`bible-verse-actions-panel${
                verseActionsTab === "verse" ? " is-active" : ""
              }`}
            >
              {passage?.verses?.length ? (
                <section
                  className="bible-verse-select"
                  aria-label={t("verse.selectTitle")}
                >
                  <ul
                    ref={verseSelectListRef}
                    className={`bible-verse-select-list${
                      selectedVerseSet.size ? " is-dimming" : ""
                    }`}
                    lang={textLang}
                    role="listbox"
                    aria-multiselectable="true"
                    aria-label={t("verse.selectTitle")}
                  >
                    {/* Mesmo cabeçalho do leitor: o texto não muda de sítio ao abrir. */}
                    <li className="bible-verse-select-head" role="presentation" aria-hidden="true">
                      {renderChapterHeader()}
                    </li>
                    {passage.verses.map((verse, index, verses) => {
                      const on = selectedVerseSet.has(verse.number);
                      const preview = String(verse.text || "").trim();
                      return (
                        <li
                          key={verse.number}
                          className="bible-verse-select-row"
                          role="presentation"
                        >
                          <VerseSelectMarkButton
                            verseNumber={verse.number}
                            preview={preview}
                            selected={on}
                            uiTheme={uiTheme}
                            trailingGap={index < verses.length - 1}
                            onSelect={selectVerse}
                          />
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}
            </div>

            <div
              id="verse-actions-panel-refs"
              role="region"
              aria-label={t("verse.tabRefs")}
              hidden={verseActionsTab !== "refs"}
              className={`bible-verse-actions-panel${
                verseActionsTab === "refs" ? " is-active" : ""
              }`}
            >
              {refsPanelMounted && selectedVerses[0] != null ? (
                <VerseStudyPanel
                  versionId={textVersion}
                  bookId={bookId}
                  chapterId={chapterId}
                  verse={selectedVerses[0]}
                  books={books}
                  active={verseActionsTab === "refs"}
                  restoreScrollTop={refsRestoreScrollTop}
                  onOpenRef={openRefFromStudyModal}
                />
              ) : null}
            </div>

            <div
              id="verse-actions-panel-study"
              role="region"
              aria-label={t("verse.tabStudy")}
              hidden={verseActionsTab !== "study"}
              className={`bible-verse-actions-panel${
                verseActionsTab === "study" ? " is-active" : ""
              }`}
            >
              {aiStudyAllowed && verseActionsTab === "study" && selectedVerses.length ? (
                <Suspense fallback={null}>
                <VerseAiStudyPanel
                  key={studyChapterScope(bookId, chapterId)}
                  bookId={bookId}
                  chapterId={chapterId}
                  verses={selectedVerses}
                  versionId={textVersion}
                  verseText={selectedVerseText}
                  askRequest={studyAsk}
                  textOf={studyTextOf}
                  onOpenRef={(usfm) => openRefFromStudyModal(usfm, { returnTo: "study" })}
                />
                </Suspense>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderToolsPopover() {
    if (!toolsMenuOpen) return null;
    return (
      <div
        className="bible-yv-tools-popover top-floating-sheet is-open"
        role="menu"
        aria-label={t("bible.menuBible")}
      >
        {/* Categoria navegação: pesquisa + histórico + surlignages (acima do divisor Texte). */}
        {discoverySplitSearch && !planReading ? (
          <button
            type="button"
            role="menuitem"
            className="bible-yv-tools-item"
            onClick={openWordSearchFromMenu}
          >
            <YvIcon name="search" className="bible-yv-tools-item-icon" />
            <span>{t("word.panel")}</span>
          </button>
        ) : null}
        {ACTIVITY_UI_ENABLED ? (
          <button
            type="button"
            role="menuitem"
            className="bible-yv-tools-item"
            onClick={openHistoryFromMenu}
          >
            <YvIcon name="history" className="bible-yv-tools-item-icon" />
            <span>{t("history.title")}</span>
          </button>
        ) : null}
        <button
          type="button"
          role="menuitem"
          className="bible-yv-tools-item"
          onClick={openMarksFromMenu}
        >
          <YvIcon name="style" className="bible-yv-tools-item-icon" />
          <span>{t("profile.marks")}</span>
        </button>
        {pwaInstall.menuMode === "apk-download" ? (
          <button
            type="button"
            role="menuitem"
            className={`bible-yv-tools-item${pwaInstall.busy ? " is-busy" : ""}`}
            disabled={pwaInstall.busy}
            onClick={() => void pwaInstall.install({ source: "menu" })}
          >
            <YvIcon name="download" className="bible-yv-tools-item-icon" />
            <span>
              {pwaInstall.busy ? t("pwaInstall.busy") : t("pwaInstall.apkCta")}
            </span>
          </button>
        ) : null}
        {pwaInstall.menuMode === "ios-hint" ? (
          <div
            className="bible-yv-tools-version bible-yv-tools-install"
            role="note"
            aria-label={t("pwaInstall.title")}
          >
            <span className="bible-yv-tools-version-label">
              {t("pwaInstall.title")}
            </span>
            <p className="bible-yv-tools-version-hint bible-yv-tools-install-hint">
              <YvIcon name="ios_share" className="bible-yv-tools-item-icon" />
              <span>{t("pwaInstall.iosLead")}</span>
            </p>
          </div>
        ) : null}
        <div
          className="bible-yv-tools-versions"
          role="group"
          aria-label={t("bible.versionGroup")}
        >
          <span className="bible-yv-layout-col-label">
            {t("bible.version")}
          </span>
          <div className="bible-yv-tools-versions-options">
            {BIBLE_TEXT_VERSIONS.map((version) => {
              const on = textVersion === version.id;
              const busy = localCatalogLoading === version.id;
              return (
                <button
                  key={version.id}
                  type="button"
                  className={`bible-yv-layout-option bible-yv-tools-version-option${
                    on ? " is-active" : ""
                  }${busy ? " is-busy" : ""}`}
                  aria-pressed={on}
                  disabled={busy}
                  title={version.title}
                  onClick={() => {
                    if (on) {
                      closeToolsMenu();
                      return;
                    }
                    /* Escolha feita → o menu fecha e o leitor mostra a nova
                     * versão. Se o catálogo falhar, o menu fica aberto com o
                     * erro (o botão mostra o estado ocupado enquanto carrega). */
                    void switchTextVersion(version.id).then((ok) => {
                      /* Só se o menu ainda estiver aberto: fechar outro
                       * overlay aberto entretanto seria um efeito surpresa. */
                      if (ok && toolsMenuOpenRef.current) closeToolsMenu();
                    });
                  }}
                >
                  <span className="bible-yv-tools-version-abbr">
                    {version.abbreviation}
                  </span>
                  <span className="bible-yv-tools-version-title">
                    {version.title}
                  </span>
                </button>
              );
            })}
          </div>
          {localCatalogError ? (
            <p className="bible-yv-tools-version-msg" role="alert">
              {localCatalogError}
            </p>
          ) : null}
        </div>
        {onSetTheme ? (
          <div
            className="bible-yv-tools-versions bible-yv-tools-theme"
            role="group"
            aria-label={t("profile.theme")}
          >
            <span className="bible-yv-layout-col-label">
              {t("profile.theme")}
            </span>
            <div className="bible-yv-tools-theme-options">
              {(
                [
                  ["light", "light_mode", "profile.themeLight"],
                  ["dark", "dark_mode", "profile.themeDark"],
                  ["system", "routine", "profile.themeSystem"],
                ] as const
              ).map(([pref, icon, labelKey]) => {
                const on = themePref === pref;
                return (
                  <button
                    key={pref}
                    type="button"
                    className={`bible-yv-layout-option bible-yv-tools-theme-option${
                      on ? " is-active" : ""
                    }`}
                    aria-pressed={on}
                    onClick={() => {
                      if (!on) onSetTheme(pref);
                    }}
                  >
                    <YvIcon name={icon} className="bible-yv-layout-icon" />
                    <span>{t(labelKey)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        <BibleFontSizeSlider
          value={fontSize}
          onChange={selectFontSize}
        />
        <BibleTypefaceStrip selected={bibleFont} onSelect={selectBibleFont} />
        <BibleLayoutOptions
          textAlign={textAlign}
          displayMode={displayMode}
          onTextAlign={selectTextAlign}
          onDisplayMode={selectDisplayMode}
        />
      </div>
    );
  }

  function renderTopToolsMenu(placement: "header" | "float" = "header") {
    const isFloat = placement === "float";
    const verseOptionsOpen = showCreateCard;
    const menuSheetOpen = readerJourneyOpen(navInput);
    /**
     * Navbar de retorno (menu / search / history / marks / options):
     * pill à esquerda (voltar = `readerBack`) · ✕ à direita (saída total =
     * `readerClose`).
     */
    const showRightClose = menuSheetOpen;
    /* Folha da roda de cor (por cima do painel): « ‹ Couleur ». */
    const colorSheetOpen = verseOptionsOpen && colorEditorOpen;
    const sectionPillLabel = colorSheetOpen
      ? t("color.title")
      : shareSheetOpen
      ? t("verse.share")
      : verseOptionsOpen
        ? t("verse.passageOptions")
        : marksOpen
        ? t("profile.marks")
        : historyOpen
          ? t("history.title")
          : wordSearchOpen
            ? t("word.short")
            : t("bible.menu");

    /** Hamburger idle: só abre o menu (não misturar com dismiss). */
    function handleOpenToolsMenu() {
      restoreToolsFocusRef.current = true;
      toggleOverlay("reader_settings");
    }

    const idleMenu = (
      <HeaderTriggerButton
        open={false}
        shape="circle"
        idleIcon="menu"
        exitIcon="close"
        ariaLabel={t("bible.menu")}
        ariaHaspopup="menu"
        className="bible-yv-tools-menu-btn"
        onClick={handleOpenToolsMenu}
      />
    );

    /** Navbar de retorno: [← título] à esquerda · [✕] à direita. */
    const cluster = menuSheetOpen ? (
      <>
        <button
          type="button"
          className="bible-yv-section-return"
          onClick={() => readerBack()}
          aria-label={
            verseOptionsOpen && !colorSheetOpen
              ? `${t("common.back")} — ${formatSelectionRef(bookTitle, chapterId, selectedVerses)}`
              : `${t("common.back")} — ${sectionPillLabel}`
          }
        >
          <YvIcon
            name="chevron_left"
            className="bible-yv-section-return-icon"
          />
          <span className="bible-yv-section-return-label">
            {verseOptionsOpen && !colorSheetOpen
              ? formatSelectionRef(bookTitle, chapterId, selectedVerses)
              : sectionPillLabel}
          </span>
          {verseOptionsOpen && !colorSheetOpen && existingVerseCard ? (
            <span className="bible-verse-actions-card-icon" aria-hidden="true">
              <YvIcon name="cards" filled />
            </span>
          ) : null}
        </button>
        <button
          type="button"
          className={`bible-yv-top-passage-arrow is-next is-pick-side${
            showRightClose ? " is-shown" : " is-hidden-slot"
          }`}
          onClick={() => readerClose()}
          disabled={!showRightClose}
          tabIndex={showRightClose ? undefined : -1}
          aria-hidden={!showRightClose}
          aria-label={
            showRightClose
              ? `${t("common.close")} — ${sectionPillLabel}`
              : undefined
          }
          title={showRightClose ? t("common.close") : undefined}
        >
          <YvIcon name="close" className="bible-yv-top-passage-arrow-icon" />
        </button>
      </>
    ) : (
      idleMenu
    );

    /* Float: só o gatilho (só existe sem jornada aberta). O menu abre na
     * top-sheet-layer e o retorno passa para o topbar (header). */
    if (isFloat) {
      return (
        <div className="bible-yv-tools-menu is-float-br" ref={toolsMenuRef}>
          {idleMenu}
        </div>
      );
    }

    return (
      <div
        className={`bible-yv-tools-menu${menuSheetOpen ? " is-section-flow" : ""}`}
        ref={toolsMenuRef}
      >
        {cluster}
      </div>
    );
  }

  /** Re-tenta alinhamento até o scroller ter altura / verso no DOM. */
  useEffect(() => {
    if (!active || bootAlignReadyRef.current || presentation.inFlight) return;
    const hasSurface = Boolean(passage?.verses?.length || passage?.content);
    if (!hasSurface) return;
    let frames = 0;
    let raf = 0;
    const tick = () => {
      if (bootAlignReadyRef.current) return;
      frames += 1;
      const root = passageScrollRef.current;
      if (root && root.clientHeight >= 40) {
        setBootAlignNudge((n) => n + 1);
      }
      if (bootAlignReadyRef.current) return;
      if (frames < 45) raf = window.requestAnimationFrame(tick);
      else {
        bootAlignReadyRef.current = true;
      }
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [
    active,
    presentation.inFlight,
    passage?.id,
    passage?.verses?.length,
    passage?.content,
  ]);

  useLayoutEffect(() => {
    if (presentation.inFlight || !active) return;
    const root = passageScrollRef.current;
    const reader = readerRef.current;
    if (!root || !reader || root.clientHeight < 40) return;

    const markBootAligned = () => {
      if (bootAlignReadyRef.current) return;
      bootAlignReadyRef.current = true;
    };

    /* Retourner: com Options aberto, repõe o offset exacto memorizado no salto. */
    const restoreTop = pendingPassageScrollRestoreRef.current;
    if (restoreTop != null && showCreateCard) {
      const restoreKey = `study-restore:${restoreTop}:${passage?.id}:sheet`;
      if (lastAppliedVerseScroll.current !== restoreKey) {
        root.scrollTop = restoreTop;
        pendingPassageScrollRestoreRef.current = null;
        lastScrollTop.current = root.scrollTop;
        suppressFocusDimClearUntil.current = performance.now() + CHROME_PROGRAMMATIC_LOCK_MS;
        syncHeadCompact(root.scrollTop);
        lastAppliedVerseScroll.current = restoreKey;
      }
      markBootAligned();
      return;
    }

    const pending = pendingScrollVerse.current;
    if (!pending) {
      markBootAligned();
      return;
    }
    const key = `${pending.seq}:${pending.mode}:${pending.number}:${passage?.id}:${showCreateCard}`;
    if (lastAppliedVerseScroll.current === key) {
      markBootAligned();
      return;
    }
    const verseEl =
      pending.mode === "top"
        ? null
        : (root.querySelector(`[data-verse="${pending.number}"]`) as HTMLElement | null);
    if (pending.mode !== "top" && !verseEl) {
      if (bootAlignNudge < 10) return;
      alignVerseInScroller(root, reader, null, "top");
      lastAppliedVerseScroll.current = key;
      markBootAligned();
      return;
    }
    alignVerseInScroller(root, reader, verseEl, pending.mode);
    // 2ᵉ passe : hauteur réelle du panneau Marquer après layout.
    if (showCreateCard && verseEl) {
      requestAnimationFrame(() => {
        alignVerseInScroller(root, reader, verseEl, pending.mode === "start" ? "start" : "nearest");
        lastScrollTop.current = root.scrollTop;
        syncHeadCompact(root.scrollTop);
        suppressFocusDimClearUntil.current = performance.now() + CHROME_PROGRAMMATIC_LOCK_MS;
      });
    }
    lastScrollTop.current = root.scrollTop;
    suppressFocusDimClearUntil.current = performance.now() + CHROME_PROGRAMMATIC_LOCK_MS;
    syncHeadCompact(root.scrollTop);
    lastAppliedVerseScroll.current = key;
    markBootAligned();
  }, [
    active,
    presentation.inFlight,
    passage?.id,
    highlightVerse,
    selection,
    showCreateCard,
    pickerOpen,
    planReading?.label,
    bootAlignNudge,
  ]);

  const bookAudio = audioByUsfm[bookId.toUpperCase()] ?? null;
  /* Sem catálogo confirmado o play fica ativo: o toque volta a pedi-lo. */
  const canPlayBookAudio =
    textVersion === "s21" && (Boolean(bookAudio?.audioUrl) || !audioCatalogFresh);

  async function playUsfmAudio(targetUsfm: string) {
    const usfm = targetUsfm.toUpperCase();
    let episode = audioCatalogRef.current[usfm];
    if (!episode?.audioUrl && !audioCatalogFresh) {
      setAudioBusy(true);
      episode = (await loadAudioCatalog())[usfm];
      setAudioBusy(false);
    }
    if (!episode?.audioUrl) {
      setPassageUiError("Audio indisponible pour le moment.");
      return;
    }

    // Aligne le sélecteur Livre/chapitre sur le livre audio choisi.
    if (usfm !== bookId.toUpperCase() && isUsfmBookId(usfm)) {
      void loadChapter(usfm, "1", null);
    }

    if (isNativeBibleAudio()) {
      try {
        setAudioBusy(true);
        setAudioActiveUsfm(usfm);
        const alreadyReady =
          getNativeActiveAudioId() === usfm &&
          getNativePreparedUrl() === episode.audioUrl &&
          isNativeBibleAudioReady();

        if (!alreadyReady) {
          const resume = loadAudioPositions()[usfm];
          if (audioBookRef.current && audioBookRef.current !== usfm) {
            const t = await getNativeBibleAudioTime();
            if (Number.isFinite(t)) saveAudioPosition(audioBookRef.current, t);
          }

          await prepareNativeBibleAudio(
            {
              audioId: usfm,
              url: episode.audioUrl,
              title: episode.title,
              artist: audioPodcast,
              albumTitle: "Segond 21",
              resumeAt: resume && resume > 2 ? resume : undefined,
            },
            {
              onReady: (duration) => {
                if (Number.isFinite(duration) && duration > 0) {
                  setAudioDuration(duration);
                }
              },
              onStatus: (status) => {
                setAudioPlaying(status === "playing");
                if (status === "paused" || status === "stopped") {
                  void getNativeBibleAudioTime().then((t) => {
                    if (audioBookRef.current && Number.isFinite(t)) {
                      saveAudioPosition(audioBookRef.current, t);
                    }
                  });
                }
              },
              onTime: (currentTime) => {
                setAudioTime(currentTime);
              },
              onEnd: () => {
                setAudioPlaying(false);
                if (audioBookRef.current) {
                  saveAudioPosition(audioBookRef.current, 0);
                }
                setAudioTime(0);
              },
            },
          );
        }
        audioBookRef.current = usfm;
        await playNativeBibleAudio();
        setAudioPlaying(true);
      } catch {
        setAudioPlaying(false);
        setPassageUiError("Audio indisponible pour le moment.");
      } finally {
        setAudioBusy(false);
      }
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    try {
      setAudioBusy(true);
      setAudioActiveUsfm(usfm);
      if (audioBookRef.current !== usfm || !String(audio.src || "").includes(episode.audioUrl)) {
        if (audioBookRef.current && Number.isFinite(audio.currentTime)) {
          saveAudioPosition(audioBookRef.current, audio.currentTime);
        }
        audio.src = episode.audioUrl;
        audioBookRef.current = usfm;
        setAudioTime(0);
        setAudioDuration(0);
        const resume = loadAudioPositions()[usfm];
        if (resume && resume > 2) {
          const onMeta = () => {
            audio.currentTime = Math.min(resume, Math.max(0, (audio.duration || resume) - 1));
            setAudioTime(audio.currentTime);
            audio.removeEventListener("loadedmetadata", onMeta);
          };
          audio.addEventListener("loadedmetadata", onMeta);
        }
      }
      if ("mediaSession" in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: episode.title,
          artist: audioPodcast,
          album: "Segond 21",
        });
      }
      await audio.play();
      void syncBibleAudioControls({
        track: episode.title,
        artist: audioPodcast,
        album: "Segond 21",
        isPlaying: true,
        duration: Number.isFinite(audio.duration) ? audio.duration : audioDuration,
        elapsed: audio.currentTime || 0,
      });
    } catch {
      setAudioPlaying(false);
      setPassageUiError("Audio indisponible pour le moment.");
    } finally {
      setAudioBusy(false);
    }
  }

  async function toggleBookAudio() {
    const usfm = (audioActiveUsfm || bookId).toUpperCase();

    if (isNativeBibleAudio()) {
      if (audioBookRef.current === usfm && (await isNativeBibleAudioPlaying())) {
        await pauseNativeBibleAudio();
        setAudioPlaying(false);
        const t = await getNativeBibleAudioTime();
        if (Number.isFinite(t)) saveAudioPosition(usfm, t);
        return;
      }
      await playUsfmAudio(usfm);
      return;
    }

    const audio = audioRef.current;
    if (audio && audioBookRef.current === usfm && !audio.paused) {
      audio.pause();
      return;
    }
    await playUsfmAudio(usfm);
  }

  function handleAudioTransport() {
    const usfm = bookId.toUpperCase();
    setAudioActiveUsfm(audioBookRef.current || usfm);
    if (!canPlayBookAudio && !audioCatalogRef.current[usfm]) return;

    if (isNativeBibleAudio()) {
      if (audioBookRef.current === usfm && getNativePreparedUrl()) {
        void toggleBookAudio();
        return;
      }
      void playUsfmAudio(usfm);
      return;
    }

    const audio = audioRef.current;
    if (
      audio &&
      audioBookRef.current === usfm &&
      (audio.src || audio.currentSrc)
    ) {
      void toggleBookAudio();
      return;
    }
    void playUsfmAudio(usfm);
  }

  function seekAudio(seconds: number) {
    if (!Number.isFinite(seconds)) return;

    if (isNativeBibleAudio()) {
      const max =
        Number.isFinite(audioDuration) && audioDuration > 0 ? audioDuration : seconds;
      const next = Math.min(Math.max(0, seconds), Math.max(0, max));
      void seekNativeBibleAudio(next).then(() => {
        setAudioTime(next);
        if (audioBookRef.current) saveAudioPosition(audioBookRef.current, next);
      });
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    const max = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : seconds;
    audio.currentTime = Math.min(Math.max(0, seconds), Math.max(0, max));
    setAudioTime(audio.currentTime);
    if (audioBookRef.current) saveAudioPosition(audioBookRef.current, audio.currentTime);
  }

  /*
   * Navbar: escondida só com um painel/modal aberto. (O antigo « esconder o
   * chrome ao rolar » foi removido — o scroll não mexe no chrome.)
   */
  useEffect(() => {
    onReadingChromeChange?.(hasActiveModal);
  }, [hasActiveModal, onReadingChromeChange]);

  useEffect(() => {
    return () => {
      onReadingChromeChange?.(false);
    };
  }, [onReadingChromeChange]);

  useEffect(() => {
    lastScrollTop.current = passageScrollRef.current?.scrollTop ?? 0;
    syncHeadCompact(passageScrollRef.current?.scrollTop ?? 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- syncHeadCompact is a render-local helper
  }, [bookId, chapterId, planReading?.label]);

  useEffect(() => {
    if (planReading && onPlanStep) setFocusDim(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional plan focus reset
  }, [planReading?.label, planReading?.verseStart, planReading?.verseEnd, onPlanStep]);

  useEffect(() => {
    if (!active) return;

    const root = passageScrollRef.current;
    if (!root) return;

    // Sync baseline so a restored/programmatic offset doesn't look like a huge down-scroll.
    lastScrollTop.current = root.scrollTop;
    syncHeadCompact(root.scrollTop);

    const onScroll = () => {
      if (scrollRaf.current) return;
      scrollRaf.current = window.requestAnimationFrame(() => {
        scrollRaf.current = 0;
        const maxScroll = Math.max(0, root.scrollHeight - root.clientHeight);
        const rawTop = root.scrollTop;
        if (rawTop < 0 || rawTop > maxScroll) {
          lastScrollTop.current = Math.min(maxScroll, Math.max(0, rawTop));
          return;
        }

        const top = rawTop;
        const delta = top - lastScrollTop.current;
        lastScrollTop.current = top;
        syncHeadCompact(top);

        // 1.º scroll do utilizador: desliga o texto opaco.
        if (
          focusDimActiveRef.current &&
          Math.abs(delta) >= FOCUS_DIM_CLEAR_PX &&
          performance.now() >= suppressFocusDimClearUntil.current
        ) {
          clearFocusDimOnUserScroll();
        }
      });
    };

    /*
     * Espaço reservado após fechar o painel do versículo: aparado só quando o
     * scroll pára (e só se existir). Por frame, a escrita de --verse-tail-hold
     * na raiz do leitor forçava estilo + layout do capítulo inteiro. O
     * resultado final é o mesmo: o espaço só é aparado fora do ecrã.
     * (A antiga « âncora » do versículo do topo para o motor de navegação foi
     * removida: ninguém a lia — o motor só pré-carrega capítulos.)
     */
    let idleTimer = 0;
    const onScrollForIdle = () => {
      if (!verseTailHoldPxRef.current) return;
      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        idleTimer = 0;
        maybeReleaseVerseTailHold(root);
      }, SCROLL_IDLE_MS);
    };

    root.addEventListener("scroll", onScroll, { passive: true });
    root.addEventListener("scroll", onScrollForIdle, { passive: true });
    return () => {
      root.removeEventListener("scroll", onScroll);
      root.removeEventListener("scroll", onScrollForIdle);
      if (idleTimer) window.clearTimeout(idleTimer);
      if (scrollRaf.current) {
        window.cancelAnimationFrame(scrollRaf.current);
        scrollRaf.current = 0;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helpers render-local (syncHeadCompact, maybeReleaseVerseTailHold)
  }, [active, bookId, chapterId]);

  /*
   * Arranque a frio: o logo de arranque cobre o leitor até haver o 1.º
   * conteúdo (texto, gate offline, erro ou nota do dia) — aqui avisa-se a
   * AppReadiness. Mesma condição que `coldOpenEmpty` (calculado abaixo, depois
   * do early return, por isso não pode ser usado por um hook).
   */
  const coldOpenPending =
    presentation.isOpening &&
    !passage?.verses?.length &&
    !passage?.content &&
    !showOfflineChapterGateUi &&
    !passageLoadError &&
    !(dayNoteOpen && planReading);
  const appReadiness = useAppReadinessOptional();
  useEffect(() => {
    if (active && !coldOpenPending) appReadiness?.markContentReady();
  }, [active, coldOpenPending, appReadiness]);

  if (dayNoteOpen && planReading) {
    return (
      <PlanStageNotePanel
        planId={planReading.planId}
        planTitle={
          planReading.planShareTitle?.trim() ||
          planReading.planName?.trim() ||
          "Plan"
        }
        jour={planReading.jour}
        lead={
          planReading.isStageLast
            ? t("plan.readerNoteLeadStage")
            : t("plan.readerNoteLead")
        }
        saveLabel={t("plan.personalNoteSave")}
        inputId="plan-reader-day-note"
        onDismiss={finishPlanDayNote}
      />
    );
  }

  const menuJourneyOpen =
    toolsMenuOpen || wordSearchOpen || historyOpen || marksOpen;
  /** Topo: passagem ou navbar da jornada à esquerda; botão da direita. */
  const topBar = readerTopBar({
    ...navInput,
    pickerRollOpen: passageRollOpen,
    planExitAvailable: Boolean(planReading && (onExitPlanToHub || onBack)),
    studyReturnReady: showStudyReturnNav,
    appReturnAvailable: Boolean(appReturn),
    menuInHeader: !compactToolsMenu || isPassageBarPanelCompactTopbar(),
  });
  const topSheetOpen =
    wordSearchOpen ||
    surfaceChrome.passagePickerRollOpen ||
    historyOpen ||
    marksOpen ||
    toolsMenuOpen ||
    showCreateCard ||
    shareSheetOpen;
  /** Cold open: ecrã vazio — sem chrome/passage até haver texto. */
  const coldOpenEmpty = coldOpenPending;
  /**
   * Controlos de leitura (skips ‹ › e ▶ via CSS `.has-reading-controls`): só
   * no escopo de leitura do rodapé (escondidos no Partager e com overlay
   * aberto) e nunca no cold open. Com o painel do versículo, o mesmo pill
   * mostra Marquer / Partager (renderVerseActionFabs).
   */
  const readingControlsShown = readerBottomShowsReadingControls(bottomScope);
  const chapterFabsHidden = !readingControlsShown || coldOpenEmpty;
  const deeplinkRangeActive =
    deeplinkEnabled && focusVerseLo != null && focusVerseHi != null;

  return (
    <section
      ref={readerRef}
      className={`bible-reader bible-reader--yv${readingControlsShown ? " has-reading-controls" : ""}${hasActiveModal ? " is-overlay-active" : ""}${audioPlaying ? " is-audio-playing" : ""}${showCreateCard ? " has-verse-actions" : ""}${verseHubSwap ? " is-verse-hub-swap" : ""}${topBar.tools === "studyReturn" ? " has-study-return" : ""}${topBar.tools === "planReturn" ? " has-plan-return" : ""}${topBar.tools === "appReturn" ? " has-app-return" : ""}${shareSheetOpen ? " is-share-open" : ""}${headCompact ? " is-head-compact" : ""}${surfaceChrome.rootClassPassageRollOpen ? " is-passage-roll-open" : ""}${topSheetOpen ? " is-top-sheet-open" : ""}${compactToolsMenu ? " is-compact-tools" : ""}${toolsMenuOpen ? " is-tools-menu-open" : ""}${menuJourneyOpen ? " is-menu-journey-open" : ""}${historyOpen ? " is-history-open" : ""}${coldOpenEmpty ? " is-cold-open-empty" : ""}`}
      data-bible-font={bibleFont}
      data-bible-align={textAlign}
      data-bible-display={displayMode}
      style={
        {
          ["--bible-font-size" as string]: `${fontSize}px`,
          ["--font-bible" as string]: bibleFontMeta.cssFamily,
          ["--type-bible-lh" as string]: String(bibleFontMeta.lineHeight),
        } as CSSProperties
      }
      aria-busy={coldOpenEmpty || undefined}
      aria-hidden={coldOpenEmpty || undefined}
      onKeyDown={(event) => {
        /* Escape fora de campos de texto: a shell já o trata (voltar único →
         * `readerBack`). Num campo de texto a shell não o toca, por isso o
         * leitor aplica o mesmo voltar (padrão dialog). */
        const target = event.target;
        const inTextField =
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement ||
          (target instanceof HTMLElement && target.isContentEditable);
        if (inTextField) {
          if (event.key === "Escape" && readerBack()) event.preventDefault();
          return;
        }
        /* Setas: só na leitura, sem folha nem seletor por cima. */
        if (topSheetOpen || pickerOpen) return;
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          planOrChapterSkip(-1);
        } else if (
          event.key === "ArrowRight" ||
          (planReading && event.key === "Enter")
        ) {
          event.preventDefault();
          planOrChapterSkip(1);
        }
      }}
      tabIndex={-1}
    >
      <header
        className={`bible-yv-top is-free${planReading ? " is-plan-reading" : ""}${topSheetOpen ? " is-top-sheet-open" : ""}${surfaceChrome.rootClassPassageRollOpen ? " is-passage-roll-open" : ""}${catalogOfflineHint ? " is-catalog-offline" : ""}${compactToolsMenu ? " is-compact-tools" : ""}${
          presentation.inFlight && !presentation.isOpening ? " is-loading" : ""
        }${
          passageRollOpen &&
          (passageStep === "book" ||
            passageStep === "chapter" ||
            passageStep === "verse")
            ? " is-pick-step-open"
            : ""
        }`}
        aria-label={t("bible.nav")}
        aria-busy={
          presentation.inFlight && !presentation.isOpening
            ? true
            : undefined
        }
      >
        {topBar.showPassage ? (
          discoverySplitSearch ? (
            <div className="bible-yv-passage-chrome-cluster">
              {onBack && !planReading ? (
                <button
                  type="button"
                  className="bible-yv-passage-word-search-trigger"
                  onClick={handlePlanBack}
                  aria-label={t("profile.settings")}
                >
                  <YvIcon
                    name="chevron_left"
                    className="bible-yv-passage-word-search-icon"
                  />
                </button>
              ) : null}
              {isPassageBarPanelCompactTopbar()
                ? renderPassageSkipPickerCluster()
                : renderPassageRoll()}
            </div>
          ) : isPassageBarPanelCompactTopbar() ? (
            renderPassageSkipPickerCluster()
          ) : (
            renderPassageRoll()
          )
        ) : null}
        <div className="bible-yv-top-tools">
          {passageRollOpen && passageStep === "book" && !bookSearchTopbarActive ? (
            <button
              type="button"
              className="bible-yv-top-passage-arrow is-next is-pick-side is-shown is-pick-dismiss is-pick-search"
              onClick={() => setBookSearchInTopbar(true)}
              aria-label={t("searchBooks.search")}
              title={t("searchBooks.search")}
            >
              <YvIcon name="search" className="bible-yv-top-passage-arrow-icon" />
            </button>
          ) : null}
          {topBar.tools === "pickerDismiss" ? (
            <button
              type="button"
              className="bible-yv-top-passage-arrow is-next is-pick-side is-shown is-pick-dismiss"
              onClick={() => closePicker()}
              aria-label={`Replier le passage · ${formatPassagePillRef(bookTitle, chapterId)}`}
              title={`Replier · ${formatPassagePillRef(bookTitle, chapterId)}`}
            >
              <YvIcon name="close" className="bible-yv-top-passage-arrow-icon" />
            </button>
          ) : topBar.tools === "studyReturn" ? (
            renderStudyReturnTop()
          ) : topBar.tools === "planReturn" ? (
            renderPlanReturnTop()
          ) : topBar.tools === "appReturn" ? (
            renderAppReturnTop()
          ) : topBar.tools === "journey" || topBar.tools === "menu" ? (
            renderTopToolsMenu("header")
          ) : null}
        </div>
        {presentation.inFlight && !presentation.isOpening ? (
          <div
            className="bible-yv-top-loading-bar"
            role="progressbar"
            aria-label={
              presentation.isReloading
                ? t("passage.reloading")
                : t("passage.opening")
            }
          />
        ) : null}
      </header>

      {surfaceChrome.passageSurfaceScrimOpen ? (
        <button
          type="button"
          className={`top-sheet-backdrop${
            surfaceChrome.scrimIsTools ? " is-tools" : ""
          }${surfaceChrome.scrimIsPickerDismiss ? " is-picker-dismiss" : ""}${
            surfaceChrome.passagePickerRollOpen ? " is-book-pill" : ""
          }`}
          aria-label={t("common.close")}
          onPointerDown={(event) => {
            event.preventDefault();
          }}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            dismissPassageSurfaceOverlay();
          }}
        />
      ) : null}

      {/*
        Layer z70 acima do scrim (z60). Book/search/history montam AQUI —
        nunca dentro do header (trap) nem como irmão “nu” do scrim com
        backdrop-filter (bug de compositing: sheet parece sob o blur).
      */}
      <div className="top-sheet-layer" data-top-sheet-layer="">
        {renderPassageBookSheet()}
        {discoverySplitSearch && !planReading ? (
          <BiblePassageWordSearchPanel
            id={wordSearchPanelId}
            open={wordSearchOpen}
            query={wordSearchQuery}
            onQueryChange={setWordSearchQuery}
            onQueryClear={clearWordSearch}
            onClose={closeWordSearch}
            discoveryBusy={wordDiscoveryBusy}
            verseHits={wordVerseHits}
            verseTotal={wordVerseTotal}
            page={wordSearchPage}
            pageCount={wordSearchPageCount}
            onPageChange={setWordSearchPage}
            paging={wordSearchPaging}
            contentError={wordDiscovery.contentError}
            textVersion={textVersion}
            books={books}
            matchMode={wordMatchMode}
            matchedTerms={wordMatchedTerms}
            scopeFilter={wordSearchScopeFilter}
            onScopeFilterChange={setWordSearchScopeFilter}
            selectedBookIds={wordSearchSelectedBookIds}
            onSelectedBookIdsChange={setWordSearchSelectedBookIds}
            scopeCounts={wordSearchScopeCounts}
            facets={wordSearchFacets}
            currentBookId={bookId}
            currentBookTitle={bookTitle}
            onPickVerse={(hit) => {
              closeWordSearch({ restoreFocus: false });
              pickVerseSearchHit(hit);
            }}
            enterFromMenu={sheetEnterFromMenuRef.current}
          />
        ) : null}
        {ACTIVITY_UI_ENABLED ? (
          <BibleHistorySheet
            open={historyOpen}
            onSelect={(ref, at) => {
              /* Mantém libraryOverlayOriginRef — Retour após o salto volta à origem. */
              restoreHistoryFocusRef.current = false;
              closeOverlay();
              pushStudyOriginFromCurrent({
                returnTo: "history",
                dest: {
                  bookId: ref.bookId,
                  chapterId: ref.chapterId,
                  verse: ref.verse,
                },
              });
              setHistorySkip(at.index >= 0 ? at : null);
              openHistoryReading(ref);
            }}
            onHistoryChange={onReadingHistoryChange}
          />
        ) : null}
        <BibleMarksSheet
          open={marksOpen}
          textVersion={textVersion}
          currentBooks={books}
          uiTheme={uiTheme}
          onSelect={({ bookId: destBookId, chapterId: destChapterId, verse }) => {
            /* Mantém libraryOverlayOriginRef — Retour após o salto volta à origem. */
            closeOverlay();
            pushStudyOriginFromCurrent({
              returnTo: "marks",
              dest: {
                bookId: destBookId,
                chapterId: destChapterId,
                verse: verse ?? null,
              },
            });
            void openMarkedVerse({
              bookId: destBookId,
              chapterId: destChapterId,
              verse: verse ?? null,
            });
          }}
        />
        {/* Menu header: na layer (como search/history) — microinteração de abertura */}
        {!compactToolsMenu || isPassageBarPanelCompactTopbar()
          ? renderToolsPopover()
          : null}
        {showCreateCard ? renderVerseActionsSheet() : null}
        {/* Roda de cor: folha por cima do painel (título na topbar, ações na faixa). */}
        <CircularColorEditor
          open={showCreateCard && colorEditorOpen}
          initialHex={pickerColor}
          theme={uiTheme}
          onConfirm={onColorEditorConfirm}
          mode={selectionHasMark ? "edit" : "apply"}
          onRemove={onColorEditorRemove}
        />
        <BibleShareSheet
          open={shareSheetOpen}
          layoutRootRef={readerRef}
          mode={shareMode}
          refLabel={shareRefLabel}
          verseText={shareVerseText}
          usfm={shareUsfm}
          verseCard={shareVerseCard}
          planTitle={
            planReading?.planShareTitle?.trim() ||
            planReading?.planName?.trim() ||
            ""
          }
          planDescription={planReading?.planDescription ?? ""}
          planMeta={planReading?.planMeta ?? ""}
          planId={planReading?.planShareId ?? null}
        />
      </div>
      {aiStudyAllowed &&
      showCreateCard &&
      !colorEditorOpen &&
      !verseHubOpen &&
      verseActionsTab !== "refs" &&
      selectedVerses.length ? (
        /* Barra única da IA, fixa sobre o navbar (abas Verset e Étude):
           enviar abre/continua a conversa na aba « Étude ». */
        <StudyAskBar
          className="is-floating"
          onSubmit={(question, editOf) => {
            studyAskIdRef.current += 1;
            setStudyAsk({
              id: studyAskIdRef.current,
              scope: studyChapterScope(bookId, chapterId),
              question,
              ...(editOf != null ? { editOf } : {}),
            });
            setVerseHubOpen(false);
            setVerseActionsTab("study");
          }}
          busy={studyGeneration.generating}
          onStop={() => {
            if (studyScopeKey) stopStudyGeneration(studyScopeKey);
          }}
          edit={studyGeneration.edit}
          draft={studyGeneration.draft}
          onCancelEdit={() => {
            if (studyScopeKey) cancelStudyEdit(studyScopeKey);
          }}
          /* O mesmo estilo de resposta do ecrã IA, à vista (sem estado escondido). */
          modeSwitch={<AiModeSwitch />}
          /* Chip 1 « Expliquer »: análise do original (prompt no servidor). */
          starter={
            studyStarted
              ? undefined
              : {
                  label: t("study.ai.chip.explain"),
                  icon: "menu_book",
                  onSelect: () => {
                    studyAskIdRef.current += 1;
                    setStudyAsk({
                      id: studyAskIdRef.current,
                      scope: studyChapterScope(bookId, chapterId),
                      question: "",
                      intent: "explain",
                    });
                    setVerseHubOpen(false);
                    setVerseActionsTab("study");
                  },
                }
          }
        />
      ) : null}
      {showCreateCard && !colorEditorOpen ? (
        <VerseTabsHub
          open={verseHubOpen}
          onOpenChange={setVerseHubOpen}
          active={verseActionsTab}
          onSelect={setVerseActionsTab}
          labels={{
            verse: t("verse.tabVerse"),
            refs: t("verse.tabRefs"),
            study: t("verse.tabStudy"),
          }}
          navLabel={t("verse.actions")}
          closeLabel={t("common.close")}
          hiddenTabs={aiStudyAllowed ? undefined : HIDDEN_AI_TABS}
        />
      ) : null}
      <div id={statusId} className="sr-only" aria-live="polite">
        {passageLiveStatusLabel({
          presentation,
          locationLabel,
          error,
          copy: { opening: t("passage.opening"), reloading: t("passage.reloading") },
        })}
      </div>

      <div
        className={`bible-yv-read-surface${
          surfaceChrome.passageInputBlocked ? " is-overlay-occluding" : ""
        }`}
        onClickCapture={(event) => {
          if (!takeOverlayDismissSwallow()) return;
          event.preventDefault();
          event.stopPropagation();
        }}
      >

        {versionNotice && !error ? (
          <div
            key={versionNotice.seq}
            className="bible-yv-error-bar bible-yv-version-notice"
            role="status"
          >
            <YvIcon name="info" className="bible-yv-error-icon" />
            <p className="bible-yv-error">
              {versionNotice.kind === "book_missing"
                ? t("bible.versionBookMissing", {
                    book: versionNotice.book,
                    version: versionNotice.version,
                    place: versionNotice.place,
                  })
                : t("bible.versionUnavailable", { version: versionNotice.version })}
            </p>
            <button
              type="button"
              className="bible-yv-version-notice-close"
              onClick={() => setVersionNotice(null)}
              aria-label={t("common.close")}
            >
              <YvIcon name="close" />
            </button>
          </div>
        ) : null}
        {/* O gate de download substitui a barra só quando aparece (sem texto);
            com o texto do capítulo ainda no ecrã, o erro fica na barra. */}
        {error && !showOfflineChapterGateUi ? (
          <div className="bible-yv-error-bar" role="alert" aria-live="assertive">
            <YvIcon name="info" className="bible-yv-error-icon" />
            <p className="bible-yv-error" id={error ? `${statusId}-error` : undefined}>
              {error}
            </p>
            <button
              type="button"
              className="bible-yv-error-retry"
              onClick={() => retryChapter(bookId, chapterId)}
              disabled={presentation.inFlight || pickerOpen}
              aria-describedby={`${statusId}-error`}
            >
              <YvIcon name="sync" className="bible-yv-error-retry-icon" />
              {t("common.retry")}
            </button>
          </div>
        ) : null}

        <article
        ref={passageScrollRef}
        className={`bible-passage${entryFadeIn ? " is-entry-fade" : ""}${
          hasHero ? " is-hero-chapter" : ""
        }`}
        aria-busy={presentation.ariaBusy || undefined}
        aria-hidden={surfaceChrome.passageInputBlocked || undefined}
        inert={surfaceChrome.passageInputBlocked || undefined}
        onClick={() => {
          /* Consome o toque que fechou um overlay (não abre nada por trás). */
          takeOverlayDismissSwallow();
        }}
      >
        {heroRendered && bookHero ? (
          <figure
            className={`bible-passage-hero${heroPhase === "leaving" ? " is-leaving" : ""}${
              heroLoadedSrc === bookHero.src ? " is-loaded" : ""
            }`}
            aria-hidden="true"
            onAnimationEnd={(event) => {
              // Só o fim do recolher (não a entrada da imagem, que borbulha).
              if (event.target === event.currentTarget) onHeroLeaveEnd();
            }}
          >
            {/* key: ao mudar de categoria a nova imagem entra com a mesma animação. */}
            <img
              key={bookHero.src}
              ref={(el) => {
                /* Já em cache/descodificada: sem esperar pelo evento load. */
                if (el?.complete && el.naturalWidth > 0) setHeroLoadedSrc(bookHero.src);
              }}
              src={bookHero.src}
              alt=""
              decoding="async"
              fetchPriority="high"
              draggable={false}
              style={{ objectPosition: bookHero.focus }}
              onLoad={() => setHeroLoadedSrc(bookHero.src)}
            />
          </figure>
        ) : null}

        {renderChapterHeader()}

        {showOfflineChapterGateUi ? (
          <BibleOfflineChapterGate
            onDownload={() => void toggleOfflineBible()}
            offlineBusy={offlineBusy}
            progress={offlineProgress}
            needsReconnect={
              typeof navigator !== "undefined" &&
              navigator.onLine === false &&
              !versionOfflineReady
            }
          />
        ) : passage?.verses?.length ? (
          <div
            lang={textLang}
            className={[
              "bible-verses",
              entryFadeIn ? "is-entry-fade" : "",
              !entryFadeIn && passageFadeIn ? "is-chapter-fade" : "",
              selection?.length ? "is-dimming" : "",
              !selection?.length &&
              focusDimActive &&
              ((planReading && onPlanStep) || highlightVerse != null)
                ? "is-passage-focus"
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {passage.verses.map((verse, index, verses) => {
              /* `hasSelection` só conta com intervalo de deep link (inDeeplink);
               * sem ele passa sempre false — selecionar/fechar não re-renderiza
               * os N versículos, só os que mudam. */
              const selected = selectedVerseSet.has(verse.number);
              const hasSelection = selectedVerseSet.size > 0;
              const isFocus = hasSelection
                ? highlightVerse === verse.number
                : rangeStart != null
                  ? verse.number === rangeStart
                  : highlightVerse === verse.number;
              return (
                <BibleVerseButton
                  key={verse.number}
                  verse={verse}
                  selected={selected}
                  selectionEdge={selectionEdgeClassFromSet(
                    selectedVerseSet,
                    verse.number,
                  )}
                  hasSelection={deeplinkRangeActive && hasSelection}
                  isFocus={isFocus}
                  isRangeAnchor={isFocus}
                  focusVerseLo={focusVerseLo}
                  focusVerseHi={focusVerseHi}
                  deeplinkEnabled={deeplinkEnabled}
                  planRangeActive={planRangeActive}
                  planVerseRangeFull={planVerseRangeFull}
                  planVerses={planVerses}
                  uiTheme={uiTheme}
                  hasFlashcard={chapterCardVerses.has(verse.number)}
                  trailingGap={index < verses.length - 1}
                  highlightRef={highlightRef}
                  onSelect={selectVerse}
                />
              );
            })}
          </div>
        ) : passage?.content ? (
          <p className="bible-text" lang={textLang}>
            {passage.content}
          </p>
        ) : !presentation.inFlight && !isUsfmBookId(bookId) ? (
          <p className="bible-yv-muted">{t("passage.empty")}</p>
        ) : null}
        {!showOfflineChapterGateUi &&
        (passage?.verses?.length || passage?.content)
          ? renderChapterEndNext()
          : null}
      </article>
      </div>

      {/* ≡ flutuante = gatilho do menu na leitura: mesmo escopo dos ‹ › e ▶.
        * Com uma jornada aberta, o retorno vive no topbar (placement header). */}
      {compactToolsMenu && !isPassageBarPanelCompactTopbar() && readingControlsShown
        ? renderTopToolsMenu("float")
        : null}

      {planReading ? (
        /* Progresso do plano inteiro: filete no bordo superior do navbar. */
        <div
          className="bible-plan-progress"
          role="progressbar"
          aria-label={t("plan.progressLabel")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(planReading.planProgress * 100)}
          style={{ ["--plan-progress" as string]: planReading.planProgress.toFixed(4) }}
        />
      ) : null}

      <div
        className={`bible-chapter-fabs${showCreateCard ? " is-over-verse-sheet" : ""}${
          bottomScope === "verse_panel" && !colorEditorOpen ? " has-mid" : ""
        }`}
      >
        {bottomScope === "verse_panel" ? (
          colorEditorOpen ? null : renderVerseActionFabs()
        ) : markSkipsShown ? (
          renderMarkSkipFabs()
        ) : historySkipsShown ? (
          renderHistorySkipFabs()
        ) : (
          <>
            {renderChapterFab(-1, chapterFabsHidden)}
            {renderChapterFab(1, chapterFabsHidden)}
          </>
        )}
      </div>

      {(() => {
        const compactDock = compactViewport || narrowChrome;
        return (
          <footer
            className={`bible-yv-dock${
              audioPlaying ? " is-playing" : ""
            }${compactDock ? " is-floating" : ""} is-play-only`}
            aria-label={t("bible.audioPlayer")}
          >
            <BibleAudioFloat
              hasAudio={canPlayBookAudio}
              playing={audioPlaying}
              busy={audioBusy}
              duration={audioDuration}
              onTogglePlay={() => handleAudioTransport()}
              onSeek={(seconds) => seekAudio(seconds)}
            />
          </footer>
        );
      })()}

      <SearchBooksModal
        open={bookSearchOpen}
        onClose={() => closeOverlay()}
        books={books}
        versionId={textVersion}
        onPick={({ usfm, chapter }) => {
          closeOverlay();
          void loadChapter(usfm, String(chapter), null);
        }}
      />

    </section>
  );
}
