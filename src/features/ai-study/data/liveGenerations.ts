/**
 * 📁 src/features/ai-study/data/liveGenerations.ts  (cliente)
 *
 * Canal « ao vivo » das respostas a gerar — separado do histórico para
 * poupar dados. O histórico de conversas (até ~750 KB) só é escrito no
 * pedido e no fim; o progresso (sinal de vida + texto já escrito) vai para
 * um documento pequeno à parte (`users/{uid}/aiLive/state`), uma entrada
 * por aparelho (cada um reescreve só a sua). Padrão: dados que mudam com
 * frequência num documento pequeno — quem escuta descarrega o documento
 * inteiro a cada mudança.
 *
 * - Neste aparelho, a última parcial publicada fica também no localStorage
 *   (só local): se a app fechar a meio, ao reabrir a resposta interrompida
 *   mostra esse texto.
 * - Envio: só com rede; sem « Économie de données » do sistema (saveData).
 *   Com ela, só o sinal de vida (sem texto).
 */

const DEVICE_KEY = "biblos-ai-device-v1";
const OWN_KEY = "biblos-ai-live-v1";
/** Parcial guardada/enviada: o início da resposta (o fim chega com ela). */
export const LIVE_TEXT_MAX = 8_000;
/** Parciais locais esquecidas ao fim de um dia. */
const OWN_TTL_MS = 24 * 60 * 60 * 1000;
/** Depois do fim: a entrada sai do documento (o histórico já trouxe a resposta). */
const END_CLEANUP_MS = 10_000;

export type LiveItem = {
  conversationId: string;
  key: string;
  /** Último sinal de vida (ms). */
  beat: number;
  /** Texto já escrito (ausente com saveData). */
  text?: string;
  /** Geração acabada aqui; a resposta segue pelo histórico. */
  end?: true;
};

/** Entrada de um aparelho no documento ao vivo. */
export type DeviceLive = { beat: number; items: Record<string, LiveItem> };

/* ——— Id do aparelho ——— */

let fallbackDevice: string | null = null;
const makeDeviceId = () =>
  `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Id estável deste aparelho (localStorage, nunca sincronizado). */
export function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = makeDeviceId();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    fallbackDevice ??= makeDeviceId();
    return fallbackDevice;
  }
}

/* ——— Estado ——— */

let remote: Record<string, DeviceLive> = {};
const listeners = new Set<() => void>();
let publisher: ((device: string, entry: DeviceLive) => void) | null = null;
let cleanupTimer: ReturnType<typeof setTimeout> | null = null;

function readOwn(): Record<string, LiveItem> {
  try {
    const parsed = JSON.parse(localStorage.getItem(OWN_KEY) ?? "{}") as Record<string, LiveItem>;
    const now = Date.now();
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([, item]) => item && typeof item.beat === "number" && now - item.beat < OWN_TTL_MS,
      ),
    );
  } catch {
    return {};
  }
}

function writeOwn(items: Record<string, LiveItem>) {
  try {
    if (Object.keys(items).length) localStorage.setItem(OWN_KEY, JSON.stringify(items));
    else localStorage.removeItem(OWN_KEY);
  } catch {
    /* só conveniência */
  }
}

function notify() {
  listeners.forEach((fn) => fn());
}

function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

/** « Économie de données » do sistema (Chrome/Android WebView). */
export function saveDataOn(): boolean {
  const connection = (globalThis as { navigator?: { connection?: { saveData?: boolean } } })
    .navigator?.connection;
  return connection?.saveData === true;
}

/** Envia a entrada deste aparelho (só itens em curso ou acabados há pouco). */
function publish(items: Record<string, LiveItem>) {
  if (!publisher || !isOnline()) return;
  publisher(deviceId(), { beat: Date.now(), items });
}

/* ——— Este aparelho ——— */

/** Sinal de vida (com o texto já escrito) da geração `key` deste aparelho. */
export function publishLive(item: Omit<LiveItem, "beat" | "end">): void {
  const own = readOwn();
  const text = item.text?.slice(0, LIVE_TEXT_MAX);
  own[item.key] = {
    conversationId: item.conversationId,
    key: item.key,
    beat: Date.now(),
    ...(text ? { text } : {}),
  };
  writeOwn(own);
  publish(liveOnly(own));
}

/**
 * Geração acabada (resposta, paragem ou erro): os outros aparelhos mantêm o
 * texto até a resposta chegar pelo histórico; a entrada sai depois.
 */
export function endLive(key: string): void {
  const own = readOwn();
  const prev = own[key];
  delete own[key];
  writeOwn(own);
  if (!prev) return;
  const items = liveOnly(own);
  items[key] = { ...prev, beat: Date.now(), end: true };
  publish(items);
  if (cleanupTimer) clearTimeout(cleanupTimer);
  cleanupTimer = setTimeout(() => {
    cleanupTimer = null;
    publish(liveOnly(readOwn()));
  }, END_CLEANUP_MS);
}

/** Itens em curso neste aparelho (sem os de antes de reabrir a app). */
const startedAt = Date.now();
function liveOnly(own: Record<string, LiveItem>): Record<string, LiveItem> {
  return Object.fromEntries(
    Object.entries(own).filter(([, item]) => item.beat >= startedAt),
  );
}

/** Última parcial desta geração neste aparelho (app fechada a meio). */
export function ownPartial(key: string | undefined): string | undefined {
  return key ? readOwn()[key]?.text : undefined;
}

/* ——— Outros aparelhos ——— */

/** Progresso da troca `key` gerada no aparelho `device`. */
export function liveOf(device: string, key: string | undefined): LiveItem | undefined {
  return key ? remote[device]?.items?.[key] : undefined;
}

/** Documento ao vivo recebido (onSnapshot). */
export function applyRemoteLive(data: Record<string, unknown> | undefined): void {
  const devices = (data?.devices ?? {}) as Record<string, DeviceLive>;
  remote = Object.fromEntries(
    Object.entries(devices).filter(
      ([id, entry]) => id !== deviceId() && entry && typeof entry.beat === "number",
    ),
  );
  notify();
}

export function subscribeLive(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** Sync ligada (uid): como enviar a entrada deste aparelho; null ao parar. */
export function setLivePublisher(
  next: ((device: string, entry: DeviceLive) => void) | null,
): void {
  publisher = next;
  if (!next) {
    remote = {};
    notify();
  }
}

/** Logout / apagar dados: esquece o que é deste aparelho. */
export function clearLiveLocal(): void {
  writeOwn({});
  remote = {};
  notify();
}
