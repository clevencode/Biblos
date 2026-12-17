/**
 * Seletor do estilo das respostas, por cima da barra de pergunta (à
 * direita): « Étude » (estudo profundo), « Naturel » (meditativo) ou
 * « Sermon » (narrativo). Controlo segmentado só com texto (os três cabem em
 * ecrãs estreitos); tocar não rouba o foco ao campo. A escolha vale para as
 * perguntas seguintes e fica guardada no aparelho — no ecrã IA e na aba
 * Étude do leitor (o mesmo estilo nos dois, sempre à vista).
 * Teclado (padrão WAI-ARIA « radio group »): uma só paragem de Tab (a opção
 * escolhida); setas mudam a escolha, Home/End vão às pontas.
 */
import type { KeyboardEvent } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";
import {
  AI_CHAT_MODES,
  setAiChatMode,
  useAiChatMode,
  type AiChatMode,
} from "../data/aiChatMode";

const MODE_COPY: Record<AiChatMode, { label: UiCopyKey; hint: UiCopyKey }> = {
  study: { label: "aiChat.mode.study", hint: "aiChat.mode.studyHint" },
  natural: { label: "aiChat.mode.natural", hint: "aiChat.mode.naturalHint" },
  sermon: { label: "aiChat.mode.sermon", hint: "aiChat.mode.sermonHint" },
};

export function AiModeSwitch() {
  const { t } = useUiLocale();
  const mode = useAiChatMode();
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = AI_CHAT_MODES.indexOf(mode);
    const last = AI_CHAT_MODES.length - 1;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? (index + 1) % AI_CHAT_MODES.length
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? (index + last) % AI_CHAT_MODES.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : -1;
    if (next < 0) return;
    event.preventDefault();
    setAiChatMode(AI_CHAT_MODES[next]!);
    event.currentTarget
      .querySelectorAll<HTMLButtonElement>("[role=radio]")
      [next]?.focus();
  };
  return (
    <div
      className="ai-mode-switch"
      role="radiogroup"
      aria-label={t("aiChat.mode.label")}
      onKeyDown={onKeyDown}
    >
      {AI_CHAT_MODES.map((option) => {
        const copy = MODE_COPY[option];
        const on = option === mode;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            title={t(copy.hint)}
            className={`ai-mode-switch-option${on ? " is-on" : ""}`}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => setAiChatMode(option)}
          >
            {t(copy.label)}
          </button>
        );
      })}
    </div>
  );
}
