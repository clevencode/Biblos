/** Firebase pronto (sem rede) para scripts/test-user-sync. */
import * as firestore from "firebase/firestore";

export async function ensureFirebase() { return { app: {}, auth: {} }; }
export async function ensureFirestore() { return {}; }
export function getFirebaseDb() { return {}; }
/* O plugin de run.mjs resolve "firebase/firestore" para mock-firestore.ts. */
export function firestoreSdk() { return firestore; }
