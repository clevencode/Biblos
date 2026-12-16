/**
 * Barra de pergunta da IA: pill (999) com campo e envio circular — fixa sobre
 * o navbar nas abas Verset e Étude do leitor, e no fundo do ecrã de conversa
 * da secção IA. Comportamento de campo de chat:
 * - tocar em qualquer ponto da pill foca o campo;
 * - Enter envia, Esc limpa (e, se vazio, sai do campo);
 * - ao enviar, o teclado fecha para a resposta ficar à vista;
 * - focar não altera o resto do layout (`data-keyboard-inplace`);
 * - durante a resposta, o envio vira « parar » (■) — padrão das apps de chat;
 * - « Modifier » numa pergunta traz o texto para aqui (faixa « Modifier la
 *   question ✕ »); reenviar substitui essa troca e as seguintes;
 * - pedido falhado: a pergunta volta ao campo (corrigir ou reenviar);
 * - `starter`: chip por cima da barra que inicia a conversa (« Expliquer »),
 *   escondido enquanto se escreve, se edita, se cita ou a resposta está a ser escrita;
 * - « Demander à propos » (texto selecionado na conversa): o excerto fica
 *   numa faixa « citação ✕ » por cima; pode-se enviar sem escrever nada;
 * - ditado (🎤, com `voice`): campo vazio → o envio vira microfone; a gravar,
 *   a pill mostra « ● 0:07 » com ✕ (descartar) e ✓ (terminar); o texto
 *   transcrito entra no campo para rever antes de enviar.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { YvIcon } from "../../../components/YvIcon";
import type { StudyDraft, StudyEditDraft } from "../data/studyGeneration";
import {
  MAX_QUESTION_CHARS,
  QUOTED_QUESTION_MAX,
} from "../domain/selectionAsk";
import {
  appendDictation,
  formatElapsed,
  voiceErrorKey,
  type VoiceLanguage,
} from "../domain/voiceText";
import { useDictation } from "./useDictation";
import { stopAnswerSpeech } from "./answerSpeech";

type Props = {
  /** `editOf` = troca a substituir (pergunta modificada). */
  onSubmit: (question: string, editOf?: number) => void;
  className?: string;
  /** Texto do campo vazio (por defeito, o da pergunta sobre a seleção). */
  placeholder?: string;
  /** Resposta a ser escrita: o envio vira « parar ». */
  busy?: boolean;
  onStop?: () => void;
  /** Pergunta em edição (vem do menu da pergunta). */
  edit?: StudyEditDraft | null;
  onCancelEdit?: () => void;
  /** Pergunta de um pedido que falhou: volta ao campo (se estiver vazio). */
  draft?: StudyDraft | null;
  /** Chip que inicia a conversa (prompt guiado). */
  starter?: { label: string; icon: string; onSelect: () => void };
  /** Excerto citado (« Demander à propos »): o pai compõe o pedido. */
  quote?: string | null;
  onClearQuote?: () => void;
  /** Ditado (🎤) ligado, na língua pedida ao STT. */
  voice?: VoiceLanguage | null;
};

