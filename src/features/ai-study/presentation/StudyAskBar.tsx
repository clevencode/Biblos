/**
 * Barra de pergunta da IA: pill (999) com campo e envio circular.
 * Usada flutuante sobre o navbar (versículo selecionado) e na aba « Étude ».
 */
import { useId, useState, type FormEvent } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { YvIcon } from "../../../components/YvIcon";

type Props = {
  onSubmit: (question: string) => void;
  busy?: boolean;
  className?: string;
};

export function StudyAskBar({ onSubmit, busy = false, className = "" }: Props) {
  const { t } = useUiLocale();
  const inputId = useId();
  const [question, setQuestion] = useState("");
  const q = question.trim();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!q || busy) return;
    onSubmit(q);
    setQuestion("");
  }

  return (
    <form className={`ai-study-ask-bar ${className}`.trim()} onSubmit={submit}>
      <label htmlFor={inputId} className="sr-only">
        {t("study.ai.askLabel")}
      </label>
      <input
        id={inputId}
        type="text"
        enterKeyHint="send"
        autoComplete="off"
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        placeholder={t("study.ai.askPlaceholder")}
      />
      <button
        type="submit"
        className="ai-study-send"
        disabled={!q || busy}
        aria-label={busy ? t("study.ai.asking") : t("study.ai.ask")}
      >
        <YvIcon name="arrow_forward" />
      </button>
    </form>
  );
}
