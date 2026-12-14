/** Conversa com IA (serviço mock): contrato da resposta. Uso: `npm run test:ai-study`. */
import {
  mockStudyAnswer,
  mockVerseStudyService,
  studyReferenceLabel,
} from "../src/features/ai-study/data/mockVerseStudyService";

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

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
