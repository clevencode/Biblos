/** Conversa com IA (serviço mock): contrato da resposta. Uso: `npm run test:ai-study`. */
import {
  mockStudyAnswer,
  mockVerseStudyService,
  studyReferenceLabel,
  setMockPacing,
} from "../src/features/ai-study/data/mockVerseStudyService";

/* Ritmo rápido: o mesmo streaming e as mesmas novas tentativas, sem segundos
   reais de espera. */
setMockPacing({ latencyMs: 30, wordMs: 3 });
(await import("../src/features/ai-study/presentation/studyExchange")).setRetryTimeScale(0.01);

let fails = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) fails += 1;
}
const req = (bookId: string, chapterId: string, verses: number[]) => ({
  verseText: "",
  bookId,
  chapterId,
  verses,
  versionId: "s21",
});

check("rótulo de um versículo", studyReferenceLabel(req("JHN", "3", [16])) === "Jean 3.16");
check("rótulo de intervalo ordenado", studyReferenceLabel(req("ROM", "8", [29, 28])) === "Romains 8.28-29");

const answer = mockStudyAnswer(req("PSA", "23", [1]), "  Pourquoi un berger ?  ");
check("resposta genérica cita a pergunta", answer.text.includes("« Pourquoi un berger ? »"));

const sampleAnswer = mockStudyAnswer(req("GEN", "30", [4]), "Explication de ce verset");
check(
  "amostra com resposta: parágrafos + referências navegáveis",
  sampleAnswer.text.split(/\n{2,}/).length > 1 &&
    sampleAnswer.refs.every((r) => /^[1-3A-Z]{3}\.\d+\.\d+$/.test(r.usfm)),
);

let threw = false;
try {
  mockStudyAnswer(req("JHN", "3", []), "?");
} catch {
  threw = true;
}
check("sem versículos: erro explícito", threw);

check(
  "sem estudo pré-definido: o serviço só conversa",
  !("study" in mockVerseStudyService) && typeof mockVerseStudyService.ask === "function",
);

{
  const answer = await mockVerseStudyService.chat({ versionId: "s21" }, "Le pardon ?", { turns: [] });
  check("conversa geral (demo): resposta com referência", answer.text.includes("Le pardon ?") && answer.refs.length === 1);
}

/* ——— Referências citadas no texto → clicáveis ——— */
{
  const { splitCitations } = await import("../src/features/ai-study/domain/citations");
  const refsOf = (text: string, refs = [] as { label: string; usfm: string }[]) =>
    splitCitations(text, refs).flatMap((s) => (s.kind === "ref" ? [`${s.text}=${s.usfm}`] : []));
  check("versículo simples", refsOf("Voir Genèse 16.2 aussi.").join() === "Genèse 16.2=GEN.16.2");
  check("intervalo e livro numerado", refsOf("Lisez 1 Corinthiens 13.4-7.").join() === "1 Corinthiens 13.4-7=1CO.13.4-7");
  check("« 1 Jean » não vira « Jean »", refsOf("cf. 1 Jean 4.8").join() === "1 Jean 4.8=1JN.4.8");
  check("só capítulo e vírgula francesa", refsOf("Jean 3 et Jean 3,16").join("|") === "Jean 3=JHN.3|Jean 3,16=JHN.3.16");
  check("singular « Psaume »", refsOf("Psaume 23.1").join() === "Psaume 23.1=PSA.23.1");
  check("nome sem número fica texto", refsOf("Jean dit que Jésus est la lumière.").length === 0);
  check("rótulo do chip usa o USFM da IA", refsOf("Voir Genèse 30.6-8", [{ label: "Genèse 30.6-8", usfm: "GEN.30.6" }]).join() === "Genèse 30.6-8=GEN.30.6");
  check("HT98: Jan 3.16 e 1 Korent 13.4-7", refsOf("Li Jan 3.16 ak 1 Korent 13.4-7.").join("|") === "Jan 3.16=JHN.3.16|1 Korent 13.4-7=1CO.13.4-7");
  check("HT98: Jenèz 1:1 e Sòm 23.1", refsOf("Jenèz 1:1, Sòm 23.1").join("|") === "Jenèz 1:1=GEN.1.1|Sòm 23.1=PSA.23.1");
  check("HT98: palavra corrente sem versículo fica texto", refsOf("nan menm jan 2 moun travay 3 jou").length === 0);
  check("HT98: 1 Jan não vira Jan", refsOf("1 Jan 4.8").join() === "1 Jan 4.8=1JN.4.8");
  check(
    "conjunto de versículos do mesmo capítulo = um link do 1.º ao último",
    refsOf("Lis Jean 3:16, 18, 21 ce soir.").join() === "Jean 3:16, 18, 21=JHN.3.16-21" &&
      refsOf("Romains 8:28, 31-39.").join() === "Romains 8:28, 31-39=ROM.8.28-39",
  );
  check(
    "conjunto: outro capítulo, outro livro ou capítulos soltos não entram",
    refsOf("Jean 3:16, 2 Corinthiens 5:17").join("|") === "Jean 3:16=JHN.3.16|2 Corinthiens 5:17=2CO.5.17" &&
      refsOf("Jean 3:16, 4:2").join() === "Jean 3:16=JHN.3.16" &&
      refsOf("Ps 23, 24").join() === "Ps 23=PSA.23",
  );
  const parts = splitCitations("Avant Genèse 1.1 après");
  check("texto à volta preservado", parts.map((p) => p.text).join("") === "Avant Genèse 1.1 après" && parts.length === 3);
}

/* ——— Voz: falhas passageiras tentam outra vez, sem acesso não ——— */
{
  const vs = await import("../src/features/ai-study/data/voiceService");
  check(
    "voz: rede / ocupado / erro do servidor tentam de novo; sem acesso e vazio não",
    vs.isTransientVoiceError(new vs.VoiceError("busy", 1000)) &&
      vs.isTransientVoiceError(new vs.VoiceError("network")) &&
      vs.isTransientVoiceError(new vs.VoiceError("failed")) &&
      !vs.isTransientVoiceError(new vs.VoiceError("forbidden")) &&
      !vs.isTransientVoiceError(new vs.VoiceError("empty")) &&
      !vs.isTransientVoiceError(new DOMException("aborted", "AbortError")),
  );
}

/* ——— Histórico de conversas (secção IA): gravar, arquivar, apagar, pesquisar ——— */
{
  const memory = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
    removeItem: (k: string) => void memory.delete(k),
  };
  const store = await import("../src/features/ai-study/data/conversationStore");
  const meta = (id: string, reference: string) => ({
    id,
    bookId: "GEN",
    chapterId: "30",
    verses: [4],
    versionId: "s21",
    reference,
  });
  const answer = { text: "Réponse sur Bilha", refs: [] };
  let notified = 0;
  const stop = store.subscribeConversations(() => (notified += 1));
  store.recordExchange(meta("GEN.30.4", "Genèse 30.4"), { question: "Pourquoi Rachel ?", answer, at: 1000 });
  store.recordExchange(meta("GEN.30.4", "Genèse 30.4"), { question: "Et Léa ?", answer, at: 2000 });
  store.recordExchange(meta("JHN.3.16", "Jean 3.16"), { question: "Amour", answer, at: 3000 });
  const list = store.listConversations();
  check("uma conversa por passagem, mais recente primeiro", list.length === 2 && list[0]!.id === "JHN.3.16");
  check("trocas acumuladas por ordem", store.getConversation("GEN.30.4")?.exchanges.map((e) => e.question).join("|") === "Pourquoi Rachel ?|Et Léa ?");
  check("subscribers avisados", notified === 3);
  store.setConversationArchived("GEN.30.4", true);
  check("arquivar", store.getConversation("GEN.30.4")?.archived === true);
  store.recordExchange(meta("GEN.30.4", "Genèse 30.4"), { question: "Encore", answer, at: 4000 });
  check("perguntar de novo desarquiva", store.getConversation("GEN.30.4")?.archived === false);
  store.deleteConversation("JHN.3.16");
  check("apagar uma conversa", store.getConversation("JHN.3.16") === null && store.listConversations().length === 1);
  for (let i = 0; i < store.MAX_EXCHANGES + 5; i += 1) {
    store.recordExchange(meta("PSA.23.1", "Psaume 23.1"), { question: `Q${i}`, answer, at: 5000 + i });
  }
  check("teto de trocas por conversa", store.getConversation("PSA.23.1")?.exchanges.length === store.MAX_EXCHANGES);
  store.setConversationArchived("PSA.23.1", true);
  store.deleteConversation("PSA.23.1");
  store.deleteConversation("GEN.30.4");
  check("apagar arquivada", store.listConversations().length === 0);
  check("vazio remove a chave do disco", !memory.has("biblos-ai-conversations-v1"));

  /* Sync: substituir pela fusão ignora lixo; orçamento de bytes do documento. */
  store.replaceConversationStore({
    "GEN.1.1": { ...meta("GEN.1.1", "Genèse 1.1"), createdAt: 1, updatedAt: 1, archived: false, exchanges: [] },
    lixo: { id: "lixo" },
    "outro-id": { ...meta("GEN.1.2", "Genèse 1.2"), createdAt: 1, updatedAt: 1, archived: false, exchanges: [] },
  });
  check("fusão: só conversas válidas com id coerente", Object.keys(store.exportConversationStore()).join() === "GEN.1.1");
  store.clearConversationStore();
  const big = { text: "א".repeat(12_000), refs: [] };
  for (let i = 0; i < 60; i += 1) {
    store.recordExchange(
      { id: `chat-${i}`, versionId: "s21", reference: `Q${i}` },
      { question: `Q${i}`, answer: big, at: 10_000 + i },
    );
  }
  const kept = store.listConversations();
  const bytes = new TextEncoder().encode(JSON.stringify(store.exportConversationStore())).length;
  check(
    "orçamento de bytes: cabe no documento e ficam as mais recentes",
    bytes <= store.MAX_STORE_BYTES + 1000 && kept.length < 60 && kept[0]!.id === "chat-59",
    `${kept.length} conversas, ${bytes} bytes`,
  );
  store.clearConversationStore();
  const now = new Date(2026, 11, 13, 15).getTime();
  const day = 24 * 3600 * 1000;
  check(
    "grupos por data",
    store.recencyGroup(now - 3600 * 1000, now) === "today" &&
      store.recencyGroup(now - 3 * day, now) === "week" &&
      store.recencyGroup(now - 20 * day, now) === "month" &&
      store.recencyGroup(now - 60 * day, now) === "older",
  );
  const chatId = store.newChatId(now);
  check("id de conversa geral", chatId.startsWith("chat-") && chatId !== store.newChatId(now));
  check("título = início da pergunta numa linha", store.chatTitle("  Que dit\n la Bible ?  ") === "Que dit la Bible ?" && store.chatTitle("x".repeat(80)).length === 60);
  store.recordExchange({ id: chatId, versionId: "s21", reference: "Le pardon ?" }, { question: "Le pardon ?", answer, at: 9000 });
  const general = store.getConversation(chatId);
  check("conversa geral gravada sem passagem", Boolean(general) && general!.verses === undefined && !store.isPassageConversation(general!));
  check("conversa de passagem reconhecida", store.isPassageConversation({ bookId: "GEN", chapterId: "30", verses: [4] }));
  store.deleteConversation(chatId);
  check("personalização ligada por defeito", store.readAiPersonalization());
  store.setAiPersonalization(false);
  check("personalização desligável", !store.readAiPersonalization());
  store.setAiPersonalization(true);
  stop();
}

/* ——— Resposta em texto simples: formato da UI e chips pelas citações ——— */
{
  const { normalizeAnswerText, answerFromText, sectionHeading } = await import("../src/features/ai-study/domain/answerText");
  check(
    "intertítulo: « ## » (com ou sem emoji, também guardado) e emoji antigo → título sem emoji",
    sectionHeading("## Grammaire et structure") === "Grammaire et structure" &&
      sectionHeading("## 📖 Texte") === "Texte" &&
      sectionHeading("🧩 Grammaire et structure") === "Grammaire et structure" &&
      sectionHeading("Un paragraphe normal.") === null,
  );
  check(
    "parágrafos, listas « • », perguntas « 1. » e intertítulos « ## » — sem nenhum emoji (títulos e texto)",
    normalizeAnswerText("Intro 🙏\nqui continue.\n## 📖 Texte\n- un point ✨\n* autre\n📚 Sources\n1. Qui parle ? 👨‍👩‍👧 👍🏽\n2. À qui ?\n\n**Gras** fin ❤️\n\nAmen 🙏. Fin 🙏 ici").split("\n\n").join("|") ===
      "Intro qui continue.|## Texte|• un point|• autre|## Sources|1. Qui parle ?|2. À qui ?|Gras fin|Amen. Fin ici",
  );
  const cert = await import("../src/features/ai-study/domain/certainty");
  const parts = cert.splitCertainty("Le berger, c’est Dieu [Clair dans le texte]. Le cadre [débattu], la date [Non  défini par le texte] ; [Pa defini nan tèks la] ou [Peut-être].");
  const levels = parts.filter((p) => p.kind === "certainty");
  check(
    "certeza: [Clair dans le texte] / [Débattu] / [Non défini par le texte] (maiúsculas, espaços, outras línguas); desconhecida fica texto; pontuação colada",
    levels.map((p) => (p as { level: string }).level).join() === "clear,debated,undefined,undefined" &&
      parts.map((p) => p.text + (p.kind === "certainty" ? p.trail : "")).join("") === "Le berger, c’est Dieu [Clair dans le texte]. Le cadre [débattu], la date [Non  défini par le texte] ; [Pa defini nan tèks la] ou [Peut-être]." &&
      levels[0]!.text === "[Clair dans le texte]" && (levels[0] as { trail: string }).trail === "." &&
      cert.splitCertainty("sans étiquette").length === 1,
    JSON.stringify(levels),
  );
  const vt0 = await import("../src/features/ai-study/domain/voiceText");
  const spoken = vt0.speechParagraphs("## 💡 Interpréter\n\nDavid est l’auteur [Débattu].\n\n1. Qui parle ?", true).map((p) => p.text);
  check("voz: título sem emoji, etiqueta lida como palavras, « 1. » sai", spoken.join("|") === "Interpréter.|David est l’auteur débattu.|Qui parle ?", spoken.join("|"));
  check("# curto vira intertítulo, # longo fica texto", normalizeAnswerText("## Titre\nTexte") === "## Titre\n\nTexte" && normalizeAnswerText(`# ${"mot ".repeat(20).trim()}`) === "mot ".repeat(20).trim());
  check("texto parcial (streaming) também formata", normalizeAnswerText("Début du para") === "Début du para");
  const answer = answerFromText("Voir Jean 3.16 et Romains 8.28, puis Jean 3.16 encore.");
  check("chips = citações sem repetidos", answer.refs.map((r) => r.usfm).join() === "JHN.3.16,ROM.8.28" && !answer.stopped);
  check("parada: marcada como interrompida", answerFromText("Début", true).stopped === true);
}

