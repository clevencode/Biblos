/**
 * 📁 src/features/ai-study/data/verseStudyService.ts  (cliente)
 *
 * Escolhe a fonte do estudo: `VITE_AI_STUDY=cloud` → Grok via /api/bible-study;
 * qualquer outro valor → demonstração (mock). VITE_AI_STUDY é só um
 * interruptor público — a chave da xAI nunca tem prefixo VITE_.
 */
import type { VerseStudyService } from "../domain/types";
import { cloudVerseStudyService } from "./cloudVerseStudyService";
import { mockVerseStudyService } from "./mockVerseStudyService";

const source = String(import.meta.env.VITE_AI_STUDY ?? "mock").trim().toLowerCase();

export const verseStudyService: VerseStudyService =
  source === "cloud" ? cloudVerseStudyService : mockVerseStudyService;
