/**
 * Voz da IA: chama SÓ o nosso endpoint POST /api/voice (a chave xAI fica no
 * servidor). `transcribe` = gravação → texto; `synthesize` = texto → mp3 na
 * voz escolhida; `listVoices` = vozes do painel « Voix ».
 */
import { apiUrl, readApiJson } from "../../../apiBase";
import type { VoiceErrorCode, VoiceLanguage } from "../domain/voiceText";
import type { VoiceOption } from "../domain/voicePrefs";

export type { VoiceErrorCode };

export class VoiceError extends Error {
  constructor(readonly code: VoiceErrorCode) {
    super(code);
  }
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
  if (response.status === 429 || response.status === 503)
    throw new VoiceError("busy");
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

/** Texto → áudio mp3 (voz null = a do servidor). */
export async function synthesize(
  text: string,
  language: VoiceLanguage,
  voice: string | null,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await postVoice(
    { mode: "tts", text, language, ...(voice ? { voice } : {}) },
    signal,
  );
  const audio = await response.blob();
  if (!audio.size) throw new VoiceError("failed");
  return audio.type ? audio : new Blob([audio], { type: "audio/mpeg" });
}

/** Vozes do servidor (null = indisponível: o painel usa a reserva). */
export async function listVoices(): Promise<VoiceOption[] | null> {
  try {
    const response = await postVoice({ mode: "voices" });
    const { data } = await readApiJson<{ voices?: unknown }>(response);
    const list = Array.isArray(data?.voices) ? data.voices : [];
    const voices = list.flatMap((item) =>
      item && typeof item === "object" && typeof item.id === "string"
        ? [{ id: item.id, name: typeof item.name === "string" ? item.name : item.id }]
        : [],
    );
    return voices.length ? voices : null;
  } catch {
    return null;
  }
}
