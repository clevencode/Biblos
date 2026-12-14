/**
 * 📁 src/features/ai-study/data/cloudVerseStudyService.ts  (cliente)
 *
 * Serviço « cloud » do estudo: chama SÓ o nosso endpoint POST /api/bible-study
 * (api/bible-study.mjs), que fala com o Grok no servidor — estudo do passagem
 * e conversa livre (pergunta + últimas trocas). Este ficheiro não
 * conhece nem importa nenhuma chave: a XAI_API_KEY existe apenas no servidor.
 * `apiUrl()` resolve a origem de produção no APK Capacitor.
 */
import { apiUrl, readApiJson } from "../../../apiBase";
import {
  StudyServiceError,
  type StudyErrorCode,
  type StudyTurn,
  type VerseStudyAnswer,
  type VerseStudyInsight,
  type VerseStudyRequest,
  type VerseStudyService,
} from "../domain/types";
import { studyReferenceLabel } from "./mockVerseStudyService";
import { AI_STUDY_DEV_OPEN, aiStudyIdToken } from "./aiStudyAccess";
import { buildReaderProfile } from "./readerProfile";

/** Espelha LIMITS.verseTextMax do servidor: corta antes de enviar. */
export const VERSE_TEXT_MAX = 1500;
/** Acima do timeout do servidor (45 s): o erro amigável dele chega primeiro. */
const TIMEOUT_MS = 55_000;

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

/** POST ao nosso endpoint; erros → StudyServiceError com código para a UI. */
async function postStudy<T>(
  request: VerseStudyRequest,
  extra: { question?: string; history?: StudyTurn[] } = {},
): Promise<T> {
  const verseText = request.verseText.trim().slice(0, VERSE_TEXT_MAX);
  if (!verseText) throw new StudyServiceError("invalid");
  /* Só admin: o servidor verifica este ID token (claim `admin`); em dev local
     o middleware dispensa-o, por isso seguir sem token. */
  const idToken = await aiStudyIdToken().catch(() => null);
  if (!idToken && !AI_STUDY_DEV_OPEN) throw new StudyServiceError("forbidden");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(apiUrl("/api/bible-study"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({
        reference: studyReferenceLabel(request),
        verseText,
        /* Personalização: atividade do leitor (admin) lida no momento do pedido. */
        profile: buildReaderProfile(request.versionId),
        ...extra,
      }),
      signal: controller.signal,
    });
  } catch {
    throw new StudyServiceError("network");
  } finally {
    clearTimeout(timer);
  }
  const { data } = await readApiJson<{ ok?: boolean; error?: string } & T>(response);
  if (!response.ok || !data?.ok) {
    throw new StudyServiceError(codeForStatus(response.status), data?.error);
  }
  return data;
}

function isAnswer(value: unknown): value is VerseStudyAnswer {
  const v = value as Partial<VerseStudyAnswer> | null;
  return Boolean(v && typeof v.text === "string" && v.text && Array.isArray(v.refs));
}

/** Guarda mínima: o servidor já normaliza; o cliente não confia às cegas. */
function isInsight(value: unknown): value is VerseStudyInsight {
  const v = value as Partial<VerseStudyInsight> | null;
  return Boolean(
    v &&
      typeof v.reference === "string" &&
      typeof v.historical === "string" &&
      typeof v.cultural === "string" &&
      Array.isArray(v.words) &&
      Array.isArray(v.questions) &&
      Array.isArray(v.related),
  );
}

export const cloudVerseStudyService: VerseStudyService = {
  demo: false,

  async study(request) {
    const data = await postStudy<{ insight?: unknown }>(request);
    if (!isInsight(data.insight)) throw new StudyServiceError("failed");
    return data.insight;
  },

  async ask(request, question, history) {
    const data = await postStudy<{ answer?: unknown }>(request, {
      question: question.trim().slice(0, QUESTION_MAX),
      history: history.slice(-HISTORY_TURNS).map((turn) => ({
        question: turn.question.slice(0, QUESTION_MAX),
        answer: turn.answer.slice(0, HISTORY_ANSWER_MAX),
      })),
    });
    if (!isAnswer(data.answer)) throw new StudyServiceError("failed");
    return data.answer;
  },
};
