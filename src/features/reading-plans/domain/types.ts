/**
 * Contrato ouro Firestore — coleção `reading_plans`.
 * Camada Domain : tipos puros, sem SDK.
 */

export type ReadingPlanJour = {
  numero: number;
  passage: string;
};

export type ReadingPlanEtape = {
  order: number;
  name: string;
  jours: ReadingPlanJour[];
};

export type ReadingPlan = {
  id: string;
  title: string;
  description: string;
  isPublished: boolean;
  totalDays: number;
  etapes: ReadingPlanEtape[];
  /**
   * Unidade mostrada: « Jour » (por omissão, planos publicados) ou
   * « Passage » (planos criados pela IA: lê-se ao ritmo do leitor).
   */
  unit?: "passage";
  /** Plano do próprio leitor (criado pela IA), não do catálogo. */
  owner?: "ai";
  /** Criação (ISO) — só planos do leitor. */
  createdAt?: string;
};

/** Dados brutos de um documento Firestore (antes da validação). */
export type ReadingPlanFirestoreDoc = {
  title?: unknown;
  description?: unknown;
  isPublished?: unknown;
  totalDays?: unknown;
  etapes?: unknown;
};