/* ——— Streaming NDJSON (protocolo do servidor) ——— */
{
  const { readStudyStream } = await import("../src/features/ai-study/domain/studyStream");
  const { StudyServiceError } = await import("../src/features/ai-study/domain/types");
  const enc = new TextEncoder();
  const body = (parts: string[]) =>
    new Response(
      new ReadableStream({
        start(c) {
          for (const p of parts) c.enqueue(enc.encode(p));
          c.close();
        },
      }),
    );
  const seen: string[] = [];
  /* Linhas partidas entre pedaços (como chegam na rede). */
  const r1 = await readStudyStream(
    body(['{"type":"delta","text":"Le "}\n{"type":"del', 'ta","text":"pardon"}\n', '{"type":"done"}\n']),
    (t) => seen.push(t),
  );
  check("streaming: texto acumulado por pedaço, linhas partidas", seen.join("|") === "Le |Le pardon" && r1.raw === "Le pardon" && r1.done);
  const r2 = await readStudyStream(body(['{"type":"delta","text":"Coupé"}\n']));
  check("streaming cortado (sem « done »)", r2.raw === "Coupé" && !r2.done);
  let threwFailed = false;
  await readStudyStream(body(['{"type":"delta","text":"x"}\n{"type":"error","error":"boom"}\n'])).catch((e) => {
    threwFailed = e instanceof StudyServiceError && e.code === "failed";
  });
  check("streaming: evento « error » → falha", threwFailed);
  const r3 = await readStudyStream(new Response('{"type":"delta","text":"Tout"}\n{"type":"done"}'), undefined);
  check("sem streaming (corpo inteiro): mesmas linhas", r3.raw === "Tout" && r3.done);
  /* A IA a raciocinar: « ping » é sinal de vida, nunca texto. */
  const pingText: string[] = [];
  let activity = 0;
  const r4 = await readStudyStream(
    body(['{"type":"ping"}\n', '{"type":"ping"}\n', '{"type":"delta","text":"Oui"}\n{"type":"done"}\n']),
    (t) => pingText.push(t),
    () => (activity += 1),
  );
  check(
    "« ping » enquanto a IA raciocina: conta como atividade, não entra no texto",
    r4.raw === "Oui" && r4.done && pingText.join("|") === "Oui" && activity === 3,
  );
}

/* ——— Gerar, parar e editar (estado partilhado + troca) ——— */
{
  const { runStudyExchange } = await import("../src/features/ai-study/presentation/studyExchange");
  const gen = await import("../src/features/ai-study/data/studyGeneration");
  const { threadBefore, answeredTurns } = await import("../src/features/ai-study/presentation/StudyThread");
  const { mockVerseStudyService } = await import("../src/features/ai-study/data/mockVerseStudyService");

  const patches: { status?: string; text?: string }[] = [];
  const done = await runStudyExchange(
    "s1",
    (options) => mockVerseStudyService.chat({ versionId: "s21" }, "Le pardon ?", { turns: [] }, options),
    (p) => patches.push({ status: p.status, text: p.answer?.text }),
  );
  check(
    "streaming: « streaming » com texto parcial e depois « done »",
    patches.some((p) => p.status === "streaming" && (p.text?.length ?? 0) > 0) &&
      patches.at(-1)?.status === "done" &&
      done?.text.includes("Le pardon ?") === true,
  );
  check("fim da geração liberta a conversa", !gen.readStudyScope("s1").generating);

  const stopPatches: { status?: string; text?: string; stopped?: boolean }[] = [];
  const running = runStudyExchange(
    "s2",
    (options) => mockVerseStudyService.chat({ versionId: "s21" }, "Une longue question ?", { turns: [] }, options),
    (p) => stopPatches.push({ status: p.status, text: p.answer?.text, stopped: p.answer?.stopped }),
  );
  check("a gerar: a barra mostra « parar »", gen.readStudyScope("s2").generating);
  /* Espera o 1.º texto e pára. */
  for (let i = 0; i < 200 && !stopPatches.some((p) => p.status === "streaming"); i += 1) {
    await new Promise((r) => setTimeout(r, 10));
  }
  gen.stopGeneration("s2");
  const stopped = await running;
  check(
    "parar: o texto já escrito fica, marcado como interrompido",
    Boolean(stopped?.stopped) && (stopped?.text.length ?? 0) > 0 && stopPatches.at(-1)?.status === "done",
  );
  check("parar liberta a conversa", !gen.readStudyScope("s2").generating);

  const early: string[] = [];
  const beforeText = runStudyExchange(
    "s3",
    (options) => mockVerseStudyService.chat({ versionId: "s21" }, "Q", { turns: [] }, options),
    (p) => early.push(p.status ?? ""),
  );
  gen.stopGeneration("s3");
  check("parar antes do 1.º texto: « stopped », nada a guardar", (await beforeText) === null && early.at(-1) === "stopped");

  gen.startEdit("s4", 7, "Ancienne question");
  check("editar: rascunho com o texto e a troca", gen.readStudyScope("s4").edit?.text === "Ancienne question" && gen.readStudyScope("s4").edit?.exchangeId === 7);
  gen.cancelEdit("s4");
  check("cancelar a edição", gen.readStudyScope("s4").edit === null);

  const answer = (text: string) => ({ text, refs: [] });
  const thread = [
    { id: 0, key: "k0", question: "A", status: "done" as const, answer: answer("a") },
    { id: 1, key: "k1", question: "B", status: "done" as const, answer: answer("b") },
    { id: 2, key: "k2", question: "C", status: "error" as const },
    { id: 3, key: "k3", question: "D", status: "done" as const, answer: answer("d") },
  ];
  const cut = threadBefore(thread, 1);
  check("editar a 2.ª: ela e as seguintes saem; fica 1 guardada", cut.kept.map((e) => e.question).join() === "A" && cut.keepRecords === 1);
  check("editar a 4.ª: a falhada também conta (foi gravada no pedido)", threadBefore(thread, 3).keepRecords === 3);
  check(
    "contexto inclui respostas paradas com texto",
    answeredTurns([{ id: 0, question: "P", status: "done", answer: { text: "partiel", refs: [], stopped: true } }]).length === 1,
  );

  const store = await import("../src/features/ai-study/data/conversationStore");
  const meta = { id: "chat-edit", versionId: "s21", reference: "A" };
  for (const q of ["A", "B", "C"]) store.recordExchange(meta, { question: q, answer: answer(q), at: Date.now() });
  store.truncateConversation("chat-edit", 1);
  check("histórico: editar corta as trocas seguintes", store.getConversation("chat-edit")?.exchanges.map((e) => e.question).join() === "A");
  store.truncateConversation("chat-edit", 0);
  check("histórico: editar a 1.ª pergunta tira a conversa", store.getConversation("chat-edit") === null);
}

/* ——— Memória da IA: hábitos de leitura (resumo diário) ——— */
{
  const habits = await import("../src/readingHabits");
  const { summarizeHabits } = await import("../src/features/ai-study/domain/habitSummary");
  habits.clearReadingHabits();
  const read = (at: string, bookId: string, chapterId: string) => ({
    type: "bible.read",
    at,
    meta: { bookId, chapterId },
  });
  const local = (d: string, h: number) => new Date(`${d}T${String(h).padStart(2, "0")}:30:00`).toISOString();
  const events = [
    read(local("2026-12-12", 7), "JHN", "1"),
    read(local("2026-12-12", 8), "JHN", "2"),
    read(local("2026-12-13", 21), "JHN", "2"),
    read(local("2026-12-14", 6), "JHN", "3"),
    { type: "verse.mark", at: local("2026-12-14", 6), meta: {} },
  ];
  check("hábitos: dobrar o journal grava um registo por dia", habits.foldReadingHabits(events) && Object.keys(habits.readReadingHabits()).length === 3);
  const day12 = habits.readReadingHabits()["2026-12-12"];
  check("hábitos: dia com leituras, capítulos e período", day12?.n === 2 && day12.b.JHN?.join() === "1,2" && day12.s[0] === 2);
  check("hábitos: dobrar de novo não muda nada", !habits.foldReadingHabits(events));
  /* O journal perde os eventos antigos (teto): a memória não diminui. */
  check("hábitos: eventos que saem do journal ficam na memória", !habits.foldReadingHabits(events.slice(3)) && habits.readReadingHabits()["2026-12-12"]?.n === 2);
  habits.foldReadingHabits([...events, read(local("2026-12-14", 20), "JHN", "4")]);
  check("hábitos: mais leituras no mesmo dia atualizam o dia", habits.readReadingHabits()["2026-12-14"]?.n === 2);

  const info = (id: string) => (id === "JHN" ? { title: "Jean", chapters: 4, testament: "nt" as const } : undefined);
  const sum = summarizeHabits(habits.readReadingHabits(), "2026-12-14", info)!;
  check("retrato: dias, leituras e média", sum.daysActive === 3 && sum.chapters === 5 && sum.perActiveDay === 1.7);
  check("retrato: série atual e mais longa", sum.streakCurrent === 3 && sum.streakLongest === 3);
  check("retrato: capítulos distintos e livro terminado", sum.distinctChapters === 4 && sum.booksDone.join() === "Jean");
  check("retrato: livro com cobertura", sum.books[0]?.book === "Jean" && sum.books[0]?.covered === "4/4");
  check("retrato: período do dia preferido", sum.timeOfDay[0]?.label === "matin" && sum.timeOfDay[0]?.share === 60);
  check("retrato: testamento e ano", sum.testaments[0]?.label === "Nouveau Testament" && sum.byYear[0]?.year === "2026");
  const later = summarizeHabits(habits.readReadingHabits(), "2026-12-20", info)!;
  check("retrato: sem ler há dias, série atual = 0", later.streakCurrent === 0 && later.streakLongest === 3);
  habits.clearReadingHabits();
  check("retrato: sem memória → nada", summarizeHabits(habits.readReadingHabits(), "2026-12-14", info) === null);
}

/* ——— Memória da IA: marcas na resposta e notas retidas ——— */
{
  const { readMemoryTags, stripMemoryTags } = await import("../src/features/ai-study/domain/memoryTags");
  const { normalizeAnswerText } = await import("../src/features/ai-study/domain/answerText");
  const raw = "Lisez Jean 3.16.\n\n[[mémoire: Lit le soir avant de dormir.]]\n[[oublier: mabc1]]";
  check("marcas: lidas (reter e esquecer)", JSON.stringify(readMemoryTags(raw)) === JSON.stringify({ remember: ["Lit le soir avant de dormir."], forget: ["mabc1"] }));
  check("marcas: nunca aparecem no texto", normalizeAnswerText(raw) === "Lisez Jean 3.16.");
  check("marcas: aberta a meio do streaming fica escondida", stripMemoryTags("Amen.\n[[mémoire: Lit le so") === "Amen.\n" && stripMemoryTags("Amen. [") === "Amen. ");
  check("marcas: incompleta não é gravada", readMemoryTags("[[mémoire: Lit le so").remember.length === 0);
  const { readTopicTag } = await import("../src/features/ai-study/domain/memoryTags");
  const topicRaw = "Dalila était une femme de la vallée de Soreq (Juges 16.4).\n[[sujet: Dalila et Samson]]";
  check("assunto novo: [[sujet]] lido e nunca mostrado", readTopicTag(topicRaw) === "Dalila et Samson" && !stripMemoryTags(topicRaw).includes("[[") && readMemoryTags(topicRaw).remember.length === 0);
  check("assunto novo: sem marca → null; aberta no streaming escondida", readTopicTag("Texte") === null && stripMemoryTags("Texte\n[[sujet: Dal") === "Texte\n");

  const memory = await import("../src/features/ai-study/data/aiMemory");
  memory.clearAiMemory();
  memory.applyMemoryTags({ remember: ["Veut lire toute la Bible en 2027."], forget: [] }, Date.UTC(2026, 11, 1));
  memory.applyMemoryTags({ remember: ["veut lire toute la bible en 2027", "Préfère des réponses courtes."], forget: [] }, Date.UTC(2026, 11, 2));
  const notes = memory.listMemoryNotes();
  check("notas: repetida não duplica (só renova a data)", notes.length === 2 && notes.every((n) => n.at.startsWith("2026-12-02")));
  memory.applyMemoryTags({ remember: [], forget: [notes[0]!.id] });
  check("notas: a IA pode esquecer pelo id", memory.listMemoryNotes().length === 1);
  memory.deleteMemoryNote(memory.listMemoryNotes()[0]!.id);
  check("notas: o leitor apaga", memory.listMemoryNotes().length === 0);
  memory.applyMemoryTags({ remember: ["Lit le soir avant de dormir."], forget: [] }, Date.UTC(2026, 11, 3));
  const firstId = memory.listMemoryNotes()[0]!.id;
  memory.applyMemoryTags({ remember: ["Lit chaque soir avant de dormir, 2 chapitres."], forget: [] }, Date.UTC(2026, 11, 4));
  const merged = memory.listMemoryNotes();
  check("notas: quase igual (reformulada) atualiza a existente, sem duplicar", merged.length === 1 && merged[0]!.id === firstId && merged[0]!.text.includes("2 chapitres"));
  memory.applyMemoryTags({ remember: ["Étudie Romains avec son groupe le mardi."], forget: [] }, Date.UTC(2026, 11, 5));
  check("notas: facto diferente continua à parte", memory.listMemoryNotes().length === 2);
  memory.clearAiMemory();
  memory.replaceAiMemory({ "m1x": { id: "m1x", text: "ok", at: "2026-12-01T00:00:00Z" }, bad: { id: "bad", text: "x", at: "" } });
  check("notas: sync ignora entradas inválidas", memory.listMemoryNotes().map((n) => n.id).join() === "m1x");
  memory.clearAiMemory();
}

