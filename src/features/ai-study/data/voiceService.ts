/**
 * Voz da IA: chama SÓ o nosso endpoint POST /api/voice (a chave xAI fica no
 * servidor). `transcribe` = gravação → texto; `synthesize` = texto → mp3 na
 * voz escolhida.
 */
import { apiUrl, readApiJson } from "../../../apiBase";
import type { VoiceErrorCode, VoiceLanguage } from "../domain/voiceText";

export type { VoiceErrorCode };

export class VoiceError extends Error {
  constructor(
    readonly code: VoiceErrorCode,
    /** Espera pedida pelo servidor (`Retry-After`), em ms. */
    readonly retryAfterMs: number | null = null,
  ) {
    super(code);
  }
}

/** Falha passageira (rede, serviço ocupado, erro do servidor): vale tentar outra vez. */
export function isTransientVoiceError(err: unknown): boolean {
  return (
    err instanceof VoiceError &&
    (err.code === "network" || err.code === "busy" || err.code === "failed")
  );
}

async function postVoice(
  body: object,
  signal?: AbortSignal,
): Promise<Response> {
  /* Sob pedido: o acesso (Firebase) não entra no carregamento do fio. */
  const { aiStudyIdToken } = await import("./aiStudyAccess");
  const idToken = await aiStudyIdToken().catch(() => null);
  let response: Response;
  try {
    response = await fetch(apiUrl("/api/voice"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new VoiceError("network");
  }
  if (response.ok) return response;
  if (response.status === 401 || response.status === 403)
    throw new VoiceError("forbidden");
  if (response.status === 429 || response.status === 503) {
    const seconds = Number(response.headers.get("Retry-After"));
    throw new VoiceError("busy", Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null);
  }
  throw new VoiceError("failed");
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(new VoiceError("failed"));
    reader.readAsDataURL(blob);
  });
}

/** Gravação → texto (vazio = nada percebido → erro `empty`). */
export async function transcribe(
  audio: Blob,
  language: VoiceLanguage,
  signal?: AbortSignal,
): Promise<string> {
  const response = await postVoice(
    {
      mode: "stt",
      audio: await blobToBase64(audio),
      mime: audio.type || "audio/webm",
      language,
    },
    signal,
  );
  const { data } = await readApiJson<{ text?: unknown }>(response);
  const text = typeof data?.text === "string" ? data.text.trim() : "";
  if (!text) throw new VoiceError("empty");
  return text;
}

/** Esperas entre tentativas da voz (backoff), em ms; teto do `Retry-After`. */
const TTS_RETRY_DELAYS_MS = [800, 2000, 4000];
const TTS_RETRY_AFTER_MAX_MS = 8000;

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("aborted", "AbortError"));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

/**
 * Texto → áudio mp3 (voz null = a por omissão do servidor). Falha passageira
 * (rede, serviço ocupado — p. ex. a parte seguinte pedida logo a seguir à
 * 1.ª —, erro do servidor) → tenta de novo até 3 vezes, com espera crescente
 * e o `Retry-After` do servidor; sem acesso / cancelado → falha logo.
 */
export function synthesize(
  text: string,
  language: VoiceLanguage,
  voice: string | null,
  signal?: AbortSignal,
): Promise<Blob> {
  return withRetry(async () => {
    const response = await postVoice(
      { mode: "tts", text, language, ...(voice ? { voice } : {}) },
      signal,
    );
    const audio = await response.blob();
    if (!audio.size) throw new VoiceError("failed");
    return audio.type ? audio : new Blob([audio], { type: "audio/mpeg" });
  }, signal);
}

async function withRetry<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await run();
    } catch (err) {
      const delay = TTS_RETRY_DELAYS_MS[attempt];
      if (delay == null || signal?.aborted || !isTransientVoiceError(err)) throw err;
      const asked = err instanceof VoiceError ? err.retryAfterMs : null;
      await wait(Math.min(Math.max(delay, asked ?? 0), TTS_RETRY_AFTER_MAX_MS), signal);
    }
  }
}

/** Marca de tempo da voz (carácter ou palavra), em segundos. */
export type VoiceMark = { text: string; start: number; end: number };

/**
 * Texto → mp3 + marcas de tempo (vídeo-letra). `marks` null: a voz não as
 * deu — quem chama estima os tempos pelo texto. Mesmas novas tentativas.
 */
export function synthesizeTimed(
  text: string,
  language: VoiceLanguage,
  voice: string | null,
  signal?: AbortSignal,
): Promise<{ audio: Blob; marks: VoiceMark[] | null }> {
  return withRetry(async () => {
    const response = await postVoice(
      { mode: "tts", text, language, timestamps: true, ...(voice ? { voice } : {}) },
      signal,
    );
    const { data } = await readApiJson<{ audio?: unknown; marks?: unknown }>(response);
    const audio64 = typeof data?.audio === "string" ? data.audio : "";
    if (!audio64) throw new VoiceError("failed");
    const bytes = Uint8Array.from(atob(audio64), (c) => c.charCodeAt(0));
    if (!bytes.length) throw new VoiceError("failed");
    const marks = Array.isArray(data?.marks)
      ? (data.marks as unknown[]).filter(
          (mark): mark is VoiceMark =>
            !!mark &&
            typeof (mark as VoiceMark).text === "string" &&
            Number.isFinite((mark as VoiceMark).start) &&
            Number.isFinite((mark as VoiceMark).end),
        )
      : null;
    return {
      audio: new Blob([bytes], { type: "audio/mpeg" }),
      marks: marks?.length ? marks : null,
    };
  }, signal);
}

