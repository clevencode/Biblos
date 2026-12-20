/**
 * Lista de trocas pergunta → resposta da IA, partilhada pela aba « Étude » do
 * leitor e pelo ecrã de conversa da secção IA: a pergunta fica sempre
 * visível (tocar abre Copier / Modifier); depois espera (skeleton), texto a
 * chegar em streaming, erro por código, ou resposta com as referências
 * citadas clicáveis (abrem uma pré-visualização rápida do versículo, com
 * « Ouvrir dans la Bible »), citações das Escrituras num bloco à parte
 * (recolhidas acima de 5 linhas) e, no fim, a versão usada + aviso IA. Texto já escrito nunca desaparece:
 * parada a meio → fica com « Réponse interrompue »; falha a meio (rede) →
 * fica com « Réponse incomplète » + erro + « Réessayer »; nova tentativa →
 * o texto anterior fica (esbatido) até chegar o novo. Ligação lenta →
 * aviso de demora sem cancelar. Com `anchors`, cada troca tem um id
 * para o sumário (`threadOutline`: só as perguntas). Cada troca é gravada
 * no histórico logo no pedido (mergeWithLive junta o guardado com o que se está a gerar).
 * Cada troca é memoizada: durante o streaming só a última re-renderiza.
 */
import {
  Fragment,
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { bibleVersionTitle } from "../../../bible/bibleVersions";
import type { UiCopyKey } from "../../../i18n/uiCopy";
import type {
  StudyErrorCode,
  StudyPlanLink,
  StudyTurn,
  VerseStudyAnswer,
} from "../domain/types";
import {
  canContinue,
  isStudyIntent,
  type StudyIntent,
} from "../domain/studyIntent";
import { cleanSuggestions } from "../domain/memoryTags";
import {
  isRemotePending,
  type StudyExchangeRecord,
} from "../data/conversationStore";
import { deviceId, liveOf, ownPartial } from "../data/liveGenerations";
import { StudyLoading } from "./StudyLoading";
import { YvIcon } from "../../../components/YvIcon";
import type { VoiceLanguage } from "../domain/voiceText";
import { useUserPlans } from "../../reading-plans/data/userPlanStore";
import { requestOpenPlan } from "../../reading-plans/data/openPlanRequest";
import { AnswerAudio } from "./AnswerAudio";
import {
  answerSpeechKey,
  playAnswerFrom,
  useAnswerSpeech,
} from "./answerSpeech";
import { splitCitations } from "../domain/citations";
import {
  answerFromText,
  headingIcon,
  scriptureQuote,
  sectionHeading,
} from "../domain/answerText";
import { splitCertainty, type CertaintyLevel } from "../domain/certainty";
import { ScriptureQuote } from "./ScriptureQuote";
import { useBlockDoubleTap, useReadingFollow } from "./useReadingFollow";
import { withRef } from "../domain/contextNodes";
import { exchangeVerses } from "../domain/studyScope";

/**
 * Uma troca da conversa: `pending` (à espera do 1.º texto) → `streaming`
 * (texto parcial em `answer`) → `done` (também parada com texto:
 * `answer.stopped`). `stopped` = parada antes de qualquer texto.
 * `remote` = a gerar noutro aparelho (com o texto que já chegou de lá);
 * deixa de o ser quando a geração lá acaba ou deixa de dar sinal.
 */
export type Exchange = {
  id: number;
  /** Troca gravada no histórico (desde o pedido); sem `key`: não gravada (demo). */
  key?: string;
  question: string;
  status: "pending" | "streaming" | "remote" | "error" | "stopped" | "done";
  /**
   * Texto já escrito. Em `error` = resposta incompleta (fica, com o erro);
   * em `pending` = parcial da tentativa anterior (fica até chegar texto novo).
   */
  answer?: VerseStudyAnswer;
  code?: StudyErrorCode;
  /** Sem texto novo há algum tempo: aviso de demora (não cancela). */
  slow?: boolean;
  /**
   * À espera antes de (re)enviar: sem rede (parte quando ela volta) ou nova
   * tentativa automática marcada para `until`. « Parar » cancela.
   */
  wait?: { reason: "offline" } | { reason: "retry"; until: number };
  /** Erro com `Retry-After` do servidor: a partir de quando tentar (ms). */
  retryAt?: number;
  /** Pedido guiado (chips): « Réessayer » repete-o igual. */
  intent?: StudyIntent;
  /** « Continuer » em curso: o texto já escrito fica e a suite junta-se. */
  continuing?: boolean;
  /** Conversa de capítulo: versículos da pergunta e o seu rótulo. */
  verses?: number[];
  ref?: string;
};

/** Mensagem por tipo de falha (FR/HT). */
const STUDY_ERROR_COPY: Record<StudyErrorCode, UiCopyKey> = {
  unavailable: "study.ai.err.unavailable",
  busy: "study.ai.err.busy",
  rate_limited: "study.ai.err.rateLimited",
  invalid: "study.ai.err.invalid",
  network: "study.ai.err.network",
  forbidden: "study.ai.err.forbidden",
  failed: "study.ai.error",
};

/** Etiqueta de certeza (« [Débattu] » da IA) na língua do leitor. */
const CERTAINTY_COPY: Record<CertaintyLevel, { label: UiCopyKey; hint: UiCopyKey }> = {
  clear: { label: "study.ai.certainty.clear", hint: "study.ai.certainty.clearHint" },
  debated: { label: "study.ai.certainty.debated", hint: "study.ai.certainty.debatedHint" },
  undefined: { label: "study.ai.certainty.undefined", hint: "study.ai.certainty.undefinedHint" },
};

/** Chave da troca guardada (as antigas, sem `key`, pela posição). */
const recordKey = (record: StudyExchangeRecord, index: number) =>
  record.key ?? `i${index}`;

/** Troca guardada → estado na UI (pedido sem resposta = interrompido). */
function exchangeFromRecord(
  record: StudyExchangeRecord,
  index: number,
  id: number,
): Exchange {
  const base = {
    id,
    key: recordKey(record, index),
    question: record.question,
    ...(isStudyIntent(record.intent) ? { intent: record.intent } : {}),
    ...(exchangeVerses(record.verses) ? { verses: exchangeVerses(record.verses) } : {}),
    ...(typeof record.ref === "string" && record.ref ? { ref: record.ref.slice(0, 80) } : {}),
  };
  if (record.status === "error")
    return {
      ...base,
      status: "error",
      code: record.code ?? "failed",
      ...(record.retryAt ? { retryAt: record.retryAt } : {}),
      ...(record.answer ? { answer: record.answer } : {}),
    };
  /* A gerar noutro aparelho (sinal de vida recente): « en cours », sem
     « Réessayer » — a resposta chega pela sync. */
  /* Texto já escrito: o do canal ao vivo (outro aparelho) ou a última
     parcial deste aparelho (app fechada a meio). */
  const liveText =
    (record.by && record.by !== deviceId()
      ? liveOf(record.by, record.key)?.text
      : ownPartial(record.key)) ?? undefined;
  if (isRemotePending(record)) {
    const text = liveText ?? record.answer?.text;
    return {
      ...base,
      status: "remote",
      ...(text ? { answer: answerFromText(text, false) } : {}),
    };
  }
  /* « pending » sem geração viva com texto já escrito: interrompida. */
  if (record.status === "pending" && liveText && liveText.length > (record.answer?.text.length ?? 0))
    return { ...base, status: "done", answer: answerFromText(liveText, true) };
  /* Com texto: completa, ou parcial (parada / nova tentativa por acabar). */
  if (record.answer) return { ...base, status: "done", answer: record.answer };
  /* « pending » guardado e sem geração viva: a app fechou ou o pedido
     perdeu-se — « Réponse interrompue » com « Réessayer ». */
  return { ...base, status: "stopped" };
}

/**
 * Trocas guardadas → trocas da UI. Ids negativos: nunca colidem com os das
 * perguntas novas (contador a partir de 0).
 */
export function exchangesFromRecords(
  records: readonly StudyExchangeRecord[],
): Exchange[] {
  return records.map((record, index) =>
    exchangeFromRecord(record, index, index - records.length),
  );
}

const isLive = (item: Exchange) =>
  item.status === "pending" || item.status === "streaming";

/**
 * Histórico (fonte de verdade) + conversa no ecrã: as trocas a gerar neste
 * momento ficam como estão (texto em streaming); as outras seguem o guardado
 * (apagadas, editadas, respondidas noutro aparelho). Trocas não gravadas
 * (demonstração) ficam no fim.
 */
export function mergeWithLive(
  records: readonly StudyExchangeRecord[],
  live: readonly Exchange[],
): Exchange[] {
  const byKey = new Map(
    live.flatMap((item) => (item.key ? [[item.key, item] as const] : [])),
  );
  let nextId = Math.min(0, ...live.map((item) => item.id)) - 1;
  const merged = records.map((record, index) => {
    const current = byKey.get(recordKey(record, index));
    if (current && isLive(current)) return current;
    return exchangeFromRecord(record, index, current?.id ?? nextId--);
  });
  return [...merged, ...live.filter((item) => !item.key)];
}

/** Contexto enviado à IA: trocas já respondidas, por ordem. */
export function answeredTurns(thread: readonly Exchange[]): StudyTurn[] {
  return thread.flatMap((item) =>
    item.status === "done" && item.answer
      ? [
          {
            question: withRef(item.question, item.ref),
            answer: item.answer.text,
            ...(item.intent ? { intent: item.intent } : {}),
          },
        ]
      : [],
  );
}

/** Próximo id livre para uma pergunta nova. */
export function nextExchangeId(thread: readonly Exchange[]): number {
  return thread.reduce((max, item) => Math.max(max, item.id + 1), 0);
}

/**
 * Editar a pergunta `exchangeId`: ela e as seguintes saem da conversa.
 * `keepRecords` = trocas guardadas que ficam no histórico.
 */
export function threadBefore(thread: readonly Exchange[], exchangeId: number) {
  const index = thread.findIndex((item) => item.id === exchangeId);
  const kept = index < 0 ? [...thread] : thread.slice(0, index);
  return {
    kept,
    keepRecords: kept.filter((item) => item.key).length,
  };
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* WebView sem Clipboard API: seleção + execCommand. */
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;opacity:0;pointer-events:none";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

export const exchangeAnchor = (prefix: string, exchangeId: number) =>
  `${prefix}-x${exchangeId}`;

/** Entrada do sumário: só a pergunta (o título do pedido). */
export type OutlineEntry = {
  exchangeId: number;
  question: string;
  /** Tamanho da resposta (caracteres): largura do traço na barra lateral. */
  size: number;
};

/**
 * Sumário da conversa: uma entrada por pergunta, pela ordem — os títulos
 * internos das respostas não entram (navega-se entre pedidos).
 */
export function threadOutline(thread: readonly Exchange[]): OutlineEntry[] {
  return thread.map((item) => ({
    exchangeId: item.id,
    question: item.question,
    size: item.answer?.text.length ?? 0,
  }));
}

/** « 45 s » / « 3 min » (arredondado para cima). */
export function waitLabel(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : `${Math.ceil(seconds / 60)} min`;
}

/**
 * Mensagem do erro; com `Retry-After` (limite/ocupado) ainda no futuro, diz
 * quanto falta (calculado agora: também ao reabrir a conversa).
 */
export function errorText(
  item: Pick<Exchange, "code" | "retryAt">,
  t: (key: UiCopyKey, vars?: Record<string, string>) => string,
  now = Date.now(),
): string {
  const seconds = item.retryAt ? Math.ceil((item.retryAt - now) / 1000) : 0;
  if (seconds > 0 && (item.code === "rate_limited" || item.code === "busy")) {
    return t("study.ai.err.retryIn", { time: waitLabel(seconds) });
  }
  return t(STUDY_ERROR_COPY[item.code ?? "failed"]);
}

type Props = {
  thread: readonly Exchange[];
  onOpenRef: (usfm: string) => void;
  /** Troca falhada ou parada sem texto → pergunta outra vez. */
  onRetry: (exchange: Exchange) => void;
  /** « Modifier » na pergunta: leva-a para a barra, para reenviar. */
  onEdit: (exchange: Exchange) => void;
  /**
   * « Continuer » na última resposta cortada (longa, parada ou falha a
   * meio): a suite junta-se à mesma resposta.
   */
  onContinue?: (exchange: Exchange) => void;
  /** Prefixo dos ids das âncoras das perguntas (sumário / barra lateral). */
  anchors?: string;
  /** Versão bíblica da conversa (pré-visualização e rodapé da resposta). */
  versionId?: string;
  /** « Écouter » nas respostas (voz da IA), na língua pedida ao TTS. */
  voice?: VoiceLanguage | null;
  /** Início de nó de contexto: divisor por cima da troca (chave → texto). */
  dividers?: ReadonlyMap<string, string>;
  /** Nó novo ainda vazio: divisor no fim do fio. */
  trailingDivider?: string;
  /** Pill de sugestão tocada (fim da última resposta) → pergunta nova. */
  onSuggest?: (question: string) => void;
  /** Sugestão fixa à frente das da IA (ex. « Paraphraser » após o chip 1). */
  leadChip?: FollowUpChip | null;
};

export type FollowUpChip = { label: string; icon: string; onSelect: () => void };

/** Paráfrase já coberta (fixa ou feita): a sugestão equivalente da IA sai. */
const PARAPHRASE_LIKE = /paraphras|parafraz/i;

/**
 * Pills no fim da conversa: só depois da última resposta completa — a fixa
 * (se houver) e as perguntas sugeridas pela IA para essa resposta.
 */
function FollowUps({
  last,
  onSuggest,
  leadChip,
}: {
  last: Exchange | undefined;
  onSuggest?: (question: string) => void;
  leadChip?: FollowUpChip | null;
}) {
  const { t } = useUiLocale();
  const complete =
    last?.status === "done" && last.answer && !last.answer.stopped && !last.answer.truncated;
  if (!complete) return null;
  /* Já parafraseado (ou com a fixa): a sugestão de parafrasear sai. */
  const paraphrased =
    last.intent === "paraphrase" || last.intent === "explain_paraphrase";
  const suggestions = onSuggest
    ? cleanSuggestions(last.answer?.suggestions).filter(
        (text) => !(leadChip || paraphrased) || !PARAPHRASE_LIKE.test(text),
      )
    : [];
  if (!leadChip && !suggestions.length) return null;
  return (
    <div className="ai-study-followups" role="group" aria-label={t("study.ai.followUps")}>
      {leadChip ? (
        <button type="button" className="ai-study-chip" onClick={leadChip.onSelect}>
          <YvIcon name={leadChip.icon} opsz={20} />
          {leadChip.label}
        </button>
      ) : null}
      {suggestions.map((text) => (
        <button
          key={text}
          type="button"
          className="ai-study-chip is-suggestion"
          onClick={() => onSuggest?.(text)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** Divisor discreto entre nós de contexto (o histórico fica visível). */
function NodeDividerItem({ label }: { label: string }) {
  return (
    <li className="ai-study-node-break" role="separator" aria-label={label}>
      <span>{label}</span>
    </li>
  );
}

/** Versículos da pergunta seguinte (conversa de capítulo). */
function PassageMarkItem({ label }: { label: string }) {
  return (
    <li className="ai-study-passage-mark">
      <YvIcon name="menu_book" />
      <span>{label}</span>
    </li>
  );
}

type ItemProps = Omit<
  Props,
  "thread" | "onOpenRef" | "dividers" | "trailingDivider"
> & {
  item: Exchange;
  latest: boolean;
  /** Referência tocada (no texto ou chip) → abre no leitor (com retorno). */
  onOpenRef: (usfm: string) => void;
};

/** Pergunta: tocar abre o menu Copier / Modifier (padrão das apps de chat). */
function QuestionPill({
  item,
  onEdit,
}: {
  item: Exchange;
  onEdit: (exchange: Exchange) => void;
}) {
  const { t } = useUiLocale();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
      setOpen(false);
    }, 900);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div ref={rootRef} className={`ai-study-question-wrap${open ? " is-open" : ""}`}>
      <button
        type="button"
        className="ai-study-question"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {item.question}
      </button>
      {open ? (
        <div className="ai-study-question-menu" role="menu" aria-label={t("study.ai.questionActions")}>
          <button
            type="button"
            role="menuitem"
            className="ai-study-question-action"
            onClick={() => {
              void copyText(item.question).then(setCopied);
            }}
          >
            <YvIcon name={copied ? "check" : "content_copy"} opsz={20} />
            {copied ? t("study.ai.copied") : t("study.ai.copy")}
          </button>
          {/* A gerar noutro aparelho: editar aqui cortaria essa resposta. */}
          {item.status === "remote" ? null : (
            <button
              type="button"
              role="menuitem"
              className="ai-study-question-action"
              onClick={() => {
                setOpen(false);
                onEdit(item);
              }}
            >
              <YvIcon name="edit" opsz={20} />
              {t("study.ai.edit")}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}

const ExchangeItem = memo(
  forwardRef<HTMLLIElement, ItemProps>(function ExchangeItem(
    { item, latest, anchors, versionId, onOpenRef, onRetry, onEdit, onContinue, voice },
    ref,
  ) {
    const { t } = useUiLocale();
    const answer = item.answer;
    /* Leitura em voz alta: destaca o parágrafo lido e segue-o no scroll. */
    const answerRef = useRef<HTMLDivElement>(null);
    const speechKey = answerSpeechKey(anchors, item.id);
    const { phase: speechPhase } = useAnswerSpeech(speechKey);
    /* A ser lida (também enquanto ainda é escrita, na leitura automática). */
    const speaking = Boolean(voice && answer) && speechPhase !== "idle";
    useReadingFollow(answerRef, speechKey, speaking);
    /* Sem leitura: duplo toque num bloco liga o áudio a partir dele. */
    const answerText = answer?.text ?? "";
    const startFrom = useCallback(
      (paragraph: number) => {
        if (voice && answerText) playAnswerFrom(speechKey, answerText, voice, paragraph);
      },
      [voice, answerText, speechKey],
    );
    useBlockDoubleTap(answerRef, Boolean(voice) && !speaking && item.status === "done", startFrom);
    /* A ser lida: cada bloco é um ponto de salto do áudio (toque / Enter). */
    const seekable = speaking ? { tabIndex: 0, title: t("voice.blockHint") } : undefined;
    /* Só na última troca: continuar uma antiga baralharia a conversa. */
    const continueButton =
      latest && onContinue && canContinue(item) ? (
        <button
          type="button"
          className="ai-study-retry is-continue"
          onClick={() => onContinue(item)}
        >
          <YvIcon name="play_arrow" opsz={20} />
          {t("study.ai.continue")}
        </button>
      ) : null;
    const streaming = item.status === "streaming";
    const remote = item.status === "remote";
    const remoteNote = (
      <p className="ai-study-muted ai-study-remote" role="status">
        <span className="ai-study-remote-dot" aria-hidden="true" />
        {t("study.ai.remote")}
      </p>
    );

    /* Texto com as referências citadas clicáveis (→ Bíblia, direto) e as
       etiquetas de certeza (« [Débattu] ») como etiquetas na língua do leitor. */
    const withCitations = (text: string): ReactNode[] =>
      splitCitations(text, answer?.refs ?? []).flatMap((segment, j) =>
        segment.kind === "ref" ? (
          <button
            key={j}
            type="button"
            className="ai-study-cite"
            onClick={() => onOpenRef(segment.usfm)}
          >
            {segment.text}
          </button>
        ) : (
          splitCertainty(segment.text).map((part, k) =>
            part.kind === "certainty" ? (
              <span key={`${j}-${k}`} className="ai-certainty-wrap">
                <span
                  className={`ai-certainty is-${part.level}`}
                  title={t(CERTAINTY_COPY[part.level].hint)}
                >
                  {t(CERTAINTY_COPY[part.level].label)}
                </span>
                {part.trail}
              </span>
            ) : (
              part.text
            ),
          )
        ),
      );

    return (
      <li
        ref={ref}
        id={anchors ? exchangeAnchor(anchors, item.id) : undefined}
        className={`ai-study-exchange${latest ? " is-latest" : ""}`}
      >
        <QuestionPill item={item} onEdit={onEdit} />
        {answer ? (
          <div
            ref={answerRef}
            className={`ai-study-answer${streaming ? " is-streaming" : ""}${
              speaking ? " is-seekable" : ""
            }${
              remote ? " is-remote" : ""
            }${
              item.status === "pending" ? " is-retrying" : ""
            }`}
          >
            {answer.text.split(/\n{2,}/).map((paragraph, i) => {
              /* Citação das Escrituras: bloco à parte (recolhe > 5 linhas). */
              const quote = scriptureQuote(paragraph);
              if (quote) {
                return (
                  <ScriptureQuote key={i} text={quote} speechIndex={i} seekable={seekable}>
                    {withCitations(quote)}
                  </ScriptureQuote>
                );
              }
              const heading = sectionHeading(paragraph);
              if (heading) {
                const icon = headingIcon(paragraph);
                return (
                  <p key={i} className="ai-study-heading" data-speech={i} {...seekable}>
                    {icon ? (
                      <span className="ai-study-heading-icon" aria-hidden="true">
                        {icon}
                      </span>
                    ) : null}
                    {withCitations(heading)}
                  </p>
                );
              }
              return (
                <p key={i} data-speech={i} {...seekable}>
                  {withCitations(paragraph)}
                </p>
              );
            })}
            {remote ? (
              remoteNote
            ) : item.status === "pending" ? (
              <p className="ai-study-muted ai-study-status" role="status">
                {t(item.continuing ? "study.ai.continuing" : "study.ai.retrying")}
              </p>
            ) : streaming && item.slow ? (
              <p className="ai-study-muted ai-study-status" role="status">
                {t("study.ai.slow")}
              </p>
            ) : item.status === "error" ? (
              <div className="ai-study-error is-partial" role="alert">
                <p className="ai-study-muted">
                  {t("study.ai.partial", {
                    reason: errorText(item, t),
                  })}
                </p>
                {item.code === "forbidden" ? null : (
                  <button
                    type="button"
                    className="ai-study-retry"
                    onClick={() => onRetry(item)}
                  >
                    <YvIcon name="sync" opsz={20} />
                    {t("study.ai.retry")}
                  </button>
                )}
                {continueButton}
              </div>
            ) : answer.stopped ? (
              <div className="ai-study-cut">
                <p className="ai-study-muted ai-study-stopped">{t("study.ai.stopped")}</p>
                {continueButton}
              </div>
            ) : item.status === "done" && answer.truncated ? (
              <div className="ai-study-cut">
                <p className="ai-study-muted ai-study-stopped">{t("study.ai.truncated")}</p>
                {continueButton}
              </div>
            ) : null}
            {item.status === "done" && answer.refs.length ? (
              <ul className="ai-study-refs">
                {answer.refs.map((ref) => (
                  <li key={ref.usfm}>
                    <button
                      type="button"
                      className="ai-study-ref"
                      onClick={() => onOpenRef(ref.usfm)}
                    >
                      {ref.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {item.status === "done" && planLink(answer.plan) ? (
              <PlanCreatedCard link={planLink(answer.plan)!} />
            ) : null}
            {item.status === "done" || speaking ? (
              <div className="ai-study-answer-foot">
                {voice ? (
                  <AnswerAudio
                    speechKey={speechKey}
                    text={answer.text}
                    language={voice}
                    complete={item.status === "done"}
                    title={item.question}
                    reference={item.ref}
                  />
                ) : null}
                {item.status === "done" ? (
                  <p className="ai-study-meta">
                    {t("study.ai.meta", {
                      version: bibleVersionTitle(versionId ?? "s21"),
                    })}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : remote ? (
          remoteNote
        ) : item.status === "pending" ? (
          /* Depois de uma espera (rede, nova tentativa) as etapas recomeçam. */
          <StudyLoading
            key={item.wait ? item.wait.reason : "run"}
            slow={item.slow}
            wait={item.wait}
          />
        ) : item.status === "error" || item.status === "stopped" ? (
          <div className="ai-study-error" role={item.status === "error" ? "alert" : undefined}>
            <p className="ai-study-muted">
              {item.status === "stopped"
                ? t("study.ai.stopped")
                : errorText(item, t)}
            </p>
            {/* Sem acesso, repetir não adianta. */}
            {item.code === "forbidden" ? null : (
              <button
                type="button"
                className="ai-study-retry"
                onClick={() => onRetry(item)}
              >
                <YvIcon name="sync" opsz={20} />
                {t("study.ai.retry")}
              </button>
            )}
          </div>
        ) : null}
      </li>
    );
  }),
);

/** Ligação ao plano criado (dados da sync: só a forma esperada). */
function planLink(value: unknown): StudyPlanLink | null {
  const v = value as Partial<StudyPlanLink> | null;
  return v &&
    typeof v.id === "string" &&
    v.id.startsWith("ai-") &&
    typeof v.title === "string" &&
    typeof v.count === "number" &&
    typeof v.stages === "number"
    ? (v as StudyPlanLink)
    : null;
}

/**
 * Plano de leitura criado por esta resposta: cartão com título, tamanho e
 * « Ouvrir le plan » (separador Plans, nesse plano). Apagado entretanto →
 * só o aviso.
 */
function PlanCreatedCard({ link }: { link: StudyPlanLink }) {
  const { t } = useUiLocale();
  const plans = useUserPlans();
  const exists = plans.some((plan) => plan.id === link.id);
  return (
    <div className={`ai-study-plan${exists ? "" : " is-gone"}`} role="group" aria-label={t("study.ai.planCreated")}>
      <span className="ai-study-plan-icon" aria-hidden="true">
        <YvIcon name="menu_book" opsz={20} />
      </span>
      <span className="ai-study-plan-body">
        <span className="ai-study-plan-kicker">{t("study.ai.planCreated")}</span>
        <span className="ai-study-plan-title">{link.title}</span>
        <span className="ai-study-plan-meta">
          {exists
            ? [
                t("study.ai.planMeta", { count: link.count }),
                link.stages > 1 ? t("study.ai.planStages", { stages: link.stages }) : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : t("study.ai.planGone")}
        </span>
      </span>
      {exists ? (
        <button
          type="button"
          className="ai-study-plan-open"
          onClick={() => requestOpenPlan(link.id)}
        >
          {t("study.ai.planOpen")}
        </button>
      ) : null}
    </div>
  );
}

/** `ref` aponta para a última troca (a pergunta nova sobe ao topo). */
export const StudyThread = forwardRef<HTMLLIElement, Props>(
  function StudyThread(
    {
      thread,
      anchors,
      versionId,
      onOpenRef,
      onRetry,
      onEdit,
      dividers,
      trailingDivider,
      onSuggest,
      leadChip,
      onContinue,
      voice,
    },
    lastRef,
  ) {
    /* Leitores de ecrã: aria-busy durante o streaming adia o anúncio para a
       resposta completa (não palavra a palavra). */
    const streaming = thread.some((item) => item.status === "streaming");
    /* Estável para o memo das trocas (o pai pode recriar `onOpenRef`). */
    const openRefLatest = useRef(onOpenRef);
    useEffect(() => {
      openRefLatest.current = onOpenRef;
    });
    const openRef = useCallback(
      (usfm: string) => openRefLatest.current(usfm),
      [],
    );
    return (
      <>
      <ol className="ai-study-thread" aria-live="polite" aria-busy={streaming || undefined}>
        {thread.map((item, index) => {
          const latest = index === thread.length - 1;
          const divider = item.key ? dividers?.get(item.key) : undefined;
          /* Conversa de capítulo: marca dos versículos quando mudam. */
          const passage =
            item.ref && item.ref !== thread[index - 1]?.ref ? item.ref : undefined;
          return (
            <Fragment key={item.id}>
              {divider ? <NodeDividerItem label={divider} /> : null}
              {passage ? <PassageMarkItem label={passage} /> : null}
              <ExchangeItem
                ref={latest ? lastRef : undefined}
                item={item}
                latest={latest}
                anchors={anchors}
                versionId={versionId}
                onOpenRef={openRef}
                onRetry={onRetry}
                onEdit={onEdit}
                onContinue={onContinue}
                voice={voice}
              />
            </Fragment>
          );
        })}
        {trailingDivider ? <NodeDividerItem label={trailingDivider} /> : null}
      </ol>
      <FollowUps
        last={thread[thread.length - 1]}
        onSuggest={onSuggest}
        leadChip={leadChip}
      />
      </>
    );
  },
);
