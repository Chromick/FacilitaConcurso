/* Teste do SRS + sessão do dia — rode com `npm run test:srs`.
   Compila src/lib/srs.ts e src/lib/sessao.ts com o TypeScript do projeto
   e roda estas asserções em Node, sem framework. "Hoje" fixo. */
import assert from "node:assert";
import {
  addDays,
  cardFromQuestion,
  diffDays,
  dueCards,
  intervalLabel,
  localToday,
  newCard,
  previewInterval,
  registerQuestionError,
  retentionRate,
  reviewCard,
} from "../.tmp-srs-test/srs.js";
import { buildDailySession } from "../.tmp-srs-test/sessao.js";

const HOJE = "2026-12-22";

/* Datas por dia local, sem escorregar por fuso. */
assert.equal(addDays(HOJE, 1), "2026-12-23");
assert.equal(addDays("2026-12-31", 3), "2027-01-03");
assert.equal(diffDays(HOJE, "2026-12-25"), 3);
assert.equal(diffDays("2026-12-25", HOJE), -3);
assert.equal(localToday(new Date(2026, 11, 22, 23, 59)), HOJE);
console.log("PASS datas locais (addDays/diffDays/localToday)");

/* Card novo: grades geram intervalos previsíveis. */
const novo = newCard({ id: "c1", front: "F", back: "B", today: HOJE });
assert.equal(novo.ease, 2.5);
assert.equal(novo.dueAt, HOJE);

const good1 = reviewCard(novo, "good", HOJE);
assert.equal(good1.intervalDays, 1);
assert.equal(good1.dueAt, "2026-12-23");
assert.equal(good1.repetitions, 1);

const good2 = reviewCard(good1, "good", "2026-12-23");
assert.equal(good2.intervalDays, 3);
assert.equal(good2.dueAt, "2026-12-26");

const good3 = reviewCard(good2, "good", "2026-12-26");
assert.equal(good3.intervalDays, Math.round(3 * 2.5), "3ª vez: intervalo × ease");

const hardNovo = reviewCard(novo, "hard", HOJE);
assert.equal(hardNovo.intervalDays, 1, "hard em card novo = 1 dia");
assert.equal(hardNovo.ease, 2.35);

const easyNovo = reviewCard(novo, "easy", HOJE);
assert.ok(easyNovo.intervalDays > good1.intervalDays, "easy espaça mais que good");
assert.equal(easyNovo.ease, 2.65);
console.log("PASS intervalos por grade a partir de card novo (1d → 3d → ×ease)");

/* Card maduro: good multiplica pelo ease, hard ×1.2, easy = good ×1.3. */
const maduro = { ...novo, repetitions: 5, intervalDays: 10, ease: 2.5, dueAt: HOJE };
assert.equal(reviewCard(maduro, "good", HOJE).intervalDays, 25);
assert.equal(reviewCard(maduro, "hard", HOJE).intervalDays, 12);
assert.equal(reviewCard(maduro, "easy", HOJE).intervalDays, Math.round(25 * 1.3));
assert.equal(previewInterval(maduro, "good", HOJE), "em 25d");
assert.equal(intervalLabel(0), "hoje de novo");
assert.equal(intervalLabel(1), "amanhã");
console.log("PASS intervalos de card maduro + rótulos");

/* Again: reseta repetições, conta lapse, volta hoje, ease com piso. */
const again = reviewCard(maduro, "again", HOJE);
assert.equal(again.repetitions, 0);
assert.equal(again.intervalDays, 0);
assert.equal(again.dueAt, HOJE);
assert.equal(again.lapses, 1);
assert.equal(again.ease, 2.3);
// Depois do lapse, o ciclo recomeça em 1d.
assert.equal(reviewCard(again, "good", HOJE).intervalDays, 1);

let teimoso = { ...novo, ease: 1.4 };
teimoso = reviewCard(teimoso, "again", HOJE);
assert.equal(teimoso.ease, 1.3, "piso de ease");
teimoso = reviewCard(teimoso, "again", HOJE);
assert.equal(teimoso.ease, 1.3, "ease não cai abaixo do piso");
assert.equal(teimoso.lapses, 2);
let facil = { ...novo, ease: 2.75 };
facil = reviewCard(facil, "easy", HOJE);
assert.equal(facil.ease, 2.8, "teto de ease");
console.log("PASS again reseta + lapse + piso/teto de ease");

/* dueCards: só devidos, mais atrasado primeiro, futuros fora. */
const cards = [
  { ...novo, id: "amanha", dueAt: "2026-12-23" },
  { ...novo, id: "hoje", dueAt: HOJE },
  { ...novo, id: "atrasado-5d", dueAt: "2026-12-17" },
  { ...novo, id: "atrasado-1d", dueAt: "2026-12-21" },
];
assert.deepEqual(
  dueCards(cards, HOJE).map((c) => c.id),
  ["atrasado-5d", "atrasado-1d", "hoje"],
);
console.log("PASS dueCards ordena por atraso e ignora futuros");

/* cardFromQuestion + erro sem duplicar. */
const questao = {
  id: "q1",
  subjectId: "s1",
  topicId: "t1",
  year: 2025,
  source: "FGV",
  statement: "Assinale a correta sobre atos administrativos.",
  options: ["Alternativa um", "Alternativa dois", "Alternativa três"],
  answerIndex: 1,
  explanation: "A dois é a regra do art. X.",
};
const cardQ = cardFromQuestion(questao, { id: "cq", today: HOJE, subjectName: "Direito Administrativo" });
assert.ok(cardQ.front.includes("Assinale a correta"));
assert.ok(cardQ.front.includes("B) Alternativa dois"), "frente traz alternativas");
assert.ok(cardQ.back.includes("Gabarito: B) Alternativa dois"));
assert.ok(cardQ.back.includes("art. X"), "verso traz explicação");
assert.equal(cardQ.source, "erro");
assert.equal(cardQ.questionId, "q1");

