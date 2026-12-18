/**
 * Sync das atividades entre dispositivos (Firestore em memória).
 * Cada "dispositivo" tem o seu localStorage; o Firestore é partilhado.
 */
import { storage } from "./shim";
import * as fs from "./mock-firestore";
import { setVerseMarks, exportVerseMarkEntries } from "../../src/verseMarks";
import {
  markJourComplete,
  resetPlanProgress,
  loadPlanProgress,
} from "../../src/features/reading-plans/domain/planProgress";
import { saveVerseNote, loadVerseNote } from "../../src/bible/verseNotes";
import { saveDayNoteLocal, loadDayNote } from "../../src/features/reading-plans/domain/planDayNote";
import {
  recordBibleRead,
  recordReadingEngagement,
  listBibleReadingHistory,
  removeActivityById,
  exportActivityStore,
  replaceActivityStore,
} from "../../src/activityLog";
import {
  recordExchange,
  deleteConversation,
  getConversation,
  isRemotePending,
  removeExchange,
  updateExchange,
} from "../../src/features/ai-study/data/conversationStore";
import { endLive, liveOf, publishLive, deviceId } from "../../src/features/ai-study/data/liveGenerations";
import { exchangesFromRecords } from "../../src/features/ai-study/presentation/StudyThread";
import { readReadingHabits } from "../../src/readingHabits";
import {
  createUserPlan,
  deleteUserPlan,
  getUserPlan,
  listUserPlans,
  replaceUserPlans,
} from "../../src/features/reading-plans/data/userPlanStore";
import {
  createFlashcard,
  deleteFlashcard,
  getFlashcard,
  saveFlashcardReview,
} from "../../src/features/flashcards/data/flashcardStore";
import {
  applyMemoryTags,
  deleteMemoryNote,
  listMemoryNotes,
} from "../../src/features/ai-study/data/aiMemory";
import {
  startUserDataSync,
  stopUserDataSync,
  flushUserDataBeforeSignOut,
  clearPersonalLocalData,
  getSyncStatus,
} from "../../src/features/user-sync/data/userDataSync";

const UID = "u1";
const PENDING = "biblos.userSync.pending.v1";
const doc = (id: string) => fs.remote.get(`users/${UID}/${id}/state`) as Record<string, any> | undefined;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
function check(name: string, ok: boolean, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
  if (!ok) fails++;
}

/* ---- dispositivos: troca o conteúdo do localStorage ---- */
const devices = new Map<string, Map<string, string>>();
let current = "A";
devices.set("A", new Map());
async function useDevice(name: string) {
  stopUserDataSync();
  devices.set(current, new Map(storage));
  storage.clear();
  for (const [k, v] of devices.get(name) ?? new Map()) storage.set(k, v);
  current = name;
  await startUserDataSync(UID);
  await wait(30);
}
/** Fecha o navegador sem enviar nada (sem flush). */
function killBrowser() {
  stopUserDataSync();
}

const ref = { versionId: "s21" as const, usfm: "JHN", chapter: 3 };
const hasMark = (key: string) => key in exportVerseMarkEntries();