/* ——— Histórico gravado no momento do pedido ——— */
{
  const store = await import("../src/features/ai-study/data/conversationStore");
  const { runStudyExchange } = await import("../src/features/ai-study/presentation/studyExchange");
  const { mergeWithLive } = await import("../src/features/ai-study/presentation/StudyThread");
  const gen = await import("../src/features/ai-study/data/studyGeneration");
  const meta = { id: "chat-req", versionId: "s21", reference: "Pourquoi ?" };
  const at = Date.now();

  store.recordExchange(meta, { key: "q1", question: "Pourquoi ?", status: "pending", at });
  const saved = store.getConversation("chat-req");
  check("pedido: conversa e pergunta gravadas já (antes da resposta)", saved?.exchanges.length === 1 && saved.exchanges[0]?.status === "pending" && !saved.exchanges[0]?.answer);
  check("pedido: a conversa sobe ao topo do histórico", store.listConversations()[0]?.id === "chat-req");

  /* A geração completa a troca gravada. */
  await runStudyExchange(
    "chat-req",
    (options) => mockVerseStudyService.chat({ versionId: "s21" }, "Pourquoi ?", { turns: [] }, options),
    () => {},
    { record: { conversationId: "chat-req", key: "q1" } },
  );
  const answered = store.getConversation("chat-req")?.exchanges[0];
  check("resposta completa a troca (sem estado pendente)", Boolean(answered?.answer?.text) && answered?.status === undefined && answered?.key === "q1");

  /* Erro: a pergunta fica, com o código. */
  store.recordExchange(meta, { key: "q2", question: "Et ensuite ?", status: "pending", at: at + 1 });
  await runStudyExchange(
    "chat-req",
    () => Promise.reject(new (class extends Error { code = "rate_limited"; })()),
    () => {},
    { record: { conversationId: "chat-req", key: "q2" } },
  );
  const failed = store.getConversation("chat-req")?.exchanges[1];
  check("erro: a pergunta fica gravada com o estado de erro", failed?.question === "Et ensuite ?" && failed.status === "error" && !failed.answer);

  /* Parar antes do 1.º texto: « stopped » gravado. */
  store.recordExchange(meta, { key: "q3", question: "Stop ?", status: "pending", at: at + 2 });
  const early = runStudyExchange(
    "chat-req",
    (options) => mockVerseStudyService.chat({ versionId: "s21" }, "Stop ?", { turns: [] }, options),
    () => {},
    { record: { conversationId: "chat-req", key: "q3" } },
  );
  gen.stopGeneration("chat-req");
  await early;
  check("parar sem texto: gravada como interrompida", store.getConversation("chat-req")?.exchanges[2]?.status === "stopped");

  /* Ecrã: guardado + o que se está a gerar. */
  const records = store.getConversation("chat-req")!.exchanges;
  const live = [
    { id: 5, key: "q3", question: "Stop ?", status: "streaming" as const, answer: { text: "en cours", refs: [] } },
    { id: 6, question: "démo", status: "done" as const, answer: { text: "d", refs: [] } },
  ];
  const merged = mergeWithLive(records, live);
  check("juntar: a troca viva mantém o texto em streaming", merged[2]?.status === "streaming" && merged[2]?.answer?.text === "en cours" && merged[2]?.id === 5);
  check("juntar: respondida e erro seguem o guardado", merged[0]?.status === "done" && merged[1]?.status === "error");
  check("juntar: troca não gravada (demo) fica no fim", merged.at(-1)?.question === "démo" && merged.length === 4);
  const reopened = mergeWithLive([{ key: "p", question: "App fermée", status: "pending", at }], []);
  check("reabrir: pedido sem geração viva → « interrompue » (com Réessayer)", reopened[0]?.status === "stopped");
  check("ids únicos ao juntar", new Set(merged.map((e) => e.id)).size === merged.length);

  /* Réessayer: sai a troca falhada; editar/apagar: a resposta não recria. */
  store.removeExchange("chat-req", "q2");
  check("réessayer: a troca falhada sai do histórico", store.getConversation("chat-req")?.exchanges.map((e) => e.key).join() === "q1,q3");
  store.deleteConversation("chat-req");
  check("conversa apagada: a resposta tardia não a recria", store.updateExchange("chat-req", "q1", { answer: { text: "x", refs: [] } }) === false && store.getConversation("chat-req") === null);
}

