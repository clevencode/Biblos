/**
 * 📁 src/features/ai-study/data/cloudVerseStudyService.ts  (cliente)
 *
 * Serviço « cloud » do estudo: chama SÓ o nosso endpoint POST /api/bible-study
 * (api/bible-study.mjs), que fala com o Grok no servidor. Este ficheiro não
 * conhece nem importa nenhuma chave: a XAI_API_KEY existe apenas no servidor.
 * `apiUrl()` resolve a origem de produção no APK Capacitor.
 */
import { apiUrl, readApiJson } from "../../../apiBase";
import {
  StudyServiceError,
  type StudyErrorCode,
  type VerseStudyInsight,
  type VerseStudyService,
} from "../domain/types";
import { studyReferenceLabel } from "./mockVerseStudyService";

/** Espelha LIMITS.verseTextMax do servidor: corta antes de enviar. */
export const VERSE_TEXT_MAX = 1500;
/** Acima do timeout do servidor (45 s): o erro amigável dele chega primeiro. */
const TIMEOUT_MS = 55_000;

function codeForStatus(status: number): StudyErrorCode {
  if (status === 429) return "rate_limited";
  if (status === 400 || status === 413 || status === 415) return "invalid";
  if (status === 503) return "unavailable";
  return "failed";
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
    const verseText = request.verseText.trim().slice(0, VERSE_TEXT_MAX);
    if (!verseText) throw new StudyServiceError("invalid");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(apiUrl("/api/bible-study"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: studyReferenceLabel(request), verseText }),
        signal: controller.signal,
      });
    } catch {
      throw new StudyServiceError("network");
    } finally {
      clearTimeout(timer);
    }
    const { data } = await readApiJson<{ ok?: boolean; insight?: unknown; error?: string }>(
      response,
    );
    if (!response.ok || !data?.ok) {
      throw new StudyServiceError(codeForStatus(response.status), data?.error);
    }
    if (!isInsight(data.insight)) throw new StudyServiceError("failed");
    return data.insight;
  },

  /* O endpoint só aceita referência + texto: perguntas livres ainda não. */
  async ask() {
    throw new StudyServiceError("unsupported");
  },
};
