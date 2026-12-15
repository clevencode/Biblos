/**
 * Protocolo do streaming de /api/bible-study: NDJSON, uma linha JSON por
 * evento — `{"type":"ping"}` (a IA está a raciocinar, ainda sem texto),
 * `{"type":"delta","text"}` (texto novo), depois `{"type":"done"}` ou
 * `{"type":"error","error"}`. Lê em streaming quando o corpo o permite;
 * senão (corpo entregue de uma vez) lê as mesmas linhas no fim.
 */
import { StudyServiceError } from "./types";

type StreamEvent =
  | { type: "ping" }
  | { type: "delta"; text: string }
  | { type: "done"; finish?: string | null }
  | { type: "error"; error?: string };

function parseEvent(line: string): StreamEvent | null {
  if (!line.trim()) return null;
  try {
    const event = JSON.parse(line) as StreamEvent;
    return event && typeof event === "object" && "type" in event ? event : null;
  } catch {
    return null;
  }
}

/**
 * @param onText texto acumulado (bruto) a cada pedaço
 * @param onBytes chamado a cada pedaço recebido — texto ou « ping » (timeout
 *   de inatividade e aviso de demora)
 * @returns texto completo, se o servidor terminou com « done » (sem ele, a
 *   resposta foi cortada: o chamador marca-a como interrompida) e o motivo
 *   do fim (`length` = limite de tamanho → « Continuer »)
 */
export async function readStudyStream(
  response: Response,
  onText?: (text: string) => void,
  onBytes?: () => void,
): Promise<{ raw: string; done: boolean; finish?: string }> {
  let raw = "";
  let done = false;
  let finish: string | undefined;
  const handle = (line: string) => {
    const event = parseEvent(line);
    if (!event) return;
    if (event.type === "delta" && typeof event.text === "string") {
      raw += event.text;
      onText?.(raw);
    } else if (event.type === "done") {
      done = true;
      if (typeof event.finish === "string") finish = event.finish;
    } else if (event.type === "error") {
      throw new StudyServiceError("failed", event.error);
    }
  };

  const reader = response.body?.getReader();
  if (!reader) {
    (await response.text()).split("\n").forEach(handle);
    return { raw, done, ...(finish ? { finish } : {}) };
  }
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done: end } = await reader.read();
    if (end) break;
    onBytes?.();
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    lines.forEach(handle);
  }
  handle(buffer + decoder.decode());
  return { raw, done, ...(finish ? { finish } : {}) };
}
