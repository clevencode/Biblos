/**
 * IA do texto em estatuto (`mode: "text"` em /api/bible-study): o que a IA
 * entendeu do texto, notas de correção e versões prontas a aplicar.
 * Mesmo acesso e erros da IA de estudo (só admin; chave só no servidor).
 */
import { apiUrl, readApiJson } from "../../../apiBase";
import { AI_STUDY_DEV_OPEN, aiStudyIdToken } from "./aiStudyAccess";
import { StudyServiceError } from "../domain/types";
import { studyErrorFromResponse } from "./cloudVerseStudyService";
import {
  readTextAssist,
  TEXT_ASSIST_MAX,
  TEXT_ASSIST_REQUEST_MAX,
  type TextAssistResult,
} from "../domain/textAssist";

export { TEXT_ASSIST_REQUEST_MAX, type TextAssistResult };

const TIMEOUT_MS = 35_000;

export async function assistStatusText(
  text: string,
  request: string,
  signal?: AbortSignal,
): Promise<TextAssistResult> {
  const idToken = await aiStudyIdToken().catch(() => null);
  if (!idToken && !AI_STUDY_DEV_OPEN) throw new StudyServiceError("forbidden");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const onStop = () => controller.abort();
  signal?.addEventListener("abort", onStop);
  try {
    const response = await fetch(apiUrl("/api/bible-study"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({
        mode: "text",
        text: text.slice(0, TEXT_ASSIST_MAX),
        ...(request.trim() ? { request: request.trim().slice(0, TEXT_ASSIST_REQUEST_MAX) } : {}),
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw await studyErrorFromResponse(response);
    const { data } = await readApiJson<unknown>(response);
    const result = readTextAssist(data);
    if (!result) throw new StudyServiceError("failed");
    return result;
  } catch (error) {
    if (signal?.aborted) throw error;
    throw error instanceof StudyServiceError ? error : new StudyServiceError("network");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onStop);
  }
}
