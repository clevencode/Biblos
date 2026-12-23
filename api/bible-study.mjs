/**
 * 📁 api/bible-study.mjs  (função serverless Vercel → POST /api/bible-study)
 *
 * Proxy seguro para o Grok (xAI): conversa livre ancorada na Bíblia —
 * `question` (+ `history`, passagem e perfil opcionais) → resposta em texto
 * simples, em streaming NDJSON (`ping` enquanto a IA raciocina, `delta` …
 * `done` | `error`). Erros antes do
 * streaming: JSON `{ ok: false, error }` com o código HTTP.
 * A chave `XAI_API_KEY` vive APENAS aqui (variável de ambiente
 * do servidor — Vercel → Settings → Environment Variables; em dev, `.env.local`
 * lida pelo middleware de vite.devApi.ts). Nunca usar prefixo `VITE_`: tudo o
 * que começa por VITE_ entra no bundle do cliente.
 *
 * Acesso: SÓ ADMIN — ID token do Firebase com claim `admin` (verificado aqui,
 * não só escondido na UI). Cada pedido gera uma linha de auditoria no log.
 *
 * Nós de contexto: o cliente envia só o resumo do nó anterior + as trocas do
 * nó atual (janela deslizante); `mode: "summarize"` resume um nó completo
 * em ≤ 3 linhas (JSON, sem streaming).
 *
 * Texto em estatuto: `mode: "text"` lê o texto que o leitor escreveu no
 * editor e devolve o que entendeu, notas de correção e versões prontas a
 * aplicar (JSON, sem streaming, limite próprio).
 *
 * Proteções: só POST + JSON, corpo ≤ 32 KB, campos validados/sanitizados,
 * limite por utilizador (por minuto e por 10 min; resumos à parte), Origin conhecida, timeout 45 s, max_tokens 2400, raciocínio
 * "low" (custo e latência), pedido ao xAI cancelado quando o cliente fecha,
 * erros genéricos (detalhes só no log do servidor, nunca a chave).
 *
 * Tempo de resposta (sem mexer na qualidade):
 * - cliente xAI reutilizado entre pedidos da mesma instância (ligação
 *   keep-alive: sem novo aperto TLS a cada pergunta);
 * - cache de prompt do xAI: início do prompt estável + `x-grok-conv-id` por
 *   leitor e passagem (as perguntas seguintes da conversa leem o início da
 *   cache — menos tempo até à 1.ª palavra); `cachedTokens` no log;
 * - verificação do login e leitura do corpo em paralelo;
 * - `GET` = aquecimento: o app chama-o ao abrir a barra de pergunta — a
 *   função acorda e as chaves do login já estão em cache quando se envia;
 * - qualidade adaptativa: pergunta simples de facto (`answerTier` « quick »)
 *   vai para `XAI_FAST_MODEL`, se configurado (senão, o modelo de sempre).
 */
import OpenAI from "openai";
import {
  LIMITS,
  StudyInputError,
  buildChatMessages,
  buildSummaryMessages,
  buildTextAssistMessages,
  answerTier,
  conversationCacheId,
  createRateLimiter,
  parseStudyInput,
  parseSummaryInput,
  parseTextAssistInput,
  parseTextAssistOutput,
} from "./_lib/bible-study-core.mjs";
import { AdminAuthError, verifyAdminRequest, warmAdminAuth } from "./_lib/firebase-admin-auth.mjs";
import {
  BodyTooLargeError,
  allowedOrigins,
  clientIp,
  readJsonBody,
} from "./_lib/http.mjs";

const XAI_BASE_URL = "https://api.x.ai/v1";
/** Modelo configurável sem redeploy de código (Vercel env `XAI_MODEL`). */
const DEFAULT_MODEL = "grok-4.7";
/** Até um estudo completo (~700 palavras, também em hebraico/grego). */
const MAX_TOKENS = 2400;
/**
 * grok-4.x raciocina antes de responder: em "low" o estudo leva ~11 s
 * (medido: ~330 tokens de raciocínio) contra ~37 s e ~2500 tokens no default.
 */
const REASONING_EFFORT = "low";
/** Abaixo do maxDuration da função (vercel.json: 60 s); sem retry (dobraria a espera). */
const XAI_TIMEOUT_MS = 45_000;

/**
 * Sinal de vida enquanto a IA raciocina (ainda sem texto): o cliente sabe que
 * o pedido avança — sem aviso de demora nem corte por inatividade em pedidos
 * longos. Bem abaixo dos 8 s do aviso « lento » do cliente.
 */
