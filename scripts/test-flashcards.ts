/** Cartões de memorização: domínio, FSRS, dicas, baralho. Uso: `npm run test:flashcards`. */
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

const card = await import("../src/features/flashcards/domain/flashcard");
const { firstLetters } = await import("../src/features/flashcards/domain/hints");
const sched = await import("../src/features/flashcards/domain/scheduler");
const store = await import("../src/features/flashcards/data/flashcardStore");

/* ——— Identidade e rótulos ——— */
const sel = { versionId: "s21", bookId: "jhn", chapterId: "3", verses: [18, 16, 17, 20, 16] };
check("id estável: versão + capítulo + intervalos", card.flashcardId(sel) === "s21:JHN.3.16-18,20");
check("rótulo legível", card.flashcardLabel({ chapterId: "3", verses: [16, 17, 18, 20] }, "Jean") === "Jean 3.16-18, 20");
check("abrir no leitor: 1.º intervalo", card.flashcardOpenUsfm({ bookId: "JHN", chapterId: "3", verses: [16, 17, 20] }) === "JHN.3.16-17");
check("um só versículo", card.flashcardOpenUsfm({ bookId: "PSA", chapterId: "23", verses: [1] }) === "PSA.23.1");

/* ——— Dica: primeira letra de cada palavra ——— */
check(
  "dica: primeiras letras, pontuação no lugar",
  firstLetters("Car Dieu a tant aimé le monde, qu’il a donné son Fils unique.") === "C D a t a l m, q a d s F u.",
  firstLetters("Car Dieu a tant aimé le monde, qu’il a donné son Fils unique."),
);
check("dica: crioulo e hífens", firstLetters("Bondye renmen lèzòm sou latè-a.") === "B r l s l.");

/* ——— FSRS (ts-fsrs) ——— */
const t0 = new Date("2026-12-14T08:00:00Z");
const fixed = sched.createScheduler({ fuzz: false });
const fresh = sched.newSrs(t0);
check("cartão novo: estado 0 e devido já", fresh.state === 0 && sched.isDue(fresh, t0));
const preview = sched.previewSrs(fresh, t0, fixed);
const dueOf = (g: (typeof sched.GRADES)[number]) => Date.parse(preview[g].due) - t0.getTime();
check(
  "pré-visualização: intervalos crescem Again < Hard < Good < Easy",
  dueOf(sched.Rating.Again) < dueOf(sched.Rating.Hard) &&
    dueOf(sched.Rating.Hard) < dueOf(sched.Rating.Good) &&
    dueOf(sched.Rating.Good) < dueOf(sched.Rating.Easy),
);
const good = sched.gradeSrs(fresh, sched.Rating.Good, t0, fixed);
check("Good num novo: passa a aprender e volta na sessão (≤ 20 min)", good.state === 1 && sched.staysInSession(good, t0));
const easy = sched.gradeSrs(fresh, sched.Rating.Easy, t0, fixed);
check("Easy num novo: vai para revisão em dias (sai da sessão)", easy.state === 2 && !sched.staysInSession(easy, t0));
let s = fresh;
let at = t0;
for (let i = 0; i < 4; i += 1) {
  s = sched.gradeSrs(s, sched.Rating.Good, at, fixed);
  at = new Date(Date.parse(s.due));
}
check("Good repetido: intervalos sobem (dias)", s.state === 2 && s.scheduled_days >= 3, `${s.scheduled_days} j`);
const lapse = sched.gradeSrs(s, sched.Rating.Again, at, fixed);
check("Again em revisão: lapso e reaprender", lapse.lapses === 1 && lapse.state === 3);
check("estado serializável (JSON ida e volta)", JSON.stringify(JSON.parse(JSON.stringify(s))) === JSON.stringify(s) && typeof s.due === "string");