/* ——— Falhas de rede: o texto já gerado nunca se apaga ——— */
{
  const store = await import("../src/features/ai-study/data/conversationStore");
  const { runStudyExchange } = await import("../src/features/ai-study/presentation/studyExchange");
  const { mergeWithLive, threadOutline } = await import("../src/features/ai-study/presentation/StudyThread");
  const { StudyServiceError } = await import("../src/features/ai-study/domain/types");
  const meta = { id: "chat-net", versionId: "s21", reference: "Réseau" };
  const at = Date.now();

  /* Rede cai a meio: o texto recebido fica, com o erro. */
  store.recordExchange(meta, { key: "n1", question: "Longue ?", status: "pending", at });
  const patches: { status?: string; text?: string; code?: string }[] = [];
  await runStudyExchange(
    "chat-net",
    async ({ onText }) => {
      onText?.("Première partie de la réponse.");
      await new Promise((r) => setTimeout(r, 30));
      throw new StudyServiceError("network");
    },
    (p) => patches.push({ status: p.status, text: p.answer?.text, code: p.code }),
    { record: { conversationId: "chat-net", key: "n1" } },
  );
  const last = patches.at(-1);
  check("rede cai a meio: o texto fica no ecrã com o erro", last?.status === "error" && last.code === "network" && last.text === "Première partie de la réponse.");
  const saved = store.getConversation("chat-net")?.exchanges[0];
  check("rede cai a meio: o histórico guarda o texto incompleto + erro", saved?.status === "error" && saved.code === "network" && saved.answer?.text === "Première partie de la réponse." && saved.answer.stopped === true);
  const shown = mergeWithLive(store.getConversation("chat-net")!.exchanges, []);
  check("reabrir: incompleta mostra texto + erro (Réessayer)", shown[0]?.status === "error" && shown[0]?.answer?.text === "Première partie de la réponse.");

  /* Nova tentativa que falha sem texto: a parcial anterior volta. */
  const keep = saved!.answer!;
  const retryPatches: { status?: string; text?: string }[] = [];
  await runStudyExchange(
    "chat-net",
    () => Promise.reject(new StudyServiceError("unavailable")),
    (p) => retryPatches.push({ status: p.status, text: p.answer?.text }),
    { keep },
  );
  check("nova tentativa falha: a parcial anterior não se perde", retryPatches.at(-1)?.status === "error" && retryPatches.at(-1)?.text === "Première partie de la réponse.");

  /* Falha de rede antes do 1.º texto: uma tentativa automática. */
  let calls = 0;
  const auto = await runStudyExchange(
    "chat-net-auto",
    async ({ onText }) => {
      calls += 1;
      if (calls === 1) throw new StudyServiceError("network");
      onText?.("Réponse");
      return { text: "Réponse", refs: [] };
    },
    () => {},
  );
  check("rede falha antes do texto: repete sozinha uma vez", calls === 2 && auto?.text === "Réponse");

  let calls2 = 0;
  await runStudyExchange(
    "chat-net-auto2",
    () => {
      calls2 += 1;
      return Promise.reject(new StudyServiceError("forbidden"));
    },
    () => {},
  );
  check("erros não transitórios (acesso, pedido inválido): sem repetição automática", calls2 === 1);

  /* 429 com Retry-After longo (> 20 s): não espera sozinho — diz quando voltar. */
  let calls3 = 0;
  let lastPatch: Record<string, unknown> = {};
  await runStudyExchange(
    "chat-net-auto3",
    () => {
      calls3 += 1;
      return Promise.reject(new StudyServiceError("rate_limited", "x", 95_000));
    },
    (patch) => (lastPatch = { ...lastPatch, ...patch }),
  );
  const retryAt = lastPatch.retryAt as number;
  const { errorText } = await import("../src/features/ai-study/presentation/StudyThread");
  const tx = (k: string, v?: Record<string, string>) => `${k}|${v?.time ?? ""}`;
  check(
    "429 com Retry-After longo: sem espera automática, erro com « dans 2 min »; depois do prazo, mensagem geral",
    calls3 === 1 && lastPatch.status === "error" && retryAt > Date.now() + 90_000 &&
      errorText({ code: "rate_limited", retryAt }, tx as never) === "study.ai.err.retryIn|2 min" &&
      errorText({ code: "rate_limited", retryAt }, tx as never, retryAt + 1) === "study.ai.err.rateLimited|",
  );

  /* Ocupado (503 + Retry-After curto): espera o indicado e repete, visível.
     Aqui mede-se o tempo real de espera: escala normal só neste bloco. */
  const exchangeTiming = await import("../src/features/ai-study/presentation/studyExchange");
  exchangeTiming.setRetryTimeScale(1);
  let calls4 = 0;
  const waits: unknown[] = [];
  const t4 = Date.now();
  const busyAnswer = await runStudyExchange(
    "chat-net-auto4",
    async () => {
      calls4 += 1;
      if (calls4 === 1) throw new StudyServiceError("busy", "x", 300);
      return { text: "Enfin", refs: [] };
    },
    (patch) => { if ("wait" in patch) waits.push(patch.wait); },
  );
  const waited = Date.now() - t4;
  exchangeTiming.setRetryTimeScale(0.01);
  check(
    "ocupado com Retry-After curto: espera o indicado, mostra a espera e repete",
    busyAnswer?.text === "Enfin" && calls4 === 2 && waited >= 280 &&
      (waits[0] as { reason?: string })?.reason === "retry" && waits.at(-1) === undefined,
  );

  /* Sommaire: perguntas + títulos de secção. */
  const outline = threadOutline([
    { id: 0, question: "Qui est Jean ?", status: "done", answer: { text: "📖 Texte\n\nJean était…\n\n💡 Synthèse\n\nEn bref…", refs: [] } },
    { id: 1, question: "Et Pierre ?", status: "pending" },
  ]);
  check("sumário: uma entrada por pergunta", outline.map((e) => e.question).join("|") === "Qui est Jean ?|Et Pierre ?");
  check("sumário: só as perguntas (sem os títulos internos das respostas)", outline.length === 2 && outline.every((e) => !("headings" in e)) && outline[0]!.size > 0 && outline[1]!.size === 0);
  const { barWidth } = await import("../src/features/ai-study/presentation/ConversationNav");
  check("barra lateral: traço maior para resposta maior (10–22 px)", barWidth(0) === 10 && barWidth(9000) <= 22 && barWidth(2000) > barWidth(100));

  /* Fast scroller: alça ↔ scroll proporcionais; secção à vista no balão. */
  const fs = await import("../src/features/ai-study/domain/fastScroll");
  const box = { scrollTop: 0, scrollHeight: 3000, clientHeight: 600 };
  const track = 600;
  check(
    "fast scroller: alça no topo / meio / fundo da pista conforme o scroll",
    fs.thumbOffset(box, track) === 0 &&
      fs.thumbOffset({ ...box, scrollTop: 1200 }, track) === (track - fs.THUMB_PX) / 2 &&
      fs.thumbOffset({ ...box, scrollTop: 2400 }, track) === track - fs.THUMB_PX,
  );
  check(
    "fast scroller: arrastar a alça leva o scroll em proporção (limitado às pontas)",
    fs.scrollForThumb((track - fs.THUMB_PX) / 2, box, track) === 1200 &&
      fs.scrollForThumb(-50, box, track) === 0 &&
      fs.scrollForThumb(9999, box, track) === 2400,
  );
  check(
    "fast scroller: só em conversas longas (2+ ecrãs)",
    fs.isLongScroll(box) && !fs.isLongScroll({ ...box, scrollHeight: 900 }),
  );
  const offsets = [0, 700, 1500];
  check(
    "fast scroller: balão mostra a pergunta à vista; no fim, a última",
    fs.sectionIndexAt(offsets, box) === 0 &&
      fs.sectionIndexAt(offsets, { ...box, scrollTop: 600 }) === 1 &&
      fs.sectionIndexAt(offsets, { ...box, scrollTop: 1000 }) === 1 &&
      fs.sectionIndexAt(offsets, { ...box, scrollTop: 1300 }) === 2 &&
      fs.sectionIndexAt([0, 2900], { ...box, scrollTop: 2400 }) === 1 &&
      fs.sectionIndexAt([], box) === -1,
  );

  /* « Demander à propos »: seleção → citação na barra → pedido. */
  const sa = await import("../src/features/ai-study/domain/selectionAsk");
  check(
    "seleção: espaços e quebras colapsados; 1 letra não conta",
    sa.normalizeSelection("  la  sainteté\n de ") === "la sainteté de" && sa.normalizeSelection(" a ") === null,
  );
  const long = "mot ".repeat(120).trim();
  const clipped = sa.clipQuote(long);
  check(
    "seleção: citação longa cortada numa palavra, com « … »",
    clipped.length <= sa.QUOTE_MAX_CHARS && clipped.endsWith("…") && !clipped.includes("mo…"),
  );
  const tpl = "À propos de « {quote} » : {question}";
  const asked = sa.composeAskAbout("la sainteté de", "c'est quoi ?", tpl, "explique-moi ce passage.");
  const blank = sa.composeAskAbout("la sainteté de", "  ", tpl, "explique-moi ce passage.");
  const huge = sa.composeAskAbout(long, "q".repeat(sa.QUOTED_QUESTION_MAX), tpl, "x");
  check(
    "seleção: pedido com citação; sem pergunta → pedido por omissão; nunca passa o limite",
    asked === "À propos de « la sainteté de » : c'est quoi ?" &&
      blank.endsWith(": explique-moi ce passage.") &&
      huge.length <= sa.MAX_QUESTION_CHARS,
  );
  const area = { left: 0, top: 60, right: 400, bottom: 700 };
  const size = { width: 160, height: 40 };
  const under = sa.placeAskButton({ left: 100, top: 300, right: 300, bottom: 320 }, area, size, 52);
  const nearEnd = sa.placeAskButton({ left: 100, top: 640, right: 300, bottom: 680 }, area, size, 52);
  const right = sa.placeAskButton({ left: 330, top: 300, right: 395, bottom: 320 }, area, size, 52);
  check(
    "seleção: botão por baixo e centrado; sem espaço, por cima; nunca na faixa do fast scroller",
    under!.below && under!.top === 330 && under!.left === 120 &&
      !nearEnd!.below && nearEnd!.top === 640 - 10 - 40 &&
      right!.left + size.width <= 400 - 52 &&
      sa.placeAskButton({ left: 0, top: 800, right: 10, bottom: 820 }, area, size, 52) === null,
  );

  /* Voz: texto para ouvir, língua, gravação, ditado. */
  const vt = await import("../src/features/ai-study/domain/voiceText");
  const sample = "## 📖 Le texte\n\n> « Car Dieu a tant aimé le monde » (Jean 3.16)\n\n- **Amour** sans _condition_ 🙏";
  const spoken = vt.speechParagraphs(sample, true);
  check(
    "voz: título vira frase, citação mantém as aspas, sem emojis nem marcas",
    spoken.map((p) => p.text).join(" | ") ===
      "Le texte. | « Car Dieu a tant aimé le monde » (Jean 3.16) | Amour sans condition" &&
      spoken.map((p) => p.index).join(",") === "0,1,2",
  );
  check(
    "voz: resposta a ser escrita → o último parágrafo (a meio) fica de fora",
    vt.speechParagraphs(sample, false).length === 2 &&
      vt.speechParagraphs("Début d'une phr", false).length === 0,
  );
  const longParagraph = vt.speechParagraphs("Une phrase complète ici. ".repeat(400), true);
  check(
    "voz: parágrafo enorme cortado no fim de uma frase, dentro do limite do servidor",
    longParagraph[0].text.length <= vt.TTS_TEXT_MAX && longParagraph[0].text.endsWith("."),
  );
  check(
    "voz: francês pedido em fr; crioulo (não suportado pela xAI) em auto",
    vt.voiceLanguage("fr") === "fr" && vt.voiceLanguage("ht") === "auto",
  );
  check(
    "voz: gravação em webm/opus se houver; senão o que o aparelho tiver",
    vt.pickRecorderMime(() => true) === "audio/webm;codecs=opus" &&
      vt.pickRecorderMime((m) => m === "audio/mp4") === "audio/mp4" &&
      vt.pickRecorderMime(() => false) === "",
  );
  check(
    "voz: ditado junta-se ao campo com espaço, sem passar o limite; « 0:07 »",
    vt.appendDictation("Qui est", " Jean ? ") === "Qui est Jean ?" &&
      vt.appendDictation("", "Bonjour") === "Bonjour" &&
      vt.appendDictation("abc", "   ") === "abc" &&
      vt.appendDictation("a".repeat(499), "bcd").length === 500 &&
      vt.formatElapsed(7.9) === "0:07" &&
      vt.formatElapsed(65) === "1:05",
  );

  /* Leitura por partes: a 1.ª curta (a voz começa cedo), as outras maiores. */
  const paras = vt.speechParagraphs(
    ["## Titre", "Premier paragraphe assez long pour peser dans la lecture.", "🙂", "Deuxième.", "x ".repeat(700)].join("\n\n"),
    true,
  );
  const first = vt.nextSpeechChunk(paras, 0, true);
  const second = first && vt.nextSpeechChunk(paras, first.next, false);
  const third = second && vt.nextSpeechChunk(paras, second.next, false);
  check(
    "leitura: 1.ª parte = título curto + parágrafo seguinte; parágrafos vazios saltados",
    first !== null &&
      first.chunk.segments.map((seg) => seg.paragraph).join(",") === "0,1" &&
      first.chunk.text.startsWith("Titre. Premier"),
  );
  check(
    "leitura: partes seguintes juntam parágrafos inteiros até ao teto; depois acaba",
    second !== null &&
      second.chunk.segments.map((seg) => seg.paragraph).join(",") === "3" &&
      third !== null &&
      third.chunk.segments.map((seg) => seg.paragraph).join(",") === "4" &&
      vt.nextSpeechChunk(paras, third.next, false) === null,
  );
  check(
    "leitura: o mapa de cada parte aponta para o texto certo",
    first !== null &&
      first.chunk.segments.every(
        (seg) => first.chunk.text.slice(seg.start, seg.end) === paras.find((p) => p.index === seg.paragraph)?.text,
      ),
  );
  check(
    "leitura: o tempo do áudio percorre os parágrafos da parte, por ordem",
    first !== null &&
      vt.speechParagraphAt(first.chunk.segments, 0) === 0 &&
      vt.speechParagraphAt(first.chunk.segments, 0.6) === 1 &&
      vt.speechParagraphAt(first.chunk.segments, 1) === 1 &&
      vt.speechParagraphAt([], 0.5) === -1,
  );
  check(
    "leitura: tocar num bloco → ponto do áudio onde ele começa (inverso do mapa)",
    first !== null &&
      vt.speechParagraphStart(first.chunk.segments, 0) === 0 &&
      vt.speechParagraphStart(first.chunk.segments, 1) > 0 &&
      vt.speechParagraphStart(first.chunk.segments, 1) < 1 &&
      vt.speechParagraphAt(
        first.chunk.segments,
        vt.speechParagraphStart(first.chunk.segments, 1) + 0.001,
      ) === 1 &&
      vt.speechParagraphAt(
        first.chunk.segments,
        vt.speechParagraphStart(first.chunk.segments, 1) - 0.001,
      ) === 0 &&
      vt.speechParagraphStart(first.chunk.segments, 4) === -1,
  );
  check(
    "ditado: envio automático ao fim de 10 s, contagem 10 … 1 … 0",
    vt.DICTATION_AUTOSEND_MS === 10_000 &&
      vt.autoSendSeconds(10_000, 0) === 10 &&
      vt.autoSendSeconds(10_000, 9_100) === 1 &&
      vt.autoSendSeconds(10_000, 12_000) === 0,
  );

  /* Dois âmbitos: capítulo (versículo) e geral (ícone IA) — a vizinha influencia. */
  const rc = await import("../src/features/ai-study/domain/relatedConversation");
  const hour = 60 * 60 * 1000;
  const convs = [
    { id: "JHN.4", bookId: "JHN", chapterId: "4", verses: [7], reference: "Jean 4", archived: false, updatedAt: 5 * hour,
      exchanges: [1, 2, 3, 4].map((n) => ({ question: `Chapitre Q${n}`, at: n })) },
    { id: "c-old", reference: "Ancienne", archived: false, updatedAt: 0, exchanges: [{ question: "Vieille", at: 0 }] },
    { id: "c-new", reference: "La prière", archived: false, updatedAt: 10 * hour, exchanges: [{ question: "Comment prier ?", at: 1 }] },
    { id: "c-arch", reference: "Arquivada", archived: true, updatedAt: 11 * hour, exchanges: [{ question: "X", at: 1 }] },
  ];
  const fromGeneral = rc.relatedConversation(convs, { inChapter: false, readingUsfm: "jhn.4", now: 11 * hour });
  const fromChapter = rc.relatedConversation(convs, { inChapter: true, now: 11 * hour });
  check(
    "âmbitos: na geral vão as últimas perguntas do capítulo em leitura",
    fromGeneral?.scope === "chapter" &&
      fromGeneral.reference === "Jean 4" &&
      fromGeneral.questions.join("|") === "Chapitre Q2|Chapitre Q3|Chapitre Q4",
  );
  check(
    "âmbitos: no capítulo vai a geral mais recente (não arquivada, ≤ 12 h)",
    fromChapter?.scope === "general" &&
      fromChapter.reference === "La prière" &&
      rc.relatedConversation(convs, { inChapter: true, now: 30 * hour }) === null,
  );
  check(
    "âmbitos: sem capítulo em leitura (ou sem conversa dele) → nada",
    rc.relatedConversation(convs, { inChapter: false, readingUsfm: null, now: 1 }) === null &&
      rc.relatedConversation(convs, { inChapter: false, readingUsfm: "GEN.1", now: 1 }) === null,
  );
  const jump = await import("../src/features/ai-study/presentation/useJumpToLatest");
  check(
    "« Nouvelle réponse »: só com o fim do texto abaixo do fundo visível; espera a subida",
    jump.endHidden(600, 700) && !jump.endHidden(600, 560) && jump.endHidden(600, 595) && !jump.endHidden(600, 590) &&
      jump.REVEAL_GRACE_MS >= 500 && jump.SHOW_DELAY_MS > 0,
  );
  /* Painel « Voix »: preferências guardadas e lista de vozes. */
  const vp = await import("../src/features/ai-study/domain/voicePrefs");
  const voiceCore = await import("../api/_lib/voice-core.mjs");
  check(
    "voz: só altair, lux, leo, zenith e sal — iguais no app e no servidor",
    vp.VOICE_IDS.join(",") === "altair,lux,leo,zenith,sal" &&
      vp.VOICE_IDS.join(",") === voiceCore.VOICE_IDS.join(",") &&
      vp.DEFAULT_VOICE === voiceCore.DEFAULT_VOICE,
  );
  check(
    "voz: preferências lidas com tolerância (fora da lista ou lixo → por omissão)",
    JSON.stringify(vp.parseVoicePrefs(null)) === JSON.stringify({ voice: null, autoplay: false, normalize: true, effect: null, rate: 1, mix: false }) &&
      JSON.stringify(vp.parseVoicePrefs({ voice: " Zenith ", autoplay: true, effect: "podcast", rate: 1.5, mix: true })) === JSON.stringify({ voice: "zenith", autoplay: true, normalize: true, effect: "podcast", rate: 1.5, mix: true }) &&
      JSON.stringify(vp.parseVoicePrefs({ voice: "eve", autoplay: "yes", normalize: false, effect: "robot", rate: "2", mix: "yes" })) === JSON.stringify({ voice: null, autoplay: false, normalize: false, effect: null, rate: 1, mix: false }),
  );
  check(
    "voz: sem escolha → « altair »; nome com maiúscula",
    vp.selectedVoice({ voice: null, autoplay: false }) === "altair" &&
      vp.selectedVoice({ voice: "sal", autoplay: true }) === "sal" &&
      vp.voiceName("leo") === "Leo",
  );
  store.deleteConversation("chat-net");
}

/* ——— UX de estudo: streaming, rascunho, citações, ações ——— */
{
  const gen = await import("../src/features/ai-study/data/studyGeneration");
  const { runStudyExchange } = await import("../src/features/ai-study/presentation/studyExchange");
  const { StudyServiceError } = await import("../src/features/ai-study/domain/types");
  const { normalizeAnswerText, scriptureQuote } = await import("../src/features/ai-study/domain/answerText");
  const { splitCitations } = await import("../src/features/ai-study/domain/citations");

  /* Agrupamento do streaming: muitos pedaços → poucos renders, o último ganha. */
  const applied: string[] = [];
  const batch = gen.streamBatcher((text) => applied.push(text), 40);
  for (let i = 1; i <= 30; i += 1) batch.push("x".repeat(i));
  await new Promise((r) => setTimeout(r, 120));
  check("streaming agrupado (~40 ms): 30 pedaços → 1 render com o último", applied.length === 1 && applied[0] === "x".repeat(30));
  batch.push("fim");
  batch.cancel();
  await new Promise((r) => setTimeout(r, 80));
  check("cancelar descarta o pendente", applied.length === 1);

  /* Erro: a pergunta volta ao campo; nova geração limpa o rascunho. */
  await runStudyExchange(
    "draft-1",
    () => Promise.reject(new StudyServiceError("unavailable")),
    () => {},
    { question: "Pourquoi Babel ?" },
  );
  check("erro: a pergunta volta ao campo da barra", gen.readStudyScope("draft-1").draft?.text === "Pourquoi Babel ?");
  const again = runStudyExchange("draft-1", async () => ({ text: "ok", refs: [] }), () => {});
  check("nova geração: o rascunho sai", gen.readStudyScope("draft-1").draft === null);
  await again;
  const stopRun = runStudyExchange("draft-2", (o) => new Promise((_, rej) => o.signal?.addEventListener("abort", () => rej(new Error("abort")))), () => {}, { question: "Q" });
  gen.stopGeneration("draft-2");
  await stopRun;
  check("parar não repõe a pergunta (não é falha)", gen.readStudyScope("draft-2").draft === null);

  /* Citações das Escrituras em bloco. */
  const text = normalizeAnswerText("Explication.\n> « Car Dieu a tant aimé le monde\n> qu’il a donné son Fils » (Jean 3.16)\nSuite.");
  const paragraphs = text.split("\n\n");
  check("citação « > » num parágrafo próprio, linhas juntas", paragraphs.length === 3 && scriptureQuote(paragraphs[1]!) === "« Car Dieu a tant aimé le monde qu’il a donné son Fils » (Jean 3.16)");
  check("explicação não é citação", scriptureQuote(paragraphs[0]!) === null && scriptureQuote(paragraphs[2]!) === null);
  check("respostas antigas: « … » (Réf) sozinha conta como citação", scriptureQuote("« Heureux ceux qui procurent la paix » (Matthieu 5.9)") !== null);

  /* Referências abreviadas e com « : ». */
  const refs = (t: string) => splitCitations(t).filter((x) => x.kind === "ref").map((x) => (x as { usfm: string }).usfm).join(",");
  check("abreviaturas: Rm 8:28, 1 Co 13.4-7, Jn 3.16", refs("Rm 8:28 ; 1 Co 13.4-7 ; Jn 3.16") === "ROM.8.28,1CO.13.4-7,JHN.3.16");
  check("abreviatura sem versículo não conta (« Rm 8 », « il est 3 »)", refs("voir Rm 8 car il est 3 heures") === "");
  check("Jean 3:16 com dois pontos", refs("Jean 3:16") === "JHN.3.16");

}

