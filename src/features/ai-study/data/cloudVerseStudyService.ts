/**
 * 📁 src/features/ai-study/data/cloudVerseStudyService.ts  (cliente)
 *
 * Serviço « cloud » da conversa: chama SÓ o nosso endpoint POST /api/bible-study
 * (api/bible-study.mjs), que fala com o Grok no servidor — pergunta livre +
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
  type StudyTurn,
  type VerseStudyAnswer,
  type VerseStudyRequest,
  type VerseStudyService,
} from "../domain/types";
import { studyReferenceLabel } from "./mockVerseStudyService";
import { AI_STUDY_DEV_OPEN, aiStudyIdToken } from "./aiStudyAccess";
import { buildReaderProfile } from "./readerProfile";
import { readAiPersonalization } from "./conversationStore";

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

/** POST ao nosso endpoint; erros → StudyServiceError com código para a UI. */
async function postStudy(
  passage: StudyPassage,
  question: string,
  history: readonly StudyTurn[],
): Promise<VerseStudyAnswer> {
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
  } catch {
    throw new StudyServiceError("network");
  } finally {
    clearTimeout(timer);
  }
  const { data } = await readApiJson<{
    ok?: boolean;
    error?: string;
    answer?: unknown;
  }>(response);
  if (!response.ok || !data?.ok) {
    throw new StudyServiceError(codeForStatus(response.status), data?.error);
  }
  if (!isAnswer(data.answer)) throw new StudyServiceError("failed");
  return data.answer;
}

function isAnswer(value: unknown): value is VerseStudyAnswer {
  const v = value as Partial<VerseStudyAnswer> | null;
  return Boolean(
    v && typeof v.text === "string" && v.text && Array.isArray(v.refs),
  );
}

export const cloudVerseStudyService: VerseStudyService = {
  demo: false,

  async ask(request: VerseStudyRequest, question, history) {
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
    );
  },

  chat(context: StudyChatContext, question, history) {
    return postStudy(context, question, history);
  },
};
