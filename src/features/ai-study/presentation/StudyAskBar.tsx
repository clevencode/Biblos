/**
 * Barra de pergunta da IA: pill (999) com campo e envio circular — fixa sobre
 * o navbar nas abas Verset e Étude do leitor, e no fundo do ecrã de conversa
 * da secção IA. Comportamento de campo de chat:
 * - tocar em qualquer ponto da pill foca o campo;
 * - Enter envia, Esc limpa (e, se vazio, sai do campo);
 * - ao enviar, o teclado fecha para a resposta ficar à vista;
 * - focar não altera o resto do layout (`data-keyboard-inplace`).
 */
import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { YvIcon } from "../../../components/YvIcon";

/** Limite da pergunta (contrato com o serviço; evita colagens enormes). */
const MAX_QUESTION_CHARS = 500;

type Props = {
  onSubmit: (question: string) => void;
  className?: string;
  /** Texto do campo vazio (por defeito, o da pergunta sobre a seleção). */
  placeholder?: string;
};

export function StudyAskBar({ onSubmit, className = "", placeholder }: Props) {
  const { t } = useUiLocale();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [question, setQuestion] = useState("");
  const q = question.trim();
  const canSend = Boolean(q);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSend) return;
    onSubmit(q);
    setQuestion("");
    inputRef.current?.blur();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Escape") return;
    /* Esc é do campo: não fecha a folha do versículo por baixo. */
    event.stopPropagation();
    if (question) setQuestion("");
    else event.currentTarget.blur();
  }

  /* Pill inteira é alvo de toque: foca o campo (exceto no botão de envio). */
  function onBarPointerDown(event: PointerEvent<HTMLFormElement>) {
    const target = event.target as HTMLElement;
    if (target.closest("input, button")) return;
    event.preventDefault();
    inputRef.current?.focus();
  }

  return (
    <form
      className={`ai-study-ask-bar ${className}`.trim()}
      onSubmit={submit}
      onPointerDown={onBarPointerDown}
      /* Focar não mexe no layout à volta (keyboardInsets). */
      data-keyboard-inplace=""
    >
      <label htmlFor={inputId} className="sr-only">
        {t("study.ai.askLabel")}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        inputMode="text"
        enterKeyHint="send"
        autoComplete="off"
        autoCapitalize="sentences"
        autoCorrect="on"
        spellCheck
        maxLength={MAX_QUESTION_CHARS}
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder ?? t("study.ai.askPlaceholder")}
      />
      <button
        type="submit"
        className="ai-study-send"
        disabled={!canSend}
        aria-label={t("study.ai.ask")}
        /* Não roubar o foco ao campo: o teclado não pisca antes de enviar. */
        onPointerDown={(event) => event.preventDefault()}
      >
        <YvIcon name="arrow_forward" />
      </button>
    </form>
  );
}
