/* Teste do catálogo "Descobrir" — rode com `npm run test:catalogo`.
   Compila src/lib/catalogo.ts com o TypeScript do projeto e roda estas
   asserções em Node, sem framework. "Hoje" fixo em 22/12/2026, a data
   da curadoria do seed. */
import assert from "node:assert";
import {
  areasDoCatalogo,
  catalogoDesatualizado,
  catalogoSeed,
  diasParaProva,
  diasRestantes,
  filtrarCatalogo,
  formatarSalario,
  isIsoDate,
  ordenarCatalogo,
  parseCatalogoJSON,
  statusPorData,
  validarItemCatalogo,
} from "../.tmp-catalogo-test/catalogo.js";

const HOJE = "2026-12-22";
const porId = (id) => catalogoSeed.find((i) => i.id === id);

/* Seed íntegro: 20 itens, ids únicos, datas ISO, salário válido. */
assert.equal(catalogoSeed.length, 20, "seed tem 20 concursos");
assert.equal(new Set(catalogoSeed.map((i) => i.id)).size, 20, "ids únicos");
for (const item of catalogoSeed) {
  assert.ok(item.orgao, `${item.id}: órgão`);
  assert.ok(isIsoDate(item.inscricoesAte), `${item.id}: inscricoesAte ISO`);
  assert.ok(isIsoDate(item.atualizadoEm), `${item.id}: atualizadoEm ISO`);
  if (item.provaData) assert.ok(isIsoDate(item.provaData), `${item.id}: provaData ISO`);
  assert.ok(item.salarioMax > 0, `${item.id}: salarioMax > 0`);
  if (item.salarioMin !== undefined) {
    assert.ok(item.salarioMin > 0 && item.salarioMin <= item.salarioMax, `${item.id}: faixa salarial`);
  }
  assert.ok(item.vagas === null || item.vagas > 0, `${item.id}: vagas null ou positivo`);
  assert.ok(item.fonteUrl.startsWith("https://"), `${item.id}: fonte`);
}
// Banca não confirmada na fonte fica ausente, nunca chutada.
assert.equal(porId("pmpe-soldado-2026").banca, undefined);
assert.equal(porId("defensoria-amazonas-2026").vagas, null, "vagas ver edital = null");
console.log("PASS seed íntegro (20 itens)");

/* Status por data. */
assert.equal(statusPorData(porId("pmesp-aluno-soldado-2026"), HOJE), "ultimo-dia");
assert.equal(diasRestantes(porId("pmesp-aluno-soldado-2026"), HOJE), 0);
assert.equal(statusPorData(porId("ifg-varios-cargos-2026"), HOJE), "encerrando");
assert.equal(diasRestantes(porId("ifg-varios-cargos-2026"), HOJE), 1);
assert.equal(statusPorData(porId("cro-pr-2026"), HOJE), "encerrando", "7 dias = encerrando");
assert.equal(statusPorData(porId("defensoria-paraiba-2026"), HOJE), "aberto", "13 dias = aberto");
assert.equal(statusPorData(porId("ministerio-da-saude-2026"), HOJE), "encerrado-prova-futura");
assert.equal(diasParaProva(porId("ministerio-da-saude-2026"), HOJE), 26);
// Depois da prova, vira só "encerrado".
assert.equal(statusPorData(porId("ministerio-da-saude-2026"), "2027-02-01"), "encerrado");
// Item sintético sem prova conhecida e prazo vencido = encerrado.
const semProva = { ...porId("pmesp-aluno-soldado-2026"), provaData: undefined };
assert.equal(statusPorData(semProva, "2027-01-01"), "encerrado");
console.log("PASS status por data (último dia/encerrando/aberto/encerrado)");

/* Catálogo desatualizado: >7 dias da curadoria. */
assert.equal(catalogoDesatualizado("2026-12-22", HOJE), false);
assert.equal(catalogoDesatualizado("2026-12-22", "2026-12-29"), false, "7 dias ainda ok");
assert.equal(catalogoDesatualizado("2026-12-22", "2026-12-30"), true, "8 dias = desatualizado");
console.log("PASS selo de catálogo desatualizado");

