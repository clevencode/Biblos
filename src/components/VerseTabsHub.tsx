/**
 * Abas do painel do versículo (Verset / Référence / Étude) com o MESMO hub da navbar
 * da Bíblia (AppShellNav): pill à esquerda com a aba ativa; ao tocar abre a
 * pilha de opções e o pill vira « × ». Classes .mode-tabs* partilhadas.
 */
import { useCallback, useEffect, useId, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { useDismissOnOutsidePress } from "../hooks/useDismissOnOutsidePress";
import { YvIcon } from "./YvIcon";
import { CONVEX_HUB_SIZE_PX } from "../ui/convexNavMetrics";
import type { BiblosIconName } from "../icons/registry";

export type VerseTab = "verse" | "refs" | "study";

type VerseTabsHubProps = {
  /** Pilha aberta — controlada pelo leitor (pilha de voltar: Esc fecha só o hub). */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  active: VerseTab;
  onSelect: (tab: VerseTab) => void;
  labels: Record<VerseTab, string>;
  navLabel: string;
  closeLabel: string;
  /** Abas indisponíveis para o utilizador (ex. « study » sem acesso à IA). */
  hiddenTabs?: readonly VerseTab[];
};

const ALL_TABS: readonly { id: VerseTab; icon: BiblosIconName }[] = [
  { id: "verse", icon: "menu_book" },
  { id: "refs", icon: "format_list_numbered" },
  { id: "study", icon: "search" },
];

export function VerseTabsHub({
  open,
  onOpenChange,
  active,
  onSelect,
  labels,
  navLabel,
  closeLabel,
  hiddenTabs,
}: VerseTabsHubProps) {
  const menuId = useId();
  const navRef = useRef<HTMLElement>(null);
  const setOpen = onOpenChange;
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  /* Toque fora fecha a pilha (sem backdrop). */
  useDismissOnOutsidePress(open, navRef, close);
  /* « Étude » (IA) só para admin: o leitor decide via `hiddenTabs`. */
  const TABS = ALL_TABS.filter((tab) => !hiddenTabs?.includes(tab.id));
  const activeTab = TABS.find((tab) => tab.id === active) ?? TABS[0]!;

  useEffect(() => {
    if (!open) return;
    document.getElementById(`verse-tab-${active}`)?.focus();
  }, [open, active]);

  function onStackKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const ids = TABS.map((tab) => tab.id);
    const focused = document.activeElement?.id?.replace(/^verse-tab-/, "") as VerseTab | undefined;
    const index = Math.max(0, focused ? ids.indexOf(focused) : 0);
    const delta = event.key === "ArrowUp" ? 1 : -1;
    document.getElementById(`verse-tab-${ids[(index + delta + ids.length) % ids.length]}`)?.focus();
  }

  return (
    <>
      <nav
        ref={navRef}
        className={`mode-tabs is-hub-pill is-verse-tabs${open ? " is-open" : ""}`}
        aria-label={navLabel}
        style={{ ["--mode-tabs-hub-size" as string]: `${CONVEX_HUB_SIZE_PX}px` } as CSSProperties}
      >
        <div className="mode-tabs-chrome is-hub-only">
          <div className="mode-tabs-stage">
            <div
              id={menuId}
              className="mode-tabs-arc mode-tabs-stack"
              role="menu"
              aria-label={navLabel}
              aria-hidden={!open}
              onKeyDown={onStackKey}
            >
              {TABS.map((tab, i) => {
                const isCurrent = tab.id === active;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="menuitem"
                    id={`verse-tab-${tab.id}`}
                    className={`mode-tabs-item mode-tabs-stack-item${isCurrent ? " is-on" : ""}`}
                    style={{ ["--stack-i" as string]: String(i) } as CSSProperties}
                    aria-current={isCurrent ? "page" : undefined}
                    tabIndex={open ? 0 : -1}
                    aria-hidden={!open}
                    onClick={() => {
                      setOpen(false);
                      if (!isCurrent) onSelect(tab.id);
                    }}
                  >
                    <YvIcon name={tab.icon} filled={isCurrent} className={`mode-tab-icon${isCurrent ? " is-active" : ""}`} />
                    <span className="mode-tab-label">{labels[tab.id]}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="mode-tabs-hub mode-tabs-hub-pill"
              aria-expanded={open}
              aria-controls={menuId}
              aria-haspopup="menu"
              aria-label={open ? closeLabel : `${navLabel} · ${labels[active]}`}
              title={open ? closeLabel : labels[active]}
              onClick={() => setOpen(!open)}
            >
              {open ? (
                <YvIcon name="close" className="mode-tabs-hub-close" />
              ) : (
                <>
                  <YvIcon name={activeTab.icon} filled className="mode-tab-icon is-active" />
                  <span className="mode-tabs-hub-pill-label">{labels[active]}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </nav>
    </>
  );
}
