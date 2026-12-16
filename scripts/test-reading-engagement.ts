/**
 * Indicadores de leitura autênticos: « aberto » ≠ « lido ».
 * Limiar de tempo ativo, relógio (inatividade, ecrã oculto, áudio), promoção
 * da abertura a leitura no journal, contagem diária e o retrato para a IA.
 * Uso: `npm run test:reading-engagement`.
 */
let fails = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) fails += 1;
}

const memory = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
  key: () => null,
  length: 0,
};

const eng = await import("../src/bible/readingEngagement");
const { estimateReadingSeconds, estimateReadingMinutes } = await import("../src/bible/readingTime");
const activity = await import("../src/activityLog");
const habits = await import("../src/readingHabits");
const { summarizeHabits } = await import("../src/features/ai-study/domain/habitSummary");

/* ——— Tempo estimado ——— */
{
  const words = (n: number) => Array.from({ length: n }, () => "mot").join(" ");
  check("estimativa: 195 palavras em francês = 60 s", estimateReadingSeconds([words(195)], "fr") === 60);
  check("estimativa: sem texto → null", estimateReadingSeconds([""], "fr") === null);
  check("estimativa em minutos inalterada (mín. 1)", estimateReadingMinutes([words(10)], "fr") === 1 && estimateReadingMinutes([words(400)], "fr") === 3);
}

/* ——— Limiar e qualificação ——— */
{
  check("limiar: capítulo curto → mínimo 8 s", eng.readThresholdMs(10_000) === 8_000);
  check("limiar: 30 % do tempo estimado", eng.readThresholdMs(100_000) === 30_000);
  check("limiar: capítulo longo → teto 60 s", eng.readThresholdMs(600_000) === 60_000);
  check("limiar: estimativa desconhecida → conservador (como 1 min)", eng.readThresholdMs(0) === 18_000);
  const q = (activeMs: number, estimatedMs: number, reachedEnd: boolean) =>
    eng.isQualifiedRead({ activeMs, estimatedMs, reachedEnd });
  check("folhear até ao fim sem tempo não conta", !q(3_000, 120_000, true));
  check("tempo suficiente mas sem chegar ao fim (e < 80 %) não conta", !q(40_000, 120_000, false));
  check("tempo ≥ limiar + fim do capítulo conta", q(36_000, 120_000, true));
  check("tempo ativo ≥ 80 % conta mesmo sem fim visível", q(96_000, 120_000, false));
}

/* ——— Relógio de tempo ativo ——— */
{
  const t0 = 1_000_000;
  const c = new eng.EngagementClock(t0);
  for (let s = 1; s <= 10; s++) c.tick(t0 + s * 1000, { visible: true, lastInteractionAt: t0, listening: false });
  check("relógio: visível e com interação recente soma", c.activeMs === 10_000);
  c.tick(t0 + 11_000, { visible: false, lastInteractionAt: t0, listening: false });
  check("relógio: ecrã oculto não soma", c.activeMs === 10_000);
  c.tick(t0 + 200_000, { visible: true, lastInteractionAt: t0, listening: false });
  check("relógio: inativo > 90 s não soma (e salto limitado)", c.activeMs === 10_000);
  c.tick(t0 + 201_000, { visible: false, lastInteractionAt: t0, listening: true });
  check("relógio: ouvir o áudio do capítulo soma, mesmo com ecrã oculto", c.activeMs === 11_000 && c.listenedMs === 1_000);
  check("relógio: modo dominante = leitura", c.via() === "read");
  const big = new eng.EngagementClock(t0);
  big.tick(t0 + 3_600_000, { visible: true, lastInteractionAt: t0 + 3_600_000, listening: false });
  check("relógio: um tick atrasado (app suspensa) soma no máx. 5 s", big.activeMs === 5_000);
  /* Teto por visita (KENP): 3× o estimado, nunca menos de 10 min. */
  check("teto: capítulo curto → 10 min", eng.visitCapMs(20_000) === 600_000);
  check("teto: capítulo longo → 3× o estimado", eng.visitCapMs(400_000) === 1_200_000);
  const capped = new eng.EngagementClock(t0, 20_000);
  for (let s = 1; s <= 200; s++) capped.tick(t0 + s * 5000, { visible: true, lastInteractionAt: t0 + s * 5000, listening: false });
  check("teto: ecrã aberto 16 min com toques conta só 10 min", capped.activeMs === 600_000);
}

