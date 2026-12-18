/**
 * Memória da IA na própria resposta: no fim do texto, o modelo pode juntar
 * marcas `[[mémoire: …]]` (algo durável a reter sobre o leitor) e
 * `[[oublier: m…]]` (esquecer uma nota pelo id). As marcas nunca aparecem no
 * ecrã — nem a meio do streaming (marca ainda aberta) — e são aplicadas no
 * fim da resposta pelo serviço (só com a personalização ligada).
 * Mesma família: `[[sujet: título curto]]` — a IA detetou que a pergunta
 * abre um assunto sem ligação ao histórico (nó de contexto novo) — e
 * `[[suites: pergunta | pergunta]]`: sugestões de seguimento (pills) — e
 * `[[plan: …]]`: plano de leitura criado a pedido (`planTag.ts`).
 */

const TAG_RE = /\[\[\s*(m[ée]moire|oublier|sujet|suites|plan)\s*:\s*([\s\S]*?)\]\]/giu;
/** Marca aberta no fim do texto parcial (ou um « [ » que pode abrir uma). */
const OPEN_TAIL_RE = /\[\[[^\]]*\]?$|\[$/u;

/** Teto por nota (o servidor e o store voltam a cortar). */
export const MEMORY_NOTE_MAX = 200;

export type MemoryTags = { remember: string[]; forget: string[] };

/** Texto sem as marcas (completas ou ainda abertas no streaming). */
export function stripMemoryTags(raw: string): string {
  return raw.replace(TAG_RE, "").replace(OPEN_TAIL_RE, "");
}

/** Marcas completas da resposta: notas a reter e ids a esquecer. */
export function readMemoryTags(raw: string): MemoryTags {
  const remember: string[] = [];
  const forget: string[] = [];
  for (const match of raw.matchAll(TAG_RE)) {
    const value = (match[2] ?? "").replace(/\s+/g, " ").trim();
    const kind = match[1]!.toLowerCase();
    if (!value || kind === "sujet" || kind === "suites" || kind === "plan") continue;
    if (kind === "oublier") {
      forget.push(...value.split(/[\s,;]+/).filter(Boolean));
    } else {
      remember.push(value.slice(0, MEMORY_NOTE_MAX));
    }
  }
  return { remember, forget };
}

/** Assunto novo marcado pela IA (`[[sujet: …]]`): o título, ou null. */
export function readTopicTag(raw: string): string | null {
  for (const match of raw.matchAll(TAG_RE)) {
    if (match[1]!.toLowerCase() !== "sujet") continue;
    const title = (match[2] ?? "").replace(/\s+/g, " ").trim();
    if (title) return title;
  }
  return null;
}

/** Sugestões por resposta e teto de cada uma (pill curta). */
export const SUGGESTIONS_MAX = 3;
export const SUGGESTION_CHARS = 80;

/**
 * Lista de sugestões válida (também para dados da sync): textos curtos,
 * sem repetidos, no máximo SUGGESTIONS_MAX.
 */
export function cleanSuggestions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const text = item
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^[«"“]\s*|\s*[»"”]$/gu, "");
    const key = text.toLocaleLowerCase();
    if (text.length < 2 || text.length > SUGGESTION_CHARS || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length === SUGGESTIONS_MAX) break;
  }
  return out;
}

/** Sugestões de seguimento marcadas pela IA (`[[suites: a | b | c]]`). */
export function readSuggestionTag(raw: string): string[] {
  for (const match of raw.matchAll(TAG_RE)) {
    if (match[1]!.toLowerCase() !== "suites") continue;
    return cleanSuggestions((match[2] ?? "").split("|"));
  }
  return [];
}
