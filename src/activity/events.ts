/**
 * Catálogo dos eventos de atividade — o « tracking plan » como código
 * (plano: `docs/activity-tracking-plan.md`). `track()` só aceita estes tipos
 * com estas propriedades: o compilador recusa nomes ou campos fora do plano.
 *
 * Os nomes gravados (`bible.read`…) são o formato atual no disco e na sync.
 * A renomeação para `objeto_ação` é a fase F1b (expand/contract): só depois
 * de todos os aparelhos terem o leitor tolerante abaixo — um cliente antigo
 * descarta tipos que não conhece e a sync propagaria isso como remoção.
 */

export type BibleReadMeta = {
  usfm: string;
  bookId: string;
  chapterId: string;
  verse: number | null;
  label: string;
  versionId: string;
  language: string | null;
  versionBadge: string | null;
  localizedBookName: string | null;
  /** Aberto ≠ lido: só o envolvimento real (`recordReadingEngagement`) o promove. */
  read: boolean;
  activeSec: number;
  via?: "read" | "listen";
};

/** Tipo → propriedades. Acrescentar aqui um evento novo é a única porta de entrada. */
export type ActivityMetaByType = {
  "bible.read": BibleReadMeta;
  "verse.mark": { color: string; verseCount: number };
  "theme.change": { pref: string };
};

export type KnownActivityType = keyof ActivityMetaByType;

const KNOWN: readonly KnownActivityType[] = ["bible.read", "verse.mark", "theme.change"];

export function isKnownActivityType(type: string): type is KnownActivityType {
  return (KNOWN as readonly string[]).includes(type);
}

/**
 * Leitor tolerante (compatibilidade para a frente): um tipo que este aparelho
 * ainda não conhece, mas bem formado, é GUARDADO (e ignorado pelos leitores) —
 * nunca descartado, para a sync não o apagar nos outros aparelhos.
 */
const TYPE_RE = /^[a-z][a-z0-9]*(?:[._][a-z0-9]+)*$/;
const MAX_TYPE_LENGTH = 48;

export function isWellFormedActivityType(type: unknown): type is string {
  return typeof type === "string" && type.length <= MAX_TYPE_LENGTH && TYPE_RE.test(type);
}
