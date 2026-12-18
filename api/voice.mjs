/**
 * 📁 api/voice.mjs  (função serverless Vercel → POST /api/voice)
 *
 * Proxy seguro da voz do Grok (xAI) — « Ditar e ouvir »:
 * - `{ mode: "stt", audio, mime, language? }` → `{ ok, text, language, duration }`
 *   (xAI POST /v1/stt, modelo `grok-voice-transcribe-2.0`);
 * - `{ mode: "tts", text, language?, voice? }` → bytes `audio/mpeg`
 *   (xAI POST /v1/tts; uma das vozes `VOICE_IDS`, por omissão « altair »).
 * A chave `XAI_API_KEY` vive APENAS aqui (como em api/bible-study.mjs).
 *
 * Acesso: SÓ ADMIN (ID token do Firebase com claim `admin`), como a IA.
 * Proteções: só POST + JSON, corpo ≤ 3 MB, áudio ≤ 2 MB, texto ≤ 6000
 * caracteres, Origin conhecida, limite por utilizador, timeout 30 s, pedido
 * ao xAI cancelado quando o cliente fecha, erros genéricos (detalhe só no
 * log do servidor).
 */
import { createRateLimiter } from "./_lib/bible-study-core.mjs";
import { AdminAuthError, verifyAdminRequest } from "./_lib/firebase-admin-auth.mjs";
import {
  BodyTooLargeError,
  allowedOrigins,
  clientIp,
  readJsonBody,
} from "./_lib/http.mjs";
import {
  VOICE_LIMITS,
  VoiceInputError,
  parseSttInput,
  parseTtsInput,
  sttText,
  timestampMarks,
  ttsAudioBase64,
} from "./_lib/voice-core.mjs";

const XAI_BASE_URL = "https://api.x.ai/v1";
const STT_MODEL = "grok-voice-transcribe-2.0";
const XAI_TIMEOUT_MS = 30_000;
/** xAI ocupado (429/503): `Retry-After` sugerido ao cliente, em segundos. */
const XAI_BUSY_RETRY_S = 3;

/* Limites por utilizador (memória da instância), por modo. */
const limiters = {
  stt: [
    createRateLimiter({ max: 12, windowMs: 60 * 1000 }),
    createRateLimiter({ max: 60, windowMs: 10 * 60 * 1000 }),
  ],
  /* Leitura por partes: ~4–8 pedidos por resposta (o custo é por carácter,
     igual ao de um pedido só). */
  tts: [
    createRateLimiter({ max: 40, windowMs: 60 * 1000 }),
    createRateLimiter({ max: 200, windowMs: 10 * 60 * 1000 }),
  ],
};

/**
 * @param {import("node:http").IncomingMessage & { body?: unknown }} req
 * @param {import("node:http").ServerResponse} res
 * @param {{ env?: Record<string, string | undefined>, devAuthBypass?: boolean,
 *   fetchImpl?: typeof fetch }} [options] fetchImpl só nos testes (xAI falso).
 */