/* ——— Nós de contexto (Session Chunking): 10 mensagens por nó ——— */
{
  const nodes = await import("../src/features/ai-study/domain/contextNodes");
  const { NODE_MAX_MESSAGES, addMessage, applySummary, contextWindow, currentNode, nodeBreaks, nodesOf, splitTopic } = nodes;
  type Msg = { key: string; node?: string; question: string; answer?: { text: string }; at: number };
  let estudo: { exchanges: Msg[]; nodes?: import("../src/features/ai-study/domain/contextNodes").NoContexto[] } = { exchanges: [] };
  const msg = (i: number): Msg => ({ key: `k${i}`, question: `Q${i}`, answer: { text: `R${i}` }, at: 1000 + i });
  for (let i = 1; i <= 10; i += 1) estudo = addMessage(estudo, msg(i)).estudo;
  check("10 mensagens: um só nó", nodesOf(estudo).length === 1 && currentNode(estudo).contador_mensagens === 10);

  /* O teste pedido: a 11.ª mensagem cria um nó novo e a janela enviada à API não passa do limite. */
  const eleventh = addMessage(estudo, { ...msg(11), answer: undefined });
  estudo = eleventh.estudo;
  const window11 = contextWindow(estudo, "k11");
  check(
    "11.ª mensagem → nó novo (« limite ») com o resumo do anterior",
    eleventh.created && nodesOf(estudo).length === 2 && eleventh.node.motivo === "limite" &&
      eleventh.node.contador_mensagens === 1 && Boolean(eleventh.node.resumo_anterior),
  );
  check(
    "janela da 11.ª: só o resumo + trocas do nó atual (nenhuma das 10 anteriores)",
    window11.turns.length === 0 && window11.summary === eleventh.node.resumo_anterior,
  );
  for (let i = 12; i <= 25; i += 1) {
    estudo = addMessage(estudo, msg(i)).estudo;
    const sent = contextWindow(estudo, `k${i}`);
    if (sent.turns.length > NODE_MAX_MESSAGES - 1) check(`janela ≤ ${NODE_MAX_MESSAGES - 1} trocas`, false, String(sent.turns.length));
  }
  check("janela nunca passa de 9 trocas + pergunta (3 nós em 25 mensagens)", nodesOf(estudo).length === 3);
  check("divisores: um por nó novo", nodeBreaks(estudo).map((b) => b.beforeIndex).join(",") === "10,20");

  /* Resumo do Grok chega depois da 11.ª: substitui o resumo local. */
  const firstId = nodesOf(estudo)[0]!.id;
  const withGrok = applySummary(estudo, firstId, "Jean 3.16 : l'amour de Dieu\nLigne 2\nLigne 3\nLigne 4");
  check("resumo do Grok substitui o local (≤ 3 linhas)", nodesOf(withGrok)[1]!.resumo_anterior === "Jean 3.16 : l'amour de Dieu\nLigne 2\nLigne 3");

  /* Carga conceitual gerida pela IA: [[sujet: …]] → a troca abre um nó limpo. */
  let talk: typeof estudo = { exchanges: [] };
  talk = addMessage(talk, msg(1)).estudo;
  talk = addMessage(talk, msg(2)).estudo;
  talk = addMessage(talk, msg(3)).estudo;
  const shifted = splitTopic(talk, "k3", "  Dalila et   Samson ");
  check(
    "assunto novo marcado pela IA → a troca abre nó « tema » com o título",
    nodesOf(shifted).length === 2 && currentNode(shifted).motivo === "tema" &&
      currentNode(shifted).titulo === "Dalila et Samson" && currentNode(shifted).contador_mensagens === 1 &&
      !currentNode(shifted).resumo_anterior && nodeBreaks(shifted)[0]!.beforeIndex === 2,
  );
  const following = addMessage(shifted, msg(4)).estudo;
  check("pergunta seguinte: janela só com o assunto novo", JSON.stringify(contextWindow(following, "k4").turns.map((t) => t.question)) === JSON.stringify(["Q3"]));
  check("marca no início de um nó (contexto já limpo) → nada muda", splitTopic(addMessage({ exchanges: [] }, msg(1)).estudo, "k1", "X").nodes?.length === 1);
  check("marca numa troca que já não é a última → nada muda", splitTopic(talk, "k2", "X") === talk);
  const study = addMessage({ exchanges: [] }, msg(1), { referencia: "Jean 3.16" }).estudo;
  check("aba Étude: o nó guarda a passagem (referencia_biblica)", currentNode(study).referencia_biblica === "Jean 3.16");

  /* Conversa antiga (sem nós): nó implícito, nada se perde. */
  const legacy = { exchanges: Array.from({ length: 12 }, (_, i) => ({ question: `Q${i}`, answer: { text: "R" }, at: i })) };
  const migrated = addMessage(legacy, { question: "Nova", at: 99 });
  /* Dados vindos da sync: nós corrompidos ou mensagens órfãs não se perdem. */
  check("« nodes » corrompido (texto) → nó implícito, sem lixo", nodesOf({ exchanges: [msg(1)], nodes: "xx" as never }).length === 1);
  const orphan = addMessage({ exchanges: [{ ...msg(1), node: "nA" }, { ...msg(2), node: "nA" }, msg(3)] }, msg(4));
  check(
    "mensagens órfãs (versão antiga regravou sem « nodes ») contam e entram na janela",
    currentNode(orphan.estudo).contador_mensagens === 4 && contextWindow(orphan.estudo, "k4").turns.length === 3,
  );
  const partial = addMessage(
    { exchanges: [{ ...msg(1), node: "nA" }, { ...msg(2), node: "nGone" }], nodes: [{ id: "nA", contador_mensagens: 1, motivo: "inicio", criado_em: 0 }] },
    msg(3),
  );
  check("mensagem com nó apagado herda o nó anterior", nodesOf(partial.estudo).length === 1 && currentNode(partial.estudo).contador_mensagens === 3);
  check("conversa antiga: 12 trocas no nó n0, a seguinte abre nó novo", migrated.created && nodesOf(migrated.estudo)[0]!.id === "n0" && nodesOf(migrated.estudo)[0]!.contador_mensagens === 12);
}

/* Resumo silencioso: falha do Grok → resumo local; um só pedido por nó. */
{
  const store = await import("../src/features/ai-study/data/conversationStore");
  const { summarizeFullNode } = await import("../src/features/ai-study/presentation/contextFlow");
  const { currentNode, nodesOf } = await import("../src/features/ai-study/domain/contextNodes");
  const id = "chat-summary-test";
  for (let i = 1; i <= 10; i += 1) {
    store.recordExchange({ id, versionId: "s21", reference: "Q" }, { key: `s${i}`, question: `Sujet ${i}`, answer: { text: "R", refs: [] }, at: 20_000 + i });
  }
  let calls = 0;
  const failing = { ...mockVerseStudyService, summarize: async () => { calls += 1; throw new Error("rede"); } };
  summarizeFullNode(id, failing);
  summarizeFullNode(id, failing);
  await new Promise((r) => setTimeout(r, 20));
  const conv = store.getConversation(id)!;
  check(
    "resumo falhou → nó seguinte com resumo local; pedido único",
    calls === 1 && nodesOf(conv).length === 2 && currentNode(conv).motivo === "limite" && /Sujet 10/.test(currentNode(conv).resumo_anterior ?? ""),
  );
}

/* Política de novas tentativas (pura) e fila offline. */
{
  const policy = await import("../src/features/ai-study/domain/retryPolicy");
  const { StudyServiceError } = await import("../src/features/ai-study/domain/types");
  const net = new StudyServiceError("network");
  check("backoff exponencial com jitter e teto de tentativas",
    policy.retryDelay(net, 0, () => 0) === 750 && policy.retryDelay(net, 0, () => 1) === 1500 &&
    policy.retryDelay(net, 1, () => 1) === 3000 && policy.retryDelay(net, policy.MAX_AUTO_RETRIES) === null);
  check("Retry-After manda (segundos e data HTTP); longo demais → o leitor decide",
    policy.retryDelay(new StudyServiceError("busy", "", 4000), 0) === 4000 &&
    policy.retryDelay(new StudyServiceError("rate_limited", "", 60_000), 0) === null &&
    policy.parseRetryAfter("5") === 5000 && policy.parseRetryAfter(new Date(10_000).toUTCString(), 4000) === 6000 &&
    policy.parseRetryAfter("abc") === undefined);
  check("não transitórios nunca repetem", ["forbidden", "invalid", "unavailable"].every((c) => policy.retryDelay(new StudyServiceError(c as never), 0) === null));

  /* Sem rede: a pergunta espera (estado visível) e parte quando a rede volta. */
  const { runStudyExchange } = await import("../src/features/ai-study/presentation/studyExchange");
  const g = globalThis as { navigator?: unknown; window?: unknown };
  const savedNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const savedWin = g.window;
  const state = { onLine: false };
  Object.defineProperty(globalThis, "navigator", { value: state, configurable: true });
  const win = new EventTarget();
  g.window = win;
  let sent = 0;
  const seen: string[] = [];
  const run = runStudyExchange(
    "chat-offline",
    async () => { sent += 1; return { text: "Arrivée", refs: [] }; },
    (patch) => { const w = (patch as { wait?: { reason: string } }).wait; if ("wait" in patch) seen.push(w ? w.reason : "fim"); },
  );
  await new Promise((r) => setTimeout(r, 60));
  const waitedOffline = sent === 0 && seen[0] === "offline";
  state.onLine = true;
  win.dispatchEvent(new Event("online"));
  const offlineAnswer = await run;
  check("offline: pergunta em espera (sem pedido) e enviada quando a rede volta", waitedOffline && sent === 1 && offlineAnswer?.text === "Arrivée" && seen.includes("fim"));

  /* Parar durante a espera offline → « parada », sem pedido. */
  state.onLine = false;
  const gen = await import("../src/features/ai-study/data/studyGeneration");
  let sent2 = 0;
  let final2: Record<string, unknown> = {};
  const run2 = runStudyExchange("chat-offline-stop", async () => { sent2 += 1; return { text: "x", refs: [] }; }, (patch) => (final2 = { ...final2, ...patch }));
  await new Promise((r) => setTimeout(r, 40));
  gen.stopGeneration("chat-offline-stop");
  await run2;
  check("offline + parar: cancelada sem enviar", sent2 === 0 && final2.status === "stopped");

  if (savedNav) Object.defineProperty(globalThis, "navigator", savedNav);
  else delete (globalThis as { navigator?: unknown }).navigator;
  g.window = savedWin;
}

/* ——— Chips « Expliquer » / « Paraphraser » ——— */
{
  const { offersParaphrase, paraphraseIntent, isStudyIntent } = await import(
    "../src/features/ai-study/domain/studyIntent"
  );
  const done = { status: "done", answer: { text: "Analyse" } };
  check("chip 2 só depois de uma explicação respondida", offersParaphrase({ ...done, intent: "explain" }));
  check(
    "chip 2 escondido: sem chip 1, a gerar, parada a meio, já com paráfrase, conversa vazia",
    !offersParaphrase(done) &&
      !offersParaphrase({ status: "streaming", intent: "explain", answer: { text: "a" } }) &&
      !offersParaphrase({ status: "done", intent: "explain", answer: { stopped: true } }) &&
      !offersParaphrase({ ...done, intent: "paraphrase" }) &&
      !offersParaphrase({ ...done, intent: "explain_paraphrase" }) &&
      !offersParaphrase(undefined),
  );
  check(
    "paráfrase com a análise como última troca da janela; sem ela → explicação + paráfrase",
    paraphraseIntent([{}, { intent: "explain" }]) === "paraphrase" &&
      paraphraseIntent([{ intent: "explain" }, {}]) === "explain_paraphrase" &&
      paraphraseIntent([]) === "explain_paraphrase",
  );
  check("intenção validada (dados sincronizados)", isStudyIntent("explain") && !isStudyIntent("x") && !isStudyIntent(undefined));

  const { contextWindow } = await import("../src/features/ai-study/domain/contextNodes");
  const win = contextWindow({
    exchanges: [
      { key: "a", question: "Expliquer", answer: { text: "Analyse" }, intent: "explain", at: 1 },
      { key: "b", question: "Paraphraser", status: "pending", intent: "paraphrase", at: 2 },
    ],
  }, "b");
  check("janela leva a intenção da troca (a paráfrase reconhece a análise)", win.turns.length === 1 && win.turns[0]!.intent === "explain");
  const junk = contextWindow({ exchanges: [{ key: "a", question: "Q", answer: { text: "R" }, intent: "hack" as never, at: 1 }] });
  check("intenção inválida no histórico é ignorada", !("intent" in junk.turns[0]!));

  const store = await import("../src/features/ai-study/data/conversationStore");
  store.clearConversationStore();
  const meta = { id: "JHN.3.16", bookId: "JHN", chapterId: "3", verses: [16], versionId: "s21", reference: "Jean 3.16" };
  store.recordExchange(meta, { key: "x1", question: "Expliquer Jean 3.16", status: "pending", intent: "explain", at: 1 });
  store.updateExchange("JHN.3.16", "x1", { answer: { text: "Analyse", refs: [] } });
  const saved = store.getConversation("JHN.3.16")?.exchanges[0];
  check("intenção gravada no pedido sobrevive à resposta", saved?.intent === "explain" && saved?.answer?.text === "Analyse");
  const { exchangesFromRecords, answeredTurns } = await import("../src/features/ai-study/presentation/StudyThread");
  const restored = exchangesFromRecords(store.getConversation("JHN.3.16")!.exchanges);
  check(
    "reabrir a conversa: o chip 2 volta (intenção no fio)",
    offersParaphrase(restored.at(-1)) && answeredTurns(restored)[0]!.intent === "explain",
  );
  store.clearConversationStore();

  const { mockVerseStudyService } = await import("../src/features/ai-study/data/mockVerseStudyService");
  const request = { bookId: "JHN", chapterId: "3", verses: [16], versionId: "s21", verseText: "Car Dieu" };
  const explain = await mockVerseStudyService.ask(request, "Expliquer", { turns: [] }, { intent: "explain" });
  const para = await mockVerseStudyService.ask(request, "Paraphraser", { turns: [] }, { intent: "paraphrase" });
  check(
    "demo: explicação simples (formato normal) e paráfrase; ambas com sugestões",
    explain.text.includes("expliqué simplement") && !explain.text.includes("Paraphrase") &&
      para.text.includes("Paraphrase") && !para.text.includes("expliqué simplement") &&
      Boolean(explain.suggestions?.length) && Boolean(para.suggestions?.length),
  );
}