const primeiroErro = registerQuestionError([], questao, { newId: "e1", today: HOJE });
assert.equal(primeiroErro.created, true);
assert.equal(primeiroErro.cards.length, 1);
// Amadurece o card e erra de novo: não duplica, conta lapse e volta hoje.
const maduroQ = [{ ...primeiroErro.cards[0], repetitions: 4, intervalDays: 15, dueAt: "2027-01-10" }];
const segundoErro = registerQuestionError(maduroQ, questao, { newId: "e2", today: HOJE });
assert.equal(segundoErro.created, false);
assert.equal(segundoErro.cards.length, 1, "sem duplicar por questionId");
assert.equal(segundoErro.cards[0].lapses, 1);
assert.equal(segundoErro.cards[0].repetitions, 0);
assert.equal(segundoErro.cards[0].dueAt, HOJE);
console.log("PASS cardFromQuestion + erro vira card sem duplicar (lapse na repetição)");

/* Retenção. */
assert.equal(retentionRate([]), null);
assert.equal(
  retentionRate([
    { cardId: "a", grade: "good", reviewedAt: HOJE },
    { cardId: "b", grade: "easy", reviewedAt: HOJE },
    { cardId: "c", grade: "again", reviewedAt: HOJE },
    { cardId: "d", grade: "hard", reviewedAt: HOJE },
  ]),
  50,
);
console.log("PASS retenção (good+easy / revisões)");

/* Sessão do dia. */
function concursoFixture() {
  return {
    id: "c",
    name: "Teste",
    orgao: "Órgão",
    cargo: "Cargo",
    banca: "FGV",
    ano: 2027,
    status: "edital-publicado",
    subjects: [
      {
        id: "port",
        name: "Português",
        examQuestionCount: 10,
        topics: [
          { id: "port-1", name: "Interpretação", studied: true },
          { id: "port-2", name: "Sintaxe", studied: false },
        ],
      },
      {
        id: "dir",
        name: "Direito",
        examQuestionCount: 20,
        topics: [{ id: "dir-1", name: "Atos administrativos", studied: false }],
      },
    ],
    questions: [
      { id: "qp1", subjectId: "port", topicId: "port-1", year: 2025, source: "FGV", statement: "P1", options: ["a", "b"], answerIndex: 0 },
      { id: "qp2", subjectId: "port", topicId: "port-2", year: 2025, source: "FGV", statement: "P2", options: ["a", "b"], answerIndex: 0 },
      { id: "qd1", subjectId: "dir", topicId: "dir-1", year: 2025, source: "FGV", statement: "D1", options: ["a", "b"], answerIndex: 0 },
      { id: "qd2", subjectId: "dir", topicId: "dir-1", year: 2025, source: "FGV", statement: "D2", options: ["a", "b"], answerIndex: 0 },
      { id: "qd3", subjectId: "dir", topicId: "dir-1", year: 2025, source: "FGV", statement: "D3", options: ["a", "b"], answerIndex: 0 },
    ],
  };
}
const resposta = (questionId, correct) => ({
  questionId,
  selectedIndex: correct ? 0 : 1,
  correct,
  answeredAt: "2026-12-20T12:00:00.000Z",
});

// Sem dado: cai no peso na prova (Direito, 20 questões no edital).
const semDado = buildDailySession(concursoFixture(), [], [novo], HOJE);
assert.equal(semDado.focusSubjectId, "dir");
assert.equal(semDado.focusReason, "peso-na-prova");
assert.equal(semDado.items.find((i) => i.kind === "revisoes").count, 1);
assert.equal(semDado.items.find((i) => i.kind === "questoes").count, 3, "limitado ao banco da matéria");
assert.equal(semDado.items.find((i) => i.kind === "topico").topicId, "dir-1", "tópico da matéria foco");
assert.ok(semDado.items.every((i) => i.why.length > 0), "todo item explica o porquê");

// Com dado: Português fraco (1/5 = 20%) vence o peso de Direito.
const respostas = [
  resposta("qp1", true),
  resposta("qp1", false),
  resposta("qp2", false),
  resposta("qp2", false),
  resposta("qp1", false),
  resposta("qd1", true),
  resposta("qd2", true),
  resposta("qd3", true),
  resposta("qd1", true),
  resposta("qd2", true),
];
const comDado = buildDailySession(concursoFixture(), respostas, [], HOJE);
assert.equal(comDado.focusSubjectId, "port", "matéria mais fraca com mínimo de respostas");
assert.equal(comDado.focusReason, "desempenho");
assert.ok(comDado.items.find((i) => i.kind === "questoes").why.includes("20%"));
assert.equal(comDado.items.find((i) => i.kind === "topico").topicId, "port-2");

// Poucas respostas (< mínimo) não viram "fraqueza": volta ao peso.
const poucoDado = buildDailySession(concursoFixture(), [resposta("qp1", false)], [], HOJE);
assert.equal(poucoDado.focusReason, "peso-na-prova");

// Banco vazio: sessão diz para importar prova, sem inventar questão.
const vazio = concursoFixture();
vazio.questions = [];
const sessaoVazia = buildDailySession(vazio, [], [], HOJE);
assert.equal(sessaoVazia.focusReason, "sem-questoes");
assert.equal(sessaoVazia.items.find((i) => i.kind === "questoes").count, 0);
console.log("PASS sessão do dia (fraca com dado, peso sem dado, banco vazio honesto)");

console.log("\nTODOS OS TESTES DO SRS PASSARAM ✔");