const units = { min: "min", hour: "h", day: "j", month: "mois", year: "an" };
const f = (ms: number) => sched.formatInterval(0, ms, units);
check("intervalos legíveis", [f(60_000), f(10 * 60_000), f(3 * 3600_000), f(4 * 86400_000), f(61 * 86400_000), f(548 * 86400_000)].join("|") === "1 min|10 min|3 h|4 j|2 mois|1,5 an",
  [f(60_000), f(10 * 60_000), f(3 * 3600_000), f(4 * 86400_000), f(61 * 86400_000), f(548 * 86400_000)].join("|"));

/* ——— Fila de revisão ——— */
{
  const mk = (id: string, srs: ReturnType<typeof sched.newSrs>, createdAt = "2026-12-01T00:00:00Z") => ({
    id, versionId: "s21", bookId: "JHN", chapterId: "1", verses: [1], createdAt, updatedAt: createdAt, srs,
  });
  const later = { ...easy, due: "2027-01-30T00:00:00Z" };
  const overdue = { ...easy, due: "2026-12-10T00:00:00Z" };
  const learning = { ...good, due: "2026-12-14T07:59:00Z" };
  const news = Array.from({ length: 12 }, (_, i) => mk(`n${String(i).padStart(2, "0")}`, sched.newSrs(t0), `2026-12-0${(i % 9) + 1}T0${i % 10}:00:00Z`));
  const cards = [mk("later", later), mk("overdue", overdue), mk("learning", learning), ...news];
  const q = sched.reviewQueue(cards, t0);
  check("fila: a aprender primeiro, depois revisões atrasadas", q[0]?.id === "learning" && q[1]?.id === "overdue");
  check("fila: futuros ficam de fora", !q.some((c) => c.id === "later"));
  check("fila: no máximo 10 novos por sessão", q.filter((c) => c.srs.state === 0).length === sched.NEW_PER_SESSION);
  check("contagens do baralho", JSON.stringify(sched.deckCounts(cards, t0)) === JSON.stringify({ total: 15, due: 12, fresh: 12, learned: 2 }));
}

/* ——— Baralho (store) ——— */
{
  const a = store.createFlashcard({ versionId: "s21", bookId: "jhn", chapterId: "3", verses: [16] }, t0);
  check("criar: cartão novo no baralho", a?.id === "s21:JHN.3.16" && store.listFlashcards().length === 1);
  const again = store.createFlashcard({ versionId: "s21", bookId: "JHN", chapterId: "3", verses: [16] }, new Date());
  check("criar de novo: devolve o mesmo (sem duplicar)", again?.createdAt === a?.createdAt && store.listFlashcards().length === 1);
  check("mesma referência noutra versão = outro cartão", store.createFlashcard({ versionId: "ht98", bookId: "JHN", chapterId: "3", verses: [16] })?.id === "ht98:JHN.3.16" && store.listFlashcards().length === 2);
  check("lista estável entre leituras (snapshot)", store.listFlashcards() === store.listFlashcards());
  check("seleção vazia: nada", store.createFlashcard({ versionId: "s21", bookId: "JHN", chapterId: "3", verses: [] }) === null);
  const graded = sched.gradeSrs(a!.srs, sched.Rating.Easy, t0, fixed);
  store.saveFlashcardReview(a!.id, graded, new Date("2026-12-14T09:00:00Z"));
  const saved = store.getFlashcard(a!.id)!;
  check("revisão gravada (estado + updatedAt)", saved.srs.state === 2 && saved.updatedAt === "2026-12-14T09:00:00.000Z");
  store.resetFlashcard(a!.id);
  check("recomeçar: volta a novo", store.getFlashcard(a!.id)?.srs.state === 0);
  store.deleteFlashcard("ht98:JHN.3.16");
  check("retirar", store.listFlashcards().map((c) => c.id).join() === "s21:JHN.3.16");
  store.replaceFlashcards({ ...store.exportFlashcards(), bad: { id: "bad" }, "x:Y.1.1": { id: "outro" } });
  check("sync: entradas inválidas ignoradas", store.listFlashcards().length === 1);
  check("sem texto bíblico no store", !JSON.stringify(store.exportFlashcards()).includes("aimé"));
}

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
