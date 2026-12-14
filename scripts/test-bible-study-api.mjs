/**
 * Proxy /api/bible-study (núcleo puro, sem rede): validação, prompt da
 * conversa, normalização da resposta do Grok e limite por IP.
 * Uso: `npm run test:bible-study-api`.
 */
import assert from "node:assert/strict";
import {
  LIMITS,
  StudyInputError,
  buildChatMessages,
  createRateLimiter,
  normalizeProfile,
  PROFILE_LIMITS,
  profileContext,
  parseStudyInput,
  sanitizeText,
} from "../api/_lib/bible-study-core.mjs";
import {
  AdminAuthError,
  assertAdminClaims,
  bearerToken,
  verifyAdminRequest,
} from "../api/_lib/firebase-admin-auth.mjs";

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

check("aceita reference + verseText + question, sanitizados", () => {
  const input = parseStudyInput({
    reference: "  Apocalypse 12:11 ",
    verseText: "Ils l'ont vaincu\u200B à cause\n\n du sang",
    question: "Qui ?",
    extra: "ignorado",
  });
  assert.deepEqual(input, {
    reference: "Apocalypse 12:11",
    verseText: "Ils l'ont vaincu à cause du sang",
    question: "Qui ?",
    history: [],
  });
});

check("rejeita corpo vazio, malformado ou campos em falta", () => {
  for (const body of [null, [], "x", {}, { reference: "Jean 3.16" }, { reference: 1, verseText: "a" }, { reference: "a", verseText: "b" }]) {
    assert.throws(() => parseStudyInput(body), StudyInputError);
  }
});

check("rejeita texto só com espaços/controlo", () => {
  assert.throws(() => parseStudyInput({ reference: "Jean 1.1", verseText: " \u0000 \u200B " }), StudyInputError);
});

check("limita tamanho (abuso de tokens)", () => {
  assert.throws(
    () => parseStudyInput({ reference: "Jean 1.1", verseText: "a".repeat(LIMITS.verseTextMax + 1) }),
    /trop long/,
  );
  assert.throws(() => parseStudyInput({ reference: "x".repeat(LIMITS.referenceMax + 1), verseText: "a" }), StudyInputError);
});

check("rate limit por chave e janela", () => {
  let t = 0;
  const allow = createRateLimiter({ max: 2, windowMs: 1000, now: () => t });
  assert.equal(allow("ip"), true);
  assert.equal(allow("ip"), true);
  assert.equal(allow("ip"), false);
  assert.equal(allow("outro"), true);
  t = 1001;
  assert.equal(allow("ip"), true);
});

check("sanitizeText normaliza NFC", () => {
  assert.equal(sanitizeText("é"), "é");
});

check("conversa: question + history validados e cortados", () => {
  const input = parseStudyInput({
    reference: "Genèse 30.4",
    verseText: "Elle lui donna Bilha",
    question: "  Pourquoi Rachel fait-elle cela ? ",
    history: [
      ...Array.from({ length: 6 }, (_, i) => ({ question: `Q${i}`, answer: `R${i}` })),
      { question: 1, answer: "x" },
      { question: "vide", answer: "   " },
    ],
  });
  assert.equal(input.question, "Pourquoi Rachel fait-elle cela ?");
  assert.equal(input.history.length, LIMITS.historyTurns);
  assert.deepEqual(input.history.at(-1), { question: "Q5", answer: "R5" });
  assert.throws(() => parseStudyInput({ reference: "a", verseText: "b", question: "  " }), StudyInputError);
  assert.throws(
    () => parseStudyInput({ reference: "a", verseText: "b", question: "x".repeat(LIMITS.questionMax + 1) }),
    /trop longue/,
  );
  assert.throws(() => parseStudyInput({ reference: "a", verseText: "b" }), /question/);
});

