/* Teste do parser de edital — rode com `npm run test:parser`.
   Compila src/lib/edital-parser.ts com o TypeScript do projeto e
   roda estas asserções em Node, sem framework de teste. */
import assert from "node:assert";
import { parseEditalText } from "../.tmp-parser-test/edital-parser.js";

const FGV = `
PREFEITURA MUNICIPAL DE EXEMPLO
EDITAL DE CONCURSO PÚBLICO Nº 02/2026
A Fundação Getulio Vargas (FGV), banca organizadora, abre inscrições para o cargo de Agente Administrativo.

A prova objetiva terá 50 questões:
Língua Portuguesa 15 questões
Raciocínio Lógico 10 questões
Noções de Informática 10 questões
Direito Administrativo 15 questões

ANEXO I
CONTEÚDO PROGRAMÁTICO

LÍNGUA PORTUGUESA: Interpretação de texto; Gramática aplicada; Redação oficial.

RACIOCÍNIO LÓGICO
1. Proposições e conectivos. 2. Tabelas-verdade. 3. Sequências numéricas.

NOÇÕES DE INFORMÁTICA: Sistemas operacionais; Planilhas eletrônicas; Segurança da informação.

DIREITO ADMINISTRATIVO: Princípios da administração pública; Atos administrativos; Licitações e contratos.

DISPOSIÇÕES FINAIS
Casos omissos serão resolvidos pela banca.
`;

const CEBRASPE = `
TRIBUNAL REGIONAL DO EXEMPLO
EDITAL Nº 1/2027
O Cebraspe, banca executora, torna pública a realização de concurso público para o cargo de Técnico Judiciário.

CONHECIMENTOS BÁSICOS
LÍNGUA PORTUGUESA
Compreensão e interpretação de textos; Ortografia oficial; Acentuação gráfica; Sintaxe da oração e do período.

DIREITO CONSTITUCIONAL
Constituição Federal de 1988; Direitos e garantias fundamentais; Organização do Estado.

DIREITO ADMINISTRATIVO
Estado, governo e administração pública; Poderes administrativos; Responsabilidade civil do Estado.

CONHECIMENTOS ESPECÍFICOS
ARQUIVOLOGIA
Gestão de documentos; Classificação e arquivamento; Preservação e conservação de documentos.
`;

function subjectNames(parsed) {
  return parsed.subjects.map((s) => s.name);
}
function find(parsed, name) {
  return parsed.subjects.find((s) => s.name === name);
}

// --- Estilo FGV ---
const fgv = parseEditalText(FGV);
assert.strictEqual(fgv.banca, "FGV", "FGV: banca");
assert.strictEqual(fgv.ano, 2026, "FGV: ano");
assert.ok(fgv.orgao && /Prefeitura/i.test(fgv.orgao), `FGV: orgao (${fgv.orgao})`);
assert.ok(fgv.cargo && /Agente Administrativo/i.test(fgv.cargo), `FGV: cargo (${fgv.cargo})`);
assert.deepStrictEqual(
  subjectNames(fgv),
  ["Língua Portuguesa", "Raciocínio Lógico", "Noções de Informática", "Direito Administrativo"],
  "FGV: matérias",
);
assert.strictEqual(find(fgv, "Língua Portuguesa").examQuestionCount, 15, "FGV: questões Português");
assert.strictEqual(find(fgv, "Raciocínio Lógico").examQuestionCount, 10, "FGV: questões Raciocínio");
assert.deepStrictEqual(
  find(fgv, "Língua Portuguesa").topics,
  ["Interpretação de texto", "Gramática aplicada", "Redação oficial"],
  "FGV: tópicos Português",
);
assert.ok(find(fgv, "Raciocínio Lógico").topics.length >= 3, "FGV: tópicos numerados");
assert.ok(
  find(fgv, "Direito Administrativo").topics.some((t) => /Licita/i.test(t)),
  "FGV: tópico Licitações",
);
console.log("PASS estilo FGV:", JSON.stringify({ banca: fgv.banca, ano: fgv.ano, materias: subjectNames(fgv) }));

// --- Estilo Cebraspe ---
const ceb = parseEditalText(CEBRASPE);
assert.strictEqual(ceb.banca, "Cebraspe", "Cebraspe: banca");
assert.strictEqual(ceb.ano, 2027, "Cebraspe: ano");
assert.ok(ceb.cargo && /Técnico Judiciário/i.test(ceb.cargo), `Cebraspe: cargo (${ceb.cargo})`);
for (const name of ["Língua Portuguesa", "Direito Constitucional", "Direito Administrativo", "Arquivologia"]) {
  assert.ok(find(ceb, name), `Cebraspe: matéria ${name} em ${subjectNames(ceb)}`);
}
assert.ok(find(ceb, "Direito Constitucional").topics.length >= 3, "Cebraspe: tópicos Constitucional");
assert.ok(
  find(ceb, "Arquivologia").topics.some((t) => /Gestão de documentos/i.test(t)),
  "Cebraspe: matéria genérica em maiúsculas (Arquivologia)",
);
assert.strictEqual(find(ceb, "Língua Portuguesa").examQuestionCount, 10, "Cebraspe: padrão editável sem contagem");
console.log("PASS estilo Cebraspe:", JSON.stringify({ banca: ceb.banca, ano: ceb.ano, materias: subjectNames(ceb) }));

// --- Texto vazio não inventa nada ---
const empty = parseEditalText("   \n  ");
assert.deepStrictEqual(empty.subjects, [], "vazio: sem matérias inventadas");
assert.strictEqual(empty.banca, undefined, "vazio: sem banca inventada");
console.log("PASS texto vazio não inventa dados");

console.log("\nTODOS OS TESTES DO PARSER PASSARAM ✔");
