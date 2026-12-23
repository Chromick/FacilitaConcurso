/* Teste do simulado fiel — rode com `npm run test:simulado`.
   Compila src/lib/simulado-fiel.ts + src/lib/edital-parser.ts com o
   TypeScript do projeto e roda estas asserções em Node, sem framework. */
import assert from "node:assert";
import {
  buildSimulado,
  getExamConfig,
  planSimulado,
  scoreSimulado,
} from "../.tmp-simulado-test/simulado-fiel.js";
import { parseEditalText, parseExamDurationMinutes } from "../.tmp-simulado-test/edital-parser.js";

/* RNG determinístico (mulberry32) para teste reproduzível. */
function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function question(id, subjectId, answerIndex = 0) {
  return {
    id,
    subjectId,
    topicId: `${subjectId}-topico`,
    year: 2025,
    source: "Teste",
    statement: `Questão ${id}`,
    options: ["A", "B", "C", "D"],
    answerIndex,
  };
}

function concurso(subjects, questions, extra = {}) {
  return {
    id: "teste",
    name: "Concurso Teste",
    orgao: "Órgão",
    cargo: "Cargo",
    banca: "FGV",
    ano: 2026,
    status: "edital-publicado",
    subjects: subjects.map(([id, name, examQuestionCount]) => ({
      id,
      name,
      examQuestionCount,
      topics: [{ id: `${id}-topico`, name: "Tópico", studied: false }],
    })),
    questions,
    ...extra,
  };
}

function answer(questionId, answeredAt) {
  return { questionId, selectedIndex: 0, correct: true, answeredAt };
}

function countBySubject(questions) {
  const counts = {};
  for (const q of questions) counts[q.subjectId] = (counts[q.subjectId] ?? 0) + 1;
  return counts;
}

/* 1) Banco suficiente: distribuição do edital respeitada, agrupada por matéria. */
{
  const c = concurso(
    [
      ["port", "Língua Portuguesa", 3],
      ["mat", "Matemática", 2],
    ],
    [
      ...[1, 2, 3, 4, 5].map((n) => question(`p${n}`, "port")),
      ...[1, 2].map((n) => question(`m${n}`, "mat")),
    ],
  );
  const plan = planSimulado(c);
  assert.equal(plan.totalRequired, 5);
  assert.equal(plan.totalMissing, 0);
  assert.equal(plan.canBuildFaithfully, true);
  assert.equal(plan.buildableQuestions, 5);

  const built = buildSimulado(c, [], seededRng(42));
  assert.equal(built.questions.length, 5);
  assert.deepEqual(countBySubject(built.questions), { port: 3, mat: 2 });
  assert.equal(new Set(built.questions.map((q) => q.id)).size, 5, "sem repetir questão");
  // Agrupada por matéria na ordem do edital: português antes de matemática.
  assert.deepEqual(
    built.questions.map((q) => q.subjectId),
    ["port", "port", "port", "mat", "mat"],
  );
  assert.equal(built.completedWithOtherSubjects, false);
  assert.ok(built.distribution.every((d) => d.deviation === 0));
  console.log("PASS distribuição respeitada com banco suficiente");
}

/* 2) Banco insuficiente numa matéria: completa com excedentes, reporta desvio, sem repetir. */
{
  const c = concurso(
    [
      ["penal", "Direito Penal", 4],
      ["port", "Língua Portuguesa", 2],
      ["mat", "Matemática", 2],
    ],
    [
      ...[1, 2].map((n) => question(`dp${n}`, "penal")),
      ...[1, 2, 3, 4, 5, 6].map((n) => question(`p${n}`, "port")),
      ...[1, 2, 3, 4, 5, 6].map((n) => question(`m${n}`, "mat")),
    ],
  );
  const plan = planSimulado(c);
  assert.equal(plan.canBuildFaithfully, false);
  assert.equal(plan.subjects[0].missing, 2);
  assert.equal(plan.buildableQuestions, 8);

  const built = buildSimulado(c, [], seededRng(7));
  assert.equal(built.questions.length, 8, "completa até o total da prova");
  assert.equal(new Set(built.questions.map((q) => q.id)).size, 8, "sem repetir questão");
  assert.equal(built.completedWithOtherSubjects, true);
  const byId = Object.fromEntries(built.distribution.map((d) => [d.subjectId, d]));
  assert.equal(byId.penal.included, 2);
  assert.equal(byId.penal.deviation, -2);
  // Rodízio: o excedente se espalha em vez de despejar numa matéria só.
  assert.equal(byId.port.included, 3);
  assert.equal(byId.mat.included, 3);
  assert.equal(byId.port.deviation, 1);
  console.log("PASS banco insuficiente completa e reporta desvio sem repetir");
}

/* 3) Banco total menor que a prova: monta com o que existe, sem fingir. */
{
  const c = concurso(
    [
      ["port", "Língua Portuguesa", 6],
      ["mat", "Matemática", 4],
    ],
    [question("p1", "port"), question("p2", "port"), question("m1", "mat")],
  );
  const plan = planSimulado(c);
  assert.equal(plan.buildableQuestions, 3);
  assert.equal(plan.canBuildFaithfully, false);
  const built = buildSimulado(c, [], seededRng(1));
  assert.equal(built.questions.length, 3);
  assert.equal(new Set(built.questions.map((q) => q.id)).size, 3);
  console.log("PASS banco total insuficiente monta menor e avisa no plano");
}