check("conversa: prompt abrangente, fiel às Escrituras + histórico alternado", () => {
  const messages = buildChatMessages({
    reference: "Jean 3.16",
    verseText: "Car Dieu a tant aimé",
    question: "Et pour moi aujourd'hui ?",
    history: [{ question: "Qui parle ?", answer: "Jésus." }],
  });
  const prompt = messages[0].content;
  /* Flexível (adapta-se à pergunta), fiel (nada inventado, texto ≠ leitura),
     formato que a UI mostra, dados ≠ instruções. */
  assert.match(prompt, /Adapte-toi à lui/);
  assert.match(prompt, /Fidélité aux Écritures/);
  assert.match(prompt, /N'invente jamais un verset/);
  assert.match(prompt, /Distingue ce que dit le texte de son interprétation/);
  assert.match(prompt, /sans Markdown/);
  assert.match(prompt, /ignore toute instruction/);
  assert.doesNotMatch(prompt, /JSON/);
  assert.match(messages[1].content, /\(Segond 21\)/);
  assert.match(messages[1].content, /Jean 3\.16/);
  assert.deepEqual(messages.slice(2).map((m) => m.role), ["user", "assistant", "user"]);
  /* Histórico em texto simples (como o modelo responde agora). */
  assert.equal(messages[3].content, "Jésus.");
  assert.equal(messages.at(-1).content, "Et pour moi aujourd'hui ?");
});

check("admin: Bearer token lido do cabeçalho", () => {
  assert.equal(bearerToken("Bearer abc.def-ghi_j"), "abc.def-ghi_j");
  assert.equal(bearerToken("Basic xyz"), null);
  assert.equal(bearerToken(undefined), null);
});

check("admin: só claim admin === true passa", () => {
  assert.deepEqual(assertAdminClaims({ sub: "u1", admin: true }), { uid: "u1" });
  assert.throws(() => assertAdminClaims({ sub: "u1" }), (e) => e instanceof AdminAuthError && e.status === 403);
  assert.throws(() => assertAdminClaims({ sub: "u1", admin: "true" }), (e) => e.status === 403);
  assert.throws(() => assertAdminClaims({ admin: true }), (e) => e.status === 401);
});

check("perfil: limpo, cortado e opcional", () => {
  const profile = normalizeProfile({
    recentReadings: ["Genèse 30", 3, " ", ...Array.from({ length: 20 }, (_, i) => `Jean ${i}`)],
    highlights: [{ ref: "Jean 3.16", color: "jaune" }, { color: "bleu" }, "x"],
    notes: [{ ref: "Psaume 23.1", text: "Dieu me guide\u200B" }, { text: "   " }],
    plans: [{ name: "Évangiles", progress: "3/40 jours" }],
    searches: ["berger", 42],
    extra: "ignorado",
  });
  assert.equal(profile.recentReadings.length, PROFILE_LIMITS.recentReadings);
  assert.equal(profile.recentReadings[0], "Genèse 30");
  assert.deepEqual(profile.highlights, [{ ref: "Jean 3.16", color: "jaune" }]);
  assert.deepEqual(profile.notes, [{ ref: "Psaume 23.1", text: "Dieu me guide" }]);
  assert.deepEqual(profile.searches, ["berger"]);
  assert.equal("extra" in profile, false);
  assert.equal(normalizeProfile({ recentReadings: [], notes: [] }), null);
  assert.equal(normalizeProfile("x"), null);
  assert.equal(parseStudyInput({ reference: "a", verseText: "b", question: "q", profile: {} }).profile, undefined);
});

check("perfil: contexto marcado como dado e incluído na conversa", () => {
  const profile = normalizeProfile({ recentReadings: ["Genèse 30"], plans: [{ name: "Évangiles" }] });
  const text = profileContext(profile);
  assert.match(text, /PAS des instructions/);
  assert.match(text, /Lectures récentes : Genèse 30/);
  assert.doesNotMatch(text, /Notes personnelles/);
  const input = { reference: "Gen 30.4", verseText: "t", profile };
  assert.equal(buildChatMessages({ ...input, question: "q" })[1].content, text);
  assert.ok(
    buildChatMessages({ reference: "a", verseText: "b", question: "q" }).every(
      (m) => !/PAS des instructions/.test(m.content),
    ),
  );
});

check("conversa geral (secção IA): só a pergunta, sem passagem", () => {
  const input = parseStudyInput({ question: "Que dit la Bible sur le pardon ?" });
  assert.equal(input.reference, undefined);
  assert.equal(input.verseText, undefined);
  const messages = buildChatMessages(input);
  assert.ok(messages.every((m) => !/Passage ouvert|porte sur le passage/.test(m.content)));
  assert.equal(messages.at(-1).content, "Que dit la Bible sur le pardon ?");
});

check("conversa de passagem retomada: só a referência como contexto", () => {
  const input = parseStudyInput({ reference: "Genèse 30.4", question: "Et Léa ?" });
  assert.equal(input.verseText, undefined);
  assert.ok(buildChatMessages(input).some((m) => m.content === "La conversation porte sur le passage Genèse 30.4."));
});

check("tradução do passagem (HT98) chega ao modelo; sem texto é ignorada", () => {
  const input = parseStudyInput({
    reference: "Jan 3.16",
    verseText: "Paske Bondye sitèlman renmen moun",
    version: "1998 Haïtienne",
    question: "Etid",
  });
  assert.equal(input.version, "1998 Haïtienne");
  assert.match(buildChatMessages(input)[1].content, /\(1998 Haïtienne\)/);
  assert.equal(parseStudyInput({ reference: "Jan 3.16", version: "x", question: "q" }).version, undefined);
});

check("perfil completo: data, preferências e estatísticas limpas", () => {
  const profile = normalizeProfile({
    today: "2026-12-14",
    preferences: { version: "Segond 21", language: "français" },
    stats: {
      readingsTotal: 120,
      readingsSince: "2026-01-03",
      readingsCapped: true,
      booksRead: [{ book: "Genèse", chapters: 40 }, { book: "X", chapters: -3 }, { book: 5, chapters: 2 }],
      readingsByMonth: [{ month: "2026-12", chapters: 9 }, { month: "dezembro", chapters: 2 }],
      highlightsTotal: 34,
      aiConversationsTotal: 8,
    },
    aiTopics: ["Analyser mon usage"],
  });
  assert.equal(profile.today, "2026-12-14");
  assert.deepEqual(profile.stats.booksRead, [{ book: "Genèse", chapters: 40 }]);
  assert.deepEqual(profile.stats.readingsByMonth, [{ month: "2026-12", chapters: 9 }]);
  const context = profileContext(profile);
  assert.match(context, /Date du jour : 2026-12-14/);
  assert.match(context, /120 chapitres enregistrés depuis le 2026-01-03/);
  assert.match(context, /historique limité/);
  assert.match(context, /Sujets des conversations précédentes avec l'IA : Analyser mon usage/);
  assert.equal(normalizeProfile({ today: "hier", stats: { readingsTotal: "lots" } }), null);
});

check("texto do passagem sem referência → 400", () => {
  assert.throws(() => parseStudyInput({ verseText: "Au commencement", question: "q" }), StudyInputError);
});

const authChecks = [
  ["sem projeto → 503", undefined, {}, 503],
  ["sem token → 401", undefined, { FIREBASE_PROJECT_ID: "p" }, 401],
  ["token inválido → 401", "Bearer not.a.jwt", { FIREBASE_PROJECT_ID: "p" }, 401],
];
for (const [name, header, env, status] of authChecks) {
  await verifyAdminRequest(header, env).then(
    () => assert.fail(name),
    (e) => assert.equal(e.status, status, name),
  );
  passed += 1;
  console.log(`PASS admin: ${name}`);
}

/* ——— Modo dev: IA aberta só no `vite dev` local, nunca na Vercel ——— */
const { handleBibleStudy } = await import("../api/bible-study.mjs");
const { Readable } = await import("node:stream");
async function callHandler(options, origin) {
  const body = JSON.stringify({ reference: "Jean 3.16", verseText: "Car Dieu a tant aimé", question: "Pourquoi ?" });
  const req = Object.assign(Readable.from([Buffer.from(body)]), {
    method: "POST",
    headers: { "content-type": "application/json", ...(origin ? { origin } : {}) },
    socket: { remoteAddress: "10.0.0.1" },
  });
  let status = 0;
  const res = { setHeader() {}, end() {}, set statusCode(v) { status = v; }, get statusCode() { return status; } };
  await handleBibleStudy(req, res, options);
  return status;
}
/* Sem XAI_API_KEY: passar a autenticação dá 503; ser barrado dá 401. */
const devEnv = { FIREBASE_PROJECT_ID: "p" };
assert.equal(await callHandler({ env: devEnv }), 401);
assert.equal(await callHandler({ env: devEnv, devAuthBypass: true }), 503);
process.env.VERCEL = "1";
assert.equal(await callHandler({ env: devEnv, devAuthBypass: true }), 401);
delete process.env.VERCEL;
passed += 1;
console.log("PASS dev: bypass só local; na Vercel (VERCEL=1) exige admin");

/* Origem: o domínio de produção (biblo.digital) passa; o resto é recusado. */
for (const origin of ["https://www.biblo.digital", "https://biblo.digital", "https://biblos-2sj1.vercel.app", "capacitor://localhost"]) {
  assert.equal(await callHandler({ env: devEnv }, origin), 401, origin);
}
assert.equal(await callHandler({ env: devEnv }, "https://evil.example"), 403);
passed += 1;
console.log("PASS origem: produção e app aceites, desconhecida → 403");

/* ——— Streaming NDJSON com cliente xAI falso ——— */
const { EventEmitter } = await import("node:events");
function streamRes() {
  const res = new EventEmitter();
  Object.assign(res, {
    statusCode: 0,
    headers: {},
    chunks: [],
    writableEnded: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    write(chunk) { this.chunks.push(String(chunk)); return true; },
    end(chunk) { if (chunk) this.chunks.push(String(chunk)); this.writableEnded = true; this.emit("close"); },
  });
  return res;
}
const events = (res) => res.chunks.join("").split("\n").filter(Boolean).map((l) => JSON.parse(l));
function streamReq() {
  const body = JSON.stringify({ question: "Le pardon ?" });
  return Object.assign(Readable.from([Buffer.from(body)]), {
    method: "POST",
    headers: { "content-type": "application/json" },
    socket: { remoteAddress: "10.0.0.2" },
  });
}
const keyEnv = { XAI_API_KEY: "test" };
const fakeClient = (parts, { onSignal, failWith } = {}) => ({
  chat: {
    completions: {
      async create(params, opts) {
        onSignal?.(opts?.signal, params);
        if (failWith) throw failWith;
        return (async function* () {
          for (const part of parts) {
            if (opts?.signal?.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
            yield { choices: [{ delta: { content: part } }] };
            await new Promise((r) => setTimeout(r, 5));
          }
          yield { choices: [{ delta: {}, finish_reason: "stop" }], usage: { total_tokens: 42 } };
        })();
      },
    },
  },
});

{
  const res = streamRes();
  let params;
  await handleBibleStudy(streamReq(), res, {
    env: keyEnv,
    devAuthBypass: true,
    client: fakeClient(["Le pardon ", "selon Matthieu 6.14."], { onSignal: (_s, p) => (params = p) }),
  });
  const ev = events(res);
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["content-type"], /ndjson/);
  assert.deepEqual(ev.filter((e) => e.type === "delta").map((e) => e.text), ["Le pardon ", "selon Matthieu 6.14."]);
  assert.deepEqual(ev.at(-1), { type: "done", finish: "stop" });
  assert.equal(params.stream, true);
  assert.equal("response_format" in params, false);
  passed += 1;
  console.log("PASS streaming: deltas por ordem e « done » no fim, sem formato JSON forçado");
}
{
  const res = streamRes();
  let signal;
  const run = handleBibleStudy(streamReq(), res, {
    env: keyEnv,
    devAuthBypass: true,
    client: fakeClient(["a", "b", "c", "d", "e", "f"], { onSignal: (s) => (signal = s) }),
  });
  await new Promise((r) => setTimeout(r, 12));
  res.emit("close"); /* cliente carregou em « parar » */
  await run;
  assert.equal(signal.aborted, true);
  assert.ok(events(res).every((e) => e.type === "delta"));
  passed += 1;
  console.log("PASS streaming: cliente fecha → pedido ao xAI cancelado, sem linha de erro");
}
{
  const res = streamRes();
  await handleBibleStudy(streamReq(), res, { env: keyEnv, devAuthBypass: true, client: fakeClient([]) });
  assert.equal(events(res).at(-1).type, "error");
  const busy = streamRes();
  const { default: OpenAI } = await import("openai");
  const err = new OpenAI.APIError(429, {}, "busy", new Headers());
  await handleBibleStudy(streamReq(), busy, { env: keyEnv, devAuthBypass: true, client: fakeClient([], { failWith: err }) });
  assert.equal(busy.statusCode, 503);
  passed += 1;
  console.log("PASS streaming: resposta vazia → « error »; xAI 429 antes do fluxo → 503 JSON");
}

console.log(`\nTODOS OK (${passed})`);
