/**
 * Plano de leitura criado pela IA quando o leitor o pede: no fim da
 * resposta, uma marca escondida (mesma família de `[[mémoire]]`):
 *
 *   [[plan: Titre du plan
 *   Description : une phrase.
 *   Étape 1 : Nom
 *   Passage 1 : Jean 1
 *   Passage 2 : Jean 2; Psaume 23
 *   Étape 2 : …
 *   ]]
 *
 * Mesmo padrão dos planos publicados (etapas + passagens numeradas, lido
 * pelo mesmo parser), com « Passage » no lugar de « Jour ». Validação
 * defensiva (o texto vem do modelo): só passagens com referência bíblica
 * reconhecida, numeração contínua a partir de 1, tetos de tamanho.
 */
import { parsePlanExtraction } from "../../reading-plans/domain/parsePlanExtraction";
import { extractPassageRefs } from "../../reading-plans/domain/planPassageRefs";
import type { ReadingPlanEtape } from "../../reading-plans/domain/types";

const PLAN_TAG_RE = /\[\[\s*plan\s*:\s*([\s\S]*?)\]\]/iu;
const DESCRIPTION_RE = /^\s*(?:Description|Deskripsyon)\s*[:：\-–—]\s*(.+)$/iu;

export const PLAN_MAX_PASSAGES = 150;
export const PLAN_MAX_STAGES = 12;
const TITLE_MAX = 80;
const DESCRIPTION_MAX = 300;
const PASSAGE_MAX = 120;
const STAGE_NAME_MAX = 60;

export type PlanDraft = {
  title: string;
  description: string;
  etapes: ReadingPlanEtape[];
  /** Número de passagens (= « dias » do plano). */
  totalDays: number;
};

const oneLine = (value: string, max: number) =>
  value.replace(/\*+/g, "").replace(/\s+/g, " ").trim().slice(0, max).trim();

/** Plano marcado pela IA (`[[plan: …]]`), validado; null se não houver. */
export function readPlanTag(raw: string): PlanDraft | null {
  const match = PLAN_TAG_RE.exec(raw);
  if (!match) return null;
  const lines = (match[1] ?? "").split(/\r?\n/);
  const title = oneLine((lines.shift() ?? "").replace(/^\s*(?:Titre|Tit)\s*[:：]\s*/iu, ""), TITLE_MAX);
  if (!title) return null;
  let description = "";
  const body: string[] = [];
  for (const line of lines) {
    const desc = DESCRIPTION_RE.exec(line);
    if (desc && !description) description = oneLine(desc[1] ?? "", DESCRIPTION_MAX);
    else body.push(line);
  }
  const { etapes: parsed } = parsePlanExtraction(body.join("\n"));
  /* Numeração contínua (1, 2, 3…) pela ordem das etapas; passagens sem
     referência bíblica reconhecida saem. */
  const etapes: ReadingPlanEtape[] = [];
  let numero = 0;
  for (const etape of parsed) {
    if (etapes.length === PLAN_MAX_STAGES) break;
    const jours = [];
    for (const jour of etape.jours) {
      if (numero === PLAN_MAX_PASSAGES) break;
      const passage = oneLine(jour.passage, PASSAGE_MAX);
      if (!extractPassageRefs(passage).length) continue;
      numero += 1;
      jours.push({ numero, passage });
    }
    if (jours.length) {
      etapes.push({
        order: etapes.length + 1,
        name: oneLine(etape.name, STAGE_NAME_MAX) || `Étape ${etapes.length + 1}`,
        jours,
      });
    }
  }
  if (!numero) return null;
  return { title, description, etapes, totalDays: numero };
}
