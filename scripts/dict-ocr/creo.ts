/**
 * Leitura do OCR bruto do Diksyonè Kreyòl Vilsen (Creo.txt, parte 2).
 *
 * O OCR intercala as duas colunas de cada página linha a linha; aqui só se lê,
 * limpa e normaliza — a separação das colunas é feita em deinterleave.ts.
 */
import { readFileSync } from "node:fs";

export type OcrLine = {
  page: number;
  /** Índice da linha na página, depois de tirar cabeçalhos (ordem do OCR). */
  idx: number;
  text: string;
};

export type OcrPage = { page: number; lines: OcrLine[] };

/** Primeira página com entradas (as anteriores são capa / prefácio). */
export const FIRST_DICT_PAGE = 7;

/** Cabeçalho corrido e número de página impressos ("Diksyonè Kreyòl Vilsen", "-118-"). */
const RUNNING_HEADER = /^(Diksyon\S{0,2}( Krey\S{0,2}l? Vilsen)?|-\s?\d{1,3}\s?-|\d{1,3})$/i;

/**
 * Normalização para a ortografia IPN. Base: dicvilsen/scripts/fix_kreyol_accents.py
 * (CHAR_MAP); acrescenta os artefactos medidos neste OCR: ė/ē → è, ı → i.
 */
const CHAR_MAP: Readonly<Record<string, string>> = {
  é: "è", É: "È", ê: "è", Ê: "È", ë: "e", Ë: "E",
  ė: "è", Ė: "È", ē: "è", Ē: "È", ě: "è", Ě: "È",
  ô: "ò", Ô: "Ò", ó: "ò", Ó: "Ò", ö: "o", Ö: "O",
  â: "a", Â: "A", á: "a", Á: "A", ä: "a", Ä: "A",
  î: "i", Î: "I", í: "i", Í: "I", ï: "i", Ï: "I", ı: "i",
  û: "u", Û: "U", ú: "u", Ú: "U", ù: "u", Ù: "U", ü: "u", Ü: "U",
  ÿ: "y", Ÿ: "Y", ñ: "n", Ñ: "N",
};

export function normalizeIpn(text: string): string {
  let out = "";
  for (const ch of String(text || "").normalize("NFC")) out += CHAR_MAP[ch] ?? ch;
  return out.replace(/\s+/g, " ").trim();
}

export function readCreoVilsen(path: string): OcrPage[] {
  const all = readFileSync(path, "utf8").split(/\r?\n/);
  const start = all.findIndex((l) => /^# PARTE 2/.test(l));
  const end = all.findIndex((l, i) => i > start && /^# PARTE 3/.test(l));
  if (start < 0) throw new Error("Creo.txt: secção « PARTE 2 » (Vilsen) não encontrada");
  const part = all.slice(start, end > start ? end : undefined);

  const pages: OcrPage[] = [];
  let cur: OcrPage | null = null;
  for (const raw of part) {
    const m = raw.match(/^----- Pagina (\d+) \/ \d+/);
    if (m) {
      cur = { page: Number(m[1]), lines: [] };
      pages.push(cur);
      continue;
    }
    if (!cur) continue;
    const text = normalizeIpn(raw);
    if (!text || RUNNING_HEADER.test(text)) continue;
    cur.lines.push({ page: cur.page, idx: cur.lines.length, text });
  }
  return pages.filter((p) => p.page >= FIRST_DICT_PAGE);
}
