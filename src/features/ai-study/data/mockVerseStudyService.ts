/**
 * Serviço MOCK da conversa com IA (demonstração): uma resposta-exemplo e uma
 * resposta genérica para o resto (aba Étude e conversa geral). Troca-se pela IA na cloud sem tocar na UI
 * (mesma porta `VerseStudyService`).
 */
import { CANON_BOOKS } from "../../../youversion/canon";
import type {
  StudyStreamOptions,
  VerseStudyAnswer,
  VerseStudyRequest,
  VerseStudyService,
} from "../domain/types";
import type { StudyIntent } from "../domain/studyIntent";

const CANON_BY_ID = new Map(CANON_BOOKS.map((book) => [book.id, book]));

/** Livros fora do cânon (versão « Apocryphes »): nome legível, não o código. */
const EXTRA_BOOK_TITLES: Record<string, string> = { ENO: "Hénoch" };

export function studyReferenceLabel(request: VerseStudyRequest): string {
  const id = request.bookId.toUpperCase();
  const title =
    CANON_BY_ID.get(id)?.title ?? EXTRA_BOOK_TITLES[id] ?? request.bookId;
  const verses = [...request.verses].sort((a, b) => a - b);
  const first = verses[0];
  const last = verses[verses.length - 1];
  const range =
    first == null ? "" : first === last ? `.${first}` : `.${first}-${last}`;
  return `${title} ${request.chapterId}${range}`;
}

/** Respostas-exemplo (chave = livro.capítulo.1.º versículo). */
const SAMPLE_ANSWERS: Record<string, VerseStudyAnswer> = {
  "GEN.30.4": {
    text: [
      "Un geste légal, pas un caprice. Rachel, sans enfant, donne sa servante Bilha (בִּלְהָה) à Jacob « pour femme » (לְאִשָּׁה). Au Proche-Orient ancien, c’était une solution reconnue : une épouse stérile obtenait une descendance par sa servante (שִׁפְחָה), et l’enfant lui était légalement attribué.",
      "Un écho troublant. Saraï avait fait exactement la même chose avec Agar — et la tension avait suivi. Le récit laisse le lecteur comparer : la même solution humaine, la même rivalité au foyer.",
      "« Sur mes genoux » (v. 3) est un rite d’adoption : on le retrouve quand Joseph reçoit les enfants de Makir. Les fils de Bilha, Dan et Nephthali, seront ainsi « les fils de Rachel ».",
      "Piste : lisez les noms que Rachel leur donne (v. 6-8). Que révèlent-ils de son cœur ?",
    ].join("\n\n"),
    refs: [
      { label: "Genèse 16.2-3", usfm: "GEN.16.2" },
      { label: "Genèse 29.29", usfm: "GEN.29.29" },
      { label: "Genèse 50.23", usfm: "GEN.50.23" },
      { label: "Genèse 30.6-8", usfm: "GEN.30.6" },
    ],
  },
};

function sampleKey(request: VerseStudyRequest): string {
  const first = Math.min(...request.verses);
  return `${request.bookId.toUpperCase()}.${request.chapterId}.${first}`;
}

/** Ritmo da demonstração: espera inicial e escrita por palavra. */
const pacing = { latencyMs: 650, wordMs: 18 };

/**
 * Testes: ritmo rápido (mesmo comportamento, sem esperar segundos reais).
 * A app nunca o chama.
 */
export function setMockPacing(next: { latencyMs: number; wordMs: number }): void {
  pacing.latencyMs = next.latencyMs;
  pacing.wordMs = next.wordMs;
}
const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Génération arrêtée", "AbortError"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Génération arrêtée", "AbortError"));
      },
      { once: true },
    );
  });

/**
 * Demonstração em streaming: espera, depois o texto chega palavra a palavra
 * (mesmo contrato do serviço real: `onText` acumulado, `signal` para).
 */
