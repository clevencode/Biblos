/**
 * Repetição espaçada com FSRS (biblioteca `ts-fsrs`, o algoritmo do Anki):
 * cartão novo, notas Again / Hard / Good / Easy, pré-visualização do próximo
 * intervalo em cada botão, fila de revisão e sessão com « learn ahead » (um
 * cartão que volta dentro de 20 min fica na sessão, como no Anki).
 */
import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  type Card,
  type FSRS,
  type Grade,
} from "ts-fsrs";
import type { Flashcard, SrsState } from "./flashcard";

export { Rating };
export type { Grade };

/** As 4 notas, na ordem dos botões. */
export const GRADES: readonly Grade[] = [
  Rating.Again,
  Rating.Hard,
  Rating.Good,
  Rating.Easy,
];

/** Retenção pedida (90 %, o padrão do FSRS) e fuzz nos intervalos longos. */
export function createScheduler(options: { fuzz?: boolean } = {}): FSRS {
  return fsrs(
    generatorParameters({
      request_retention: 0.9,
      enable_fuzz: options.fuzz ?? true,
    }),
  );
}

const defaultScheduler = createScheduler();

/** Um cartão que volta dentro deste tempo continua na sessão atual. */
export const LEARN_AHEAD_MS = 20 * 60_000;
/** Cartões novos por sessão (os em revisão entram todos). */
export const NEW_PER_SESSION = 10;

function toCard(srs: SrsState): Card {
  return {
    due: new Date(srs.due),
    stability: srs.stability,
    difficulty: srs.difficulty,
    scheduled_days: srs.scheduled_days,
    reps: srs.reps,
    lapses: srs.lapses,
    learning_steps: srs.learning_steps,
    state: srs.state,
    ...(srs.last_review ? { last_review: new Date(srs.last_review) } : {}),
  } as Card;
}

function fromCard(card: Card): SrsState {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    learning_steps: card.learning_steps,
    state: card.state as SrsState["state"],
    ...(card.last_review ? { last_review: card.last_review.toISOString() } : {}),
  };
}

export function newSrs(now = new Date()): SrsState {
  return fromCard(createEmptyCard(now));
}

/** Resultado de cada nota, para mostrar o intervalo nos botões. */
export function previewSrs(
  srs: SrsState,
  now = new Date(),
  scheduler: FSRS = defaultScheduler,
): Record<Grade, SrsState> {
  const preview = scheduler.repeat(toCard(srs), now);
  return Object.fromEntries(
    GRADES.map((grade) => [grade, fromCard(preview[grade].card)]),
  ) as Record<Grade, SrsState>;
}

export function gradeSrs(
  srs: SrsState,
  grade: Grade,
  now = new Date(),
  scheduler: FSRS = defaultScheduler,
): SrsState {
  return fromCard(scheduler.next(toCard(srs), now, grade).card);
}

export const isNew = (srs: SrsState) => srs.state === 0;

export function isDue(srs: SrsState, now = new Date()): boolean {
  return isNew(srs) || Date.parse(srs.due) <= now.getTime();
}

/**
 * Fila da sessão: primeiro os que estão a aprender, depois as revisões (mais
 * atrasadas primeiro) e por fim até `newLimit` novos (mais antigos primeiro).
 */
export function reviewQueue(
  cards: readonly Flashcard[],
  now = new Date(),
  newLimit = NEW_PER_SESSION,
): Flashcard[] {
  const t = now.getTime();
  const due = cards.filter((c) => !isNew(c.srs) && Date.parse(c.srs.due) <= t);
  const learning = due
    .filter((c) => c.srs.state !== 2)
    .sort((a, b) => a.srs.due.localeCompare(b.srs.due));
  const reviews = due
    .filter((c) => c.srs.state === 2)
    .sort((a, b) => a.srs.due.localeCompare(b.srs.due));
  const fresh = cards
    .filter((c) => isNew(c.srs))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, newLimit);
  return [...learning, ...reviews, ...fresh];
}

/** Contagens do baralho (ecrã « Cartes »). */
export function deckCounts(cards: readonly Flashcard[], now = new Date()) {
  const queue = reviewQueue(cards, now);
  return {
    total: cards.length,
    due: queue.length,
    fresh: cards.filter((c) => isNew(c.srs)).length,
    learned: cards.filter((c) => c.srs.state === 2).length,
  };
}

/** Depois de dar nota: o cartão volta à sessão se regressar em breve. */
export function staysInSession(srs: SrsState, now = new Date()): boolean {
  return Date.parse(srs.due) - now.getTime() <= LEARN_AHEAD_MS;
}

/** Intervalo curto e legível: « 1 min », « 10 min », « 3 h », « 4 j », « 2 mois », « 1,5 an ». */
export function formatInterval(
  fromMs: number,
  toMs: number,
  units: { min: string; hour: string; day: string; month: string; year: string },
): string {
  const minutes = Math.max(1, Math.round((toMs - fromMs) / 60_000));
  if (minutes < 60) return `${minutes} ${units.min}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${units.hour}`;
  const days = Math.round(hours / 24);
  if (days < 31) return `${days} ${units.day}`;
  const months = Math.round((days / 30.44) * 10) / 10;
  if (months < 12) return `${String(Math.round(months)).replace(".", ",")} ${units.month}`;
  const years = Math.round((days / 365.25) * 10) / 10;
  return `${String(years).replace(".", ",")} ${units.year}`;
}
