/**
 * 📁 src/features/ai-study/data/cloudVerseStudyService.ts  (cliente)
 *
 * Serviço « cloud » da conversa: chama SÓ o nosso endpoint POST /api/bible-study
 * (api/bible-study.mjs), que fala com o Grok no servidor e devolve a resposta
 * em streaming (texto mostrado à medida que chega) — pergunta livre +
 * últimas trocas, ancorada no passagem selecionado (aba Étude) ou livre sobre a
 * Bíblia (secção IA). Este ficheiro não
 * conhece nem importa nenhuma chave: a XAI_API_KEY existe apenas no servidor.
 * `apiUrl()` resolve a origem de produção no APK Capacitor.
 */
import { apiUrl, readApiJson } from "../../../apiBase";
import { bibleVersionTitle } from "../../../bible/bibleVersions";
import {
  StudyServiceError,
  type StudyChatContext,
  type StudyErrorCode,
  type StudyStreamOptions,
  type StudyContextWindow,
  type StudyTurn,
  type VerseStudyAnswer,
  type VerseStudyRequest,
  type VerseStudyService,
} from "../domain/types";
import { studyReferenceLabel } from "./mockVerseStudyService";
import { AI_STUDY_DEV_OPEN, aiStudyIdToken } from "./aiStudyAccess";
import { readMemoryTags, readSuggestionTag, readTopicTag } from "../domain/memoryTags";
import { readPlanTag } from "../domain/planTag";
import { createUserPlan } from "../../reading-plans/data/userPlanStore";
import { parseRetryAfter } from "../domain/retryPolicy";
import { applyMemoryTags } from "./aiMemory";
import { buildReaderProfile } from "./readerProfile";
import { listConversations, readAiPersonalization } from "./conversationStore";
import { relatedConversation } from "../domain/relatedConversation";
import { answerFromText } from "../domain/answerText";
import { readStudyStream } from "../domain/studyStream";
import type { StudyRequestIntent } from "../domain/studyIntent";
import { readUiLocaleFromPrefs } from "../../../i18n/uiLocale";
import { NODE_MAX_MESSAGES, SUMMARY_MAX_CHARS, cleanSummary } from "../domain/contextNodes";
import { currentReadingForAi } from "../../../bible/currentReading";

/** Espelha LIMITS.verseTextMax do servidor: corta antes de enviar. */
export const VERSE_TEXT_MAX = 1500;

/**
 * Código HTTP → código da UI. 503 com `Retry-After` = ocupado (transitório);
 * 503 sem ele = IA não configurada no servidor (não adianta repetir).
 */
function codeForStatus(status: number, retryAfter?: number): StudyErrorCode {
  if (status === 401 || status === 403) return "forbidden";
  if (status === 429) return "rate_limited";
  if (status === 400 || status === 413 || status === 415) return "invalid";
  if (status === 503) return retryAfter != null ? "busy" : "unavailable";
  if (status === 502 || status === 504) return "busy";
  return "failed";
}

/** Resposta de erro → StudyServiceError com o código e o `Retry-After`. */
export async function studyErrorFromResponse(response: Response): Promise<StudyServiceError> {
  const retryAfter = parseRetryAfter(response.headers.get("retry-after"));
  const { data } = await readApiJson<{ error?: string }>(response).catch(() => ({
    data: null,
  }));
  return new StudyServiceError(
    codeForStatus(response.status, retryAfter),
    data?.error,
    retryAfter,
  );
}

/** Espelha LIMITS do servidor (pergunta e contexto da conversa). */
const QUESTION_MAX = 500;
/** Trocas por pedido: as do nó atual (≤ NODE_MAX_MESSAGES − 1). */
const HISTORY_TURNS = NODE_MAX_MESSAGES - 1;
const HISTORY_ANSWER_MAX = 800;
/** Paráfrase: a análise que a precede segue inteira (espelha LIMITS.analysisMax). */
const ANALYSIS_MAX = 4000;
/** « Continuer » : o fim da resposta cortada (espelha LIMITS.continueMax). */
const CONTINUE_MAX = 6000;

/** Passagem enviado com a pergunta (nada na conversa geral). */
type StudyPassage = {
  reference?: string;
  verseText?: string;
  versionId: string;
};

function turnsBody(turns: readonly StudyTurn[], intent?: StudyRequestIntent) {
  const kept = turns.slice(-HISTORY_TURNS);
  return kept.map((turn, index) => {
    const last = index === kept.length - 1;
    return {
      question: turn.question.slice(0, QUESTION_MAX),
      /* Continuar: vai o FIM da resposta cortada (onde a IA retoma). */
      answer:
        last && intent === "continue"
          ? turn.answer.slice(-CONTINUE_MAX)
          : turn.answer.slice(
              0,
              last && intent === "paraphrase" ? ANALYSIS_MAX : HISTORY_ANSWER_MAX,
            ),
    };
  });
}

