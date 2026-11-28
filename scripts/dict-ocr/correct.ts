/**
 * Correção conservadora de erros de carácter do OCR por vocabulário.
 *
 * Só troca uma palavra quando: (1) ela NÃO existe no vocabulário de referência
 * (texto HT98 + Creo.txt + lemas atuais), e (2) existe UM candidato óbvio
 * gerado pelas confusões típicas do OneOCR (c↔e, I↔l, rn↔m, …) com
 * frequência suficiente. Na dúvida, mantém o que está no scan.
 */
import { normalizeIpn } from "./creo.ts";

/**
 * Vocabulário de referência com duas fontes: "limpa" (texto tipografado, ex.
 * HT98) e "ruidosa" (outro OCR, ex. Creo.txt — tem erros parecidos, por isso
 * só conta com frequência alta).
 */
export class Vocabulary {
  private clean = new Map<string, number>();
  private noisy = new Map<string, number>();

  add(text: string, source: "clean" | "noisy" = "clean"): void {
    const m = source === "clean" ? this.clean : this.noisy;
    for (const w of words(text)) m.set(w, (m.get(w) ?? 0) + 1);
  }

  /** Peso de evidência: limpa conta inteira; ruidosa vale 1/4. */
  count(w: string): number {
    const k = w.toLowerCase();
    return (this.clean.get(k) ?? 0) + (this.noisy.get(k) ?? 0) / 4;
  }

  /** Palavra conhecida: aparece no texto limpo, ou ≥ 8 vezes no ruidoso. */
  known(w: string): boolean {
    const k = w.toLowerCase();
    return (this.clean.get(k) ?? 0) > 0 || (this.noisy.get(k) ?? 0) >= 8;
  }
}

function words(text: string): string[] {
  return (String(text || "").toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []);
}

/** Substituições de confusão (OCR → provável real), aplicadas uma de cada vez. */
const CONFUSIONS: readonly [RegExp, string][] = [
  [/c/g, "e"],
  [/e/g, "c"],
  [/^i/g, "l"],
  [/^l/g, "i"],
  [/rn/g, "m"],
  [/m/g, "rn"],
  [/ii/g, "ü"],
  [/1/g, "l"],
  [/0/g, "o"],
  [/n/g, "m"],
  [/u/g, "n"],
];

function candidates(lower: string): Set<string> {
  const out = new Set<string>();
  for (const [re, to] of CONFUSIONS) {
    const src = re.source;
    const anchored = src.startsWith("^");
    const pat = anchored ? src.slice(1) : src;
    let idx = lower.indexOf(pat);
    while (idx >= 0) {
      if (!anchored || idx === 0) out.add(lower.slice(0, idx) + to + lower.slice(idx + pat.length));
      if (anchored) break;
      idx = lower.indexOf(pat, idx + 1);
    }
  }
  out.delete(lower);
  return out;
}

function matchCase(original: string, fixed: string): string {
  if (original === original.toUpperCase() && original.length > 1) return fixed.toUpperCase();
  if (/^\p{Lu}/u.test(original)) return fixed.charAt(0).toUpperCase() + fixed.slice(1);
  return fixed;
}

export type CorrectionLog = { from: string; to: string }[];

export function correctText(text: string, vocab: Vocabulary, log?: CorrectionLog, minFreq = 3): string {
  const norm = normalizeIpn(text);
  return norm.replace(/[\p{L}\p{M}]+/gu, (w) => {
    const lower = w.toLowerCase();
    if (lower.length < 2 || vocab.known(lower)) return w;
    const good = [...candidates(lower)].filter((c) => vocab.known(c) && vocab.count(c) >= minFreq);
    if (good.length !== 1) return w;
    const fixed = matchCase(w, good[0]!);
    log?.push({ from: w, to: fixed });
    return fixed;
  });
}

/** Categoria gramatical na forma do dicionário ("nfr." → "n.fr."). */
export function normalizePos(pos: string): string {
  const p = pos.toLowerCase().replace(/\s+/g, "");
  if (p === "nfr." || p === "n.fr." || p === "nfr") return "n.fr.";
  return p;
}
