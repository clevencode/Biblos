/**
 * 📁 api/_lib/firebase-admin-auth.mjs  (servidor)
 *
 * Verifica o ID token do Firebase (Authorization: Bearer …) sem conta de
 * serviço: assinatura RS256 com as chaves públicas da Google (JWKS em cache
 * pelo `jose`), emissor/audiência do projeto e expiração. Acesso à IA só com
 * a custom claim `admin: true` — a mesma regra de firestore.rules.
 */
import { createRemoteJWKSet, jwtVerify } from "jose";

const JWKS_URL = new URL(
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
);
let jwks = null;

export class AdminAuthError extends Error {
  /** @param {401 | 403 | 503} status */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Token do cabeçalho `Authorization: Bearer <token>` (ou null). */
export function bearerToken(header) {
  const match = /^Bearer\s+([A-Za-z0-9._-]+)$/.exec(String(header ?? "").trim());
  return match ? match[1] : null;
}

/** Valida as claims já verificadas: utilizador real + claim admin. */
export function assertAdminClaims(payload) {
  if (!payload || typeof payload.sub !== "string" || !payload.sub) {
    throw new AdminAuthError(401, "Session invalide.");
  }
  if (payload.admin !== true) {
    throw new AdminAuthError(403, "Accès réservé à l'administrateur.");
  }
  return { uid: payload.sub };
}

/**
 * Aquecimento (GET da função): busca já as chaves públicas da Google, para
 * o 1.º pedido do leitor não esperar por elas. Falhas ignoradas.
 */
export async function warmAdminAuth() {
  jwks ??= createRemoteJWKSet(JWKS_URL);
  if (jwks.fresh) return;
  await jwks.reload().catch(() => {});
}

/**
 * @param {string | undefined} authorization cabeçalho Authorization
 * @param {Record<string, string | undefined>} env FIREBASE_PROJECT_ID (ou VITE_FIREBASE_PROJECT_ID)
 * @returns {Promise<{ uid: string }>}
 */
export async function verifyAdminRequest(authorization, env) {
  const projectId = env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID;
  if (!projectId) throw new AdminAuthError(503, "Authentification non configurée.");
  const token = bearerToken(authorization);
  if (!token) throw new AdminAuthError(401, "Connexion requise.");
  jwks ??= createRemoteJWKSet(JWKS_URL);
  let payload;
  try {
    ({ payload } = await jwtVerify(token, jwks, {
      algorithms: ["RS256"],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    }));
  } catch {
    throw new AdminAuthError(401, "Session expirée : reconnectez-vous.");
  }
  return assertAdminClaims(payload);
}