const HEARTBEAT_MS = 4_000;

/** xAI ocupado (429/503): `Retry-After` sugerido ao cliente, em segundos. */
const XAI_BUSY_RETRY_S = 3;

/** Resumo de um nó (≤ 3 linhas): curto, sem streaming. */
const SUMMARY_MAX_TOKENS = 300;
const SUMMARY_TIMEOUT_MS = 20_000;
/** Texto em estatuto: 3 versões de ≤ 700 caracteres + notas (com raciocínio). */
const TEXT_MAX_TOKENS = 1800;
const TEXT_TIMEOUT_MS = 30_000;

/* Um cliente por chave e timeout, reutilizado pela instância (keep-alive). */
const clients = new Map();
function xaiClient(apiKey, timeout) {
  const key = `${timeout}|${apiKey}`;
  let client = clients.get(key);
  if (!client) {
    client = new OpenAI({ apiKey, baseURL: XAI_BASE_URL, timeout, maxRetries: 0 });
    clients.set(key, client);
  }
  return client;
}

/*
 * Limites por utilizador (memória da instância): por minuto trava ciclos
 * (cliente em loop, cliques repetidos); por 10 min, o custo de uma sessão.
 * O resumo silencioso tem o seu próprio teto — não gasta os pedidos do leitor.
 */
const allowPerMinute = createRateLimiter({ max: 8, windowMs: 60 * 1000 });
const allowRequest = createRateLimiter({ max: 20, windowMs: 10 * 60 * 1000 });
const allowSummary = createRateLimiter({ max: 3, windowMs: 60 * 1000 });
/* Texto em estatuto: limite à parte (não gasta as perguntas do chat). */
const allowTextPerMinute = createRateLimiter({ max: 6, windowMs: 60 * 1000 });
const allowText = createRateLimiter({ max: 30, windowMs: 10 * 60 * 1000 });

