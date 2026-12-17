/**
 * Seletor do estilo das respostas, por cima da barra de pergunta (à
 * direita): « Étude » (estudo profundo), « Naturel » (meditativo) ou
 * « Sermon » (narrativo). Controlo segmentado só com texto (os três cabem em
 * ecrãs estreitos); tocar não rouba o foco ao campo. A escolha vale para as
 * perguntas seguintes e fica guardada no aparelho.
 */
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
  return (
    <div
      className="ai-mode-switch"
      role="radiogroup"
      aria-label={t("aiChat.mode.label")}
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