/* Filtros combinados. */
const abertos = filtrarCatalogo(catalogoSeed, { status: "abertos" }, HOJE);
assert.equal(abertos.length, 15, "15 abertos na data da curadoria");
const policiaisAbertos = filtrarCatalogo(catalogoSeed, { status: "abertos", area: "policial" }, HOJE);
assert.deepEqual(
  policiaisAbertos.map((i) => i.id).sort(),
  ["pmesp-aluno-soldado-2026", "policia-penal-pe-2026"],
);
const sp = filtrarCatalogo(catalogoSeed, { uf: "SP", status: "abertos" }, HOJE);
assert.equal(sp.length, 3, "PMESP, Sorocaba e Educação SP");
const salarioAlto = filtrarCatalogo(catalogoSeed, { status: "abertos", salarioMinimo: 12000 }, HOJE);
assert.ok(salarioAlto.every((i) => i.salarioMax >= 12000));
assert.ok(salarioAlto.some((i) => i.id === "receita-federal-2026"));
const busca = filtrarCatalogo(catalogoSeed, { busca: "defensoria fcc" }, HOJE);
assert.equal(busca.length, 2, "busca sem acento, termos combinados");
const buscaAcento = filtrarCatalogo(catalogoSeed, { busca: "educação" }, HOJE);
assert.ok(buscaAcento.some((i) => i.id === "educacao-sp-professor-2026"));
const favoritos = filtrarCatalogo(
  catalogoSeed,
  { somenteFavoritos: true, favoritos: ["receita-federal-2026"] },
  HOJE,
);
assert.deepEqual(favoritos.map((i) => i.id), ["receita-federal-2026"]);
assert.ok(areasDoCatalogo(catalogoSeed).includes("policial"));
console.log("PASS filtros combinados (busca/área/UF/status/salário/favoritos)");

/* Ordenações. */
const porPrazo = ordenarCatalogo(catalogoSeed, "prazo", HOJE);
assert.equal(porPrazo[0].id, "pmesp-aluno-soldado-2026", "último dia primeiro");
assert.equal(porPrazo[14].id, "pge-bahia-2026", "aberto de prazo mais longe por último entre abertos");
assert.ok(
  porPrazo.slice(15).every((i) => statusPorData(i, HOJE).startsWith("encerrado")),
  "encerrados depois dos abertos",
);
const porSalario = ordenarCatalogo(catalogoSeed, "salario", HOJE);
assert.equal(porSalario[0].id, "tj-amapa-juiz-2026", "maior salário primeiro");
for (let i = 1; i < porSalario.length; i++) {
  assert.ok(porSalario[i - 1].salarioMax >= porSalario[i].salarioMax, "salário decrescente");
}
const porVagas = ordenarCatalogo(catalogoSeed, "vagas", HOJE);
assert.equal(porVagas[0].id, "ibge-recenseador-2026", "mais vagas primeiro");
assert.equal(porVagas.at(-1).vagas, null, "ver edital (null) no fim, não zero");
const porProva = ordenarCatalogo(catalogoSeed, "prova", HOJE);
assert.equal(porProva[0].provaData, "2027-01-17", "prova mais perto primeiro");
// Ordenar não muta a lista original.
assert.equal(catalogoSeed[0].id, "pmesp-aluno-soldado-2026");
console.log("PASS ordenações (prazo/salário/vagas/prova)");

/* Formatação e importação JSON. */
assert.match(formatarSalario(porId("ministerio-da-saude-2026")), /^até R\$/);
assert.match(formatarSalario(porId("pmesp-aluno-soldado-2026")), /5\.482,51/);
const importados = parseCatalogoJSON(
  JSON.stringify({
    itens: [
      { orgao: "Prefeitura Teste", salarioMax: 4000, inscricoesAte: "2027-03-01" },
      { orgao: "Quebrado", salarioMax: -1, inscricoesAte: "2027-03-01" },
      { orgao: "Sem data", salarioMax: 4000, inscricoesAte: "01/03/2027" },
    ],
  }),
);
assert.equal(importados.length, 1, "só o item válido entra");
assert.equal(importados[0].vagas, null);
assert.throws(() => parseCatalogoJSON("não é json"), /JSON válido/);
assert.throws(() => parseCatalogoJSON("{}"), /sem lista/);
assert.equal(validarItemCatalogo(null), null);
console.log("PASS formatação e importação JSON validada");

console.log("\nTODOS OS TESTES DO CATÁLOGO PASSARAM ✔");
