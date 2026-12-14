/** Estudo com IA (MVP, serviço mock): contrato da resposta. Uso: `npm run test:ai-study`. */
import {
  mockStudyAnswer,
  mockStudyInsight,
  originalLanguageFor,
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

check("AT → hebraico", originalLanguageFor("GEN") === "hebrew");
check("NT → grego", originalLanguageFor("jhn") === "greek");
check("rótulo de um versículo", studyReferenceLabel(req("JHN", "3", [16])) === "Jean 3.16");
check("rótulo de intervalo ordenado", studyReferenceLabel(req("ROM", "8", [29, 28])) === "Romains 8.28-29");

const sample = mockStudyInsight(req("JHN", "3", [16]));
check("amostra: específica, grego, palavras com Strong", !sample.generic && sample.language === "greek" && sample.words.every((w) => /^G\d+$/.test(w.strong ?? "")));
check("amostra: perguntas investigativas com referências", sample.questions.length > 0 && sample.questions.every((q) => q.question.endsWith("?")));
check(
  "todas as referências são USFM navegáveis",
  [...sample.related, ...sample.questions.flatMap((q) => q.refs)].every((r) => /^[1-3A-Z]{3}\.\d+\.\d+$/.test(r.usfm)),
);

const generic = mockStudyInsight(req("ROM", "8", [28]));
check("sem amostra: genérico, sem palavras inventadas", generic.generic && generic.words.length === 0);
check("genérico mantém a língua do testamento", generic.language === "greek");

let threw = false;
try {
  mockStudyInsight(req("JHN", "3", []));
} catch {
  threw = true;
}
check("sem versículos: erro explícito", threw);

const answer = mockStudyAnswer(req("PSA", "23", [1]), "  Pourquoi un berger ?  ");
check("resposta cita a pergunta e traz referências", answer.text.includes("« Pourquoi un berger ? »") && answer.refs.length > 0);

const sampleAnswer = mockStudyAnswer(req("GEN", "30", [4]), "Explication de ce verset");
check(
  "amostra com resposta: parágrafos + referências navegáveis",
  sampleAnswer.text.split(/\n{2,}/).length > 1 &&
    sampleAnswer.refs.every((r) => /^[1-3A-Z]{3}\.\d+\.\d+$/.test(r.usfm)),
);
check("insight não expõe a resposta-exemplo", !("answer" in mockStudyInsight(req("GEN", "30", [4]))));

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
