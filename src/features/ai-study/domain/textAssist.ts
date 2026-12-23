/** IA do texto em estatuto: tipos, tetos e leitura da resposta (puro). */

export type TextSuggestion = { label: string; text: string };

export type TextAssistResult = {
  meaning: string;
  notes: string[];
  suggestions: TextSuggestion[];
};

/** Espelha TEXT_ASSIST_MAX / TEXT_ASSIST_REQUEST_MAX do servidor. */
export const TEXT_ASSIST_MAX = 700;
export const TEXT_ASSIST_REQUEST_MAX = 200;

/** Resposta do servidor → resultado (defensivo: campos estranhos caem). */
export function readTextAssist(data: unknown): TextAssistResult | null {
  if (!data || typeof data !== "object") return null;
  const o = data as Record<string, unknown>;
  const meaning = typeof o.meaning === "string" ? o.meaning.trim() : "";
  const notes = (Array.isArray(o.notes) ? o.notes : [])
    .filter((n): n is string => typeof n === "string" && n.trim() !== "")
    .map((n) => n.trim());
  const suggestions = (Array.isArray(o.suggestions) ? o.suggestions : [])
    .filter(
      (x): x is { label?: unknown; text: string } =>
        !!x && typeof x === "object" && typeof (x as { text?: unknown }).text === "string",
    )
    .map((x) => ({ label: typeof x.label === "string" ? x.label.trim() : "", text: x.text.trim() }))
    .filter((x) => x.text);
  if (!meaning && !notes.length && !suggestions.length) return null;
  return { meaning, notes, suggestions };
}