/* ——— Botão flutuante ✦: toque vs. arrasto, limites, íman, posição guardada ——— */
{
  const fab = await import("../src/features/ai-study/domain/fabPosition");
  const b = fab.fabBounds({ width: 400, height: 800 }, 50);
  check("✦: tremer < 6 px é toque; 6 px já é arrasto", !fab.isDrag(3, 4) && fab.isDrag(6, 0) && fab.isDrag(-4, -5));
  const out = fab.clampFab({ left: -100, top: 5000 }, b);
  const inside = fab.clampFab({ left: 120, top: 300 }, b);
  check(
    "✦: arrastado para fora fica inteiro no ecrã (margem 8 px); dentro não mexe",
    out.left === 8 && out.top === 800 - 50 - 8 && inside.left === 120 && inside.top === 300,
  );
  const safe = fab.fabBounds({ width: 400, height: 800 }, 50, { top: 40, right: 0, bottom: 98, left: 0 });
  check(
    "✦: nunca sob a barra de estado nem a linha da navbar (áreas reservadas)",
    safe.minTop === 48 && safe.maxTop === 800 - 50 - 8 - 98,
  );
  const near = fab.snapFab({ left: 30, top: 300 }, b);
  const far = fab.snapFab({ left: 150, top: 300 }, b);
  const corner = fab.snapFab({ left: 330, top: 20 }, b);
  check(
    "✦: íman — largado perto de uma borda encaixa nela; longe fica onde foi largado",
    near.left === 8 && near.top === 300 && far.left === 150 && corner.left === b.maxLeft && corner.top === 8,
  );
  const pos = fab.toFabPosition({ left: b.maxLeft, top: 8 }, b);
  const rotated = fab.fromFabPosition(pos, fab.fabBounds({ width: 800, height: 400 }, 50));
  check(
    "✦: canto superior direito guardado continua no canto depois de rodar o ecrã",
    pos.fx === 1 && pos.fy === 0 && rotated.left === 800 - 50 - 8 && rotated.top === 8,
  );
  check(
    "✦: posição guardada inválida → canto por omissão; fora de 0–1 é limitada",
    fab.parseFabPosition(null) === null &&
      fab.parseFabPosition({ fx: "1", fy: 0 }) === null &&
      fab.parseFabPosition({ fx: Number.NaN, fy: 0 }) === null &&
      JSON.stringify(fab.parseFabPosition({ fx: 2, fy: -1 })) === JSON.stringify({ fx: 1, fy: 0 }),
  );
}

/* ——— Pills de sugestão adaptadas à resposta ([[suites: …]]) ——— */
{
  const tags = await import("../src/features/ai-study/domain/memoryTags");
  const { answerFromText } = await import("../src/features/ai-study/domain/answerText");
  const raw = "Réponse.\n[[suites: Que veut dire « agapè » ? | Un passage lié ? | Étude approfondie | Encore une ]]";
  check(
    "sugestões lidas da marca (máx. 3, sem aspas) e a marca nunca aparece",
    JSON.stringify(tags.readSuggestionTag(raw)) === JSON.stringify(["Que veut dire « agapè » ?", "Un passage lié ?", "Étude approfondie"]) &&
      answerFromText(raw).text === "Réponse.",
  );
  check("marca de sugestões aberta no streaming fica escondida", answerFromText("Texte [[suites: Que veut", true).text === "Texte");
  check(
    "sugestões não entram na memória nem no assunto",
    tags.readMemoryTags(raw).remember.length === 0 && tags.readTopicTag(raw) === null,
  );
  check(
    "dados da sync: lixo, repetidos e textos longos saem",
    JSON.stringify(tags.cleanSuggestions(["a b", 3, "A B", "x".repeat(81), " Ok "])) === JSON.stringify(["a b", "Ok"]) &&
      tags.cleanSuggestions("x").length === 0,
  );
}

/* ——— « Continuer » uma resposta cortada ——— */
{
  const { canContinue, joinContinuation } = await import("../src/features/ai-study/domain/studyIntent");
  const text = { text: "Début" };
  check(
    "Continuer: longa (cortada no limite), parada a meio ou falha a meio",
    canContinue({ status: "done", answer: { ...text, truncated: true } }) &&
      canContinue({ status: "done", answer: { ...text, stopped: true } }) &&
      canContinue({ status: "error", code: "network", answer: text }),
  );
  check(
    "Continuer escondido: resposta completa, sem texto, a gerar, sem acesso",
    !canContinue({ status: "done", answer: text }) &&
      !canContinue({ status: "error", code: "network" }) &&
      !canContinue({ status: "stopped" }) &&
      !canContinue({ status: "streaming", answer: { ...text, truncated: true } }) &&
      !canContinue({ status: "error", code: "forbidden", answer: text }) &&
      !canContinue(undefined),
  );
  check(
    "junção: a frase segue na mesma linha; bloco novo num parágrafo novo",
    joinContinuation("Dieu a tant aimé", "le monde.") === "Dieu a tant aimé le monde." &&
      joinContinuation("Fin.", "## Suite\n\nTexte") === "Fin.\n\n## Suite\n\nTexte" &&
      joinContinuation("Liste :", "• un") === "Liste :\n\n• un" &&
      joinContinuation("A", "\n\nB") === "A\n\nB" &&
      joinContinuation("A ", "") === "A",
  );

  const { readStudyStream } = await import("../src/features/ai-study/domain/studyStream");
  const cut = await readStudyStream(new Response('{"type":"delta","text":"Long"}\n{"type":"done","finish":"length"}\n'));
  check("limite de tamanho: o servidor diz « length »", cut.done && cut.finish === "length");

  const { runStudyExchange, setRetryTimeScale } = await import("../src/features/ai-study/presentation/studyExchange");
  const before = { text: "Dieu a tant aimé", refs: [], truncated: true };
  const seen: string[] = [];
  const ok = await runStudyExchange(
    "cont-1",
    async ({ onText }) => {
      onText?.("le monde (Jean 3.16).");
      await new Promise((r) => setTimeout(r, 80));
      return { text: "le monde (Jean 3.16).", refs: [], suggestions: ["Et après ?"], topic: "Autre" };
    },
    (p) => p.answer && seen.push(`${p.status}:${p.answer.text}`),
    { continueFrom: before },
  );
  check(
    "continuação junta-se à mesma resposta (streaming e fim), sem novo assunto",
    seen.some((x) => x.startsWith("streaming:Dieu a tant aimé le monde")) &&
      ok?.text === "Dieu a tant aimé le monde (Jean 3.16)." &&
      !ok.truncated && !ok.topic && ok.suggestions?.[0] === "Et après ?" &&
      ok.refs.some((r) => r.usfm === "JHN.3.16"),
  );
  const again = await runStudyExchange(
    "cont-2",
    async () => ({ text: "encore", refs: [], truncated: true }),
    () => {},
    { continueFrom: before },
  );
  check("continuação também longa: continua a oferecer « Continuer »", again?.truncated === true);
  setRetryTimeScale(0);
  let last: { status?: string; text?: string } = {};
  await runStudyExchange(
    "cont-3",
    async () => {
      throw new (await import("../src/features/ai-study/domain/types")).StudyServiceError("invalid");
    },
    (p) => (last = { status: p.status ?? last.status, text: p.answer?.text ?? last.text }),
    { continueFrom: before },
  );
  setRetryTimeScale(1);
  check("continuação falha sem texto novo: a resposta fica como estava + erro", last.status === "error" && last.text === "Dieu a tant aimé");

  const { mockVerseStudyService } = await import("../src/features/ai-study/data/mockVerseStudyService");
  const demo = await mockVerseStudyService.chat({ versionId: "s21" }, "q", { turns: [] }, { intent: "continue" });
  check("demo: « Continuer » devolve uma suite", demo.text.includes("suite de la réponse"));
}


