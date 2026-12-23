import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { CONVEX_HUB_SIZE_PX } from "../ui/convexNavMetrics";
import { ModeTabIcon } from "./ModeTabIcon";
import { YvIcon } from "./YvIcon";
import { SHELL_TABS, type ShellOverlay, type ShellTab } from "../shellNav";
import {
  clearShellRadialOpen,
  setShellRadialOpen,
  subscribeShellRadial,
} from "../shellRadial";
import { useUiLocale } from "../i18n/UiLocaleContext";
import { useReaderFullscreen } from "../hooks/useReaderFullscreen";
import { useDismissOnOutsidePress } from "../hooks/useDismissOnOutsidePress";

type AppShellNavProps = {
  active: ShellTab;
  onSelect: (tab: ShellTab) => void;
  immersiveHidden?: boolean;
  /** Ecrã por cima das abas (conta, IA, admin) — hub mostra-o quando aberto. */
  overlay?: ShellOverlay | null;
  /** Overlays no menu, por ordem (IA e admin já filtrados pelo acesso). */
  overlays?: readonly ShellOverlay[];
  onToggleOverlay?: (overlay: ShellOverlay) => void;
  /** Microinteração ao abrir uma tela a partir do menu. */
  onOpenScreen?: () => void;
};

type RadialDest = ShellTab | ShellOverlay;

type RadialItem = {
  id: RadialDest;
  labelKey:
    | "shell.plan"
    | "shell.bible"
    | "shell.profile"
    | "shell.ai"
    | "shell.cards"
    | "shell.status"
    | "shell.admin";
  panelId: string;
};

const OVERLAY_ITEMS: Record<ShellOverlay, RadialItem> = {
  account: { id: "account", labelKey: "shell.profile", panelId: "panel-account" },
  ai: { id: "ai", labelKey: "shell.ai", panelId: "panel-ai" },
  cards: { id: "cards", labelKey: "shell.cards", panelId: "panel-cards" },
  status: { id: "status", labelKey: "shell.status", panelId: "panel-status" },
  admin: { id: "admin", labelKey: "shell.admin", panelId: "panel-admin" },
};

/** Ícone de cada overlay no menu (abas usam ModeTabIcon). */
const OVERLAY_ICONS: Record<ShellOverlay, string> = {
  account: "person",
  ai: "chat",
  cards: "cards",
  status: "text_fields",
  admin: "settings",
};

function isOverlay(id: RadialDest): id is ShellOverlay {
  return id in OVERLAY_ITEMS;
}

function shellTabItem(
  tab: (typeof SHELL_TABS)[number],
): RadialItem {
  return {
    id: tab.id,
    labelKey: tab.labelKey,
    panelId: `panel-${tab.id}`,
  };
}

