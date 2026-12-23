/* Teste do parser de prova antiga — rode com `npm run test:prova`.
   Compila src/lib/prova-parser.ts com o TypeScript do projeto e
   roda estas asserções em Node, sem framework de teste. */
import assert from "node:assert";
import {
  classifyQuestion,
  parseGabaritoText,
  parseProvaText,
} from "../.tmp-prova-test/prova-parser.js";

const FGV = `
PREFEITURA MUNICIPAL DE EXEMPLO
CONCURSO PÚBLICO Nº 02/2025
Banca organizadora: Fundação Getulio Vargas (FGV)
Cargo: Agente Administrativo
PROVA OBJETIVA

QUESTÃO 01
Na interpretação de texto, a ideia central de um parágrafo é aquela que
(A) aparece apenas na última frase.
(B) resume o assunto principal do parágrafo.
(C) traz um exemplo do autor.
(D) cita um personagem.
(E) repete uma palavra.

Questão 2
Um produto de R$ 200,00 teve desconto de 15%. Pela porcentagem, o valor pago foi
A) R$ 160,00
B) R$ 170,00
C) R$ 180,00
D) R$ 190,00

03. Segundo a Constituição Federal, os direitos fundamentais incluem a igualdade de todos perante a lei, conforme o texto constitucional.
(A) Apenas em lei municipal.
(B) Sim, é garantia constitucional.
(C) Somente para servidores.
(D) Não há previsão.

4) Em uma planilha do Excel, a função que soma um intervalo de células é
a) MÉDIA
b) SOMA
c) MÁXIMO
d) PROCV
`;

const GABARITO_FGV = "GABARITO OFICIAL\n1-B 2-B 3-B 4-B\n";

const CEBRASPE = `
TRIBUNAL REGIONAL DO EXEMPLO
CONCURSO PÚBLICO Nº 1/2026
Banca executora: Cebraspe
Cargo: Técnico Judiciário

Julgue os itens a seguir, relativos a direito constitucional e administrativo.

1. Segundo a Constituição Federal, os direitos fundamentais têm aplicação imediata.
2. O ato administrativo pode ser revogado por motivo de conveniência e oportunidade.
3. A licitação é dispensável em qualquer contratação de pequeno valor, sem limite legal.
`;

const GABARITO_CEBRASPE = "1. Certo 2. Certo 3. Errado";

const SUBJECTS = [
  {
    id: "portugues",
    name: "Língua Portuguesa",
    examQuestionCount: 20,
    topics: [{ id: "interpretacao", name: "Interpretação de texto", studied: false }],
  },
  {
    id: "matematica",
    name: "Matemática / Raciocínio Lógico",
    examQuestionCount: 15,
    topics: [{ id: "porcentagem", name: "Porcentagem", studied: false }],
  },
  {
    id: "informatica",
    name: "Noções de Informática",
    examQuestionCount: 10,
    topics: [{ id: "office", name: "Word/Excel (noções)", studied: false }],
  },
  {
    id: "constitucional",
    name: "Direito Constitucional",
    examQuestionCount: 10,
    topics: [{ id: "direitos", name: "Direitos fundamentais", studied: false }],
  },
  {
    id: "administrativo",
    name: "Direito Administrativo",
    examQuestionCount: 10,
    topics: [{ id: "atos", name: "Atos administrativos", studied: false }],
  },
];