/* ——— Entre aparelhos: fusão troca a troca, « en cours sur un autre appareil » ——— */
{
  const store = await import("../src/features/ai-study/data/conversationStore");
  const { combineConversations } = await import("../src/features/ai-study/data/conversationMerge");
  const { hashValue, mergeEntries } = await import("../src/features/user-sync/data/syncEntries");
  const { exchangesFromRecords } = await import("../src/features/ai-study/presentation/StudyThread");
  const live = await import("../src/features/ai-study/data/liveGenerations");
  const me = live.deviceId();
  check("id do aparelho estável", me === live.deviceId() && me.startsWith("d"));
  const base = { id: "chat-m", versionId: "s21", reference: "M", createdAt: 1, archived: false };
  const ans = (text: string) => ({ text, refs: [] });
  const A = { ...base, updatedAt: 50, exchanges: [
    { key: "k1", question: "q1", answer: ans("r1"), at: 10, rev: 10 },
    { key: "kA", question: "qA", status: "pending" as const, by: "dA", at: 30, rev: 30 },
  ] };
  const B = { ...base, updatedAt: 60, archived: true, dropped: ["k9"], exchanges: [
    { key: "k1", question: "q1", answer: ans("r1 v2"), at: 10, rev: 40 },
    { key: "kB", question: "qB", answer: ans("rB"), at: 20, rev: 20 },
    { key: "k9", question: "q9", answer: ans("r9"), at: 25, rev: 25 },
  ] };
  const ab = combineConversations(B, A);
  check("fusão: união das trocas por ordem do pedido", ab.exchanges.map((e) => e.key).join() === "k1,kB,kA");
  check("fusão: a mesma troca → a alteração mais recente (rev)", ab.exchanges[0]!.answer?.text === "r1 v2");
  check("fusão: campos da conversa do vencedor", ab.archived === true && ab.updatedAt === 60);
  check("fusão: retirada (dropped) não volta", !ab.exchanges.some((e) => e.key === "k9") && ab.dropped?.includes("k9") === true);
  const ba = combineConversations(A, B);
  check("fusão comutativa nas trocas (os aparelhos convergem)", hashValue(ab.exchanges) === hashValue(ba.exchanges));
  check("fusão idempotente", hashValue(combineConversations(ab, B)) === hashValue(ab) && hashValue(combineConversations(ab, A)) === hashValue(ab));
  const done = { ...A, exchanges: [A.exchanges[0]!, { key: "kA", question: "qA", answer: ans("fim"), at: 30, rev: 90 }] };
  check("fusão: resposta acabada ganha ao sinal de vida antigo", combineConversations(A, done).exchanges[1]!.answer?.text === "fim");

  /* mergeEntries com `combine`: os dois lados mudaram → fundidos, não substituídos. */
  const local = { c: A };
  const remote = { c: B };
  const lm = { c: { at: "2026-01-01T00:00:02.000Z", h: hashValue(A) } };
  const rm = { c: { at: "2026-01-01T00:00:01.000Z", h: hashValue(B) } };
  const combine = (w: unknown, l: unknown) => combineConversations(w as typeof A, l as typeof A);
  const m1 = mergeEntries(local, lm, remote, rm, combine);
  const keys1 = (m1.entries.c as typeof A).exchanges.map((e) => e.key).join();
  check("mergeEntries+combine: local fundido e reenvio pedido", keys1 === "k1,kB,kA" && m1.localChanged && m1.remoteBehind);
  const m2 = mergeEntries(remote, rm, m1.entries, m1.meta, combine);
  check("mergeEntries+combine: o outro aparelho adota o mesmo valor", m2.meta.c!.h === m1.meta.c!.h && !m2.remoteBehind);
  const m3 = mergeEntries(local, lm, remote, rm);
  check("sem combine: última alteração ganha (stores comuns sem mudança)", (m3.entries.c as typeof A) === A && m3.remoteBehind);

  /* Estado na UI: progresso de outro aparelho vem do canal ao vivo. */
  const now = Date.now();
  const other = { key: "o1", question: "q", status: "pending" as const, by: "outro", at: now - 1000 };
  const [noLive] = exchangesFromRecords([other]);
  check("noutro aparelho, pedido recente sem canal ainda: « remote » sem texto", noLive!.status === "remote" && !noLive!.answer);
  live.applyRemoteLive({ devices: { outro: { beat: now, items: { o1: { conversationId: "c", key: "o1", beat: now, text: "Début" } } } } });
  const [withLive] = exchangesFromRecords([other]);
  check("noutro aparelho: « remote » com o texto do canal ao vivo (não « interrompue »)", withLive!.status === "remote" && withLive!.answer?.text === "Début" && !withLive!.answer?.stopped);
  const old = { ...other, at: now - store.REMOTE_STALE_MS - 5000 };
  check("sinal recente no canal mantém « remote » num pedido antigo", exchangesFromRecords([old])[0]!.status === "remote");
  live.applyRemoteLive({ devices: { outro: { beat: now - store.REMOTE_STALE_MS - 1, items: { o1: { conversationId: "c", key: "o1", beat: now - store.REMOTE_STALE_MS - 1, text: "Début" } } } } });
  const [stale] = exchangesFromRecords([old]);
  check("sem sinal de vida: interrompida com o texto que chegou", stale!.status === "done" && stale!.answer?.text === "Début" && stale!.answer?.stopped === true);
  live.applyRemoteLive({ devices: { [me]: { beat: now, items: { o1: { conversationId: "c", key: "o1", beat: now, text: "x" } } } } });
  check("a própria entrada do documento ao vivo é ignorada", live.liveOf(me, "o1") === undefined);
  live.applyRemoteLive(undefined);
  const [mine] = exchangesFromRecords([{ ...other, by: me }]);
  check("« pending » deste aparelho sem geração viva: interrompida", mine!.status === "stopped");

  /* Canal ao vivo deste aparelho: o histórico (grande) não é reescrito. */
  const sent: { device: string; items: Record<string, { text?: string; end?: true }> }[] = [];
  live.setLivePublisher((device, entry) => sent.push({ device, items: entry.items }));
  const conv = { id: "chat-hb", versionId: "s21", reference: "hb" };
  store.recordExchange(conv, { key: "h1", question: "q", status: "pending", at: now - 5000 });
  const rec = store.getConversation("chat-hb")!.exchanges[0]!;
  check("pedido gravado com o aparelho que gera", rec.by === me && rec.rev === now - 5000 && !("beat" in rec));
  const before = JSON.stringify(store.getConversation("chat-hb"));
  live.publishLive({ conversationId: "chat-hb", key: "h1", text: "Texte partiel" });
  check("sinal de vida vai para o canal ao vivo, não para o histórico", JSON.stringify(store.getConversation("chat-hb")) === before && sent.at(-1)?.items.h1?.text === "Texte partiel" && sent.at(-1)?.device === me);
  const [crashed] = exchangesFromRecords(store.getConversation("chat-hb")!.exchanges);
  check("app fechada a meio: a última parcial local volta como interrompida", crashed!.status === "done" && crashed!.answer?.text === "Texte partiel" && crashed!.answer?.stopped === true);
  live.publishLive({ conversationId: "chat-hb", key: "h1", text: "x".repeat(live.LIVE_TEXT_MAX + 50) });
  check("parcial enviada com teto", (sent.at(-1)?.items.h1?.text?.length ?? 0) === live.LIVE_TEXT_MAX);
  live.endLive("h1");
  check("fim: marcado « end » (o outro aparelho guarda o texto até chegar o histórico)", sent.at(-1)?.items.h1?.end === true && live.ownPartial("h1") === undefined);
  live.setLivePublisher(null);
  store.updateExchange("chat-hb", "h1", { answer: ans("Fini") });
  const fin = store.getConversation("chat-hb")!.exchanges[0]!;
  check("acabada: sem « by »", fin.answer?.text === "Fini" && !fin.status && !fin.by);
  store.removeExchange("chat-hb", "h1");
  store.recordExchange(conv, { key: "h2", question: "q2", answer: ans("a"), at: now });
  store.recordExchange(conv, { key: "h3", question: "q3", answer: ans("b"), at: now + 1 });
  store.truncateConversation("chat-hb", 1);
  check("retirar / editar regista as chaves retiradas", store.getConversation("chat-hb")?.dropped?.join() === "h3");
}

/* Capítulo atual para a IA (qualquer conversa): faixa visível e texto. */
{
  const cr = await import("../src/bible/currentReading");
  const rects = [1, 2, 3, 4, 5].map((n) => ({ number: n, top: (n - 1) * 100, bottom: n * 100 }));
  const r = cr.visibleRange(rects, 150, 320);
  check("faixa visível: versículos que cruzam a janela", r?.from === 2 && r?.to === 4, JSON.stringify(r));
  check("faixa visível: janela fora do texto → nenhuma", cr.visibleRange(rects, 600, 700) === null);
  check("faixa formatada", cr.formatVerseRange({ from: 4, to: 2 }) === "2-4" && cr.formatVerseRange({ from: 7, to: 7 }) === "7");
  const verses = [1, 2, 3].map((n) => ({ number: n, text: `  texte  ${n} ` }));
  check("texto numerado da faixa", cr.readingText(verses, { from: 2, to: 3 }) === "2 texte 2 3 texte 3");
  check("texto com teto: corta no último versículo inteiro", cr.readingText(verses, { from: 1, to: 3 }, 22) === "1 texte 1 2 texte 2");
  const long = cr.readingText([{ number: 1, text: "a".repeat(50) }], { from: 1, to: 1 }, 20)!;
  check("um versículo longo: corte com reticências", long.length === 20 && long.endsWith("…"));
  check("sem leitor → null", cr.currentReadingForAi() === null);
  const off = cr.registerReadingProbe(() => ({ usfm: "JHN.4", reference: "Jean 4", version: "Segond 21" }));
  check("sonda lida no pedido", cr.currentReadingForAi()?.reference === "Jean 4");
  const other = cr.registerReadingProbe(() => { throw new Error("x"); });
  off();
  check("remoção alheia não apaga a sonda nova; erro → null", cr.currentReadingForAi() === null);
  other();
}

/* Conversa da aba Étude: UMA por capítulo; cada troca guarda os seus versículos. */
{
  const memory = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
    removeItem: (k: string) => void memory.delete(k),
  };
  const scope = await import("../src/features/ai-study/domain/studyScope");
  const nodes = await import("../src/features/ai-study/domain/contextNodes");
  const store = await import("../src/features/ai-study/data/conversationStore");
  const thread = await import("../src/features/ai-study/presentation/StudyThread");
  check("mesmo capítulo → mesma conversa", scope.studyChapterScope("JHN", "3") === "JHN.3");
  check("mesma seleção, ordem indiferente", scope.sameVerses([17, 16], [16, 17]) && !scope.sameVerses([16], [16, 17]) && !scope.sameVerses(undefined, [1]));
  check("versículos da sync: só inteiros ≥ 1", JSON.stringify(scope.exchangeVerses([3, "x", 0, 2.5, 4])) === "[3,4]" && scope.exchangeVerses("3") === undefined);
  check("pergunta com os seus versículos na janela", nodes.withRef("Et ici ?", "Jean 3.16") === "[Jean 3.16] Et ici ?");
  check("rótulo já na pergunta (chip) → não repete", nodes.withRef("Expliquer Jean 3.16", "Jean 3.16") === "Expliquer Jean 3.16");
  const meta = { id: "JHN.3", bookId: "JHN", chapterId: "3", versionId: "s21", reference: "Jean 3" };
  const answer = { text: "R", refs: [] };
  store.recordExchange({ ...meta, verses: [16] }, { key: "k1", question: "Q1", answer, verses: [16], ref: "Jean 3.16", at: 1000 });
  store.recordExchange({ ...meta, verses: [17, 18] }, { key: "k2", question: "Q2", status: "pending", verses: [17, 18], ref: "Jean 3.17-18", at: 2000 });
  const conv = store.getConversation("JHN.3")!;
  check("duas seleções, uma conversa (título = capítulo, versículos = última seleção)", store.listConversations().length === 1 && conv.reference === "Jean 3" && conv.verses?.join() === "17,18" && conv.exchanges.length === 2);
  store.updateExchange("JHN.3", "k2", { answer: { text: "R2", refs: [] } });
  const done = store.getConversation("JHN.3")!.exchanges[1]!;
  check("resposta completa mantém os versículos da troca", done.ref === "Jean 3.17-18" && done.verses?.join() === "17,18");
  const win = nodes.contextWindow(store.getConversation("JHN.3")!);
  check("janela: cada pergunta leva os seus versículos", win.turns.map((t) => t.question).join("|") === "[Jean 3.16] Q1|[Jean 3.17-18] Q2");
  const ui = thread.exchangesFromRecords(store.getConversation("JHN.3")!.exchanges);
  check("fio: troca com rótulo e versículos (marca quando mudam)", ui[0]!.ref === "Jean 3.16" && ui[1]!.verses?.join() === "17,18");
}

/* Áudio da resposta num só mp3 (« Télécharger »): sem ID3 nem cabeçalhos de duração parciais. */
{
  const aj = await import("../src/features/ai-study/domain/audioJoin");
  /* Frame MPEG1 Layer III 128 kbps 44,1 kHz: 417 bytes (cabeçalho FF FB 90 00). */
  const frame = (fill: number, tag = "") => {
    const f = new Uint8Array(417).fill(fill);
    f.set([0xff, 0xfb, 0x90, 0x00]);
    if (tag) f.set([...tag].map((c) => c.charCodeAt(0)), 36);
    return f;
  };
  const id3 = (body: number) => {
    const h = new Uint8Array(10 + body);
    h.set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, body]);
    return h;
  };
  const cat = (...xs: Uint8Array[]) => {
    const out = new Uint8Array(xs.reduce((n, x) => n + x.length, 0));
    let at = 0;
    for (const x of xs) { out.set(x, at); at += x.length; }
    return out;
  };
  check("frame MP3: tamanho pelo cabeçalho (128 kbps, 44,1 kHz = 417)", aj.mp3FrameLength(frame(1)) === 417 && aj.mp3FrameLength(new Uint8Array([0, 1, 2, 3])) === 0);
  check("ID3 no início sai (tamanho syncsafe)", aj.stripId3(cat(id3(20), frame(1))).length === 417 && aj.stripId3(frame(1)).length === 417);
  check("cabeçalho Xing/Info sai; frame de áudio fica", aj.stripVbrHeader(cat(frame(0, "Xing"), frame(1))).length === 417 && aj.stripVbrHeader(cat(frame(0, "Info"), frame(1)))[4] === 1 && aj.stripVbrHeader(frame(1)).length === 417);
  const joined = aj.joinMp3([cat(id3(30), frame(0, "Info"), frame(1)), cat(id3(5), frame(0, "Xing"), frame(2), frame(3))]);
  check("partes juntas: só os frames de áudio, pela ordem", joined.length === 417 * 3 && joined[4] === 1 && joined[417 + 4] === 2 && joined[834 + 4] === 3);
  {
    /* global_gain de MPEG1 estéreo sem CRC: bits 73, 132, 191, 250 (4 granulas × canais). */
    const bits8 = (b: Uint8Array, bit: number) => (((b[bit >> 3]! << 8) | b[(bit >> 3) + 1]!) >> (8 - (bit & 7))) & 0xff;
    const at = [73, 132, 191, 250];
    const base = frame(0);
    const up = aj.adjustMp3Gain(cat(base, base), 4);
    check("ganho sem perda: +4 passos em cada granula/canal de cada frame", at.every((b) => bits8(up, b) === 4 && bits8(up, 417 * 8 + b) === 4), at.map((b) => bits8(up, b)).join());
    const flips = [...up.subarray(0, 417)].reduce((n, v, i) => n + ((v ^ base[i]!).toString(2).split("1").length - 1), 0);
    check("só o global_gain muda (resto do frame intacto; original não muda)", flips === 4 && base.every((v, i) => i < 4 || v === 0));
    check("global_gain fica em 0…255; 0 passos = mesmo array", at.every((b) => bits8(aj.adjustMp3Gain(base, -3), b) === 0) && aj.adjustMp3Gain(base, 0) === base);
    const crc = frame(0);
    crc[1] = 0xfa;
    check("frame com CRC não é mexido", aj.adjustMp3Gain(crc, 4).every((v, i) => v === crc[i]));
    check("ganho → passos de 1,5 dB", aj.mp3GainSteps(2) === 4 && aj.mp3GainSteps(0.5) === -4 && aj.mp3GainSteps(1) === 0 && aj.mp3GainSteps(0) === 0);
    const joinedGain = aj.joinMp3([frame(0), frame(0)], [2, -1]);
    check("juntar aplica o ganho de cada parte", bits8(joinedGain, 73) === 2 && bits8(joinedGain, 417 * 8 + 73) === 0);
  }
  check("relógio: 0:05 · 1:05 · 1:02:03", aj.formatClock(5.9) === "0:05" && aj.formatClock(65) === "1:05" && aj.formatClock(3723) === "1:02:03" && aj.formatClock(NaN) === "0:00");
  const name = aj.mediaFileName('Que dit « Jean 3.16 » ? / "test"', "mp3", new Date(2026, 11, 17));
  check("nome do ficheiro seguro (só ASCII), com data", name === "Biblos - Que dit Jean 3.16 test - 2026-12-17.mp3", name);
  check("acentos tirados; vazio → « Reponse »", aj.mediaFileName("Rèl Bondye — été", "mp3", new Date(2026, 0, 2)) === "Biblos - Rel Bondye - ete - 2026-01-02.mp3" && aj.mediaFileName("  ", "mp3", new Date(2026, 0, 2)) === "Biblos - Reponse - 2026-01-02.mp3");
  check("nome do vídeo-letra: mesma regra, extensão mp4", aj.mediaFileName("Jean 3", "mp4", new Date(2026, 0, 2)) === "Biblos - Jean 3 - 2026-01-02.mp4");
}

