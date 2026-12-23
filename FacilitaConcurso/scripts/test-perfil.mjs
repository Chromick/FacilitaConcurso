import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  buildPerfil,
  recomendacoes,
  pesosSessaoAdaptativa,
  confiancaDe,
  frasesDoPerfil,
} = require("../.tmp-perfil-test/perfil.js");
const { buildDailySession } = require("../.tmp-perfil-test/sessao.js");

const TODAY = "2026-12-22";

function concurso() {
  return {
    id: "c1",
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
        examQuestionCount: 15,
        topics: [{ id: "port-t1", name: "Interpretação", studied: false }],
      },
      {
        id: "dir",
        name: "Direito",
        examQuestionCount: 5,
        topics: [{ id: "dir-t1", name: "Constitucional", studied: false }],
      },
    ],
    questions: [
      { id: "q-port-me", subjectId: "port", topicId: "port-t1", year: 2025, source: "FGV", statement: "P?", options: ["a", "b", "c", "d", "e"], answerIndex: 0 },
      { id: "q-port-ce", subjectId: "port", topicId: "port-t1", year: 2025, source: "Cebraspe", statement: "P CE", options: ["Certo", "Errado"], answerIndex: 0 },
      { id: "q-dir-me", subjectId: "dir", topicId: "dir-t1", year: 2025, source: "FGV", statement: "D?", options: ["a", "b", "c", "d"], answerIndex: 1 },
    ],
  };
}

function answer(questionId, correct, day, hour = 10, timeSpentSeconds) {
  const [y, m, d] = day.split("-").map(Number);
  return {
    questionId,
    selectedIndex: correct ? 0 : 1,
    correct,
    answeredAt: new Date(y, m - 1, d, hour, 0, 0).toISOString(),
    timeSpentSeconds,
  };
}

function many(questionId, correctCount, wrongCount, day, hour, timeCorrect, timeWrong) {
  return [
    ...Array.from({ length: correctCount }, () => answer(questionId, true, day, hour, timeCorrect)),
    ...Array.from({ length: wrongCount }, () => answer(questionId, false, day, hour, timeWrong)),
  ];
}

// confiança por n
assert.equal(confiancaDe(0), "baixa");
assert.equal(confiancaDe(9), "baixa");
assert.equal(confiancaDe(10), "media");
assert.equal(confiancaDe(29), "media");
assert.equal(confiancaDe(30), "alta");
console.log("PASS confiança por tamanho da amostra");

// sem dados: vazio honesto, nada inventado
{
  const perfil = buildPerfil({ concurso: concurso(), answers: [], cards: [], reviewLog: [], simulados: [], today: TODAY });
  assert.equal(perfil.temDados, false);
  assert.equal(perfil.dominioPorMateria[0].dominio.valor, null);
  assert.equal(perfil.formato.multiplaEscolha.valor, null);
  assert.equal(perfil.ritmo.sinal, null);
  assert.equal(perfil.retencao.geral.valor, null);
  assert.equal(perfil.tendencia.delta.valor, null);
  assert.equal(perfil.consistencia.melhorPeriodo, null);
  assert.deepEqual(recomendacoes(perfil, concurso()), []);
  assert.deepEqual(frasesDoPerfil(perfil), []);
  console.log("PASS sem dados não inventa métrica nem recomendação");
}

// domínio ponderado por recência: erro antigo pesa menos que acerto recente
{
  const answers = [
    ...many("q-port-me", 0, 10, "2026-11-22"), // 30 dias atrás: peso ~0.23 cada
    ...many("q-port-me", 10, 0, TODAY),
  ];
  const perfil = buildPerfil({ concurso: concurso(), answers, cards: [], today: TODAY });
  const port = perfil.dominioPorMateria.find((m) => m.subjectId === "port");
  assert.equal(port.acuraciaBruta, 50);
  assert.ok(port.dominio.valor > 75, `ponderado deveria favorecer o recente, veio ${port.dominio.valor}`);
  assert.equal(port.dominio.n, 20);
  assert.equal(port.dominio.confianca, "media");
  console.log("PASS domínio ponderado por recência");
}

// formato ME vs CE + sinal de pressa
{
  const answers = [
    ...many("q-port-me", 16, 4, TODAY, 10, 60, 15), // ME 80%, erro rápido
    ...many("q-port-ce", 5, 5, TODAY, 10, 60, 15), // CE 50%
  ];
  const perfil = buildPerfil({ concurso: concurso(), answers, cards: [], today: TODAY });
  assert.equal(perfil.formato.multiplaEscolha.valor, 80);
  assert.equal(perfil.formato.certoErrado.valor, 50);
  assert.equal(perfil.ritmo.tempoAcerto.valor, 60);
  assert.equal(perfil.ritmo.tempoErro.valor, 15);
  assert.equal(perfil.ritmo.sinal, "pressa");
  const recs = recomendacoes(perfil, concurso());
  assert.ok(recs.some((r) => r.titulo.includes("ritmo")), "pressa gera recomendação de ritmo");
  assert.ok(recs.some((r) => r.titulo.includes("certo/errado")), "diferença de formato gera recomendação");
  console.log("PASS formato ME vs CE e sinal de pressa");
}