/* ——— Journal: aberto nasce não lido; engajamento promove ——— */
{
  const opened = activity.recordBibleRead({ bookId: "PSA", chapterId: "117", versionId: "s21" });
  check("abertura grava read:false e 0 s ativos", opened?.meta?.read === false && opened?.meta?.activeSec === 0);
  const today = habits.readingDay(new Date());
  check("só aberto: o dia não conta capítulo lido", !habits.readReadingHabits()[today]);

  check("engajamento sem qualificar só grava tempo",
    activity.recordReadingEngagement({ usfm: "PSA.117", versionId: "s21", activeSec: 4, read: false, via: "read" }));
  const stillOpen = activity.listBibleReadingHistory(undefined, 1)[0];
  check("…e o evento continua não lido", stillOpen?.meta?.read === false && stillOpen?.meta?.activeSec === 4);

  check("qualificar promove a leitura",
    activity.recordReadingEngagement({ usfm: "psa.117", versionId: "s21", activeSec: 12, read: true, via: "read" }));
  const read = activity.listBibleReadingHistory(undefined, 1)[0];
  check("…read:true, tempo ativo e modo", read?.meta?.read === true && read?.meta?.activeSec === 12 && read?.meta?.via === "read");
  check("dia passa a contar 1 capítulo lido com medição", habits.readReadingHabits()[today]?.n === 1 && habits.readReadingHabits()[today]?.q === 1);

  activity.recordReadingEngagement({ usfm: "PSA.117", versionId: "s21", activeSec: 3, read: false, via: "listen" });
  const sticky = activity.listBibleReadingHistory(undefined, 1)[0];
  check("lido é definitivo e o tempo nunca diminui", sticky?.meta?.read === true && sticky?.meta?.activeSec === 12);
  check("outra versão não é promovida",
    !activity.recordReadingEngagement({ usfm: "PSA.117", versionId: "ht98", activeSec: 30, read: true, via: "read" }));
  activity.recordBibleRead({ bookId: "JUD", chapterId: "1", versionId: "s21" });
  const { buildReaderProfile } = await import("../src/features/ai-study/data/readerProfile");
  const recent = buildReaderProfile("s21").recentReadings.join(" | ");
  check("perfil da IA: lidos entram, só abertos não", /117/.test(recent) && !/Jude|JUD/.test(recent), recent);
  check("capítulo sem abertura não é inventado",
    !activity.recordReadingEngagement({ usfm: "GEN.1", versionId: "s21", activeSec: 30, read: true, via: "read" }));
}

