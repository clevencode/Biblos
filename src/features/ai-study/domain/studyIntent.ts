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

/** Pedido ao servidor: as intenções dos chips + « continuar » uma resposta. */
export type StudyRequestIntent = StudyIntent | "continue";

/** Troca vista pelo botão « Continuer ». */
type ContinueExchange = {
  status: string;
  code?: string;
  answer?: { text: string; stopped?: boolean; truncated?: boolean };
};

/**
 * « Continuer » (só na última troca, com texto já escrito): resposta cortada
 * por ser longa, parada pelo leitor a meio, ou interrompida por uma falha
 * (rede, servidor) — nunca sem acesso.
 */
export function canContinue(item: ContinueExchange | undefined): boolean {
  if (!item?.answer?.text) return false;
  if (item.status === "done") return Boolean(item.answer.truncated || item.answer.stopped);
  return item.status === "error" && item.code !== "forbidden";
}

/**
 * Texto já escrito + continuação: a mesma frase segue na mesma linha; um
 * bloco novo (intertítulo, lista, citação) começa noutro parágrafo.
 */
export function joinContinuation(before: string, after: string): string {
  const head = before.replace(/\s+$/u, "");
  const tail = after.replace(/^[ \t]+/u, "");
  if (!head) return tail;
  if (!tail) return head;
  if (/^\n/u.test(tail)) return head + tail;
  if (/^(#{1,6}\s|[•>*-]\s)/u.test(tail)) return `${head}\n\n${tail}`;
  return `${head} ${tail}`;
}