// retenção por faixa de intervalo
{
  const log = [
    ...Array.from({ length: 9 }, (_, i) => ({ cardId: `a${i}`, grade: "good", reviewedAt: TODAY, intervalDays: 1 })),
    { cardId: "a9", grade: "again", reviewedAt: TODAY, intervalDays: 1 },
    ...Array.from({ length: 5 }, (_, i) => ({ cardId: `b${i}`, grade: "good", reviewedAt: TODAY, intervalDays: 10 })),
    ...Array.from({ length: 5 }, (_, i) => ({ cardId: `c${i}`, grade: "again", reviewedAt: TODAY, intervalDays: 14 })),
    { cardId: "old", grade: "good", reviewedAt: TODAY }, // sem intervalo: só na geral
  ];
  const perfil = buildPerfil({ concurso: concurso(), answers: [], cards: [], reviewLog: log, today: TODAY });
  const curta = perfil.retencao.porFaixa.find((f) => f.faixa === "ate-1d");
  const longa = perfil.retencao.porFaixa.find((f) => f.faixa === "7d+");
  assert.equal(curta.retencao.valor, 90);
  assert.equal(longa.retencao.valor, 50);
  assert.equal(perfil.retencao.revisoesSemIntervalo, 1);
  const recs = recomendacoes(perfil, concurso());
  assert.ok(recs.some((r) => r.titulo.includes("mais cedo")), "retenção longa baixa recomenda revisar mais cedo");
  console.log("PASS retenção por faixa de intervalo");
}

// recomendação prioriza fraqueza × peso; pesos normalizam
{
  const answers = [
    ...many("q-port-me", 4, 16, TODAY), // Português fraco (20%) e vale 15
    ...many("q-dir-me", 2, 18, TODAY), // Direito mais fraco (10%) mas vale 5
  ];
  const perfil = buildPerfil({ concurso: concurso(), answers, cards: [], today: TODAY });
  const recs = recomendacoes(perfil, concurso());
  const praticar = recs.filter((r) => r.acao.tipo === "praticar-materia");
  assert.equal(praticar[0].acao.alvo, "port", "fraqueza × peso: Português (15q) acima de Direito (5q)");
  assert.ok(praticar[0].porque.includes("15"), "porquê cita o peso na prova");

  const pesos = pesosSessaoAdaptativa(perfil, concurso());
  const soma = pesos.reduce((s, p) => s + p.peso, 0);
  assert.ok(Math.abs(soma - 1) < 0.01, `pesos somam ~1, veio ${soma}`);
  assert.equal(pesos[0].subjectId, "port");
  console.log("PASS recomendação e pesos priorizam fraqueza × peso na prova");
}

// tendência e consistência
{
  const answers = [
    ...many("q-port-me", 2, 8, "2026-12-10", 20), // janela anterior: 20%, noite
    ...many("q-port-me", 8, 2, TODAY, 20), // últimos 7: 80%, noite
  ];
  const perfil = buildPerfil({ concurso: concurso(), answers, cards: [], today: TODAY });
  assert.equal(perfil.tendencia.ultimos7.valor, 80);
  assert.equal(perfil.tendencia.anteriores7.valor, 20);
  assert.equal(perfil.tendencia.delta.valor, 60);
  assert.equal(perfil.consistencia.diasAtivos14, 2);
  assert.equal(perfil.consistencia.melhorPeriodo, "noite");
  console.log("PASS tendência 7v7, consistência e melhor período com amostra");
}

// sessão adaptativa usa o perfil e cita o dado
{
  const answers = [
    ...many("q-port-me", 4, 16, TODAY),
    ...many("q-dir-me", 18, 2, TODAY),
  ];
  const perfil = buildPerfil({ concurso: concurso(), answers, cards: [], today: TODAY });
  const sessao = buildDailySession(concurso(), answers, [], TODAY, perfil);
  assert.equal(sessao.focusReason, "adaptativa");
  assert.equal(sessao.focusSubjectId, "port");
  const item = sessao.items.find((i) => i.kind === "questoes");
  assert.ok(item.why.includes("domínio de 20%"), `porquê cita o dado: ${item.why}`);
  assert.ok(item.why.includes("15 questões"), "porquê cita o peso");

  // sem perfil, comportamento antigo preservado
  const antiga = buildDailySession(concurso(), answers, [], TODAY);
  assert.equal(antiga.focusReason, "desempenho");
  console.log("PASS sessão adaptativa com porquê citando o dado; fallback preservado");
}

console.log("\nTODOS OS TESTES DO PERFIL PASSARAM ✔");