/* ——— Dobra diária: lidos, abertos, legado e minutos ——— */
{
  habits.clearReadingHabits();
  const local = (d: string, h: number) => new Date(`${d}T${String(h).padStart(2, "0")}:30:00`).toISOString();
  const ev = (at: string, chapterId: string, meta: Record<string, unknown> = {}) => ({
    type: "bible.read",
    at,
    meta: { bookId: "JHN", chapterId, ...meta },
  });
  const events = [
    ev(local("2026-12-01", 8), "1"), // legado (antes da medição): conta
    ev(local("2026-12-01", 9), "2"),
    ev(local("2026-12-02", 8), "3", { read: true, activeSec: 300 }),
    ev(local("2026-12-02", 9), "4", { read: false, activeSec: 20 }), // só aberto
    ev(local("2026-12-02", 9), "5", { read: true, activeSec: 250 }),
    ev(local("2026-12-03", 9), "6", { read: false, activeSec: 2 }), // dia só com aberturas
  ];
  habits.foldReadingHabits(events);
  const store = habits.readReadingHabits();
  check("legado: aberturas antigas contam e o dia fica sem medição", store["2026-12-01"]?.n === 2 && !store["2026-12-01"]?.q);
  check("medido: só os capítulos lidos contam", store["2026-12-02"]?.n === 2 && store["2026-12-02"]?.b.JHN?.join() === "3,5");
  check("medido: minutos ativos de todo o dia (abertos incluídos)", store["2026-12-02"]?.m === 10 && store["2026-12-02"]?.q === 1);
  check("dia só com aberturas não é dia de leitura", !store["2026-12-03"]);

  habits.foldReadingHabits(events.map((e) => (e.meta.chapterId === "5" ? ev(e.at, "5", { read: true, activeSec: 400 }) : e)));
  check("mais tempo ativo no mesmo dia atualiza os minutos", habits.readReadingHabits()["2026-12-02"]?.m === 12);
  habits.foldReadingHabits(events.slice(2, 3));
  check("a memória nunca diminui", habits.readReadingHabits()["2026-12-02"]?.n === 2);

  const info = (id: string) => (id === "JHN" ? { title: "Jean", chapters: 21, testament: "nt" as const } : undefined);
  const sum = summarizeHabits(habits.readReadingHabits(), "2026-12-03", info)!;
  check("retrato: medição desde o 1.º dia medido", sum.verified?.since === "2026-12-02");
  check("retrato: minutos ativos (total e 30 dias)", sum.verified?.minutes === 12 && sum.verified?.last30.minutes === 12);
  check("retrato: atividade = abertos antigos + lidos, separados", sum.chapters === 4 && sum.unverified === 2 && sum.verified?.chapters === 2);
  check("retrato: cobertura verificada só com lidos", sum.verified?.distinctChapters === 2 && sum.distinctChapters === 4);

  habits.clearReadingHabits();
  habits.foldReadingHabits(events.slice(0, 2));
  const legacyOnly = summarizeHabits(habits.readReadingHabits(), "2026-12-03", info)!;
  check("retrato: só legado → nada verificado, tudo « aberto »", legacyOnly.verified === null && legacyOnly.unverified === 2);

  /* Dia de transição: aberturas antigas de manhã + leituras medidas à noite. */
  habits.clearReadingHabits();
  habits.foldReadingHabits([
    ev(local("2026-12-05", 8), "1"),
    ev(local("2026-12-05", 9), "2"),
    ev(local("2026-12-05", 21), "2", { read: true, activeSec: 120 }),
    ev(local("2026-12-05", 22), "3", { read: true, activeSec: 60 }),
  ]);
  const mixed = habits.readReadingHabits()["2026-12-05"];
  check("transição: aberturas antigas marcadas no dia medido", mixed?.n === 4 && mixed?.u === 2 && mixed?.o?.JHN?.join() === "1");
  const mixedSum = summarizeHabits(habits.readReadingHabits(), "2026-12-05", info)!;
  check("transição: lidos = só os medidos (cap. 2 aberto e lido conta como lido)",
    mixedSum.verified?.chapters === 2 && mixedSum.unverified === 2 && mixedSum.verified?.distinctChapters === 2);
  const full = Array.from({ length: 21 }, (_, i) => ev(local("2026-12-06", 10), String(i + 1)));
  habits.foldReadingHabits(full);
  const fullSum = summarizeHabits(habits.readReadingHabits(), "2026-12-06", info)!;
  check("livro aberto por inteiro (antigo) não é « lido em entier » verificado",
    fullSum.booksDone.join() === "Jean" && fullSum.verified?.booksDone.length === 0);
}

/* ——— Integridade do dia e do relógio ——— */
{
  const local = (d: string, h: number, m = 30) => new Date(`${d}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`);
  check("dia: 1h30 ainda é o dia anterior (viragem às 4h)", habits.readingDay(local("2026-12-16", 1)) === "2026-12-15");
  check("dia: 4h já é o dia novo", habits.readingDay(local("2026-12-16", 4, 0)) === "2026-12-16");
  check("dia: 23h é o mesmo dia", habits.readingDay(local("2026-12-15", 23)) === "2026-12-15");

  habits.clearReadingHabits();
  const now = local("2026-12-16", 1);
  const ev = (at: Date, chapterId: string) => ({ type: "bible.read", at: at.toISOString(), meta: { bookId: "ROM", chapterId, read: true, activeSec: 100 } });
  habits.foldReadingHabits([ev(local("2026-12-16", 1, 10), "1"), ev(local("2026-12-15", 20), "2")], now);
  const h = habits.readReadingHabits();
  check("leitura à 1h10 e às 20h → um só dia de leitura (15)", Object.keys(h).join() === "2026-12-15" && h["2026-12-15"]?.n === 2);
  check("período do dia continua real (1h10 = noite)", h["2026-12-15"]?.s[3] === 1 && h["2026-12-15"]?.s[2] === 1);

  habits.foldReadingHabits([ev(new Date(now.getTime() + 3 * 86_400_000), "3")], now);
  check("relógio adiantado: evento no futuro é ignorado", Object.keys(habits.readReadingHabits()).join() === "2026-12-15");
}