(async () => {
  /* ===== 1. mesmo dispositivo: gesto → pendente → envio ===== */
  await startUserDataSync(UID);
  await wait(30);
  setVerseMarks("JHN", "3", [16], "#ffcc00");
  check("1a pendente marcado logo após o gesto", (storage.get(PENDING) ?? "").includes("highlights"));
  await wait(1400);
  check("1b marca no Firestore (formato v2)", doc("highlights")?.schema === 2 && "JHN.3:16" in (doc("highlights")?.entries ?? {}));
  check("1c pendente limpo após confirmação", !storage.has(PENDING), storage.get(PENDING) ?? "");
  check("1d estado synced", getSyncStatus() === "synced", getSyncStatus());

  /* ===== 2. reinício antes do envio ===== */
  markJourComplete("plan-a", 3);
  killBrowser();
  check("2a ainda não enviado", !doc("planProgress"));
  await startUserDataSync(UID);
  await wait(30);
  check("2b reenviado no arranque", "plan-a#3" in (doc("planProgress")?.entries ?? {}));

  /* ===== 3. página escondida → envio imediato ===== */
  setVerseMarks("GEN", "1", [1], "#00ccff");
  (document as any).visibilityState = "hidden";
  document.dispatchEvent(new Event("visibilitychange"));
  await wait(30);
  (document as any).visibilityState = "visible";
  check("3 flush ao esconder a página", "GEN.1:1" in (doc("highlights")?.entries ?? {}));

  /* ===== 4. evento storage sem mudança → sem push ===== */
  await wait(1400);
  const before = fs.writes.length;
  window.dispatchEvent(new Event("storage"));
  await wait(1400);
  check("4 storage sem mudança → sem push", fs.writes.length === before, `${fs.writes.length - before} escritas`);

  /* ===== 5. dados criados em A aparecem em B ===== */
  saveVerseNote({ ...ref, verse: 16 }, "Note de A");
  saveDayNoteLocal("plan-a", 3, "Journal A");
  recordBibleRead({ bookId: "JHN", chapterId: "3", versionId: "s21", userId: UID });
  await wait(1400);
  await useDevice("B");
  check("5a B recebe marcas", hasMark("JHN.3:16") && hasMark("GEN.1:1"));
  check("5b B recebe nota de versículo", loadVerseNote("s21", "JHN", 3, 16)?.text === "Note de A");
  check("5c B recebe nota do plano", loadDayNote("plan-a", 3)?.text === "Journal A");
  check("5d B recebe progresso", loadPlanProgress("plan-a")?.completedJours.includes(3) === true);
  check("5e B recebe histórico", listBibleReadingHistory(UID, 10).length === 1);

  /* ===== 6. remoções em B propagam para A (não reaparecem) ===== */
  saveVerseNote({ ...ref, verse: 16 }, ""); // apagar nota
  setVerseMarks("GEN", "1", [1], null); // apagar marca
  resetPlanProgress("plan-a"); // reiniciar plano
  const readEvent = listBibleReadingHistory(UID, 10)[0]!;
  removeActivityById(readEvent.id, UID); // apagar item do histórico
  await wait(1400);
  await useDevice("A");
  check("6a nota apagada em B some em A", loadVerseNote("s21", "JHN", 3, 16) == null);
  check("6b marca apagada em B some em A", !hasMark("GEN.1:1") && hasMark("JHN.3:16"));
  check("6c plano reiniciado em B → A sem dias concluídos", (loadPlanProgress("plan-a")?.completedJours.length ?? -1) === 0);
  check("6d item do histórico apagado em B some em A", listBibleReadingHistory(UID, 10).length === 0);
  await wait(1400);
  check("6e A não ressuscita a nota no Firestore", Object.keys(doc("verseNotes")?.entries ?? {}).length === 0);

  /* ===== 7. edições offline em paralelo somam-se ===== */
  fs.setOnline(false); (navigator as any).onLine = false;
  markJourComplete("plan-a", 2);
  await wait(1400);
  check("7a offline → estado offline", getSyncStatus() === "offline", getSyncStatus());
  killBrowser();
  await useDevice("B");
  markJourComplete("plan-a", 5);
  await wait(1400);
  killBrowser();
  fs.setOnline(true); (navigator as any).onLine = true;
  await useDevice("A");
  await wait(1400);
  await useDevice("B");
  const daysB = loadPlanProgress("plan-a")?.completedJours ?? [];
  check("7b dias concluídos offline em A e B ficam ambos", daysB.includes(2) && daysB.includes(5), JSON.stringify(daysB));

  /* ===== 8. mesma nota editada nos dois: a mais recente ganha ===== */
  saveVerseNote({ ...ref, verse: 1 }, "versão B (antiga)");
  await wait(1400);
  await useDevice("A");
  await wait(5);
  saveVerseNote({ ...ref, verse: 1 }, "versão A (recente)");
  await wait(1400);
  await useDevice("B");
  check("8 última edição ganha", loadVerseNote("s21", "JHN", 3, 1)?.text === "versão A (recente)", loadVerseNote("s21", "JHN", 3, 1)?.text);

  /* ===== 8b. tempo real: mudança de outro dispositivo com B aberto ===== */
  {
    const d = doc("highlights")!;
    const at = new Date(Date.now() + 1000).toISOString();
    await fs.setDoc(`users/${UID}/highlights/state`, {
      ...d,
      entries: { ...d.entries, "MAT.5:9": { color: "#ffcc00", markedAt: at } },
      meta: { ...d.meta, "MAT.5:9": { at, h: "live" } },
    });
    await wait(20);
    check("8b B aberto recebe marca nova em tempo real", hasMark("MAT.5:9"));
    setVerseMarks("MAT", "5", [9], null);
    await wait(1400);
  }

  /* ===== 9. dispositivo novo / dados do navegador apagados ===== */
  await useDevice("C");
  check("9a C (novo) recebe tudo", hasMark("JHN.3:16") && loadVerseNote("s21", "JHN", 3, 1) != null);
  const hiCount = Object.keys(doc("highlights")?.entries ?? {}).length;
  check("9b C vazio não apaga o remoto", hiCount === 1, String(hiCount));

  /* ===== 10. logout envia o pendente antes de limpar ===== */
  setVerseMarks("PSA", "23", [1], "#ff00aa");
  await flushUserDataBeforeSignOut();
  stopUserDataSync();
  clearPersonalLocalData();
  check("10 logout: gesto recente chegou ao Firestore", "PSA.23:1" in (doc("highlights")?.entries ?? {}));

  /* ===== 11. migração: documento e dados locais do formato antigo ===== */
  const LEG = "u-legacy";
  fs.remote.set(`users/${LEG}/highlights/state`, {
    store: { "ROM.8": { "28": "#ffcc00" } },
    touched: { "ROM.8:28": "2025-01-01T00:00:00.000Z" },
    removed: { "ROM.8:1": "2025-01-02T00:00:00.000Z" },
    updatedAt: "2025-01-02T00:00:00.000Z",
  });
  storage.clear();
  storage.set("biblos.verseMarks", JSON.stringify({ "ROM.8": { "1": "#00ff00" }, "EPH.2": { "8": "#00ff00" } }));
  storage.set("biblos.verseMarks.touched", JSON.stringify({ "ROM.8:1": "2024-12-01T00:00:00.000Z", "EPH.2:8": "2024-12-01T00:00:00.000Z" }));
  await startUserDataSync(LEG);
  await wait(1400);
  const legDoc = fs.remote.get(`users/${LEG}/highlights/state`) as Record<string, any>;
  check("11a doc antigo reescrito em v2 (sem `store`)", legDoc?.schema === 2 && !("store" in legDoc));
  check("11b marca antiga do remoto chega ao local", hasMark("ROM.8:28"));
  check("11c remoção antiga (mais recente) vence marca local antiga", !hasMark("ROM.8:1"));
  check("11d marca só local é enviada", "EPH.2:8" in (legDoc?.entries ?? {}));
  stopUserDataSync();

  /* ===== 12. conversas com a IA entre aparelhos ===== */
  storage.clear();
  devices.clear();
  current = "A";
  await startUserDataSync(UID);
  await wait(30);
  const chat = { id: "chat-x", versionId: "s21", reference: "Qui est Rachel ?" };
  recordExchange(chat, { question: "Qui est Rachel ?", answer: { text: "Genèse 29.", refs: [] }, at: Date.now() });
  await wait(1400);
  check("12a conversa IA no Firestore", "chat-x" in (doc("aiConversations")?.entries ?? {}));
  await useDevice("B");
  check("12b B recebe a conversa IA", getConversation("chat-x")?.exchanges.length === 1);
  deleteConversation("chat-x");
  await wait(1400);
  await useDevice("A");
  check("12c apagada em B some em A", getConversation("chat-x") === null);
  stopUserDataSync();

  /* ===== 13. memória da IA (hábitos de leitura e notas) entre aparelhos ===== */
  storage.clear();
  devices.clear();
  current = "A";
  await startUserDataSync(UID);
  await wait(30);
  recordBibleRead({ bookId: "PSA", chapterId: "23", versionId: "s21", userId: UID });
  /* Aberto ≠ lido: o dia só existe depois de uma leitura real. */
  recordReadingEngagement({ usfm: "PSA.23", versionId: "s21", activeSec: 90, read: true, via: "read", userId: UID });
  applyMemoryTags({ remember: ["Lit les Psaumes le matin."], forget: [] });
  await wait(1400);
  const habitDays = Object.keys(doc("readingHabits")?.entries ?? {});
  check("13a hábitos do dia no Firestore", habitDays.length === 1);
  check("13b nota da IA no Firestore", Object.keys(doc("aiMemory")?.entries ?? {}).length === 1);
  await useDevice("B");
  check("13c B recebe os hábitos (capítulo lido e minutos ativos)", readReadingHabits()[habitDays[0]!]?.b.PSA?.join() === "23" && readReadingHabits()[habitDays[0]!]?.m === 2);
  check("13d B recebe a nota da IA", listMemoryNotes()[0]?.text === "Lit les Psaumes le matin.");
  deleteMemoryNote(listMemoryNotes()[0]!.id);
  await wait(1400);
  await useDevice("A");
  check("13e nota esquecida em B some em A", listMemoryNotes().length === 0);
  stopUserDataSync();

  /* ===== 14. cartões de memorização entre aparelhos ===== */
  storage.clear();
  devices.clear();
  current = "A";
  await startUserDataSync(UID);
  await wait(30);
  const fc = createFlashcard({ versionId: "s21", bookId: "JHN", chapterId: "3", verses: [16] });
  await wait(1400);
  check("14a cartão no Firestore (sem texto bíblico)", Boolean(fc && doc("flashcards")?.entries?.[fc.id]) && !JSON.stringify(doc("flashcards")).includes("aimé"));
  await useDevice("B");
  check("14b B recebe o cartão", getFlashcard(fc!.id)?.srs.state === 0);
  saveFlashcardReview(fc!.id, { ...getFlashcard(fc!.id)!.srs, state: 2, reps: 1, due: "2027-01-01T00:00:00.000Z" });
  await wait(1400);
  await useDevice("A");
  check("14c revisão feita em B chega a A", getFlashcard(fc!.id)?.srs.reps === 1);
  deleteFlashcard(fc!.id);
  await wait(1400);
  await useDevice("B");
  check("14d cartão retirado em A some em B", getFlashcard(fc!.id) === null);
  stopUserDataSync();

  /* ===== 15. a mesma conversa IA em dois aparelhos ao mesmo tempo ===== */
  storage.clear();
  devices.clear();
  current = "A";
  await startUserDataSync(UID);
  await wait(30);
  const conv = { id: "chat-y", versionId: "s21", reference: "Paul" };
  const t0 = Date.now();
  recordExchange(conv, { key: "x1", question: "Qui est Paul ?", answer: { text: "Un apôtre.", refs: [] }, at: t0 });
  recordExchange(conv, { key: "x2", question: "Et Barnabé ?", answer: { text: "Son compagnon.", refs: [] }, at: t0 + 1 });
  await wait(1400);
  await useDevice("B");
  check("15a B recebe a conversa", getConversation("chat-y")?.exchanges.length === 2);
  await useDevice("A");
  /* A pergunta (em curso) e fecha sem enviar; B, sem o saber, pergunta e retira x2. */
  recordExchange(conv, { key: "xA", question: "Et Silas ?", status: "pending", at: t0 + 10 });
  killBrowser();
  devices.set("A", new Map(storage));
  storage.clear();
  for (const [k, v] of devices.get("B")!) storage.set(k, v);
  current = "B";
  await startUserDataSync(UID);
  await wait(30);
  removeExchange("chat-y", "x2");
  recordExchange(conv, { key: "xB", question: "Et Timothée ?", answer: { text: "Un disciple.", refs: [] }, at: t0 + 20 });
  await wait(1400);
  await useDevice("A");
  const merged = getConversation("chat-y")?.exchanges.map((e) => e.key).join(",");
  check("15b alterações simultâneas: as duas perguntas ficam (troca a troca)", merged === "x1,xA,xB", merged);
  check("15c troca retirada em B não ressuscita", !merged?.includes("x2"));
  await wait(1400);
  await useDevice("B");
  const seen = getConversation("chat-y")?.exchanges.map((e) => e.key).join(",");
  check("15d os dois aparelhos convergem", seen === "x1,xA,xB", seen);
  const pendingA = getConversation("chat-y")?.exchanges.find((e) => e.key === "xA");
  check("15e em B, o pedido de A está « en cours sur un autre appareil »", Boolean(pendingA && isRemotePending(pendingA)));
  check("15f em curso noutro aparelho deixa de o ser sem sinal de vida", Boolean(pendingA && !isRemotePending(pendingA, Date.now() + 60_000)));
  await useDevice("A");
  const own = getConversation("chat-y")?.exchanges.find((e) => e.key === "xA");
  check("15g no próprio aparelho não é « autre appareil »", Boolean(own && !isRemotePending(own)));
  updateExchange("chat-y", "xA", { answer: { text: "Un compagnon de Paul.", refs: [] } });
  await wait(1400);
  await useDevice("B");
  const done = getConversation("chat-y")?.exchanges.find((e) => e.key === "xA");
  check("15h a resposta acabada em A chega a B (sem « en cours »)", done?.answer?.text === "Un compagnon de Paul." && !done.status && !done.by);
  stopUserDataSync();

  /* ===== 16. progresso ao vivo: documento pequeno, histórico intacto ===== */
  await useDevice("A");
  const devA = deviceId();
  recordExchange(conv, { key: "xL", question: "Et Luc ?", status: "pending", at: Date.now() });
  await wait(1400);
  const convWrites = fs.writes.filter((w) => w === "aiConversations").length;
  for (let i = 1; i <= 6; i++) publishLive({ conversationId: "chat-y", key: "xL", text: "Luc est médecin".repeat(i) });
  await wait(1400);
  check("16a sinais de vida não reescrevem o histórico", fs.writes.filter((w) => w === "aiConversations").length === convWrites);
  const liveBytes = fs.writeBytes.aiLive ?? 0;
  const historyBytes = JSON.stringify(doc("aiConversations")).length;
  /* Antes, cada sinal reenviava o histórico inteiro (aqui pequeno; real: até ~750 KB). */
  check("16b cada sinal de vida custa menos que um envio do histórico", liveBytes > 0 && liveBytes / 6 < historyBytes, `sinal: ~${Math.round(liveBytes / 6)} B · histórico: ${historyBytes} B`);
  await useDevice("B");
  check("16c B recebe o texto pelo canal ao vivo", liveOf(devA, "xL")?.text === "Luc est médecin".repeat(6));
  const [, , , liveItem] = exchangesFromRecords(getConversation("chat-y")!.exchanges);
  check("16d em B: « remote » com o texto de A", liveItem?.status === "remote" && liveItem.answer?.text === "Luc est médecin".repeat(6), liveItem?.status);
  await useDevice("A");
  endLive("xL");
  updateExchange("chat-y", "xL", { answer: { text: "Luc, le médecin.", refs: [] } });
  await wait(1400);
  await useDevice("B");
  const [, , , doneItem] = exchangesFromRecords(getConversation("chat-y")!.exchanges);
  check("16e fim: resposta completa em B", doneItem?.status === "done" && doneItem.answer?.text === "Luc, le médecin.");
  const liveDevices = (fs.remote.get(`users/${UID}/aiLive/state`) as any)?.devices ?? {};
  check("16f cada aparelho só reescreve a sua entrada", Object.keys(liveDevices).length === 1 && devA in liveDevices);
  stopUserDataSync();

  /* ===== 18. planos: datas dos dias concluídos entre aparelhos ===== */
  await useDevice("A");
  markJourComplete("plan-d", 1);
  await wait(1400);
  const dated = doc("planProgress")?.entries?.["plan-d#1"];
  check("18a dia concluído vai com a sua data", typeof dated === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dated), String(dated));
  await useDevice("B");
  check("18b B recebe a data e a última atividade", loadPlanProgress("plan-d")?.done?.[1] === dated && loadPlanProgress("plan-d")?.seen === dated);
  stopUserDataSync();

  /* ===== 17. compatibilidade para a frente do journal (expand/contract) ===== */
  await useDevice("A");
  const future = { id: "evt-future", userId: UID, type: "verse_shared", at: new Date().toISOString(), meta: { u: "JHN.3.16" } };
  replaceActivityStore({ events: [future, ...exportActivityStore().events] });
  await wait(1400);
  await useDevice("B");
  check("17a B guarda um tipo de evento que ainda não conhece", exportActivityStore().events.some((e) => e.id === "evt-future"));
  recordBibleRead({ bookId: "LUK", chapterId: "15", versionId: "s21", userId: UID });
  await wait(1400);
  await useDevice("A");
  check("17b …e a sync não o apaga nos outros aparelhos", exportActivityStore().events.some((e) => e.id === "evt-future") && !(doc("activity")?.meta?.["evt-future"]?.d));
  check("17c tipo mal formado é descartado", (replaceActivityStore({ events: [{ ...future, id: "evt-bad", type: "<script>" }] }), !exportActivityStore().events.some((e) => e.id === "evt-bad")));
  stopUserDataSync();

  /* ===== 19. plano criado pela IA entre aparelhos (e apagado) ===== */
  await useDevice("A");
  const created = createUserPlan({
    title: "Les promesses",
    description: "",
    etapes: [{ order: 1, name: "Fidélité", jours: [{ numero: 1, passage: "Psaume 23" }, { numero: 2, passage: "Jean 3" }] }],
    totalDays: 2,
  });
  markJourComplete(created.id, 1);
  await wait(1400);
  check("19a plano do leitor no Firestore (só referências)", Object.keys(doc("userPlans")?.entries ?? {}).join() === created.id && !JSON.stringify(doc("userPlans")).includes("Dieu a tant aimé"));
  await useDevice("B");
  const onB = getUserPlan(created.id);
  check("19b B recebe o plano (Passage, etapas) e o progresso", onB?.unit === "passage" && onB.owner === "ai" && onB.totalDays === 2 && onB.etapes[0]!.jours[1]!.passage === "Jean 3" && loadPlanProgress(created.id)?.completedJours.join() === "1");
  deleteUserPlan(created.id);
  await wait(1400);
  await useDevice("A");
  check("19c apagado em B some em A (com o progresso)", getUserPlan(created.id) === null && loadPlanProgress(created.id) === null);
  replaceUserPlans({ "ai-bad": { title: "X", createdAt: "2026-12-18T00:00:00Z", etapes: [] }, "plan-x": { title: "Y" } });
  check("19d plano mal formado ou sem prefixo « ai- » é descartado", listUserPlans().length === 0);
  stopUserDataSync();

  console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
  process.exit(fails ? 1 : 0);
})();