/**
 * @param {import("node:http").IncomingMessage & { body?: unknown }} req
 * @param {import("node:http").ServerResponse} res
 * @param {{ env?: Record<string, string | undefined>, devAuthBypass?: boolean,
 *   client?: { chat: { completions: { create: Function } } } }} [options]
 *   env (dev: loadEnv); devAuthBypass só pelo middleware do `vite dev` local —
 *   a função da Vercel chama sem opções e exige sempre admin; client só nos
 *   testes (cliente xAI falso).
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
  /* Aquecimento: acorda a instância e prepara as chaves do login. */
  if (req.method === "GET" || req.method === "HEAD") {
    if (!devAuthBypass) await warmAdminAuth();
    res.statusCode = 204;
    res.setHeader("Cache-Control", "no-store");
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
  /* Login e corpo em paralelo (o login decide primeiro o erro). */
  const [auth, parsed] = await Promise.allSettled([
    devAuthBypass
      ? Promise.resolve({ uid: "dev-local" })
      : verifyAdminRequest(req.headers.authorization, env),
    readJsonBody(req, LIMITS.bodyBytesMax),
  ]);
  if (auth.status === "rejected") {
    const err = auth.reason;
    const status = err instanceof AdminAuthError ? err.status : 401;
    send(status, { ok: false, error: err instanceof AdminAuthError ? err.message : "Connexion requise." });
    return;
  }
  const user = auth.value;
  if (parsed.status === "rejected") {
    const message =
      parsed.reason instanceof BodyTooLargeError
        ? parsed.reason.message
        : "Requête invalide : JSON mal formé.";
    send(400, { ok: false, error: message });
    return;
  }
  const body = parsed.value;
  const summarize = body?.mode === "summarize";
  const textAssist = body?.mode === "text";
  const who = user.uid || clientIp(req);
  const limiters = summarize
    ? [allowSummary]
    : textAssist
      ? [allowTextPerMinute, allowText]
      : [allowPerMinute, allowRequest];
  const blocked = limiters.find((allow) => !allow(who));
  if (blocked) {
    /* Quando a janela abre: o cliente espera sozinho se for curto (≤ 20 s)
       ou diz ao leitor quanto falta (RFC 9110 Retry-After). */
    const seconds = Math.max(1, Math.ceil(blocked.retryAfterMs(who) / 1000));
    res.setHeader("Retry-After", String(seconds));
    send(429, { ok: false, error: "Trop de demandes : réessayez plus tard." });
    return;
  }

  let input;
  try {
    input = summarize
      ? parseSummaryInput(body)
      : textAssist
        ? parseTextAssistInput(body)
        : parseStudyInput(body);
  } catch (err) {
    const message =
      err instanceof StudyInputError ? err.message : "Requête invalide.";
    send(400, { ok: false, error: message });
    return;
  }

  const apiKey = env.XAI_API_KEY;
  if (!apiKey) {
    console.error("[bible-study] XAI_API_KEY manquante côté serveur");
    send(503, { ok: false, error: "L'étude par IA n'est pas encore disponible." });
    return;
  }

  if (summarize) {
    await summarizeNode(input, { env, apiKey, user, send, client: options.client });
    return;
  }
  if (textAssist) {
    await assistText(input, { env, apiKey, user, send, res, client: options.client });
    return;
  }

  /* Cliente fechou (botão « parar », saiu do ecrã): corta o pedido ao xAI —
     não se paga por tokens que ninguém lê. */
  const upstream = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) upstream.abort();
  };
  res.on("close", onClose);

  let stream;
  const startedAt = Date.now();
  const tier = answerTier(input);
  const model =
    (tier === "quick" && env.XAI_FAST_MODEL) || env.XAI_MODEL || DEFAULT_MODEL;
  try {
    const client = options.client ?? xaiClient(apiKey, XAI_TIMEOUT_MS);
    stream = await client.chat.completions.create(
      {
        model,
        max_tokens: MAX_TOKENS,
        reasoning_effort: REASONING_EFFORT,
        /* Fiel ao texto sem perder o tom natural. */
        temperature: 0.4,
        stream: true,
        stream_options: { include_usage: true },
        messages: buildChatMessages(input),
      },
      {
        signal: upstream.signal,
        headers: { "x-grok-conv-id": conversationCacheId(user.uid, input.reference) },
      },
    );
  } catch (err) {
    res.off("close", onClose);
    if (upstream.signal.aborted) return;
    const status = err instanceof OpenAI.APIError ? err.status : undefined;
    console.error("[bible-study] échec xAI", { status, name: err?.name });
    if (status === 429 || status === 503) {
      /* xAI sobrecarregado: transitório — o cliente volta a tentar sozinho. */
      res.setHeader("Retry-After", String(XAI_BUSY_RETRY_S));
      send(503, { ok: false, error: "Le service est très sollicité : réessayez bientôt." });
      return;
    }
    send(502, { ok: false, error: "La réponse n'a pas pu être générée. Réessayez." });
    return;
  }

  /* Streaming NDJSON: uma linha JSON por evento — « delta » (texto novo),
     depois « done » ou « error ». O cliente mostra o texto à medida que chega. */
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-transform");
  res.setHeader("X-Accel-Buffering", "no");
  const line = (event) => res.write(`${JSON.stringify(event)}\n`);
  let chars = 0;
  let tokens;
  let reasoningTokens;
  let cachedTokens;
  let finish;
  /* Tempo até à 1.ª palavra (o que o leitor sente como espera). */
  let firstTextMs;
  /* « ping » já (a IA recebeu o pedido) e depois a cada HEARTBEAT_MS até ao
     1.º texto; a partir daí o próprio texto é o sinal de vida. */
  line({ type: "ping" });
  const heartbeat = setInterval(() => {
    if (!chars && !res.writableEnded) line({ type: "ping" });
  }, HEARTBEAT_MS);
  heartbeat.unref?.();
  try {
    for await (const chunk of stream) {
      const choice = chunk.choices?.[0];
      const text = choice?.delta?.content;
      if (text) {
        if (!chars) {
          clearInterval(heartbeat);
          firstTextMs = Date.now() - startedAt;
        }
        chars += text.length;
        line({ type: "delta", text });
      }
      if (choice?.finish_reason) finish = choice.finish_reason;
      if (chunk.usage) {
        tokens = chunk.usage.total_tokens;
        reasoningTokens = chunk.usage.completion_tokens_details?.reasoning_tokens;
        cachedTokens = chunk.usage.prompt_tokens_details?.cached_tokens;
      }
    }
    if (!chars) {
      console.error("[bible-study] réponse vide", { finish });
      line({ type: "error", error: "La réponse de l'IA est vide. Réessayez." });
    } else {
      line({ type: "done", finish: finish ?? null });
    }
  } catch (err) {
    if (!upstream.signal.aborted) {
      console.error("[bible-study] flux interrompu", { name: err?.name });
      line({ type: "error", error: "La réponse a été interrompue. Réessayez." });
    }
  } finally {
    clearInterval(heartbeat);
    res.off("close", onClose);
    /* Auditoria (sem conteúdo nem chave): quem, o quê, custo, tempo. */
    console.info("[bible-study] audit", {
      uid: user.uid,
      reference: input.reference,
      questionChars: input.question.length,
      historyTurns: input.history.length,
      summary: Boolean(input.summary),
      reading: Boolean(input.reading),
      intent: input.intent,
      /* Quantos itens de perfil foram usados (não o conteúdo). */
      profileItems: input.profile
        ? Object.values(input.profile).reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0)
        : 0,
      answerChars: chars,
      stopped: upstream.signal.aborted,
      tier,
      model,
      tokens,
      reasoningTokens,
      cachedTokens,
      firstTextMs,
      ms: Date.now() - startedAt,
    });
    if (!res.writableEnded) res.end();
  }
}

