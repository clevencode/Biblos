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
}

/* ——— Journal: aberto nasce não lido; engajamento promove ——— */
{
  const opened = activity.recordBibleRead({ bookId: "PSA", chapterId: "117", versionId: "s21" });
  check("abertura grava read:false e 0 s ativos", opened?.meta?.read === false && opened?.meta?.activeSec === 0);
  const today = habits.localDay(new Date());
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
  check("retrato: medição desde o 1.º dia medido", sum.measuredSince === "2026-12-02");
  check("retrato: minutos ativos (total e 30 dias)", sum.activeMinutes === 12 && sum.last30.minutes === 12);
  check("retrato: capítulos = legado + lidos", sum.chaptersRead === 4);

  habits.clearReadingHabits();
  habits.foldReadingHabits(events.slice(0, 2));
  const legacyOnly = summarizeHabits(habits.readReadingHabits(), "2026-12-03", info)!;
  check("retrato: só legado → sem data de medição", legacyOnly.measuredSince === null && legacyOnly.activeMinutes === 0);
}

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
