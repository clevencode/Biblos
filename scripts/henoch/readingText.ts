/**
 * Texto de leitura: só o conteúdo de Enoque, na numeração internacional
 * (Charles / Dillmann, 108 capítulos).
 *
 * Sai tudo o que é do tradutor e não do livro:
 * - títulos de capítulo e divisões em partes (resumos de Martin);
 * - glosas entre parênteses (« litt. : … », « c’est-à-dire … », « = … », « … du v. »);
 * - as marcas [ ] de interpolação (o texto fica: está no etíope);
 * - chamadas de nota e marcas de versículo deslocado que ficaram no texto.
 *
 * Os parênteses com palavras que o tradutor acrescenta para a frase ler bem
 * (« une gorge (remplie) d’une eau ») ficam: são da tradução, como em Charles.
 * Cada alteração fica registada no relatório.
 */
import type { HenochBook } from "../import-henoch.ts";

export type ReadingBook = Omit<HenochBook, "sections" | "chapters"> & {
  chapters: { chapter: number; verses: { number: number; text: string }[] }[];
};

/** Glosas do tradutor (explicações, não texto do livro). */
const GLOSS = /\s*\((?:=|litt\.|c[’']est-à-dire|cf\.|voir\b)[^()]*\)|\s*\([^()]*\bdu v\.\)/gu;

/**
 * Correções pontuais revistas contra o scan e a numeração de Charles.
 * `find` tem de existir exactamente uma vez no versículo, senão a importação falha.
 */
type Fix =
  | { ref: string; kind: "replace"; find: string; with: string; why: string }
  | { ref: string; kind: "moveToPrevious"; find: string; why: string }
  | { ref: string; kind: "splitNext"; find: string; why: string };

export const READING_FIXES: readonly Fix[] = [
  { ref: "10:1", kind: "replace", find: "Très-Haut» dit", with: "Très-Haut dit", why: "« ] » lido como « » »" },
  {
    ref: "74:15",
    kind: "moveToPrevious",
    find: "14b. ",
    why: "Martin imprime o fim do v. 14 depois do v. 15 (« 14b. »): volta ao v. 14",
  },
  { ref: "84:2", kind: "replace", find: "ta puissance 2.", with: "ta puissance.", why: "chamada de nota « 2 »" },
  { ref: "93:5", kind: "replace", find: "justice 10 pour l’éternité .", with: "justice pour l’éternité.", why: "chamada de nota « 10 »" },
  {
    ref: "98:15",
    kind: "splitNext",
    find: "ils n’auront point de paix",
    why: "numeração de Charles: 98:16 começa em « ils n’auront point de paix »",
  },
];

function once(text: string, find: string, ref: string): number {
  const at = text.indexOf(find);
  if (at < 0 || text.indexOf(find, at + 1) >= 0) {
    throw new Error(`${ref}: « ${find} » tem de aparecer uma vez (correção de leitura desactualizada)`);
  }
  return at;
}

const tidy = (s: string) =>
  s
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,])/g, "$1")
    .replace(/^[\s:;,]+|\s+$/g, "")
    .replace(/^\p{Ll}/u, (c) => c.toUpperCase());

export function toReadingBook(book: HenochBook, log: string[]): ReadingBook {
  const chapters = book.chapters.map((c) => ({
    chapter: c.chapter,
    verses: c.verses.map((v) => ({ number: v.number, text: v.text })),
  }));
  const verse = (ref: string) => {
    const [c, n] = ref.split(":").map(Number);
    const ch = chapters.find((x) => x.chapter === c);
    const v = ch?.verses.find((x) => x.number === n);
    if (!ch || !v) throw new Error(`${ref}: versículo inexistente`);
    return { ch, v };
  };

  for (const fix of READING_FIXES) {
    const { ch, v } = verse(fix.ref);
    const at = once(v.text, fix.find, fix.ref);
    if (fix.kind === "replace") {
      v.text = v.text.slice(0, at) + fix.with + v.text.slice(at + fix.find.length);
    } else if (fix.kind === "moveToPrevious") {
      const prev = ch.verses.find((x) => x.number === v.number - 1)!;
      prev.text = `${prev.text} ${v.text.slice(at + fix.find.length)}`;
      v.text = v.text.slice(0, at);
    } else {
      if (ch.verses.at(-1) !== v) throw new Error(`${fix.ref}: splitNext só no último versículo`);
      ch.verses.push({ number: v.number + 1, text: v.text.slice(at) });
      v.text = v.text.slice(0, at).replace(/\s*:\s*$/, ".");
    }
    log.push(`${fix.ref}: ${fix.why}`);
  }

  for (const ch of chapters) {
    for (const v of ch.verses) {
      const ref = `${ch.chapter}:${v.number}`;
      for (const m of v.text.matchAll(GLOSS)) log.push(`${ref}: glosa retirada « ${m[0].trim()} »`);
      v.text = tidy(v.text.replace(GLOSS, "").replace(/[[\]]/g, ""));
      // Número do próprio versículo que ficou no texto (« [1. Il arriva… »).
      const own = new RegExp(`^${v.number}\\.\\s+`);
      if (own.test(v.text)) {
        v.text = v.text.replace(own, "");
        log.push(`${ref}: número do versículo repetido no texto`);
      }
    }
  }

  const { sections: _sections, chapters: _chapters, ...meta } = book;
  return { ...meta, chapters };
}
