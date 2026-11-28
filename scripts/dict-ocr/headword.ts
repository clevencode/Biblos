/**
 * Deteção de linhas que abrem uma entrada ("lema: pos. definição…").
 *
 * Variantes reais do OCR: "antay: n. …", "desè. n. : …", "desant :n. …",
 * "tout .: 1. …", "sè. n .: 1. …", "desen alechèl : n fr. …",
 * "deryen: Avèk plezi" (sem categoria), "Desalin: np. …".
 */

export type Headword = {
  lemma: string;
  /** Chave de comparação (minúsculas, sem acentos, só letras/espaços). */
  key: string;
  pos: string;
  /** Texto da definição na própria linha do cabeçalho. */
  rest: string;
};

const POS = "(?:n\\s*\\.?\\s*fr|n|v|a|adv|np|prep|pr|konj|kon|pwo|ono|ent|entj|entw|eskl|fr|pej|det|vf|nf|sin)";
// lemma (até 5 palavras, parênteses opcionais) · [". pos."] · ":" · resto
const HEAD_RE = new RegExp(
  `^(?<lemma>[\\p{L}'’][\\p{L}\\p{M}'’ -]{0,38}?(?:\\s*\\([^)]{0,40}\\))?)\\s*` +
    `(?:\\.\\s*(?<pos1>${POS})\\s*\\.?\\s*)?` +
    `(?:\\d\\s*)?:\\s*(?<rest>.*)$`,
  "u",
);
const POS_AFTER = new RegExp(`^(?<pos2>${POS})\\s*[.,]\\s*`, "u");

export function foldKey(text: string): string {
  return String(text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * @param knownKeys chaves de lemas já conhecidos (dicionário atual): uma linha
 *   "palavra: texto" sem categoria só conta como cabeçalho se o lema existir.
 */
export function parseHeadword(line: string, knownKeys: ReadonlySet<string>): Headword | null {
  const m = line.match(HEAD_RE);
  if (!m?.groups) return null;
  const lemma = m.groups.lemma!.trim().replace(/\s+/g, " ");
  // Continuações do tipo "Jacques). : Ewo" — parêntese fechado sem abrir.
  if (/\)/.test(lemma) && !/\(/.test(lemma)) return null;
  if (lemma.split(" ").length > 5) return null;
  let rest = m.groups.rest!.trim();
  let pos = (m.groups.pos1 ?? "").replace(/\s+/g, "");
  if (!pos) {
    const p = rest.match(POS_AFTER);
    if (p?.groups) {
      pos = p.groups.pos2!.replace(/\s+/g, "");
      rest = rest.slice(p[0].length).trim();
    }
  }
  const key = foldKey(lemma);
  if (!key) return null;
  if (!pos && !knownKeys.has(key)) return null;
  return { lemma, key, pos: pos ? `${pos}.` : "", rest };
}
