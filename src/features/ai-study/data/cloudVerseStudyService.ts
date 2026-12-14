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
import { BIBLE_TEXT_VERSIONS } from "../../../bible/bibleVersions";
import {
  StudyServiceError,
  type StudyChatContext,
  type StudyErrorCode,
  type StudyStreamOptions,
  type StudyTurn,
  type VerseStudyAnswer,
  type VerseStudyRequest,
  type VerseStudyService,
} from "../domain/types";
import { studyReferenceLabel } from "./mockVerseStudyService";
import { AI_STUDY_DEV_OPEN, aiStudyIdToken } from "./aiStudyAccess";
import { readMemoryTags } from "../domain/memoryTags";
import { applyMemoryTags } from "./aiMemory";
import { buildReaderProfile } from "./readerProfile";
import { readAiPersonalization } from "./conversationStore";
import { answerFromText } from "../domain/answerText";
import { readStudyStream } from "../domain/studyStream";

/** Espelha LIMITS.verseTextMax do servidor: corta antes de enviar. */
export const VERSE_TEXT_MAX = 1500;

function codeForStatus(status: number): StudyErrorCode {
  if (status === 401 || status === 403) return "forbidden";
  if (status === 429) return "rate_limited";
  if (status === 400 || status === 413 || status === 415) return "invalid";
  if (status === 503) return "unavailable";
  return "failed";
}

/** Espelha LIMITS do servidor (pergunta e contexto da conversa). */
const QUESTION_MAX = 500;
const HISTORY_TURNS = 4;
const HISTORY_ANSWER_MAX = 800;

/** Passagem enviado com a pergunta (nada na conversa geral). */
function versionTitle(versionId: string): string {
  return (
    BIBLE_TEXT_VERSIONS.find((version) => version.id === versionId)?.title ??
    "Segond 21"
  );
}

type StudyPassage = {
  reference?: string;
  verseText?: string;
  versionId: string;
};

/** Pergunta + últimas trocas, cortadas aos limites do servidor. */
function conversationBody(question: string, history: readonly StudyTurn[]) {
  return {
    question: question.trim().slice(0, QUESTION_MAX),
    history: history.slice(-HISTORY_TURNS).map((turn) => ({
      question: turn.question.slice(0, QUESTION_MAX),
      answer: turn.answer.slice(0, HISTORY_ANSWER_MAX),
    })),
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
  history: readonly StudyTurn[],
  { signal, onText }: StudyStreamOptions = {},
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
                version: versionTitle(passage.versionId),
              }
            : {}),
          /* Personalização (secção IA, desligável): atividade do leitor lida no
             momento do pedido; desligada, nada do perfil sai do aparelho. */
          ...(readAiPersonalization()
            ? { profile: buildReaderProfile(passage.versionId) }
            : {}),
          ...conversationBody(question, history),
        }),
        signal: controller.signal,
      });
    } catch (error) {
      return fail(error);
    }

    if (!response.ok) {
      const { data } = await readApiJson<{ error?: string }>(response).catch(
        () => ({ data: null }),
      );
      throw new StudyServiceError(codeForStatus(response.status), data?.error);
    }

    let result: { raw: string; done: boolean };
    try {
      result = await readStudyStream(response, onText, touch);
    } catch (error) {
      return fail(error);
    }
    const { raw, done } = result;

    const answer = answerFromText(raw, !done);
    if (!answer.text) throw new StudyServiceError("failed");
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

export const cloudVerseStudyService: VerseStudyService = {
  demo: false,

  async ask(request: VerseStudyRequest, question, history, options) {
    const verseText = request.verseText.trim().slice(0, VERSE_TEXT_MAX);
    if (!verseText) throw new StudyServiceError("invalid");
    return postStudy(
      {
        reference: studyReferenceLabel(request),
        verseText,
        versionId: request.versionId,
      },
      question,
      history,
      options,
    );
  },

  chat(context: StudyChatContext, question, history, options) {
    return postStudy(context, question, history, options);
  },
};
