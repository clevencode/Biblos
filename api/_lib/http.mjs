/**
 * Utilitários HTTP partilhados pelas funções `api/` com IA (estudo, voz):
 * origens do app, IP do cliente e leitura do corpo JSON com teto.
 */

/** Origens do app (web prod, dev Vite, WebView Capacitor). CSV extra: STUDY_ALLOWED_ORIGINS. */
const DEFAULT_ORIGINS = [
  "https://www.biblo.digital",
  "https://biblo.digital",
  "https://biblos-2sj1.vercel.app",
  "http://localhost:5173",
  "http://localhost:4173",
  "https://localhost",
  "capacitor://localhost",
];

export function allowedOrigins(env) {
  const extra = String(env.STUDY_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  return new Set([...DEFAULT_ORIGINS, ...extra]);
}

export function clientIp(req) {
  const fwd = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim();
  return fwd || req.socket?.remoteAddress || "unknown";
}

export class BodyTooLargeError extends Error {
  constructor() {
    super("Requête trop volumineuse.");
  }
}

/** Corpo JSON: Vercel já o entrega em `req.body`; em dev lê o stream com teto. */
export async function readJsonBody(req, maxBytes) {
  if (req.body !== undefined) {
    if (typeof req.body === "string") return JSON.parse(req.body);
    return req.body;
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new BodyTooLargeError();
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : null;
}