/**
 * Conversa do outro âmbito (capítulo ↔ geral): só as últimas perguntas, com
 * a personalização ligada — influencia a resposta sem mudar o assunto.
 */
function relatedBody(passage: StudyPassage): { related?: unknown } {
  if (!readAiPersonalization()) return {};
  try {
    const related = relatedConversation(listConversations(), {
      inChapter: Boolean(passage.reference),
      readingUsfm: currentReadingForAi()?.usfm ?? null,
      now: Date.now(),
    });
    return related ? { related } : {};
  } catch {
    return {};
  }
}

/** Corpo `reading`: capítulo atual do leitor (sem o USFM interno). */
function readingBody(): { reading?: Record<string, unknown> } {
  const now = currentReadingForAi();
  if (!now) return {};
  return {
    reading: {
      reference: now.reference,
      version: now.version,
      ...(now.visible ? { visible: now.visible } : {}),
      ...(now.text ? { text: now.text } : {}),
    },
  };
}

/**
 * Pergunta + janela do nó (resumo do anterior + trocas deste), aos limites do
 * servidor. Pedido guiado (chips): a intenção e o idioma do leitor — o
 * servidor monta o prompt a partir do modelo; `question` é só o rótulo.
 */
function conversationBody(
  question: string,
  window: StudyContextWindow,
  intent?: StudyRequestIntent,
) {
  return {
    question: question.trim().slice(0, QUESTION_MAX),
    ...(window.summary ? { summary: window.summary.slice(0, SUMMARY_MAX_CHARS) } : {}),
    history: turnsBody(window.turns, intent),
    ...(intent ? { intent, lang: readUiLocaleFromPrefs() } : {}),
  };
}

/**
 * `fetch` que deixa ler o corpo em streaming: no APK o CapacitorHttp troca o
 * `fetch` global por um nativo que só devolve o corpo no fim — o original do
 * WebView fica em `CapacitorWebFetch` (a API responde com CORS).
 */
function streamingFetch(): typeof fetch {
  const webFetch = (globalThis as { CapacitorWebFetch?: typeof fetch })
    .CapacitorWebFetch;
  return webFetch ?? fetch;
}

/** Aquecimento no máximo uma vez neste intervalo (a instância fica acordada). */
export const WARM_EVERY_MS = 4 * 60 * 1000;
let warmedAt = -Infinity;

/**
 * Acorda a função da IA antes de a pergunta sair (barra de pergunta aberta
 * ou tocada): `GET /api/bible-study` → 204, sem dados do leitor. O pedido a
 * seguir encontra a instância quente e as chaves do login já em cache.
 */
export function warmAiStudy(now = Date.now()): boolean {
  if (now - warmedAt < WARM_EVERY_MS) return false;
  warmedAt = now;
  void streamingFetch()(apiUrl("/api/bible-study"), { method: "GET", cache: "no-store" }).catch(
    () => {},
  );
  return true;
}

/** Sem bytes novos durante este tempo: ligação presa → erro de rede. */
const IDLE_TIMEOUT_MS = 30_000;

function abortError(): Error {
  return new DOMException("Génération arrêtée", "AbortError");
}

/**
 * POST ao nosso endpoint e leitura do streaming NDJSON: `onText` recebe o
 * texto acumulado a cada pedaço. Erros → StudyServiceError com código para a
 * UI; `signal` abortado → AbortError (o chamador guarda o texto parcial).
 */