/* 4) Preferência: nunca respondidas primeiro; depois menos vezes / há mais tempo. */
{
  const c = concurso(
    [["port", "Língua Portuguesa", 2]],
    [
      question("recente", "port"),
      question("nova1", "port"),
      question("nova2", "port"),
      question("antiga", "port"),
    ],
  );
  const history = [
    answer("recente", "2026-12-20T10:00:00.000Z"),
    answer("antiga", "2026-11-01T10:00:00.000Z"),
  ];
  const built = buildSimulado(c, history, seededRng(3));
  assert.deepEqual(
    new Set(built.questions.map((q) => q.id)),
    new Set(["nova1", "nova2"]),
    "inéditas entram antes das já respondidas",
  );

  const c2 = concurso(
    [["port", "Língua Portuguesa", 2]],
    [question("duas-vezes", "port"), question("uma-recente", "port"), question("uma-antiga", "port")],
  );
  const history2 = [
    answer("duas-vezes", "2026-10-01T10:00:00.000Z"),
    answer("duas-vezes", "2026-10-02T10:00:00.000Z"),
    answer("uma-recente", "2026-12-20T10:00:00.000Z"),
    answer("uma-antiga", "2026-11-01T10:00:00.000Z"),
  ];
  const built2 = buildSimulado(c2, history2, seededRng(3));
  assert.deepEqual(
    new Set(built2.questions.map((q) => q.id)),
    new Set(["uma-antiga", "uma-recente"]),
    "menos vezes primeiro; em empate, a respondida há mais tempo não fica de fora",
  );
  console.log("PASS preferência por não respondidas / menos respondidas");
}

/* 5) Score: penalidade Cebraspe e sem penalidade; branco não penaliza. */
{
  const questions = Array.from({ length: 12 }, (_, i) =>
    question(`q${i + 1}`, i < 6 ? "port" : "mat", 0),
  );
  const chosen = {};
  for (let i = 1; i <= 8; i++) chosen[`q${i}`] = 0; // 8 acertos
  for (let i = 9; i <= 11; i++) chosen[`q${i}`] = 1; // 3 erros
  // q12 em branco

  const comPenalidade = scoreSimulado(questions, chosen, 1);
  assert.equal(comPenalidade.correct, 8);
  assert.equal(comPenalidade.wrong, 3);
  assert.equal(comPenalidade.blank, 1);
  assert.equal(comPenalidade.netScore, 5, "8 acertos − 3 erros = 5");
  assert.equal(comPenalidade.grossPercent, 66.7);
  assert.equal(comPenalidade.netPercent, 41.7);
  const port = comPenalidade.bySubject.find((s) => s.subjectId === "port");
  assert.deepEqual(
    { total: port.total, correct: port.correct, wrong: port.wrong, blank: port.blank, net: port.net },
    { total: 6, correct: 6, wrong: 0, blank: 0, net: 6 },
  );

  const semPenalidade = scoreSimulado(questions, chosen, 0);
  assert.equal(semPenalidade.netScore, 8);
  assert.equal(semPenalidade.netPercent, semPenalidade.grossPercent);

  const negativo = scoreSimulado(questions.slice(0, 3), { q1: 1, q2: 1, q3: 1 }, 1);
  assert.equal(negativo.netScore, -3, "nota líquida pode ser negativa, como no Cebraspe");
  console.log("PASS score com e sem penalidade (branco não penaliza)");
}

/* 6) Parser de duração do edital. */
{
  assert.equal(parseExamDurationMinutes("A prova terá duração de 4 horas."), 240);
  assert.equal(parseExamDurationMinutes("Tempo de prova: 4h30min."), 270);
  assert.equal(parseExamDurationMinutes("A duração da prova objetiva será de 4 horas e 30 minutos."), 270);
  assert.equal(parseExamDurationMinutes("Prova com 5 horas de duração."), 300);
  assert.equal(parseExamDurationMinutes("Duração prevista: quatro horas."), 240);
  assert.equal(parseExamDurationMinutes("O edital não informa o tempo de aplicação."), undefined);
  assert.equal(
    parseExamDurationMinutes("A prova será aplicada às 13h30, com fechamento dos portões às 13h."),
    undefined,
    "horário de início não é duração",
  );
  console.log("PASS parser de duração (4 horas, 4h30min, ausente, horário não conta)");
}

/* 7) Formato/penalidade declarados no texto + padrões p/ dados antigos. */
{
  const cebraspe = parseEditalText(`
TRIBUNAL REGIONAL DO EXEMPLO
EDITAL Nº 1/2027
O Cebraspe, banca executora, torna pública a realização de concurso para o cargo de Técnico Judiciário.
A prova objetiva terá duração de 3 horas e 30 minutos e será composta por itens para julgamento, do tipo certo ou errado.
A nota em cada item será igual a 1 ponto, caso a resposta esteja em concordância com o gabarito; um erro anula um acerto.
CONTEÚDO PROGRAMÁTICO
LÍNGUA PORTUGUESA: Compreensão de textos; Ortografia oficial.
`);
  assert.equal(cebraspe.examDurationMinutes, 210);
  assert.equal(cebraspe.examFormat, "certo-errado");
  assert.equal(cebraspe.penaltyPerError, 1);

  const semConfig = concurso([["port", "Língua Portuguesa", 10]], []);
  assert.deepEqual(getExamConfig(semConfig), {
    durationMinutes: 240,
    format: "multipla-escolha",
    penaltyPerError: 0,
  });
  const soFormato = concurso([["port", "Língua Portuguesa", 10]], [], { examFormat: "certo-errado" });
  assert.equal(getExamConfig(soFormato).penaltyPerError, 1, "certo/errado sem penalidade registrada assume 1");
  console.log("PASS formato/penalidade do texto e padrões de dados antigos");
}

console.log("\nTODOS OS TESTES DO SIMULADO FIEL PASSARAM ✔");
