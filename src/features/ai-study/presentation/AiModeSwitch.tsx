/**
 * Seletor do modo das respostas, por cima da barra de pergunta (à direita):
 * « Étude » (estudo profundo) ou « Conversation » (conversa meditativa
 * natural). Controlo segmentado; tocar não rouba o foco ao campo. A escolha
 * vale para as perguntas seguintes e fica guardada no aparelho.
 */
import { YvIcon } from "../../../components/YvIcon";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import type { UiCopyKey } from "../../../i18n/uiCopy";
import {
  AI_CHAT_MODES,
  setAiChatMode,
  useAiChatMode,
  type AiChatMode,
} from "../data/aiChatMode";

const MODE_COPY: Record<
  AiChatMode,
  { icon: string; label: UiCopyKey; hint: UiCopyKey }
> = {
  study: {
    icon: "menu_book",
    label: "aiChat.mode.study",
    hint: "aiChat.mode.studyHint",
  },
  conversation: {
    icon: "chat",
    label: "aiChat.mode.conversation",
    hint: "aiChat.mode.conversationHint",
  },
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
            <YvIcon name={copy.icon} filled={on} opsz={20} />
            {t(copy.label)}
          </button>
        );
      })}
    </div>
  );
}
