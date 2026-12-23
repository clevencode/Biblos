/**
 * Escolha em lista do editor de texto em estatuto (fontes; título e
 * marcadores): modal ao centro com ✓ na opção atual. Tocar numa escolhe;
 * ✕ ou tocar fora fecham sem mudar (Escape / voltar: no editor). Setas,
 * Início e Fim percorrem a lista; Tab fica dentro do modal.
 * `children`: controlos próprios entre o cabeçalho e a lista.
 */
import { useEffect, useId, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useUiLocale } from "../i18n/UiLocaleContext";
import { YvIcon } from "./YvIcon";

export type StatusListOption<T extends string> = {
  id: T;
  label: string;
  /** Sinal à esquerda do nome (decorativo). */
  sign?: string;
  style?: CSSProperties;
};

type Props<T extends string> = {
  title: string;
  /** Nome da lista para leitores de ecrã, se não for o do modal. */
  listLabel?: string;
  options: readonly StatusListOption<T>[];
  value: T;
  onPick: (id: T) => void;
  onClose: () => void;
  children?: ReactNode;
};

export function StatusListModal<T extends string>({
  title,
  listLabel,
  options,
  value,
  onPick,
  onClose,
  children,
}: Props<T>) {
  const { t } = useUiLocale();
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement>(null);

  const find = (selector: string) =>
    Array.from(cardRef.current?.querySelectorAll<HTMLButtonElement>(selector) ?? []);

  /* Foco na opção atual ao abrir. */
  useEffect(() => {
    cardRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
  }, []);

  function onKeyDown(e: KeyboardEvent) {
    const move = (all: HTMLButtonElement[], to: number) => {
      e.preventDefault();
      all[(to + all.length) % all.length]?.focus();
    };
    const active = document.activeElement as HTMLButtonElement;
    if (e.key === "Tab") {
      const stops = find('button:not([tabindex="-1"])');
      /* Opção focada pelas setas: conta como a paragem da lista. */
      const at = stops.indexOf(active) >= 0 ? stops.indexOf(active) : stops.length - 1;
      move(stops, at + (e.shiftKey ? -1 : 1));
      return;
    }
    const all = find("[role=option]");
    const at = all.indexOf(active);
    if (at < 0) return;
    if (e.key === "ArrowDown") move(all, at + 1);
    else if (e.key === "ArrowUp") move(all, at - 1);
    else if (e.key === "Home") move(all, 0);
    else if (e.key === "End") move(all, all.length - 1);
  }

  return (
    <div
      className="status-list-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={onKeyDown}
    >
      <div ref={cardRef} className="status-list-card" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="status-list-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="status-list-close" aria-label={t("status.close")} onClick={onClose}>
            <YvIcon name="close" opsz={24} />
          </button>
        </header>
        <div className="status-list-body">
          {children}
          <div className="status-list" role="listbox" aria-label={listLabel ?? title}>
            {options.map((option) => {
              const on = option.id === value;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="option"
                  aria-selected={on}
                  tabIndex={on ? 0 : -1}
                  className="status-list-option"
                  onClick={() => onPick(option.id)}
                >
                  {option.sign != null ? (
                    <span className="status-list-sign" aria-hidden="true">
                      {option.sign}
                    </span>
                  ) : null}
                  <span className="status-list-name" style={option.style}>
                    {option.label}
                  </span>
                  {on ? <YvIcon name="check" opsz={24} /> : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
