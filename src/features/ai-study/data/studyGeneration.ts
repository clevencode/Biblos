/**
 * Estado das gerações da IA por conversa (`scope`: seleção da aba Étude ou id
 * da conversa da secção IA) — módulo leve, partilhado pela barra de pergunta
 * do leitor e pelos painéis carregados à parte:
 * - `generating`: há uma resposta a ser escrita → a barra mostra « parar »;
 * - `edit`: pergunta em edição → a barra mostra-a para modificar e reenviar;
 * - `draft`: pergunta de um pedido que falhou → volta ao campo da barra.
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

/** Pergunta que falhou, devolvida ao campo (para corrigir ou reenviar). */
export type StudyDraft = { text: string; nonce: number };

export type StudyScopeState = {
  generating: boolean;
  edit: StudyEditDraft | null;
  draft: StudyDraft | null;
};

const IDLE: StudyScopeState = Object.freeze({
  generating: false,
  edit: null,
  draft: null,
});

const states = new Map<string, StudyScopeState>();
const controllers = new Map<string, AbortController>();
const listeners = new Set<() => void>();
let editNonce = 0;

function patch(scope: string, next: Partial<StudyScopeState>) {
  const merged = { ...(states.get(scope) ?? IDLE), ...next };
  if (!merged.generating && !merged.edit && !merged.draft) states.delete(scope);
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
  patch(scope, { generating: true, draft: null });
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

/** Pedido falhou: a pergunta volta ao campo da barra (se estiver vazio). */
export function restoreDraft(scope: string, text: string) {
  editNonce += 1;
  patch(scope, { draft: { text, nonce: editNonce } });
}

export function cancelEdit(scope: string) {
  if (readStudyScope(scope).edit) patch(scope, { edit: null });
}

/** Janela de agrupamento do texto em streaming (~25 renders/s no máximo). */
export const STREAM_BATCH_MS = 40;

/**
 * Agrupa as atualizações do texto em streaming: no máximo uma a cada
 * `STREAM_BATCH_MS` (o último texto recebido ganha), alinhada ao próximo
 * frame — os pedaços chegam muito mais depressa do que vale a pena pintar.
 */
export function streamBatcher(
  apply: (text: string) => void,
  ms = STREAM_BATCH_MS,
) {
  let pending: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastFlush = 0;
  const flush = () => {
    timer = undefined;
    if (pending == null) return;
    const text = pending;
    pending = null;
    lastFlush = Date.now();
    apply(text);
  };
  return {
    push(text: string) {
      pending = text;
      if (timer) return;
      const wait = Math.max(0, ms - (Date.now() - lastFlush));
      timer = setTimeout(() => {
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(flush);
        } else flush();
      }, wait);
    },
    /** Descarta o pendente (a resposta final substitui-o). */
    cancel() {
      pending = null;
      clearTimeout(timer);
      timer = undefined;
    },
  };
}
