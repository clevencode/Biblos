/**
 * Última conta usada (login « Continuer en tant que … »): só local, só
 * contas reais, esquecida a pedido.
 */
const memory = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
};
let fails = 0;
function check(name: string, ok: boolean, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
  if (!ok) fails++;
}

const last = await import("../src/features/consumer-auth/data/lastAccount");
const { STORAGE_PREF_KEYS } = await import("../src/services/storage/StorageAdapter");
const KEY = STORAGE_PREF_KEYS.lastAccount;

check("sem login anterior: nada", last.readLastAccount() === null);
last.rememberAccount({ email: null, displayName: null, photoURL: null, isAnonymous: true });
check("sessão anónima não é « última conta »", last.readLastAccount() === null);
last.rememberAccount({ email: "ana@example.com", displayName: " Ana Lima ", photoURL: "https://lh3.example/p.jpg", isAnonymous: false }, new Date("2026-12-15T09:00:00Z"));
const a = last.readLastAccount();
check("conta Google lembrada (nome, email, foto https)", a?.email === "ana@example.com" && a.name === "Ana Lima" && a.photo === "https://lh3.example/p.jpg" && a.method === "google");
const raw = memory.get(KEY);
last.rememberAccount({ email: "ana@example.com", displayName: "Ana Lima", photoURL: "https://lh3.example/p.jpg", isAnonymous: false }, new Date("2026-12-15T18:00:00Z"));
check("mesma conta no mesmo dia: não reescreve (arranques)", memory.get(KEY) === raw);
last.rememberAccount({ email: "joao@example.com", displayName: null, photoURL: "http://inseguro/p.jpg", isAnonymous: false }, new Date("2026-12-16T09:00:00Z"));
const b = last.readLastAccount();
check("outra conta passa a ser a última; foto não-https ignorada", b?.email === "joao@example.com" && !b.name && !b.photo);
let notified = 0;
(globalThis as { window?: unknown }).window = { dispatchEvent: () => (notified += 1), addEventListener() {}, removeEventListener() {} };
(globalThis as { CustomEvent?: unknown }).CustomEvent ??= class { constructor(public type: string) {} };
last.forgetLastAccount();
check("« Oublier »: sai do aparelho e avisa o ecrã", last.readLastAccount() === null && !memory.has(KEY) && notified === 1);
memory.set(KEY, JSON.stringify({ method: "google", email: "pas-un-email" }));
check("registo inválido é ignorado", last.readLastAccount() === null);
memory.set(KEY, "{oops");
check("JSON corrompido é ignorado", last.readLastAccount() === null);

/* ——— Modal de login automático (sem conta) ——— */
const prompt = await import("../src/features/consumer-auth/data/signInPrompt");
const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 15, 9);
const base = { configured: true, status: "anonymous" as const, online: true, busy: false, now: T0 };
check("sem conta, com rede: aparece sozinho", prompt.shouldAutoPromptSignIn(base));
check("convidado offline (sem Firebase a responder): aparece quando há rede", prompt.shouldAutoPromptSignIn({ ...base, status: "offline_guest" }));
check("com conta: nunca", !prompt.shouldAutoPromptSignIn({ ...base, status: "authenticated" }));
check("a arrancar: ainda não", !prompt.shouldAutoPromptSignIn({ ...base, status: "initializing" }));
check("sem rede: não", !prompt.shouldAutoPromptSignIn({ ...base, online: false }));
check("outro ecrã aberto: não interrompe", !prompt.shouldAutoPromptSignIn({ ...base, busy: true }));
check("sem Firebase configurado: não", !prompt.shouldAutoPromptSignIn({ ...base, configured: false }));
prompt.markAutoPromptShown();
check("uma vez por abertura da app", !prompt.shouldAutoPromptSignIn(base));
prompt.resetLaunchForTests();
prompt.recordAutoPromptDismissed(T0);
check("« Plus tard »: não volta antes de 1 dia", !prompt.shouldAutoPromptSignIn({ ...base, now: T0 + DAY - 1 }));
check("« Plus tard »: volta depois de 1 dia", prompt.shouldAutoPromptSignIn({ ...base, now: T0 + DAY }));
prompt.recordAutoPromptDismissed(T0 + DAY);
check("2.º « Plus tard »: espera 3 dias", !prompt.shouldAutoPromptSignIn({ ...base, now: T0 + 4 * DAY - 1 }) && prompt.shouldAutoPromptSignIn({ ...base, now: T0 + 4 * DAY }));
prompt.recordAutoPromptDismissed(T0 + 4 * DAY);
prompt.recordAutoPromptDismissed(T0 + 11 * DAY);
check("3.º e seguintes: 7 dias", !prompt.shouldAutoPromptSignIn({ ...base, now: T0 + 18 * DAY - 1 }) && prompt.shouldAutoPromptSignIn({ ...base, now: T0 + 18 * DAY }));
prompt.resetAutoPrompt();
check("entrar numa conta repõe (volta a aparecer já)", prompt.shouldAutoPromptSignIn({ ...base, now: T0 + 12 * DAY }));
memory.set(STORAGE_PREF_KEYS.signInPrompt, "{oops");
check("estado corrompido: comporta-se como novo", prompt.nextAutoPromptAt() === 0);

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
