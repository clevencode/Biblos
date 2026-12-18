/**
 * Citations bibliques — norme internationale (FR) :
 * Livre · chapitre · :/. · plage - · versets , · chapitres Livre 3–4 · ; entre unités
 *
 * Exemples :
 * - Jean 3:16 / Jean 3.16
 * - Jean 3:16-18
 * - Jean 3:16, 18, 21
 * - Jean 3–4
 * - Jean 3:16; 5:24
 * - Rm 6, Rm 8
 */

import {
  foldBookKey,
  isPassageRef,
  knownBookCode,
  parseUsfmLocation,
  toUsfm,
  type ParsedPassage,
} from "./usfm";

const BOOK =
  "(?:[123]\\s+)?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.\\-]*(?:\\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.\\-]*){0,4}";

const MAJOR_SPLIT = /\s*(?:[;•·|]|\n|\/)\s*/u;

function clean(raw: string): string {
  return String(raw || "")
    .replace(/\*\*/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\u2013|\u2014/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function ref(
  book: string,
  chapter: number,
  verseStart?: number | null,
  verseEnd?: number | null,
): string {
  if (verseStart == null) return `${book} ${chapter}`;
  if (verseEnd != null && verseEnd !== verseStart) {
    return `${book} ${chapter}:${verseStart}-${verseEnd}`;
  }
  return `${book} ${chapter}:${verseStart}`;
}

function validRef(label: string): boolean {
  const bookPart = label.match(new RegExp(`^(${BOOK})\\s+\\d`, "u"));
  if (!bookPart || !knownBookCode(bookPart[1]!.trim())) return false;
  return /^[A-Z0-9]{2,3}\.\d+/i.test(toUsfm(label));
}

type Ctx = { book: string | null; chapter: number | null; afterVerse: boolean };

/**
 * Si la requête de recherche est une référence (Jean 3.16, Jn 3:16, JHN.3.16),
 * renvoie les passages à ouvrir — sinon une liste vide.
 */
export function passageJumpsFromQuery(raw: string): ParsedPassage[] {
  const cleaned = clean(raw).replace(/\.+$/, "");
  if (!cleaned || cleaned.length > 80) return [];
  const seeds = expandBibleCitations(cleaned);
  if (!seeds.length && isPassageRef(cleaned)) seeds.push(cleaned);
  const out: ParsedPassage[] = [];
  const seen = new Set<string>();
  for (const seed of seeds) {
    const loc = parseUsfmLocation(toUsfm(seed));
    if (!loc) continue;
    if (seen.has(loc.usfm)) continue;
    seen.add(loc.usfm);
    out.push(loc);
  }
  return out;
}

/**
 * Développe une chaîne de citations en références atomiques affichables.
 * `groupVerses` : versets du même chapitre séparés par des virgules restent
 * UN passage (« Jean 3:16, 18, 21 », « Romains 8:28, 31-39 ») — un même
 * ensemble se lit d’un trait ; `;` sépare toujours les unités.
 */
export function expandBibleCitations(
  raw: string,
  options: { groupVerses?: boolean } = {},
): string[] {
  const text = clean(raw);
  if (!text) return [];
  if (/^(objectif|question|semaine|comment|grande|introduction|defi|défi|texte|jour|day)\b/i.test(text)) {
    return [];
  }

  const majors = text.split(MAJOR_SPLIT).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  const ctx: Ctx = { book: null, chapter: null, afterVerse: false };

  for (const major of majors.length ? majors : [text]) {
    const local: Atom[] = [];
    expandMajor(major, ctx, local);
    for (const atom of options.groupVerses ? groupAtoms(local) : local) {
      add(out, seen, atomLabel(atom));
    }
  }
  return out;
}

/** Référence développée : versets (plages [a, b]) ou chapitre entier. */
type Atom = { book: string; chapter: number; spans: [number, number][] | null };

function atomLabel(atom: Atom): string {
  if (!atom.spans) return ref(atom.book, atom.chapter);
  const list = atom.spans.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(", ");
  return `${atom.book} ${atom.chapter}:${list}`;
}

/** Versets voisins du même chapitre → un seul passage (ordre conservé). */
function groupAtoms(atoms: Atom[]): Atom[] {
  const out: Atom[] = [];
  for (const atom of atoms) {
    const last = out[out.length - 1];
    if (
      last?.spans &&
      atom.spans &&
      last.chapter === atom.chapter &&
      foldBookKey(last.book) === foldBookKey(atom.book)
    ) {
      last.spans = [...last.spans, ...atom.spans];
    } else {
      out.push({ ...atom, spans: atom.spans ? [...atom.spans] : null });
    }
  }
  return out;
}

function atom(book: string, chapter: number, v1?: number | null, v2?: number | null): Atom {
  if (v1 == null) return { book, chapter, spans: null };
  const end = v2 ?? v1;
  return { book, chapter, spans: [[Math.min(v1, end), Math.max(v1, end)]] };
}

function add(out: string[], seen: Set<string>, label: string): void {
  if (!validRef(label)) return;
  const key = foldBookKey(label);
  if (seen.has(key)) return;
  seen.add(key);
  out.push(label);
}

function expandMajor(major: string, ctx: Ctx, out: Atom[]): void {
  const parts = clean(major)
    .split(/\s*,\s*/u)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    // « 18 » — verset du même chapitre
    if (/^\d+$/.test(part) && ctx.book && ctx.chapter != null && ctx.afterVerse) {
      out.push(atom(ctx.book, ctx.chapter, Number(part)));
      continue;
    }

    // « 31-39 » — plage de versets du même chapitre (après « Romains 8:28 »)
    const verseSpan = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (verseSpan && ctx.book && ctx.chapter != null && ctx.afterVerse) {
      out.push(atom(ctx.book, ctx.chapter, Number(verseSpan[1]), Number(verseSpan[2])));
      continue;
    }

    // « 4 » — autre chapitre du même livre (après « Jean 3 »)
    if (/^\d+$/.test(part) && ctx.book && !ctx.afterVerse) {
      ctx.chapter = Number(part);
      out.push(atom(ctx.book, ctx.chapter));
      continue;
    }

    // Livre ch-ch2
    const span = part.match(new RegExp(`^(${BOOK})\\s+(\\d+)\\s*-\\s*(\\d+)$`, "u"));
    if (span && knownBookCode(span[1]!.trim()) && !/[.:]/.test(part)) {
      const book = span[1]!.trim();
      const a = Number(span[2]);
      const b = Number(span[3]);
      if (a >= 1 && b >= a && b - a <= 50) {
        for (let ch = a; ch <= b; ch += 1) out.push(atom(book, ch));
        ctx.book = book;
        ctx.chapter = b;
        ctx.afterVerse = false;
        continue;
      }
    }

    // Livre ch:v-v2 | Livre ch.v | Livre ch
    const full = part.match(
      new RegExp(`^(${BOOK})\\s+(\\d+)(?:[.:](\\d+)(?:\\s*-\\s*(\\d+))?)?$`, "u"),
    );
    if (full && knownBookCode(full[1]!.trim())) {
      const book = full[1]!.trim();
      const chapter = Number(full[2]);
      const v1 = full[3] ? Number(full[3]) : null;
      const v2 = full[4] ? Number(full[4]) : v1;
      out.push(atom(book, chapter, v1, v2));
      ctx.book = book;
      ctx.chapter = chapter;
      ctx.afterVerse = v1 != null;
      continue;
    }

    // Héritage : « 5:24 » / « 5.1-3 » / « 5 »
    const bare = part.match(/^(\d+)(?:[.:](\d+)(?:\s*-\s*(\d+))?)?$/);
    if (bare && ctx.book) {
      const chapter = Number(bare[1]);
      const v1 = bare[2] ? Number(bare[2]) : null;
      const v2 = bare[3] ? Number(bare[3]) : v1;
      out.push(atom(ctx.book, chapter, v1, v2));
      ctx.chapter = chapter;
      ctx.afterVerse = v1 != null;
    }
  }
}