export function AppShellNav({
  active,
  onSelect,
  immersiveHidden = false,
  overlay = null,
  overlays = [],
  onToggleOverlay,
  onOpenScreen,
}: AppShellNavProps) {
  const { t } = useUiLocale();
  const rootId = useId();
  const menuId = `${rootId}-menu`;
  const hubRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);

  const hubDest: RadialDest = overlay ?? active;
  const hubLabel = overlay
    ? t(OVERLAY_ITEMS[overlay].labelKey)
    : t(
        SHELL_TABS.find((item) => item.id === active)?.labelKey ??
          "shell.bible",
      );

  /**
   * Fluxo a partir do X (hub): Bible → Plan → IA → Profile → Admin.
   * DOM = Bible…Admin; CSS column-reverse põe Bible junto ao X.
   */
  const stackItems = useMemo(() => {
    const tabs = SHELL_TABS.map(shellTabItem);
    return onToggleOverlay
      ? [...tabs, ...overlays.map((id) => OVERLAY_ITEMS[id])]
      : tabs;
  }, [overlays, onToggleOverlay]);

  useEffect(() => {
    setShellRadialOpen(open);
  }, [open]);

  /** Back stack / Esc pode fechar via setShellRadialOpen(false). */
  useEffect(() => {
    return subscribeShellRadial((radialOpen) => {
      if (!radialOpen) setOpen(false);
    });
  }, []);

  useEffect(() => {
    return () => clearShellRadialOpen();
  }, []);

  useEffect(() => {
    if (!open) return;
    hubRef.current?.focus({ preventScroll: true });
  }, [open]);

  /* Toque fora fecha a pilha (sem backdrop); na topbar a ação segue. */
  const closeStack = useCallback(() => setOpen(false), []);
  useDismissOnOutsidePress(open, navRef, closeStack);

  function onStackKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!open) return;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const ids = stackItems.map((item) => item.id);
    if (!ids.length) return;
    const focused = document.activeElement?.id?.replace(/^shell-dest-/, "") as
      | RadialDest
      | undefined;
    const index = Math.max(0, focused ? ids.indexOf(focused) : 0);
    /* column-reverse: índice 0 (Bible) junto ao X; ArrowUp sobe para Plan/Profile. */
    const delta = event.key === "ArrowUp" ? 1 : -1;
    const next = ids[(index + delta + ids.length) % ids.length]!;
    document.getElementById(`shell-dest-${next}`)?.focus();
  }

  function selectDest(id: RadialDest) {
    setOpen(false);
    if (id === hubDest) return;
    onOpenScreen?.();
    if (isOverlay(id)) {
      onToggleOverlay?.(id);
      return;
    }
    onSelect(id);
  }

  function renderDestIcon(id: RadialDest, activeIcon: boolean) {
    if (isOverlay(id)) {
      return (
        <YvIcon
          name={OVERLAY_ICONS[id]}
          filled={activeIcon && id === "ai"}
          className={`mode-tab-icon${activeIcon ? " is-active" : ""}`}
        />
      );
    }
    return <ModeTabIcon name={id} active={activeIcon} />;
  }

  const overlayOpen = overlay !== null;
  const fullscreen = useReaderFullscreen(hubDest === "bible");
  /* Ecrã inteiro (e play do leitor) ficam visíveis com a pilha aberta. */
  const showFullscreen = hubDest === "bible";
  const fullscreenLabel = fullscreen.active
    ? t("shell.exitFullscreen")
    : t("shell.fullscreen");
  /* Teclado físico (desktop) → menciona Esc; toque → só o botão. */
  const fullscreenHint = t(
    typeof window !== "undefined" &&
      window.matchMedia?.("(hover: hover) and (pointer: fine)").matches
      ? "shell.fullscreenHintKeys"
      : "shell.fullscreenHintTouch",
  );
  const [hintBefore, hintAfter = ""] = fullscreenHint.split("{icon}");

  return (
    <>
      <nav
        ref={navRef}
        className={`mode-tabs is-hub-pill${open ? " is-open" : ""}${
          immersiveHidden ? " is-immersive-hidden" : ""
        }${overlayOpen ? " is-account-open" : ""}${
          overlay === "admin" ? " is-admin-open" : ""
        }${fullscreen.active ? " is-reader-fullscreen" : ""}`}
        id={rootId}
        aria-label={t("shell.nav")}
        data-immersive-hidden={immersiveHidden ? "true" : undefined}
        style={
          {
            ["--mode-tabs-hub-size" as string]: `${CONVEX_HUB_SIZE_PX}px`,
          } as CSSProperties
        }
      >
        <span id="shell-label-plan" className="sr-only">
          {t("shell.plan")}
        </span>
        <span id="shell-label-bible" className="sr-only">
          {t("shell.bible")}
        </span>
        <span id="shell-label-account" className="sr-only">
          {t("shell.profile")}
        </span>
        <span id="shell-label-ai" className="sr-only">
          {t("shell.ai")}
        </span>
        <span id="shell-label-cards" className="sr-only">
          {t("shell.cards")}
        </span>
        <span id="shell-label-status" className="sr-only">
          {t("shell.status")}
        </span>
        <span id="shell-label-admin" className="sr-only">
          {t("shell.admin")}
        </span>
        <div className="mode-tabs-chrome is-hub-only">
          <div className="mode-tabs-stage">
            <div
              id={menuId}
              className="mode-tabs-arc mode-tabs-stack"
              role="menu"
              aria-label={t("shell.nav")}
              aria-hidden={!open}
              onKeyDown={onStackKey}
            >
              {stackItems.map((item, i) => {
                const label = t(item.labelKey);
                const isCurrent = item.id === hubDest;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    id={`shell-dest-${item.id}`}
                    className={`mode-tabs-item mode-tabs-stack-item${
                      isCurrent ? " is-on" : ""
                    }`}
                    style={
                      {
                        ["--stack-i" as string]: String(i),
                      } as CSSProperties
                    }
                    aria-label={label}
                    aria-current={isCurrent ? "page" : undefined}
                    title={label}
                    tabIndex={open ? 0 : -1}
                    aria-hidden={!open}
                    onClick={() => selectDest(item.id)}
                  >
                    {renderDestIcon(item.id, isCurrent)}
                    <span className="mode-tab-label">{label}</span>
                  </button>
                );
              })}
            </div>

            <button
              ref={hubRef}
              type="button"
              className="mode-tabs-hub mode-tabs-hub-pill"
              aria-expanded={open}
              aria-controls={menuId}
              aria-haspopup="menu"
              aria-current={!open ? "page" : undefined}
              aria-label={
                open ? t("common.close") : `${t("shell.nav")} · ${hubLabel}`
              }
              title={open ? t("common.close") : hubLabel}
              onClick={() => {
                setOpen((v) => !v);
              }}
            >
              {open ? (
                <YvIcon name="close" className="mode-tabs-hub-close" />
              ) : (
                <>
                  {renderDestIcon(hubDest, true)}
                  <span className="mode-tabs-hub-pill-label">{hubLabel}</span>
                </>
              )}
            </button>
          </div>

          {showFullscreen ? (
            <button
              type="button"
              className={`mode-tabs-fullscreen${
                fullscreen.active ? " is-active" : ""
              }`}
              aria-pressed={fullscreen.active}
              aria-label={fullscreenLabel}
              title={fullscreenLabel}
              onClick={fullscreen.active ? fullscreen.exit : fullscreen.enter}
            >
              {/* key: remonta o ícone → micro-animação de troca. */}
              <span
                key={fullscreen.active ? "exit" : "enter"}
                className="mode-tabs-fullscreen-icon"
              >
                <YvIcon
                  name={fullscreen.active ? "fullscreen_exit" : "fullscreen"}
                />
              </span>
            </button>
          ) : null}
        </div>
      </nav>

      {/* Aviso próprio (substitui o aviso nativo da Fullscreen API). */}
      {fullscreen.active ? (
        <div
          className={`reader-fs-hint${fullscreen.hintVisible ? " is-visible" : ""}`}
          role="status"
          aria-live="polite"
          onClick={fullscreen.hideHint}
        >
          <strong className="reader-fs-hint-title">
            {t("shell.fullscreenHintTitle")}
          </strong>
          <span className="reader-fs-hint-text">
            {hintBefore}
            <YvIcon name="fullscreen_exit" className="reader-fs-hint-icon" />
            {hintAfter}
          </span>
        </div>
      ) : null}
    </>
  );
}