{
  const al = await import("../src/features/ai-study/domain/audioLevel");
  const rate = 8000;
  /* Fala simulada: seno de amplitude `amp` durante `speech` s, depois silêncio. */
  const tone = (amp: number, speech: number, silence = 0) => {
    const out = new Float32Array(Math.round((speech + silence) * rate));
    for (let i = 0; i < speech * rate; i++) out[i] = amp * Math.sin((2 * Math.PI * 220 * i) / rate);
    return out;
  };
  const rms = (amp: number) => amp / Math.SQRT2;
  const quiet = al.normalizeGain([tone(0.05, 2)], rate);
  const loud = al.normalizeGain([tone(0.3, 2)], rate);
  check("parte baixa sobe, parte alta desce, ambas ao nível alvo", Math.abs(rms(0.05) * quiet - al.TARGET_RMS) < 0.002 && Math.abs(rms(0.3) * loud - al.TARGET_RMS) < 0.002, `${quiet} ${loud}`);
  const paused = al.normalizeGain([tone(0.05, 2, 3)], rate);
  check("silêncios e pausas não contam para o nível", Math.abs(paused - quiet) < 0.01, `${paused} vs ${quiet}`);
  check("silêncio total / vazio → ganho 1", al.normalizeGain([new Float32Array(rate)], rate) === 1 && al.normalizeGain([], rate) === 1);
  check("ganho limitado (+12 dB máx.; pico ≤ 1,4)", al.normalizeGain([tone(0.004, 2)], rate) === al.MAX_GAIN && al.normalizeGain([tone(0.9, 2)], rate) >= al.MIN_GAIN);
  const stereo = al.normalizeGain([tone(0.05, 2), tone(0.05, 2)], rate);
  check("estéreo = mesma conta que mono", Math.abs(stereo - quiet) < 1e-6);
}

{
  const ve = await import("../src/features/ai-study/domain/voiceEffects");
  check("efeitos de voz: no máximo 3, cada um com especificação", ve.VOICE_EFFECT_IDS.length <= 3 && ve.VOICE_EFFECT_IDS.every((id) => ve.VOICE_EFFECTS[id] && ve.VOICE_EFFECTS[id].filters.length > 0));
  check("efeitos: frequências audíveis e ganhos moderados (±6 dB)", ve.VOICE_EFFECT_IDS.every((id) => ve.VOICE_EFFECTS[id].filters.every((f) => f.frequency >= 20 && f.frequency <= 20000 && Math.abs(f.gain ?? 0) <= 6)));
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const [left, right] = ve.reverbImpulse(1, 3, 1000, rnd);
  check("reverberação: estéreo, duração certa, começa e acaba em silêncio, decai", left.length === 1000 && right.length === 1000 && left[0] === 0 && Math.abs(left[999]!) < 1e-6 && left.slice(20, 120).reduce((a, v) => a + Math.abs(v), 0) > left.slice(800, 900).reduce((a, v) => a + Math.abs(v), 0) * 10 && left.some((v, i) => v !== right[i]));
  check("efeito desconhecido não é aceite", !ve.isVoiceEffect("robot") && ve.isVoiceEffect("podcast"));
}

{
  const vp = await import("../src/features/ai-study/domain/voicePrefs");
  check("velocidade: passo de 0,25 mais perto, entre 0,5× e 2×, inválida → 1×", vp.speechRate(1.3) === 1.25 && vp.speechRate(1.4) === 1.5 && vp.speechRate(9) === 2 && vp.speechRate(0.1) === 0.5 && vp.speechRate(NaN) === 1 && vp.speechRate("1.5") === 1);
  check("rótulo da velocidade com vírgula", vp.rateLabel(1) === "1×" && vp.rateLabel(1.25) === "1,25×" && vp.rateLabel(2) === "2×");
}

{
  const pt = await import("../src/features/ai-study/domain/planTag");
  const mt = await import("../src/features/ai-study/domain/memoryTags");
  const raw = `Voici ton plan.\n\n[[plan: Les promesses de Dieu\nDescription : Dix jours dans les promesses.\nÉtape 1 : La fidélité\nPassage 1 : Lamentations 3:22-24\nPassage 2 : Psaume 23; Psaume 91\nÉtape 2 : L’espérance\nPassage 5 : Romains 8:28-39\nPassage 6 : n’importe quoi\n]]\n[[suites: Et après ? | Pourquoi ?]]`;
  const plan = pt.readPlanTag(raw);
  check("plano da IA: título, descrição, etapas", plan?.title === "Les promesses de Dieu" && plan.description === "Dix jours dans les promesses." && plan.etapes.length === 2 && plan.etapes[1]!.name === "L’espérance", JSON.stringify(plan));
  check("plano da IA: passagens renumeradas 1…N, sem passagem inválida", plan?.totalDays === 3 && plan.etapes.flatMap((e) => e.jours.map((j) => j.numero)).join() === "1,2,3" && plan.etapes[0]!.jours[1]!.passage === "Psaume 23; Psaume 91", JSON.stringify(plan?.etapes));
  check("marca do plano escondida do texto (completa e a meio do streaming)", !mt.stripMemoryTags(raw).includes("[[") && mt.stripMemoryTags("Voici.\n\n[[plan: Titre\nÉtape 1 : A\nPassage 1 : Jean").trim() === "Voici.");
  check("sem marca / sem passagem válida → sem plano", pt.readPlanTag("Bonjour") === null && pt.readPlanTag("[[plan: X\nPassage 1 : rien du tout]]") === null && pt.readPlanTag("[[plan: \nPassage 1 : Jean 1]]") === null);
  check("passagens sem etapa → uma etapa", pt.readPlanTag("[[plan: Jean\nPassage 1 : Jean 1\nPassage 2 : Jean 2]]")?.etapes.length === 1);
  const many = "[[plan: Long\nÉtape 1 : A\n" + Array.from({ length: 200 }, (_, i) => `Passage ${i + 1} : Psaume ${(i % 150) + 1}`).join("\n") + "]]";
  check("teto de passagens", pt.readPlanTag(many)?.totalDays === pt.PLAN_MAX_PASSAGES);
  check("memória ignora a marca do plano", mt.readMemoryTags(raw).remember.length === 0);
  const core = await import("../api/_lib/bible-study-core.mjs");
  const example = core.PLAN_RULES.slice(core.PLAN_RULES.indexOf("[[plan:"), core.PLAN_RULES.indexOf("]]") + 2);
  const fromPrompt = pt.readPlanTag(example);
  check("o exemplo do prompt é lido pelo cliente (etapas + passagens)", fromPrompt?.etapes.length === 1 && fromPrompt.totalDays === 2 && fromPrompt.etapes[0]!.jours[1]!.passage === "Jean 2:1-25; Psaume 23", JSON.stringify(fromPrompt));
}

{
  /* Vídeo-letra rápido: só as imagens que mudam; chave igual = imagem igual; qualidade adaptativa. */
  const frame = await import("../src/features/ai-study/presentation/lyricsVideo/renderLyricsFrame");
  const exp = await import("../src/features/ai-study/presentation/lyricsVideo/videoExporter");
  const lines = [
    { text: "Un", start: 0, end: 2 },
    { text: "Deux", start: 2, end: 4 },
  ];
  const key = (t: number) => frame.lyricsFrameKey(t, lines);
  check(
    "vídeo: chave só muda na frase nova e durante o fade (0,25 s)",
    key(0.5) === key(1.9) && key(2.0) !== key(2.1) && key(2.1) !== key(2.3) && key(2.3) === key(3.9) &&
      key(0.5) !== key(3) && frame.lyricsFrameKey(1, []) === "-",
  );
  const total = 4 * exp.VIDEO_FPS;
  const plan = exp.plannedFrames(total, (i) => key(i / exp.VIDEO_FPS), exp.VIDEO_FPS * 2);
  const indexes = plan.map((p) => p.index);
  const keys = plan.filter((p) => p.keyFrame).map((p) => p.index);
  const sameAsPrev = (i: number) => i > 0 && key(i / exp.VIDEO_FPS) === key((i - 1) / exp.VIDEO_FPS);
  const skippedChanges = Array.from({ length: total }, (_, i) => i).filter(
    (i) => !sameAsPrev(i) && !indexes.includes(i),
  );
  check(
    "vídeo: codifica só as imagens que mudam (+ 1.ª, última e uma imagem-chave a cada 2 s)",
    plan.length < total / 4 && skippedChanges.length === 0 && indexes[0] === 0 &&
      indexes.at(-1) === total - 1 && keys.join(",") === "0,60" &&
      indexes.every((i, n) => n === 0 || i > indexes[n - 1]!),
    `${plan.length}/${total} ${keys.join(",")}`,
  );
  check(
    "vídeo: qualidade adaptativa — 1080p primeiro, 720p se o ritmo previsto passar o limite",
    exp.VIDEO_TIERS[0].height === 1920 && exp.VIDEO_TIERS[1].height === 1280 &&
      exp.projectedMs(1000, 0.5) === null && exp.projectedMs(2000, 0) === null &&
      exp.projectedMs(2000, 0.02)! > exp.ADAPT_BUDGET_MS && exp.projectedMs(2000, 0.2)! < exp.ADAPT_BUDGET_MS,
  );
}

{
  /* Vídeo-letra: partes da resposta inteira, marcas → linhas, tempos estimados, linha ativa. */
  const ly = await import("../src/features/ai-study/domain/lyricsLines");
  const para = (n: number) => `Phrase ${n} ` + "mot ".repeat(40).trim() + ".";
  const longAnswer = Array.from({ length: 12 }, (_, i) => para(i + 1)).join("\n\n");
  const parts = ly.videoChunks(longAnswer);
  const flat = (value: string) => value.replace(/\s+/gu, " ").trim();
  check("vídeo cobre a resposta inteira: todas as partes, pela ordem, ≤ CHUNK_MAX", parts.length >= 2 && flat(parts.join(" ")) === flat(longAnswer) && parts.every((part) => part.length <= 1200) && parts[0]!.startsWith("Phrase 1 ") && parts.at(-1)!.endsWith("."), JSON.stringify(parts.map((part) => part.length)));
  const shifted = ly.shiftLines([{ text: "a", start: 0, end: 1 }, { text: "b", start: 1, end: 2.5 }], 10);
  check("linhas da parte seguinte deslocadas pela duração anterior", shifted[0]!.start === 10 && shifted[1]!.end === 12.5 && shifted[1]!.text === "b");
  const text = "Dieu est amour. Il nous garde dans toutes nos voies et pour toujours, amen";
  let tt = 0;
  const chars = [...text].map((c) => ({ text: c, start: (tt += 0.05) - 0.05, end: tt }));
  const lines = ly.parseTimestampsToLines(text, chars, 0);
  check("marcas por carácter → linhas: quebra no ponto e a ~35 car.", lines[0]!.text === "Dieu est amour." && lines.every((l) => l.text.length <= ly.LINE_MAX_CHARS) && lines.map((l) => l.text).join(" ") === text, JSON.stringify(lines));
  check("tempos das linhas vêm das marcas e são crescentes", Math.abs(lines[0]!.start) < 1e-9 && Math.abs(lines[0]!.end - 0.75) < 1e-9 && lines.every((l, i) => l.end > l.start && (i === 0 || l.start >= lines[i - 1]!.end - 1e-9)), JSON.stringify(lines));
  const words = ly.parseTimestampsToLines(text, [{ text: "Dieu", start: 0, end: 0.3 }, { text: "est", start: 0.3, end: 0.5 }, { text: "amour.", start: 0.5, end: 1 }, { text: "Il", start: 1.4, end: 1.5 }], 2);
  check("marcas por palavra também servem", words.length === 2 && words[0]!.text === "Dieu est amour." && words[1]!.start === 1.4, JSON.stringify(words));
  const est = ly.parseTimestampsToLines(text, null, 10);
  check("sem marcas: tempos estimados cobrem a duração", est[0]!.start === 0 && Math.abs(est.at(-1)!.end - 10) < 1e-9 && est.map((l) => l.text).join(" ") === text, JSON.stringify(est));
  check("linha ativa: -1 antes, a certa a meio, a última no fim", ly.activeLineIndex(est, -0.1) === -1 && ly.activeLineIndex(est, est[1]!.start + 0.01) === 1 && ly.activeLineIndex(est, 99) === est.length - 1);
}

{
  /* IA do texto em estatuto: resposta do servidor lida de forma defensiva. */
  const ta = await import("../src/features/ai-study/domain/textAssist");
  const r = ta.readTextAssist({
    meaning: " M ",
    notes: ["n1", 3, " ", "n2"],
    suggestions: [{ label: " A ", text: " x " }, { text: "y" }, { label: "sem texto" }, null, { text: "  " }],
  });
  check(
    "texto em estatuto: resposta lida (campos estranhos caem, rótulo opcional)",
    JSON.stringify(r) === JSON.stringify({ meaning: "M", notes: ["n1", "n2"], suggestions: [{ label: "A", text: "x" }, { label: "", text: "y" }] }),
    JSON.stringify(r),
  );
  check(
    "texto em estatuto: resposta vazia ou não-objeto → null (o painel mostra erro)",
    ta.readTextAssist({}) === null && ta.readTextAssist(null) === null && ta.readTextAssist("x") === null && ta.readTextAssist({ notes: [], suggestions: [] }) === null,
  );
  const core = await import("../api/_lib/bible-study-core.mjs");
  check(
    "texto em estatuto: tetos do cliente = servidor",
    ta.TEXT_ASSIST_MAX === core.TEXT_ASSIST_MAX && ta.TEXT_ASSIST_REQUEST_MAX === core.TEXT_ASSIST_REQUEST_MAX,
  );
  const layout = await import("../src/shareStatusLayout");
  check("texto em estatuto: teto da IA = teto do editor", ta.TEXT_ASSIST_MAX === layout.STATUS_MAX_CHARS);
}

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
