/**
 * Pedidos guiados da aba « Étude » (chips): o cliente envia só a intenção e
 * um rótulo curto (mostrado no fio); o prompt completo é montado no servidor
 * (`api/_lib/bible-study-core.mjs`, modelos fixos — nunca texto do cliente).
 * - `explain` — chip « Expliquer » (acima da barra da IA): análise do texto
 *   original;
 * - `paraphrase` — chip « Paraphraser » (depois dessa resposta): paráfrase
 *   fiel com base na análise que acabou de ser feita (mesma conversa);
 * - `explain_paraphrase` — « Paraphraser » sem a análise no contexto (nó
 *   novo, troca apagada…): a explicação com o passo da paráfrase incluído.
 */

export type StudyIntent = "explain" | "paraphrase" | "explain_paraphrase";

export const STUDY_INTENTS: readonly StudyIntent[] = [
  "explain",
  "paraphrase",
  "explain_paraphrase",
];

export function isStudyIntent(value: unknown): value is StudyIntent {
  return STUDY_INTENTS.includes(value as StudyIntent);
}

/** Troca vista pelo chip 2: só a intenção, o estado e se há texto completo. */
type IntentExchange = {
  intent?: StudyIntent;
  status: string;
  answer?: { stopped?: boolean };
};

/**
 * Chip « Paraphraser »: só depois de uma explicação (chip 1) respondida e
 * completa, enquanto for a última troca da conversa.
 */
export function offersParaphrase(last: IntentExchange | undefined): boolean {
  return Boolean(
    last &&
      last.intent === "explain" &&
      last.status === "done" &&
      last.answer &&
      !last.answer.stopped,
  );
}

/**
 * Intenção a enviar ao tocar em « Paraphraser »: com a explicação como última
 * troca da janela de contexto, a paráfrase apoia-se nela; sem ela, vai a
 * explicação completa com o passo da paráfrase.
 */
export function paraphraseIntent(
  turns: readonly { intent?: StudyIntent }[],
): StudyIntent {
  return turns[turns.length - 1]?.intent === "explain"
    ? "paraphrase"
    : "explain_paraphrase";
}
