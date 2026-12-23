import type { UiCopyKey } from "../../../i18n/uiCopy";
import type { StudyErrorCode } from "./types";

/** Mensagem por tipo de falha da IA (FR/HT): conversa e texto em estatuto. */
export const STUDY_ERROR_COPY: Record<StudyErrorCode, UiCopyKey> = {
  unavailable: "study.ai.err.unavailable",
  busy: "study.ai.err.busy",
  rate_limited: "study.ai.err.rateLimited",
  invalid: "study.ai.err.invalid",
  network: "study.ai.err.network",
  forbidden: "study.ai.err.forbidden",
  failed: "study.ai.error",
};
