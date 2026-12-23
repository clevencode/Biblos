import type { IconComponent } from "@coolicons/react/line/round";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Bell,
  BellDot,
  Book,
  Bookmark,
  BookmarkMinus,
  ChatCircleDots,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleInfo,
  Close,
  CloudOff,
  Copy,
  Download,
  Eye,
  EyeOff,
  Fullscreen,
  FullscreenExit,
  Highlighter,
  History,
  ListOrdered,
  Menu,
  Monitor,
  Moon,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Reload,
  Search,
  Settings,
  Share,
  SkipBack,
  SkipForward,
  Sun,
  SunMoon,
  Trash,
  UnfoldLess,
  UnfoldMore,
  User,
  ZoomIn,
  ZoomOut,
  Pencil,
  Square,
  Layers,
  Bulb,
  Sparkle,
  Microphone,
  VolumeHigh,
  VolumeLow,
  Film,
  Text,
  TextAlignCenter,
  TextAlignLeft,
  TextAlignRight,
} from "@coolicons/react/line/round";
import {
  BellDot as BellDotFill,
  Book as BookFill,
  Bookmark as BookmarkFill,
  ChatCircleDots as ChatCircleDotsFill,
  CircleCheck as CircleCheckFill,
  ListOrdered as ListOrderedFill,
  Pause as PauseFill,
  Square as SquareFill,
  Layers as LayersFill,
  Play as PlayFill,
  Sparkle as SparkleFill,
  Microphone as MicrophoneFill,
  VolumeHigh as VolumeHighFill,
} from "@coolicons/react/fill/round";

/** Nomes estáveis usados no app (legado Material ligature → coolicons). */
export type BiblosIconName =
  | "close"
  | "content_copy"
  | "ios_share"
  | "chevron_left"
  | "chevron_right"
  | "keyboard_arrow_down"
  | "menu"
  | "menu_book"
  | "format_list_numbered"
  | "skip_previous"
  | "skip_next"
  | "search"
  | "light_mode"
  | "dark_mode"
  | "routine"
  | "check_circle"
  | "download"
  | "history"
  | "style"
  | "bookmark"
  | "bookmark_remove"
  | "pause"
  | "stop"
  | "edit"
  | "play_arrow"
  | "check"
  | "person"
  | "settings"
  | "delete"
  | "sync"
  | "notifications"
  | "notifications_active"
  | "desktop_windows"
  | "cloud_off"
  | "visibility"
  | "visibility_off"
  | "fullscreen"
  | "fullscreen_exit"
  | "unfold_more"
  | "unfold_less"
  | "arrow_forward"
  | "info"
  | "zoom_in"
  | "zoom_out"
  | "chat"
  | "archive"
  | "unarchive"
  | "more_horiz"
  | "add"
  | "cards"
  | "hint"
  | "sparkle"
  | "mic"
  | "volume_up"
  | "volume_down"
  | "movie"
  | "text_fields"
  | "text_align_center"
  | "text_align_left"
  | "text_align_right";

type IconEntry = {
  line: IconComponent;
  /** Quando `filled` no wrapper, prefere este glifo (estilo fill). */
  fill?: IconComponent;
};

export const ICON_REGISTRY: Record<BiblosIconName, IconEntry> = {
  close: { line: Close },
  content_copy: { line: Copy },
  ios_share: { line: Share },
  chevron_left: { line: ChevronLeft },
  chevron_right: { line: ChevronRight },
  keyboard_arrow_down: { line: ChevronDown },
  menu: { line: Menu },
  menu_book: { line: Book, fill: BookFill },
  format_list_numbered: { line: ListOrdered, fill: ListOrderedFill },
  skip_previous: { line: SkipBack },
  skip_next: { line: SkipForward },
  search: { line: Search },
  light_mode: { line: Sun },
  dark_mode: { line: Moon },
  routine: { line: SunMoon },
  check_circle: { line: CircleCheck, fill: CircleCheckFill },
  download: { line: Download },
  history: { line: History },
  style: { line: Highlighter },
  bookmark: { line: Bookmark, fill: BookmarkFill },
  bookmark_remove: { line: BookmarkMinus },
  pause: { line: Pause, fill: PauseFill },
  stop: { line: Square, fill: SquareFill },
  edit: { line: Pencil },
  play_arrow: { line: Play, fill: PlayFill },
  check: { line: Check },
  person: { line: User },
  settings: { line: Settings },
  delete: { line: Trash },
  sync: { line: Reload },
  notifications: { line: Bell, fill: BellDotFill },
  notifications_active: { line: BellDot, fill: BellDotFill },
  desktop_windows: { line: Monitor },
  cloud_off: { line: CloudOff },
  visibility: { line: Eye },
  visibility_off: { line: EyeOff },
  fullscreen: { line: Fullscreen },
  fullscreen_exit: { line: FullscreenExit },
  /** Chevrons up-down (expandir) / down-up (recolher). */
  unfold_more: { line: UnfoldMore },
  unfold_less: { line: UnfoldLess },
  arrow_forward: { line: ArrowRight },
  info: { line: CircleInfo },
  zoom_in: { line: ZoomIn },
  zoom_out: { line: ZoomOut },
  chat: { line: ChatCircleDots, fill: ChatCircleDotsFill },
  archive: { line: Archive },
  unarchive: { line: ArchiveRestore },
  more_horiz: { line: MoreHorizontal },
  add: { line: Plus },
  cards: { line: Layers, fill: LayersFill },
  hint: { line: Bulb },
  /** IA (botão flutuante do ecrã Bíblia). */
  sparkle: { line: Sparkle, fill: SparkleFill },
  mic: { line: Microphone, fill: MicrophoneFill },
  volume_up: { line: VolumeHigh, fill: VolumeHighFill },
  volume_down: { line: VolumeLow },
  /** Vídeo-letra da resposta da IA. */
  movie: { line: Film },
  /** Texto em estatuto (folha Partager). */
  text_fields: { line: Text },
  text_align_center: { line: TextAlignCenter },
  text_align_left: { line: TextAlignLeft },
  text_align_right: { line: TextAlignRight },
};

export function isBiblosIconName(name: string): name is BiblosIconName {
  return Object.prototype.hasOwnProperty.call(ICON_REGISTRY, name);
}
