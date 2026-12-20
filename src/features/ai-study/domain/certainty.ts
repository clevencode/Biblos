/**
 * Grau de certeza que a IA marca quando há leituras divergentes (« Guide
 * d'étude Sola Scriptura »): `[Clair dans le texte]`, `[Débattu]` ou
 * `[Non défini par le texte]` — pedidos sempre em francês, aceites também
 * noutras línguas e sem acentos (a IA pode traduzi-los). A UI mostra-os como
 * etiquetas na língua do leitor; a voz lê só as palavras, sem os parênteses
 * retos.
 */
export type CertaintyLevel = "clear" | "debated" | "undefined";

export type CertaintySegment =
  | { kind: "text"; text: string }
  /** `trail`: pontuação colada à etiqueta (« . », « , »…) — fica com ela na
   *  mesma linha (nunca um ponto sozinho no início da linha seguinte). */
  | { kind: "certainty"; level: CertaintyLevel; text: string; trail: string };

const PHRASES: Record<string, CertaintyLevel> = {
  "clair dans le texte": "clear",
  "claro no texto": "clear",
  "clear in the text": "clear",
  "klè nan tèks la": "clear",
  "kle nan teks la": "clear",
  débattu: "debated",
  debattu: "debated",
  debatido: "debated",
  debated: "debated",
  diskite: "debated",
  "non défini par le texte": "undefined",
  "non defini par le texte": "undefined",
  "não definido pelo texto": "undefined",
  "nao definido pelo texto": "undefined",
  "not defined by the text": "undefined",
  "pa defini nan tèks la": "undefined",
  "pa defini nan teks la": "undefined",
};

/** Espaços da etiqueta aceites como um ou mais espaços. */
const ALTERNATIVES = Object.keys(PHRASES)
  .sort((a, b) => b.length - a.length)
  .map((phrase) => phrase.replace(/ /g, "\\s+"))
  .join("|");
const CERTAINTY_RE = new RegExp(`\\[\\s*(${ALTERNATIVES})\\s*\\]`, "giu");
/** Etiqueta + pontuação logo a seguir. */
const CERTAINTY_TRAIL_RE = new RegExp(`${CERTAINTY_RE.source}([.,;:!?…»)]*)`, "giu");

/** Nível das palavras da etiqueta (sem distinguir maiúsculas), ou null. */
export function certaintyLevel(words: string): CertaintyLevel | null {
  return PHRASES[words.trim().replace(/\s+/g, " ").toLowerCase()] ?? null;
}

/** Texto → pedaços de texto e etiquetas de certeza, pela ordem. */
export function splitCertainty(text: string): CertaintySegment[] {
  const out: CertaintySegment[] = [];
  let last = 0;
  for (const match of text.matchAll(CERTAINTY_TRAIL_RE)) {
    const level = certaintyLevel(match[1]!);
    if (!level) continue;
    if (match.index > last) out.push({ kind: "text", text: text.slice(last, match.index) });
    const trail = match[2] ?? "";
    out.push({ kind: "certainty", level, text: match[0].slice(0, match[0].length - trail.length), trail });
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

/** Para a voz: « [Débattu] » → « débattu » (sem os parênteses retos). */
export function speakCertainty(text: string): string {
  return text.replace(CERTAINTY_RE, (_match, words: string) => words.toLowerCase());
}
