import { extractPassageRefs } from "./planPassageRefs";
import { passageVerses } from "./passageFocus";

/** Versets cités (ensembles « 16, 18, 21 » comptés verset à verset). */
function countDefinedVerses(refs: string[]): number {
  return refs.reduce((total, ref) => total + (passageVerses(ref)?.verses?.length ?? 0), 0);
}

/** Estimation « ~3–5 min » à partir des versets cités. */
export function formatReadingTimeLabel(refs: string[]): string | null {
  if (!refs.length) return null;
  const defined = countDefinedVerses(refs);
  const verses =
    defined > 0
      ? defined
      : refs.reduce((sum, ref) => (passageVerses(ref) ? sum + 20 : sum), 0);
  if (verses <= 0) return null;
  const low = Math.max(1, Math.ceil(verses / 12));
  const high = Math.max(low + (verses > 1 && low === 1 ? 1 : 0), Math.ceil(verses / 6));
  return low === high ? `~${low} min` : `~${low}–${high} min`;
}

export function passageHasDefinedChapter(text: string | undefined | null): boolean {
  const refs = extractPassageRefs(text ?? "");
  return refs.some((ref) => Boolean(passageVerses(ref)));
}
