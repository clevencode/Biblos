/**
 * Init Firebase único (Auth + Firestore offline persistent cache).
 * Textos bíblicos / índices de busca NÃO passam por aqui.
 *
 * Desempenho: o SDK do Firestore (~1,5 MB de fonte, com re2js/webchannel)
 * NÃO entra no bundle inicial — `ensureFirestore()` carrega-o por import()
 * só quando há sync/planos. `ensureFirebase()` (App + Auth) é leve.
 */

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { getAuth, type Auth } from "firebase/auth";
import type { Firestore } from "firebase/firestore";

/** Módulo `firebase/firestore` (carregado sob pedido). */
export type FirestoreSdk = typeof import("firebase/firestore");

type FirebaseWebOptions = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
};

function cleanEnv(value: string | undefined): string {
  return String(value ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

function readOptions(): FirebaseWebOptions | null {
  const apiKey = cleanEnv(import.meta.env.VITE_FIREBASE_API_KEY);
  const authDomain = cleanEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN);
  const projectId = cleanEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID);
  const appId = cleanEnv(import.meta.env.VITE_FIREBASE_APP_ID);
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return { apiKey, authDomain, projectId, appId };
}

export function isFirebaseConfigured(): boolean {
  return readOptions() != null;
}

/** Alias — reading-plans / legado. */
export function isReadingPlansFirebaseConfigured(): boolean {
  return isFirebaseConfigured();
}

export function getFirebaseWebOptionsForInit(): FirebaseWebOptions | null {
  return readOptions();
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let sdk: FirestoreSdk | null = null;
let appCheckStarted = false;
let initPromise: Promise<{ app: FirebaseApp; auth: Auth } | null> | null = null;
let dbPromise: Promise<Firestore | null> | null = null;

/**
 * App Check opcional — só arranca se `VITE_FIREBASE_APPCHECK_SITE_KEY` estiver definida.
 * Não activar enforcement na consola Firebase até a chave reCAPTCHA v3 estar OK.
 */
function ensureAppCheck(firebaseApp: FirebaseApp): void {
  if (appCheckStarted) return;
  appCheckStarted = true;
  const siteKey = cleanEnv(import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY);
  if (!siteKey) return;
  try {
    if (import.meta.env.DEV) {
      const debug = cleanEnv(import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN);
      (
        globalThis as typeof globalThis & {
          FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
        }
      ).FIREBASE_APPCHECK_DEBUG_TOKEN = debug || true;
    }
    initializeAppCheck(firebaseApp, {
      provider: new ReCaptchaV3Provider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn("[firebase] App Check init failed", err);
  }
}

function getOrInitApp(): FirebaseApp | null {
  if (app) return app;
  const options = readOptions();
  if (!options) return null;
  app = getApps().length ? getApp() : initializeApp(options);
  return app;
}

function getOrInitAuth(firebaseApp: FirebaseApp): Auth {
  if (auth) return auth;
  auth = getAuth(firebaseApp);
  return auth;
}

function getOrInitDb(firebaseApp: FirebaseApp, fs: FirestoreSdk): Firestore {
  if (db) return db;
  const {
    getFirestore,
    initializeFirestore,
    persistentLocalCache,
    persistentMultipleTabManager,
    persistentSingleTabManager,
  } = fs;
  try {
    db = initializeFirestore(firebaseApp, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("already been called")) {
      db = getFirestore(firebaseApp);
      return db;
    }
    /* WebView Capacitor: multi-tab manager pode falhar → single-tab. */
    try {
      db = initializeFirestore(firebaseApp, {
        localCache: persistentLocalCache({
          tabManager: persistentSingleTabManager({}),
        }),
      });
    } catch (inner) {
      const innerMsg = inner instanceof Error ? inner.message : String(inner);
      if (innerMsg.includes("already been called")) {
        db = getFirestore(firebaseApp);
      } else {
        console.warn("[firebase] persistent cache fallback", err, inner);
        db = getFirestore(firebaseApp);
      }
    }
  }
  return db;
}

/**
 * Inicializa App + Auth (leve: sem Firestore). Seguro chamar várias vezes.
 */
export async function ensureFirebase(): Promise<{
  app: FirebaseApp;
  auth: Auth;
} | null> {
  if (app && auth) return { app, auth };
  if (!isFirebaseConfigured()) return null;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const firebaseApp = getOrInitApp();
    if (!firebaseApp) return null;
    ensureAppCheck(firebaseApp);
    const firebaseAuth = getOrInitAuth(firebaseApp);
    return { app: firebaseApp, auth: firebaseAuth };
  })();

  try {
    return await initPromise;
  } catch (error) {
    console.error("[firebase] init", error);
    initPromise = null;
    return null;
  }
}

export function getFirebaseApp(): FirebaseApp | null {
  return app ?? getOrInitApp();
}

export function getFirebaseAuth(): Auth | null {
  const firebaseApp = getOrInitApp();
  if (!firebaseApp) return null;
  return getOrInitAuth(firebaseApp);
}

/**
 * Firestore (cache persistente multi-aba): carrega o SDK por import() na 1.ª
 * chamada (chunk à parte) e inicializa a DB. Seguro chamar várias vezes.
 */
export async function ensureFirestore(): Promise<Firestore | null> {
  if (db) return db;
  if (dbPromise) return dbPromise;
  dbPromise = (async () => {
    const ready = await ensureFirebase();
    if (!ready) return null;
    sdk ??= await import("firebase/firestore");
    return getOrInitDb(ready.app, sdk);
  })().catch((error) => {
    console.error("[firebase] firestore", error);
    dbPromise = null;
    return null;
  });
  return dbPromise;
}

/** DB já inicializada (síncrono) ou null. */
export function getFirebaseDb(): Firestore | null {
  return db;
}

/**
 * Funções do SDK do Firestore — válido depois de `ensureFirestore()` (ou de
 * `getFirebaseDb()` não nulo, que implica o SDK carregado).
 */
export function firestoreSdk(): FirestoreSdk {
  if (!sdk) throw new Error("[firebase] Firestore ainda não carregado");
  return sdk;
}