async function postStudy(
  passage: StudyPassage,
  question: string,
  window: StudyContextWindow,
  { signal, onText, onActivity, intent }: StudyStreamOptions = {},
): Promise<VerseStudyAnswer> {
  /* Só admin: o servidor verifica este ID token (claim `admin`); em dev local
     o middleware dispensa-o, por isso seguir sem token. */
  const idToken = await aiStudyIdToken().catch(() => null);
  if (!idToken && !AI_STUDY_DEV_OPEN) throw new StudyServiceError("forbidden");
  if (signal?.aborted) throw abortError();

  const controller = new AbortController();
  let timedOut = false;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const touch = () => {
    clearTimeout(idle);
    idle = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, IDLE_TIMEOUT_MS);
  };
  const onStop = () => controller.abort();
  signal?.addEventListener("abort", onStop, { once: true });
  touch();

  const fail = (error: unknown): never => {
    if (signal?.aborted) throw abortError();
    if (timedOut) throw new StudyServiceError("network");
    throw error instanceof StudyServiceError
      ? error
      : new StudyServiceError("network");
  };

  try {
    let response: Response;
    try {
      response = await streamingFetch()(apiUrl("/api/bible-study"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          ...(passage.reference ? { reference: passage.reference } : {}),
          ...(passage.verseText
            ? {
                verseText: passage.verseText,
                /* A IA sabe de que tradução vem o texto (S21 ou HT98). */
                version: bibleVersionTitle(passage.versionId),
              }
            : {}),
          /* Personalização (secção IA, desligável): atividade do leitor lida no
             momento do pedido; desligada, nada do perfil sai do aparelho. */
          ...(readAiPersonalization()
            ? { profile: buildReaderProfile(passage.versionId) }
            : {}),
          /* Capítulo aberto no leitor agora, em qualquer conversa: a IA
             resolve « ce chapitre », « ici », « ce que je lis ». */
          ...readingBody(),
          ...relatedBody(passage),
          ...conversationBody(question, window, intent),
        }),
        signal: controller.signal,
      });
    } catch (error) {
      return fail(error);
    }

    if (!response.ok) throw await studyErrorFromResponse(response);

    let result: Awaited<ReturnType<typeof readStudyStream>>;
    try {
      result = await readStudyStream(response, onText, () => {
        touch();
        onActivity?.();
      });
    } catch (error) {
      return fail(error);
    }
    const { raw, done, finish } = result;

    const answer = answerFromText(raw, !done);
    if (!answer.text) throw new StudyServiceError("failed");
    /* Limite de tamanho atingido: a resposta não acabou → « Continuer ». */
    if (done && finish === "length") answer.truncated = true;
    /* Carga conceitual gerida pela IA: assunto novo → nó de contexto limpo. */
    const topic = done ? readTopicTag(raw) : null;
    if (topic) answer.topic = topic;
    /* Sugestões adaptadas à resposta (pills no fim). */
    const suggestions = done ? readSuggestionTag(raw) : [];
    if (suggestions.length) answer.suggestions = suggestions;
    /* Plano de leitura pedido pelo leitor: fica no ecrã Plans; a resposta
       guarda só a ligação (cartão « Plan créé »). */
    const draft = done ? readPlanTag(raw) : null;
    if (draft) {
      try {
        const plan = createUserPlan(draft);
        answer.plan = {
          id: plan.id,
          title: plan.title,
          count: plan.totalDays,
          stages: plan.etapes.length,
        };
      } catch {
        /* sem armazenamento: a resposta segue sem o plano */
      }
    }
    /* Memória: o que a IA decidiu reter/esquecer (só com a personalização —
       sem ela, o pedido nem leva as regras da memória). */
    if (readAiPersonalization()) {
      try {
        applyMemoryTags(readMemoryTags(raw));
      } catch {
        /* a memória é um extra: a resposta segue */
      }
    }
    return answer;
  } finally {
    clearTimeout(idle);
    signal?.removeEventListener("abort", onStop);
  }
}

/** Tempo máximo do resumo (pedido curto, em 2.º plano). */
const SUMMARY_TIMEOUT_MS = 20_000;

/**
 * Resumo de um nó cheio (`mode: "summarize"`, resposta JSON curta). Falhas
 * → StudyServiceError: quem chama usa o resumo local.
 */
async function postSummary(
  turns: readonly StudyTurn[],
  previousSummary?: string,
): Promise<string> {
  const idToken = await aiStudyIdToken().catch(() => null);
  if (!idToken && !AI_STUDY_DEV_OPEN) throw new StudyServiceError("forbidden");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SUMMARY_TIMEOUT_MS);
  try {
    const response = await fetch(apiUrl("/api/bible-study"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({
        mode: "summarize",
        ...(previousSummary
          ? { summary: previousSummary.slice(0, SUMMARY_MAX_CHARS) }
          : {}),
        history: turns.slice(-NODE_MAX_MESSAGES).map((turn) => ({
          question: turn.question.slice(0, QUESTION_MAX),
          answer: turn.answer.slice(0, HISTORY_ANSWER_MAX),
        })),
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw await studyErrorFromResponse(response);
    const { data } = await readApiJson<{ summary?: string; error?: string }>(
      response,
    );
    const summary = cleanSummary(String(data?.summary ?? ""));
    if (!summary) throw new StudyServiceError("failed");
    return summary;
  } catch (error) {
    throw error instanceof StudyServiceError
      ? error
      : new StudyServiceError("network");
  } finally {
    clearTimeout(timer);
  }
}

export const cloudVerseStudyService: VerseStudyService = {
  demo: false,

  async ask(request: VerseStudyRequest, question, context, options) {
    const verseText = request.verseText.trim().slice(0, VERSE_TEXT_MAX);
    if (!verseText) throw new StudyServiceError("invalid");
    return postStudy(
      {
        reference: studyReferenceLabel(request),
        verseText,
        versionId: request.versionId,
      },
      question,
      context,
      options,
    );
  },

  chat(context: StudyChatContext, question, window, options) {
    return postStudy(context, question, window, options);
  },

  summarize(turns, previousSummary) {
    return postSummary(turns, previousSummary);
  },
};
