/**
 * Abas do painel do versículo (Verset / Référence) com o MESMO hub da navbar
 * da Bíblia (AppShellNav): pill à esquerda com a aba ativa; ao tocar abre a
 * pilha de opções e o pill vira « × ». Classes .mode-tabs* partilhadas.
 */
import { useEffect, useId, useState, type CSSProperties, type KeyboardEvent } from "react";
import { RadialUiBackdrop } from "./RadialUiBackdrop";
import { YvIcon } from "./YvIcon";
import { CONVEX_HUB_SIZE_PX } from "../ui/convexNavMetrics";
import type { BiblosIconName } from "../icons/registry";

export type VerseTab = "verse" | "refs";

type VerseTabsHubProps = {
  active: VerseTab;
  onSelect: (tab: VerseTab) => void;
  labels: Record<VerseTab, string>;
  navLabel: string;
  closeLabel: string;
};

const TABS: readonly { id: VerseTab; icon: BiblosIconName }[] = [
  { id: "verse", icon: "menu_book" },
  { id: "refs", icon: "format_list_numbered" },
];

export function VerseTabsHub({ active, onSelect, labels, navLabel, closeLabel }: VerseTabsHubProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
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
      <RadialUiBackdrop isOpen={open} onClose={() => setOpen(false)} closeLabel={closeLabel} />
      <nav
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
              onClick={() => setOpen((v) => !v)}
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