/* ——— Migração única: dias recalculados com a viragem às 4h ——— */
{
  habits.clearReadingHabits();
  const at = (d: string, h: number) => new Date(`${d}T${String(h).padStart(2, "0")}:30:00`).toISOString();
  const ev = (iso: string, chapterId: string) => ({ type: "bible.read", at: iso, meta: { bookId: "MRK", chapterId } });
  /* Memória antiga (meia-noite): 1h30 do dia 11 contou como dia 11. */
  memory.set(habits.READING_HABITS_KEY, JSON.stringify({
    "2026-12-09": { n: 7, b: { MRK: [9] }, s: [7, 0, 0, 0], at: "x" }, // fora do journal: fica
    "2026-12-10": { n: 1, b: { MRK: [1] }, s: [0, 0, 1, 0], at: "x" },
    "2026-12-11": { n: 1, b: { MRK: [2] }, s: [0, 0, 0, 1], at: "x" },
  }));
  memory.delete("biblos-reading-habits-rebuild");
  const journal = [ev(at("2026-12-10", 8), "3"), ev(at("2026-12-10", 21), "1"), ev(at("2026-12-11", 1), "2")];
  habits.foldReadingHabits(journal, new Date(at("2026-12-11", 2)));
  const h = habits.readReadingHabits();
  check("migração: 1h30 passa para o dia anterior e o dia fantasma sai",
    !h["2026-12-11"] && h["2026-12-10"]?.n === 3 && h["2026-12-10"]?.b.MRK?.join() === "1,2,3", JSON.stringify(h));
  check("migração: dia fora do journal fica intacto", h["2026-12-09"]?.n === 7);
  memory.set(habits.READING_HABITS_KEY, JSON.stringify({ ...h, "2026-12-10": { ...h["2026-12-10"]!, n: 9 } }));
  habits.foldReadingHabits(journal, new Date(at("2026-12-11", 2)));
  check("migração só uma vez: depois volta a « nunca diminuir »", habits.readReadingHabits()["2026-12-10"]?.n === 9);
}

/* ——— Fusão entre aparelhos ——— */
{
  const day = (n: number, m?: number) => ({ n, b: { JHN: [1] }, s: [n, 0, 0, 0] as [number, number, number, number], at: "2026-12-15T10:00:00Z", ...(m != null ? { m, q: 1 as const } : {}) });
  check("sync: o mesmo dia em dois aparelhos fica com o maior", (habits.combineDayHabits(day(2), day(5)) as { n: number }).n === 5);
  check("sync: o vencedor maior mantém-se", (habits.combineDayHabits(day(5), day(2)) as { n: number }).n === 5);
  check("sync: empate em leituras → mais minutos", (habits.combineDayHabits(day(3, 4), day(3, 9)) as { m: number }).m === 9);
  check("sync: valor inválido não substitui", habits.combineDayHabits(day(1), { n: "x" }) !== null && (habits.combineDayHabits(day(1), { n: "x" }) as { n: number }).n === 1);
}

/* ——— Journal: porta única track(), deduplicação, leitor tolerante ——— */
{
  const ev = await import("../src/activity/events");
  check("catálogo: tipos conhecidos", ev.isKnownActivityType("bible.read") && !ev.isKnownActivityType("verse_shared"));
  check("leitor tolerante: tipo futuro bem formado aceite", ev.isWellFormedActivityType("chapter_read_completed") && ev.isWellFormedActivityType("verse.mark"));
  check("leitor tolerante: lixo recusado", !ev.isWellFormedActivityType("<x>") && !ev.isWellFormedActivityType("A b") && !ev.isWellFormedActivityType("x".repeat(60)) && !ev.isWellFormedActivityType(3));

  const count = () => activity.exportActivityStore().events.filter((e) => e.type === "verse.mark").length;
  const before = count();
  const first = activity.track("verse.mark", { color: "#f5d76e", verseCount: 2 });
  const dup = activity.track("verse.mark", { color: "#f5d76e", verseCount: 2 });
  check("track: duplo toque (≤ 2 s) = um só evento", first !== null && dup === null && count() === before + 1);
  check("track: gesto diferente conta", activity.track("verse.mark", { color: "#a0d8ef", verseCount: 2 }) !== null && count() === before + 2);
  check("track: id, data e utilizador preenchidos", Boolean(first?.id && first.userId && !Number.isNaN(Date.parse(first.at))));

  const raw = JSON.parse(memory.get(activity.ACTIVITY_KEY) ?? "{}") as { events: { id: string; type: string; userId: string; at: string }[] };
  raw.events.unshift({ id: "f1", type: "plan_day_completed", userId: "u", at: new Date().toISOString() }, { id: "f2", type: "DROP TABLE", userId: "u", at: new Date().toISOString() });
  memory.set(activity.ACTIVITY_KEY, JSON.stringify(raw));
  const ids = activity.exportActivityStore().events.map((e) => e.id);
  check("journal guarda tipo futuro e descarta lixo", ids.includes("f1") && !ids.includes("f2"));
  check("leitores ignoram tipo futuro", activity.listBibleReadingHistory().every((e) => e.type === "bible.read"));

  activity.clearActivityStore();
  check("logout: journal vazio (fila incluída)", activity.exportActivityStore().events.length === 0);
}

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