/**
 * Resumo silencioso de um nó completo: os pontos bíblicos em ≤ 3 linhas,
 * resposta JSON `{ ok, summary }`. Falha → 502 (o cliente usa um resumo local).
 */
async function summarizeNode(input, { env, apiKey, user, send, client: injected }) {
  const startedAt = Date.now();
  let tokens;
  let ok = false;
  try {
    const client = injected ?? xaiClient(apiKey, SUMMARY_TIMEOUT_MS);
    const completion = await client.chat.completions.create({
      model: env.XAI_MODEL || DEFAULT_MODEL,
      max_tokens: SUMMARY_MAX_TOKENS,
      reasoning_effort: REASONING_EFFORT,
      temperature: 0.2,
      messages: buildSummaryMessages(input),
    });
    tokens = completion?.usage?.total_tokens;
    const summary = String(completion?.choices?.[0]?.message?.content ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join("\n")
      .slice(0, LIMITS.summaryMax);
    if (!summary) {
      send(502, { ok: false, error: "Résumé vide." });
      return;
    }
    ok = true;
    send(200, { ok: true, summary });
  } catch (err) {
    const status = err instanceof OpenAI.APIError ? err.status : undefined;
    console.error("[bible-study] échec résumé", { status, name: err?.name });
    send(502, { ok: false, error: "Le résumé n'a pas pu être généré." });
  } finally {
    console.info("[bible-study] audit résumé", {
      uid: user.uid,
      historyTurns: input.history.length,
      ok,
      tokens,
      ms: Date.now() - startedAt,
    });
  }
}

/**
 * Texto em estatuto: o que a IA entendeu, notas e versões prontas a aplicar —
 * JSON `{ ok, meaning, notes, suggestions }`. Sem JSON utilizável → 502.
 */
async function assistText(input, { env, apiKey, user, send, res, client: injected }) {
  const startedAt = Date.now();
  let tokens;
  let ok = false;
  try {
    const client = injected ?? xaiClient(apiKey, TEXT_TIMEOUT_MS);
    const completion = await client.chat.completions.create({
      model: env.XAI_MODEL || DEFAULT_MODEL,
      max_tokens: TEXT_MAX_TOKENS,
      reasoning_effort: REASONING_EFFORT,
      /* Correções estáveis; as versões alternativas ainda variam um pouco. */
      temperature: 0.3,
      messages: buildTextAssistMessages(input),
    });
    tokens = completion?.usage?.total_tokens;
    const result = parseTextAssistOutput(completion?.choices?.[0]?.message?.content);
    if (!result) {
      console.error("[bible-study] texte : réponse illisible");
      send(502, { ok: false, error: "La réponse de l'IA est illisible. Réessayez." });
      return;
    }
    ok = true;
    send(200, { ok: true, ...result });
  } catch (err) {
    const status = err instanceof OpenAI.APIError ? err.status : undefined;
    console.error("[bible-study] échec texte", { status, name: err?.name });
    if (status === 429 || status === 503) {
      res.setHeader("Retry-After", String(XAI_BUSY_RETRY_S));
      send(503, { ok: false, error: "Le service est très sollicité : réessayez bientôt." });
      return;
    }
    send(502, { ok: false, error: "La réponse n'a pas pu être générée. Réessayez." });
  } finally {
    /* Auditoria sem conteúdo. */
    console.info("[bible-study] audit texte", {
      uid: user.uid,
      textChars: input.text.length,
      request: Boolean(input.request),
      ok,
      tokens,
      ms: Date.now() - startedAt,
    });
  }
}

export default async function handler(req, res) {
  await handleBibleStudy(req, res);
}