export function StudyAskBar({
  onSubmit,
  className = "",
  placeholder,
  busy = false,
  onStop,
  edit = null,
  onCancelEdit,
  draft = null,
  starter,
  quote = null,
  onClearQuote,
  voice = null,
}: Props) {
  const { t } = useUiLocale();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [question, setQuestion] = useState("");
  const q = question.trim();
  /* A editar pode-se reenviar mesmo com uma resposta a ser escrita (pára-a). */
  const showStop = busy && !edit;
  /* A editar, a citação não conta (a faixa « Modifier » tem prioridade). */
  const quoted = edit ? null : quote;
  const canSend = (Boolean(q) || Boolean(quoted)) && !showStop;
  const dictation = useDictation(voice ?? "auto", (text) =>
    setQuestion((current) => appendDictation(current, text)),
  );
  const dictating =
    dictation.phase === "recording" || dictation.phase === "transcribing";
  /* Campo vazio: o envio vira microfone (padrão das apps de chat). */
  const showMic = Boolean(voice) && !q && !quoted && !showStop;

  /* « Modifier »: o texto da pergunta entra no campo, com o cursor no fim. */
  useEffect(() => {
    if (!edit) return;
    setQuestion(edit.text);
    const input = inputRef.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      const end = input.value.length;
      input.setSelectionRange(end, end);
    });
  }, [edit]);

  /* Citação nova: o campo recebe o foco para a pergunta. */
  useEffect(() => {
    if (quote) inputRef.current?.focus({ preventScroll: true });
  }, [quote]);

  /* Pedido falhou: o texto volta ao campo, sem abrir o teclado (o que o
     leitor estiver a escrever não é substituído). */
  const restoredRef = useRef<string | null>(null);
  useEffect(() => {
    if (!draft) return;
    setQuestion((current) => {
      if (current.trim()) return current;
      restoredRef.current = draft.text;
      return draft.text;
    });
  }, [draft]);
  /* « Réessayer » na conversa recomeçou o pedido: o texto reposto sai. */
  useEffect(() => {
    if (!busy || restoredRef.current == null) return;
    const restored = restoredRef.current;
    restoredRef.current = null;
    setQuestion((current) => (current === restored ? "" : current));
  }, [busy]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSend) return;
    onSubmit(q, edit?.exchangeId);
    setQuestion("");
    inputRef.current?.blur();
  }

  function cancelEdit() {
    setQuestion("");
    onCancelEdit?.();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Escape") return;
    /* Esc é do campo: não fecha a folha do versículo por baixo. */
    event.stopPropagation();
    if (edit) cancelEdit();
    else if (question) setQuestion("");
    else if (quoted) onClearQuote?.();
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
      className={`ai-study-ask-bar${edit ? " is-editing" : ""}${
        dictating ? " is-dictating" : ""
      } ${className}`.trim()}
      onSubmit={submit}
      onPointerDown={onBarPointerDown}
      /* Focar não mexe no layout à volta (keyboardInsets). */
      data-keyboard-inplace=""
    >
      {starter && !edit && !quoted && !busy && !question ? (
        <button
          type="button"
          className="ai-study-chip ai-study-ask-starter"
          /* Não abre o teclado: o pedido vai direto. */
          onPointerDown={(event) => event.preventDefault()}
          onClick={starter.onSelect}
        >
          <YvIcon name={starter.icon} opsz={20} />
          {starter.label}
        </button>
      ) : null}
      {edit ? (
        <div className="ai-study-ask-edit">
          <YvIcon name="edit" opsz={20} />
          <span>{t("study.ai.editing")}</span>
          <button
            type="button"
            className="ai-study-ask-edit-cancel"
            aria-label={t("study.ai.cancelEdit")}
            title={t("study.ai.cancelEdit")}
            onPointerDown={(event) => event.preventDefault()}
            onClick={cancelEdit}
          >
            <YvIcon name="close" opsz={20} />
          </button>
        </div>
      ) : null}
      {quoted ? (
        <div className="ai-study-ask-edit ai-study-ask-quote">
          <YvIcon name="sparkle" filled opsz={20} />
          <span className="ai-study-ask-quote-text">« {quoted} »</span>
          <button
            type="button"
            className="ai-study-ask-edit-cancel"
            aria-label={t("aiChat.quoteRemove")}
            title={t("aiChat.quoteRemove")}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => onClearQuote?.()}
          >
            <YvIcon name="close" opsz={20} />
          </button>
        </div>
      ) : null}
      {dictating ? (
        <>
          <button
            type="button"
            className="ai-study-dictation-cancel"
            aria-label={t("voice.cancelDictation")}
            title={t("voice.cancelDictation")}
            onPointerDown={(event) => event.preventDefault()}
            onClick={dictation.cancel}
          >
            <YvIcon name="close" opsz={20} />
          </button>
          <p className="ai-study-dictation" role="status">
            {dictation.phase === "recording" ? (
              <>
                <span className="ai-study-dictation-dot" aria-hidden="true" />
                <span className="ai-study-dictation-time">
                  {formatElapsed(dictation.elapsed)}
                </span>
                {t("voice.listening")}
              </>
            ) : (
              <>
                <span
                  className="ai-study-dictation-spinner"
                  aria-hidden="true"
                />
                {t("voice.transcribing")}
              </>
            )}
          </p>
          {dictation.phase === "recording" ? (
            <button
              type="button"
              className="ai-study-send"
              aria-label={t("voice.stopDictation")}
              title={t("voice.stopDictation")}
              onPointerDown={(event) => event.preventDefault()}
              onClick={dictation.stop}
            >
              <YvIcon name="check" />
            </button>
          ) : null}
        </>
      ) : (
        <>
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
            maxLength={quoted ? QUOTED_QUESTION_MAX : MAX_QUESTION_CHARS}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={
              dictation.error
                ? t(voiceErrorKey(dictation.error))
                : quoted
                  ? t("aiChat.askAboutPlaceholder")
                  : (placeholder ?? t("study.ai.askPlaceholder"))
            }
          />
          {showMic ? (
            <button
              type="button"
              className="ai-study-send is-mic"
              aria-label={t("voice.dictate")}
              title={t("voice.dictate")}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => {
                /* Ditar enquanto uma resposta é lida: o microfone ouviria a voz. */
                stopAnswerSpeech();
                void dictation.start();
              }}
            >
              <YvIcon name="mic" />
            </button>
          ) : showStop ? (
            <button
              type="button"
              className="ai-study-send is-stop"
              aria-label={t("study.ai.stop")}
              title={t("study.ai.stop")}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => onStop?.()}
            >
              <YvIcon name="stop" filled />
            </button>
          ) : (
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
          )}
        </>
      )}
    </form>
  );
}
