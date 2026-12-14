/**
 * Estado das gerações da IA por conversa (`scope`: seleção da aba Étude ou id
 * da conversa da secção IA) — módulo leve, partilhado pela barra de pergunta
 * do leitor e pelos painéis carregados à parte:
 * - `generating`: há uma resposta a ser escrita → a barra mostra « parar »;
 * - `edit`: pergunta em edição → a barra mostra-a para modificar e reenviar.
 * Uma geração de cada vez por conversa; parar aborta o pedido (o servidor
 * cancela o modelo) e o texto já recebido fica.
 */
import { useSyncExternalStore } from "react";

export type StudyEditDraft = {
  /** Troca a substituir (ela e as seguintes saem da conversa). */
  exchangeId: number;
  text: string;
  /** Muda a cada pedido de edição (mesmo texto outra vez reabre o campo). */
  nonce: number;
};

export type StudyScopeState = {
  generating: boolean;
  edit: StudyEditDraft | null;
};

const IDLE: StudyScopeState = Object.freeze({ generating: false, edit: null });

const states = new Map<string, StudyScopeState>();
const controllers = new Map<string, AbortController>();
const listeners = new Set<() => void>();
let editNonce = 0;

function patch(scope: string, next: Partial<StudyScopeState>) {
  const merged = { ...(states.get(scope) ?? IDLE), ...next };
  if (!merged.generating && !merged.edit) states.delete(scope);
  else states.set(scope, merged);
  listeners.forEach((fn) => fn());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function readStudyScope(scope: string | null): StudyScopeState {
  return (scope && states.get(scope)) || IDLE;
}

export function useStudyScope(scope: string | null): StudyScopeState {
  return useSyncExternalStore(
    subscribe,
    () => readStudyScope(scope),
    () => IDLE,
  );
}

/** Começa uma geração (para a anterior da mesma conversa, se houver). */
export function beginGeneration(scope: string): AbortSignal {
  controllers.get(scope)?.abort();
  const controller = new AbortController();
  controllers.set(scope, controller);
  patch(scope, { generating: true });
  return controller.signal;
}

/** Fim (resposta, erro ou paragem) — só se ainda for a geração atual. */
export function endGeneration(scope: string, signal: AbortSignal) {
  if (controllers.get(scope)?.signal !== signal) return;
  controllers.delete(scope);
  patch(scope, { generating: false });
}

/** Botão « parar »: aborta o pedido; o texto já escrito fica na conversa. */
export function stopGeneration(scope: string) {
  controllers.get(scope)?.abort();
}

export function startEdit(scope: string, exchangeId: number, text: string) {
  editNonce += 1;
  patch(scope, { edit: { exchangeId, text, nonce: editNonce } });
}

export function cancelEdit(scope: string) {
  if (readStudyScope(scope).edit) patch(scope, { edit: null });
}

/** Limita atualizações de texto em streaming a uma por frame (~60/s). */
export function frameThrottle(apply: (text: string) => void) {
  let pending: string | null = null;
  let frame = 0;
  const flush = () => {
    frame = 0;
    if (pending == null) return;
    const text = pending;
    pending = null;
    apply(text);
  };
  return {
    push(text: string) {
      pending = text;
      if (frame) return;
      frame =
        typeof requestAnimationFrame === "function"
          ? requestAnimationFrame(flush)
          : (setTimeout(flush, 16) as unknown as number);
    },
    /** Descarta o pendente (a resposta final substitui-o). */
    cancel() {
      pending = null;
      if (!frame) return;
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
      else clearTimeout(frame);
      frame = 0;
    },
  };
}