export async function handleVoice(req, res, options = {}) {
  const env = options.env ?? process.env;
  const devAuthBypass = options.devAuthBypass === true && !process.env.VERCEL;
  const fetchImpl = options.fetchImpl ?? fetch;
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(body));
  };

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "POST") {
    send(405, { ok: false, error: "Méthode non autorisée." });
    return;
  }
  const origin = req.headers.origin;
  if (origin && !allowedOrigins(env).has(origin)) {
    send(403, { ok: false, error: "Origine non autorisée." });
    return;
  }
  if (!String(req.headers["content-type"] ?? "").includes("application/json")) {
    send(415, { ok: false, error: "Content-Type application/json requis." });
    return;
  }
  if (Number(req.headers["content-length"] ?? 0) > VOICE_LIMITS.bodyBytesMax) {
    send(413, { ok: false, error: "Requête trop volumineuse." });
    return;
  }
  let user;
  try {
    user = devAuthBypass
      ? { uid: "dev-local" }
      : await verifyAdminRequest(req.headers.authorization, env);
  } catch (err) {
    const status = err instanceof AdminAuthError ? err.status : 401;
    send(status, {
      ok: false,
      error: err instanceof AdminAuthError ? err.message : "Connexion requise.",
    });
    return;
  }
  let body;
  try {
    body = await readJsonBody(req, VOICE_LIMITS.bodyBytesMax);
  } catch (err) {
    send(err instanceof BodyTooLargeError ? 413 : 400, {
      ok: false,
      error: err instanceof BodyTooLargeError ? err.message : "Requête invalide : JSON mal formé.",
    });
    return;
  }
  const mode = body?.mode;
  if (mode !== "stt" && mode !== "tts") {
    send(400, { ok: false, error: "Mode invalide." });
    return;
  }
  const who = user.uid || clientIp(req);
  const blocked = limiters[mode].find((allow) => !allow(who));
  if (blocked) {
    const seconds = Math.max(1, Math.ceil(blocked.retryAfterMs(who) / 1000));
    res.setHeader("Retry-After", String(seconds));
    send(429, { ok: false, error: "Trop de demandes : réessayez plus tard." });
    return;
  }
  let input;
  try {
    input = mode === "stt" ? parseSttInput(body) : parseTtsInput(body);
  } catch (err) {
    send(400, {
      ok: false,
      error: err instanceof VoiceInputError ? err.message : "Requête invalide.",
    });
    return;
  }

  const apiKey = env.XAI_API_KEY;
  if (!apiKey) {
    console.error("[voice] XAI_API_KEY manquante côté serveur");
    send(503, { ok: false, error: "Service vocal indisponible." });
    return;
  }

  /* Cliente fechou (cancelou a gravação / parou a leitura): corta o xAI. */
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), XAI_TIMEOUT_MS);
  res.on("close", () => controller.abort());
  console.info(`[voice] ${mode} uid=${user.uid ?? "?"}`);

  try {
    const tts = (withTimestamps) =>
      fetchImpl(`${XAI_BASE_URL}/tts`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: input.text,
          voice_id: input.voice,
          language: input.language,
          output_format: { codec: "mp3", sample_rate: 24000, bit_rate: 64000 },
          ...(withTimestamps ? { with_timestamps: true } : {}),
        }),
        signal: controller.signal,
      });
    let upstream =
      mode === "stt"
        ? await fetchImpl(`${XAI_BASE_URL}/stt`, {
            method: "POST",
            headers: { Authorization: `Bearer ${apiKey}` },
            body: sttForm(input),
            signal: controller.signal,
          })
        : await tts(input.timestamps);
    /* Marcas de tempo recusadas pela xAI (campo desconhecido): só o áudio —
       o cliente estima os tempos pelo texto. */
    if (mode === "tts" && input.timestamps && (upstream.status === 400 || upstream.status === 422)) {
      const detail = await upstream.text().catch(() => "");
      console.warn(`[voice] xAI tts sem marcas de tempo (${upstream.status}): ${detail.slice(0, 200)}`);
      upstream = await tts(false);
    }

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      console.error(`[voice] xAI ${mode} ${upstream.status}: ${detail.slice(0, 300)}`);
      if (upstream.status === 429 || upstream.status === 503) {
        res.setHeader("Retry-After", String(XAI_BUSY_RETRY_S));
        send(503, { ok: false, error: "Service vocal occupé : réessayez." });
      } else {
        send(502, { ok: false, error: "Service vocal indisponible." });
      }
      return;
    }

    if (mode === "stt") {
      const data = await upstream.json();
      send(200, {
        ok: true,
        text: sttText(data),
        language: typeof data?.language === "string" ? data.language : null,
        duration: typeof data?.duration === "number" ? data.duration : null,
      });
      return;
    }
    if (input.timestamps) {
      /* Vídeo-letra: JSON { audio (base64), marks (ou null) }. */
      const isJson = String(upstream.headers.get("content-type") ?? "").includes("json");
      const data = isJson ? await upstream.json() : null;
      const audio64 = data ? ttsAudioBase64(data) : Buffer.from(await upstream.arrayBuffer()).toString("base64");
      if (!audio64) {
        console.error(`[voice] xAI tts JSON sem áudio: ${Object.keys(data ?? {}).join(",")}`);
        send(502, { ok: false, error: "Service vocal indisponible." });
        return;
      }
      const marks = data ? timestampMarks(data) : null;
      if (data && !marks) console.warn(`[voice] marcas de tempo em forma desconhecida: ${Object.keys(data).join(",")}`);
      send(200, { ok: true, audio: audio64, marks });
      return;
    }
    const audio = Buffer.from(await upstream.arrayBuffer());
    res.statusCode = 200;
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Content-Length", String(audio.length));
    res.setHeader("Cache-Control", "no-store");
    res.end(audio);
  } catch (err) {
    if (controller.signal.aborted && res.writableEnded) return;
    console.error(`[voice] ${mode} échec:`, err instanceof Error ? err.message : err);
    if (!res.headersSent) {
      send(controller.signal.aborted ? 504 : 502, {
        ok: false,
        error: "Service vocal indisponible.",
      });
    }
  } finally {
    clearTimeout(timer);
  }
}

/** Multipart do STT: opções antes do ficheiro (a xAI ignora as de depois). */
function sttForm({ audio, mime, filename, language }) {
  const form = new FormData();
  form.append("model", STT_MODEL);
  if (language !== "auto") {
    form.append("language", language);
    form.append("format", "true");
  }
  form.append("file", new Blob([audio], { type: mime }), filename);
  return form;
}

export default function handler(req, res) {
  return handleVoice(req, res);
}
