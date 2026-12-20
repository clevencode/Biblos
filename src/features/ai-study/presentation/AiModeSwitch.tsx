/**
 * Seletor do modo das respostas, por cima da barra de pergunta (à direita):
 * os 4 modos do « Guide d'étude Sola Scriptura » (Guidé, Outils, Vérifier ma
 * conclusion, Réponse directe). Nomes longos não cabem num controlo
 * segmentado a 360px: botão compacto « Guidé ▾ » que abre, para cima, uma
 * lista com o nome e uma linha de descrição de cada modo (✓ no escolhido). A
 * escolha vale para as perguntas seguintes e fica guardada no aparelho — no
 * ecrã IA e na barra do leitor.
 * - Toque / rato: não rouba o foco ao campo (o teclado do telemóvel fica).
 * - Teclado (WAI-ARIA « listbox » num botão): Enter / Espaço / ↑ / ↓ abrem
 *   com o foco no estilo escolhido; ↑ ↓ Home End movem; Enter / Espaço
 *   escolhem; Escape / Tab fecham (o foco volta ao botão).
 * - Escape, voltar do Android e toque fora fecham só a lista.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";
import { YvIcon } from "../../../components/YvIcon";
import { useBackLayer } from "../../../hooks/useBackLayer";
import {
  AI_CHAT_MODES,
  setAiChatMode,
  useAiChatMode,
  type AiChatMode,
} from "../data/aiChatMode";

const MODE_COPY: Record<AiChatMode, { label: UiCopyKey; hint: UiCopyKey }> = {
  guided: { label: "aiChat.mode.guided", hint: "aiChat.mode.guidedHint" },
  tools: { label: "aiChat.mode.tools", hint: "aiChat.mode.toolsHint" },
  check: { label: "aiChat.mode.check", hint: "aiChat.mode.checkHint" },
  direct: { label: "aiChat.mode.direct", hint: "aiChat.mode.directHint" },
};

export function AiModeSwitch() {
  const { t } = useUiLocale();
  const mode = useAiChatMode();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  function close(refocus: boolean) {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }

  function focusOption(index: number) {
    listRef.current?.querySelectorAll<HTMLElement>("[role=option]")[index]?.focus();
  }

  /* Voltar do Android: fecha só a lista. */
  useBackLayer(open, () => close(false));

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    /* Escape fecha a lista antes de qualquer camada de baixo (folha, painel). */
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      event.preventDefault();
      const inside = rootRef.current?.contains(document.activeElement);
      setOpen(false);
      if (inside) triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  function choose(option: AiChatMode, refocus: boolean) {
    setAiChatMode(option);
    close(refocus);
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    setOpen(true);
    const index = AI_CHAT_MODES.indexOf(mode);
    requestAnimationFrame(() => focusOption(index));
  }

  function onListKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const options = [...(listRef.current?.querySelectorAll<HTMLElement>("[role=option]") ?? [])];
    const index = options.indexOf(document.activeElement as HTMLElement);
    const last = options.length - 1;
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }
    const next =
      event.key === "ArrowDown"
        ? Math.min(last, index + 1)
        : event.key === "ArrowUp"
          ? Math.max(0, index - 1)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next != null) {
      event.preventDefault();
      focusOption(next);
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && index >= 0) {
      event.preventDefault();
      choose(AI_CHAT_MODES[index]!, true);
    }
  }

  return (
    <div ref={rootRef} className={`ai-mode-switch${open ? " is-open" : ""}`}>
      <button
        ref={triggerRef}
        type="button"
        className="ai-mode-switch-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${t("aiChat.mode.label")} : ${t(MODE_COPY[mode].label)}`}
        title={t(MODE_COPY[mode].hint)}
        /* Não rouba o foco ao campo (teclado do telemóvel fica aberto). */
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="ai-mode-switch-value">{t(MODE_COPY[mode].label)}</span>
        <YvIcon name="keyboard_arrow_down" opsz={20} />
      </button>
      {open ? (
        <ul
          ref={listRef}
          id={listId}
          className="ai-mode-switch-list"
          role="listbox"
          aria-label={t("aiChat.mode.label")}
          onKeyDown={onListKeyDown}
        >
          {AI_CHAT_MODES.map((option) => {
            const copy = MODE_COPY[option];
            const on = option === mode;
            return (
              <li
                key={option}
                role="option"
                aria-selected={on}
                tabIndex={-1}
                className={`ai-mode-switch-option${on ? " is-on" : ""}`}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => choose(option, false)}
              >
                <span className="ai-mode-switch-text">
                  <span className="ai-mode-switch-name">{t(copy.label)}</span>
                  <span className="ai-mode-switch-hint">{t(copy.hint)}</span>
                </span>
                {on ? <YvIcon name="check" opsz={20} /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
