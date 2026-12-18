/**
 * Versets d’un passage de plan : « Jean 3:16-18 », « Romains 8:28, 31-39 »,
 * « Jean 3:16, 18, 21 » (ensemble du même chapitre) ou « Psaume 23 »
 * (chapitre entier → `verses` null). `start` / `end` = premier / dernier
 * verset (chargement et défilement) ; `verses` = ceux à mettre en avant.
 */
export type PassageVerses = {
  bookToken: string;
  chapter: string;
  start: number | null;
  end: number | null;
  verses: number[] | null;
};

/** Plus grand nombre de versets d’une plage (garde-fou contre « 1-9999 »). */
const MAX_SPAN = 200;

const PASSAGE =
  /^((?:[123]\s+)?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.\-]*(?:\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.\-]*){0,3})\s+(\d+)(?:\s*[.:]\s*(\d+(?:\s*[-–—]\s*\d+)?(?:\s*,\s*\d+(?:\s*[-–—]\s*\d+)?)*))?$/u;

export function passageVerses(passage: string): PassageVerses | null {
  const match = String(passage || "").trim().replace(/\.+$/, "").match(PASSAGE);
  if (!match) return null;
  const base = { bookToken: match[1]!.trim(), chapter: match[2]! };
  if (!match[3]) return { ...base, start: null, end: null, verses: null };
  const set = new Set<number>();
  for (const piece of match[3].split(",")) {
    const [a, b] = piece.split(/[-–—]/).map((n) => Number(n.trim()));
    if (!Number.isInteger(a) || a < 1) continue;
    const hi = Number.isInteger(b) ? b! : a!;
    const lo = Math.min(a!, hi);
    const top = Math.min(Math.max(a!, hi), lo + MAX_SPAN - 1);
    for (let v = lo; v <= top; v += 1) set.add(v);
  }
  if (!set.size) return { ...base, start: null, end: null, verses: null };
  const verses = [...set].sort((x, y) => x - y);
  return { ...base, start: verses[0]!, end: verses[verses.length - 1]!, verses };
}

export function passageFocusRef(passage: string): string {
  return String(passage || "").trim();
}
