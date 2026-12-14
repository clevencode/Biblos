/**
 * 📁 api/bible-study.mjs  (função serverless Vercel → POST /api/bible-study)
 *
 * Proxy seguro para o Grok (xAI). Dois modos no mesmo endpoint:
 * - estudo: `reference` + `verseText` → `{ ok, insight }` (secções fixas);
 * - conversa: + `question` (+ `history`) → `{ ok, answer }` (IA livre que
 *   consulta a Bíblia como documento de referência).
 * A chave `XAI_API_KEY` vive APENAS aqui (variável de ambiente
 * do servidor — Vercel → Settings → Environment Variables; em dev, `.env.local`
 * lida pelo middleware de vite.notion.ts). Nunca usar prefixo `VITE_`: tudo o
 * que começa por VITE_ entra no bundle do cliente.
 *
 * Acesso: SÓ ADMIN — ID token do Firebase com claim `admin` (verificado aqui,
 * não só escondido na UI). Cada pedido gera uma linha de auditoria no log.
 *
 * Proteções: só POST + JSON, corpo ≤ 8 KB, campos validados/sanitizados,
 * limite por IP, Origin conhecida, timeout 45 s, max_tokens 700, raciocínio
 * "low" (custo e latência), erros genéricos
 * (detalhes só no log do servidor, nunca a chave).
 */
import OpenAI from "openai";
import {
  LIMITS,
  StudyInputError,
  buildChatMessages,
  buildStudyMessages,
  createRateLimiter,
  normalizeAnswer,
  normalizeInsight,
  parseModelJson,
  parseStudyInput,
} from "./_lib/bible-study-core.mjs";
import { AdminAuthError, verifyAdminRequest } from "./_lib/firebase-admin-auth.mjs";

const XAI_BASE_URL = "https://api.x.ai/v1";
/** Modelo configurável sem redeploy de código (Vercel env `XAI_MODEL`). */
const DEFAULT_MODEL = "grok-4.7";
const MAX_TOKENS = 700;
/** Conversa livre: respostas mais longas quando a pergunta pede. */
const CHAT_MAX_TOKENS = 1000;
/**
 * grok-4.x raciocina antes de responder: em "low" o estudo leva ~11 s
 * (medido: ~330 tokens de raciocínio) contra ~37 s e ~2500 tokens no default.
 */
const REASONING_EFFORT = "low";
/** Abaixo do maxDuration da função (vercel.json: 60 s); sem retry (dobraria a espera). */
const XAI_TIMEOUT_MS = 45_000;

/** Origens do app (web prod, dev Vite, WebView Capacitor). CSV extra: STUDY_ALLOWED_ORIGINS. */
const DEFAULT_ORIGINS = [
  "https://biblos-2sj1.vercel.app",
  "http://localhost:5173",
  "http://localhost:4173",
  "https://localhost",
  "capacitor://localhost",
];

const allowRequest = createRateLimiter({ max: 20, windowMs: 10 * 60 * 1000 });

function allowedOrigins(env) {
  const extra = String(env.STUDY_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  return new Set([...DEFAULT_ORIGINS, ...extra]);
}

function clientIp(req) {
  const fwd = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim();
  return fwd || req.socket?.remoteAddress || "unknown";
}

/** Corpo JSON: Vercel já o entrega em `req.body`; em dev lê o stream com teto. */
async function readJsonBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === "string") return JSON.parse(req.body);
    return req.body;
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > LIMITS.bodyBytesMax) throw new StudyInputError("Requête trop volumineuse.");
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : null;
}

/**
 * @param {import("node:http").IncomingMessage & { body?: unknown }} req
 * @param {import("node:http").ServerResponse} res
 * @param {{ env?: Record<string, string | undefined>, devAuthBypass?: boolean }} [options]
 *   env (dev: loadEnv); devAuthBypass só pelo middleware do `vite dev` local —
 *   a função da Vercel chama sem opções e exige sempre admin.
 */
export async function handleBibleStudy(req, res, options = {}) {
  const env = options.env ?? process.env;
  /* Nunca em deploy: VERCEL é definido em todas as execuções da Vercel. */
  const devAuthBypass = options.devAuthBypass === true && !process.env.VERCEL;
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
  const contentLength = Number(req.headers["content-length"] ?? 0);
  if (contentLength > LIMITS.bodyBytesMax) {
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
    send(status, { ok: false, error: err instanceof AdminAuthError ? err.message : "Connexion requise." });
    return;
  }
  if (!allowRequest(user.uid || clientIp(req))) {
    send(429, { ok: false, error: "Trop de demandes : réessayez dans quelques minutes." });
    return;
  }

  let input;
  try {
    input = parseStudyInput(await readJsonBody(req));
  } catch (err) {
    const message =
      err instanceof StudyInputError ? err.message : "Requête invalide : JSON mal formé.";
    send(400, { ok: false, error: message });
    return;
  }

  const apiKey = env.XAI_API_KEY;
  if (!apiKey) {
    console.error("[bible-study] XAI_API_KEY manquante côté serveur");
    send(503, { ok: false, error: "L'étude par IA n'est pas encore disponible." });
    return;
  }

  try {
    const client = new OpenAI({
      apiKey,
      baseURL: XAI_BASE_URL,
      timeout: XAI_TIMEOUT_MS,
      maxRetries: 0,
    });
    const chat = Boolean(input.question);
    const startedAt = Date.now();
    const completion = await client.chat.completions.create({
      model: env.XAI_MODEL || DEFAULT_MODEL,
      max_tokens: chat ? CHAT_MAX_TOKENS : MAX_TOKENS,
      reasoning_effort: REASONING_EFFORT,
      /* Conversa: mais natural; estudo: mais estável. */
      temperature: chat ? 0.7 : 0.4,
      response_format: { type: "json_object" },
      messages: chat ? buildChatMessages(input) : buildStudyMessages(input),
    });
    const choice = completion.choices?.[0];
    /* Auditoria (sem conteúdo nem chave): quem, o quê, custo, tempo. */
    console.info("[bible-study] audit", {
      uid: user.uid,
      mode: chat ? "chat" : "study",
      reference: input.reference,
      questionChars: input.question?.length ?? 0,
      historyTurns: input.history?.length ?? 0,
      /* Quantos itens de perfil foram usados (não o conteúdo). */
      profileItems: input.profile
        ? Object.values(input.profile).reduce((n, list) => n + list.length, 0)
        : 0,
      tokens: completion.usage?.total_tokens,
      ms: Date.now() - startedAt,
    });
    const parsed = parseModelJson(choice?.message?.content);
    const result = chat ? normalizeAnswer(parsed) : normalizeInsight(parsed, input.reference);
    if (!result) {
      console.error("[bible-study] réponse inexploitable", { chat, finish: choice?.finish_reason });
      send(502, { ok: false, error: "La réponse de l'IA est incomplète. Réessayez." });
      return;
    }
    send(200, chat ? { ok: true, answer: result } : { ok: true, insight: result });
  } catch (err) {
    const status = err instanceof OpenAI.APIError ? err.status : undefined;
    console.error("[bible-study] échec xAI", { status, name: err?.name });
    if (status === 429) {
      send(503, { ok: false, error: "Le service est très sollicité : réessayez bientôt." });
      return;
    }
    send(502, { ok: false, error: "L'étude n'a pas pu être générée. Réessayez." });
  }
}

export default async function handler(req, res) {
  await handleBibleStudy(req, res);
}
