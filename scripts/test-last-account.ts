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

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
