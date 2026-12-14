/**
 * Memória da IA na própria resposta: no fim do texto, o modelo pode juntar
 * marcas `[[mémoire: …]]` (algo durável a reter sobre o leitor) e
 * `[[oublier: m…]]` (esquecer uma nota pelo id). As marcas nunca aparecem no
 * ecrã — nem a meio do streaming (marca ainda aberta) — e são aplicadas no
 * fim da resposta pelo serviço (só com a personalização ligada).
 */

const TAG_RE = /\[\[\s*(m[ée]moire|oublier)\s*:\s*([\s\S]*?)\]\]/giu;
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
    if (!value) continue;
    if (match[1]!.toLowerCase() === "oublier") {
      forget.push(...value.split(/[\s,;]+/).filter(Boolean));
    } else {
      remember.push(value.slice(0, MEMORY_NOTE_MAX));
    }
  }
  return { remember, forget };
}