async function streamMock(
  answer: VerseStudyAnswer,
  { signal, onText }: StudyStreamOptions = {},
): Promise<VerseStudyAnswer> {
  await wait(pacing.latencyMs, signal);
  const words = answer.text.split(/(?<=\s)/);
  let text = "";
  for (const word of words) {
    text += word;
    onText?.(text);
    await wait(pacing.wordMs, signal);
  }
  return answer;
}

export function mockStudyAnswer(
  request: VerseStudyRequest,
  question: string,
): VerseStudyAnswer {
  if (!request.verses.length) throw new Error("Aucun verset sélectionné.");
  const sample = SAMPLE_ANSWERS[sampleKey(request)];
  if (sample) return sample;
  const reference = studyReferenceLabel(request);
  return {
    text: `Bonne piste. Pour « ${question.trim()} », relisez ${reference} dans son contexte : que se passe-t-il juste avant et juste après ? Qu’est-ce qui se répète ou surprend ? (Réponse de démonstration — l’IA n’est pas encore connectée.)`,
    refs: [],
    suggestions: MOCK_SUGGESTIONS,
  };
}

/** Sugestões de demonstração (no real, a IA adapta-as à resposta). */
const MOCK_SUGGESTIONS = ["Que veut dire ce mot ?", "Un passage lié ?", "Étude approfondie"];

/** « Continuer » (demonstração): a suite que se junta à resposta cortada. */
const MOCK_CONTINUATION: VerseStudyAnswer = {
  text: "… et la suite de la réponse s’affichera ici, à la place exacte de la coupure. (Démonstration.)",
  refs: [],
  suggestions: MOCK_SUGGESTIONS,
};

/** Chips (demonstração): o formato da resposta guiada, sem conteúdo real. */
export function mockIntentAnswer(
  request: VerseStudyRequest,
  intent: StudyIntent,
): VerseStudyAnswer {
  const reference = studyReferenceLabel(request);
  const explain = `${reference} expliqué simplement : ce que dit le verset et ce qu’il signifie dans son contexte s’affichera ici.`;
  const paraphrase =
    "## Paraphrase\n\nLa paraphrase fidèle du verset s’affichera ici, suivie de 2 ou 3 lignes sur les choix de traduction.";
  const parts =
    intent === "explain" ? [explain] : intent === "paraphrase" ? [paraphrase] : [explain, paraphrase];
  return {
    text: [...parts, "(Réponse de démonstration — l’IA n’est pas encore connectée.)"].join("\n\n"),
    refs: [],
    suggestions: MOCK_SUGGESTIONS,
  };
}

/** Conversa geral (secção IA): resposta genérica ancorada num versículo. */
export function mockChatAnswer(question: string): VerseStudyAnswer {
  return {
    text: `Bonne question. Pour « ${question.trim()} », commencez par ce que dit le texte lui-même : « Ta parole est une lampe à mes pieds, et une lumière sur mon sentier. » (Réponse de démonstration — l’IA n’est pas encore connectée.)`,
    refs: [{ label: "Psaume 119.105", usfm: "PSA.119.105" }],
  };
}

import { localSummary } from "../domain/contextNodes";

export const mockVerseStudyService: VerseStudyService = {
  demo: true,
  async ask(request, question, _context, options) {
    const intent = options?.intent;
    const answer =
      intent === "continue"
        ? MOCK_CONTINUATION
        : intent
          ? mockIntentAnswer(request, intent)
          : mockStudyAnswer(request, question);
    return streamMock(answer, options);
  },
  async chat(_context, question, _window, options) {
    const answer =
      options?.intent === "continue" ? MOCK_CONTINUATION : mockChatAnswer(question);
    return streamMock(answer, options);
  },
  /* Demonstração: resumo local (as perguntas do nó). */
  async summarize(turns) {
    return localSummary(turns.map((turn) => ({ question: turn.question, at: 0 })));
  },
};