// --- Prova A-E estilo FGV ---
{
  const prova = parseProvaText(FGV);
  assert.equal(prova.banca, "FGV", "banca FGV");
  assert.equal(prova.ano, 2025, "ano 2025");
  assert.equal(prova.cargo, "Agente Administrativo", "cargo");
  assert.equal(prova.formato, "multipla-escolha", "formato múltipla escolha");
  assert.equal(prova.questions.length, 4, `4 questões (veio ${prova.questions.length})`);
  assert.deepEqual(prova.questions.map((q) => q.number), [1, 2, 3, 4], "numeração");
  assert.equal(prova.questions[0].options.length, 5, "Q1 com 5 alternativas");
  assert.equal(prova.questions[1].options.length, 4, "Q2 com 4 alternativas");
  assert.match(prova.questions[0].statement, /interpretação de texto/i, "enunciado Q1");
  assert.match(prova.questions[0].options[1], /resume o assunto principal/, "alternativa B da Q1");

  const gabarito = parseGabaritoText(GABARITO_FGV, prova.formato);
  assert.deepEqual(gabarito, { 1: 1, 2: 1, 3: 1, 4: 1 }, "gabarito FGV 1-B 2-B 3-B 4-B");

  // Classificação óbvia acerta a matéria.
  assert.equal(classifyQuestion(prova.questions[0].statement, SUBJECTS).subjectId, "portugues", "classifica português");
  assert.equal(classifyQuestion(prova.questions[1].statement, SUBJECTS).subjectId, "matematica", "classifica matemática");
  assert.equal(classifyQuestion(prova.questions[2].statement, SUBJECTS).subjectId, "constitucional", "classifica constitucional");
  assert.equal(classifyQuestion(prova.questions[3].statement, SUBJECTS).subjectId, "informatica", "classifica informática");
  console.log("PASS estilo FGV:", JSON.stringify({ banca: prova.banca, ano: prova.ano, questoes: prova.questions.length, formato: prova.formato }));
}

// --- Prova certo/errado estilo Cebraspe ---
{
  const prova = parseProvaText(CEBRASPE);
  assert.equal(prova.banca, "Cebraspe", "banca Cebraspe");
  assert.equal(prova.ano, 2026, "ano 2026");
  assert.equal(prova.formato, "certo-errado", "formato certo/errado");
  assert.equal(prova.questions.length, 3, `3 itens (veio ${prova.questions.length})`);
  for (const q of prova.questions) {
    assert.deepEqual(q.options, ["Certo", "Errado"], `item ${q.number} com Certo/Errado`);
  }

  const gabarito = parseGabaritoText(GABARITO_CEBRASPE, prova.formato);
  assert.deepEqual(gabarito, { 1: 0, 2: 0, 3: 1 }, "gabarito Certo/Certo/Errado");

  assert.equal(classifyQuestion(prova.questions[0].statement, SUBJECTS).subjectId, "constitucional", "classifica constitucional (CE)");
  assert.equal(classifyQuestion(prova.questions[1].statement, SUBJECTS).subjectId, "administrativo", "classifica administrativo (CE)");
  console.log("PASS estilo Cebraspe:", JSON.stringify({ banca: prova.banca, ano: prova.ano, questoes: prova.questions.length, formato: prova.formato }));
}

// --- Gabarito: tabela, anulada e letra E de múltipla escolha ---
{
  const tabela = parseGabaritoText("1 2 3 4 5\nA B C D E", "multipla-escolha");
  assert.deepEqual(tabela, { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4 }, "gabarito em tabela (E = alternativa E)");
  const comAnulada = parseGabaritoText("01 C\n02 ANULADA\n03 A", "multipla-escolha");
  assert.deepEqual(comAnulada, { 1: 2, 2: -1, 3: 0 }, "anulada vira -1 e C é alternativa C");
  const ce = parseGabaritoText("1 C 2 E 3 C", "certo-errado");
  assert.deepEqual(ce, { 1: 0, 2: 1, 3: 0 }, "C/E em prova certo/errado");
  console.log("PASS gabarito: tabela, anulada e C/E por formato");
}

// --- Classificação não chuta em enunciado neutro ---
{
  const neutra = classifyQuestion("Assinale a alternativa correta.", SUBJECTS);
  assert.equal(neutra.subjectId, undefined, "enunciado neutro fica sem matéria");
  assert.equal(neutra.confianca, 0, "confiança zero sem match");
  console.log("PASS classificação: não chuta em enunciado neutro");
}

// --- Texto vazio não inventa ---
{
  const prova = parseProvaText("");
  assert.equal(prova.questions.length, 0, "sem questões");
  assert.equal(prova.banca, undefined, "sem banca inventada");
  assert.deepEqual(parseGabaritoText(""), {}, "gabarito vazio");
  console.log("PASS texto vazio não inventa dados");
}

console.log("\nTODOS OS TESTES DO PARSER DE PROVA PASSARAM ✔");
