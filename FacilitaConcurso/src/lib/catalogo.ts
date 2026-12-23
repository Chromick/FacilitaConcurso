/**
 * Catálogo de concursos para a aba "Descobrir".
 *
 * Fonte viva (23/12/2026): MCP oficial público da PCI Concursos, via
 * rota server-side `/api/concursos` (origem "pci"). O seed abaixo é a
 * curadoria manual de 22/12/2026 e virou **fallback** quando a fonte
 * viva não responde. Cada item carrega `atualizadoEm` e a UI avisa para
 * conferir sempre o edital oficial na banca. Concursos adicionados pela
 * pessoa na tela entram com `origem: "voce"` e vivem no localStorage
 * (exportáveis/importáveis em JSON).
 */

export type CatalogoConcurso = {
  id: string;
  orgao: string;
  cargo?: string;
  /** Ausente = banca não confirmada na fonte ("ver fonte") — não inventar. */
  banca?: string;
  /** null = quantidade não informada na fonte ("ver edital"). */
  vagas: number | null;
  /** Ausente quando a fonte só diz "até R$ X". */
  salarioMin?: number;
  /** 0 = salário não informado na fonte ("ver edital") — não inventar. */
  salarioMax: number;
  /** UF do concurso, ou "nacional". */
  uf: string;
  /** Região (norte/nordeste/centro-oeste/sudeste/sul/nacional), quando a fonte informa. */
  regiao?: string;
  /** Cargos listados pela fonte viva (pode ser parcial — ver cargosTotal). */
  cargos?: string[];
  cargosTotal?: number;
  /** Formação exigida segundo a fonte (ex.: "Superior"), quando informa. */
  formacao?: string;
  /** Início das inscrições, ISO, quando a fonte informa. */
  inscricoesInicio?: string;
  /** Situação calculada pela fonte viva (PCI): inscrições abertas agora. */
  aberto?: boolean;
  /** Situação calculada pela fonte viva (PCI): inscrições ainda vão abrir. */
  emBreve?: boolean;
  /** Área(s), separadas por "/" quando há mais de uma (ex.: "jurídica/administrativa"). */
  area: string;
  /** Último dia de inscrição, ISO (YYYY-MM-DD). */
  inscricoesAte: string;
  /** Data da prova, ISO (YYYY-MM-DD), quando a fonte informa. */
  provaData?: string;
  /** Onde conferir (pode ser "" em item adicionado manualmente sem link). */
  fonteUrl: string;
  /** Nome da fonte para atribuição (ex.: "PCI Concursos"). */
  fonteNome?: string;
  /** Data da curadoria/registro, ISO (YYYY-MM-DD). */
  atualizadoEm: string;
  origem?: "curadoria" | "voce" | "pci";
};

export type StatusCatalogo =
  | "ultimo-dia"
  | "encerrando"
  | "aberto"
  | "em-breve"
  | "encerrado-prova-futura"
  | "encerrado";

export const REGIOES: { id: string; label: string }[] = [
  { id: "norte", label: "Norte" },
  { id: "nordeste", label: "Nordeste" },
  { id: "centro-oeste", label: "Centro-Oeste" },
  { id: "sudeste", label: "Sudeste" },
  { id: "sul", label: "Sul" },
  { id: "nacional", label: "Nacional" },
];

export const AREAS_ATUACAO = [
  "policial",
  "saúde",
  "educação",
  "jurídica",
  "fiscal",
  "tribunais",
  "administrativa",
  "conselhos",
  "municipal",
  "militar",
  "bancária",
  "tecnologia",
  "outras",
] as const;

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS",
  "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC",
  "SP", "SE", "TO",
] as const;

const UF_REGIAO: Record<string, string> = {
  AC: "norte", AP: "norte", AM: "norte", PA: "norte", RO: "norte", RR: "norte", TO: "norte",
  AL: "nordeste", BA: "nordeste", CE: "nordeste", MA: "nordeste", PB: "nordeste",
  PE: "nordeste", PI: "nordeste", RN: "nordeste", SE: "nordeste",
  DF: "centro-oeste", GO: "centro-oeste", MT: "centro-oeste", MS: "centro-oeste",
  ES: "sudeste", MG: "sudeste", RJ: "sudeste", SP: "sudeste",
  PR: "sul", RS: "sul", SC: "sul",
};

export function regiaoDaUf(uf: string): string | undefined {
  return UF_REGIAO[uf.toUpperCase()];
}

export const FONTE_CATALOGO_URL = "https://yattaconcursos.com/concursos-abertos";
export const CATALOGO_ATUALIZADO_EM = "2026-12-22";

/**
 * Seed curado em 22/12/2026 a partir de FONTE_CATALOGO_URL
 * ("última atualização 22/12/2026" na fonte). Escolaridade e taxa não
 * constavam nos cards pesquisados, então não entram aqui.
 * Nos encerrados a banca vinha deslocada nos cards da fonte — por isso
 * ficam sem banca em vez de chutar.
 */
export const catalogoSeed: CatalogoConcurso[] = [
  { id: "pmesp-aluno-soldado-2026", orgao: "PMESP", cargo: "Aluno-Soldado PM", banca: "VUNESP", vagas: 2000, salarioMin: 5482.51, salarioMax: 5482.51, uf: "SP", area: "policial", inscricoesAte: "2026-12-22", provaData: "2027-02-28", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "ifg-varios-cargos-2026", orgao: "IFG (Instituto Federal de Goiás)", cargo: "Vários cargos", banca: "AOCP", vagas: 47, salarioMin: 2607.7, salarioMax: 5215.39, uf: "GO", area: "educação/administrativa", inscricoesAte: "2026-12-23", provaData: "2027-02-14", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "cro-pr-2026", orgao: "CRO-PR — Conselho Regional de Odontologia do Paraná", banca: "FGV", vagas: 12, salarioMin: 4300.26, salarioMax: 14318.45, uf: "PR", area: "conselhos/administrativa", inscricoesAte: "2026-12-29", provaData: "2027-02-28", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "defensoria-amazonas-2026", orgao: "Defensoria Pública do Amazonas", banca: "FCC", vagas: null, salarioMin: 4713.02, salarioMax: 8006.38, uf: "AM", area: "jurídica/administrativa", inscricoesAte: "2027-01-04", provaData: "2027-03-07", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "defensoria-paraiba-2026", orgao: "Defensoria Pública da Paraíba", banca: "FCC", vagas: 20, salarioMin: 4042.5, salarioMax: 5197.5, uf: "PB", area: "jurídica", inscricoesAte: "2027-01-04", provaData: "2027-02-28", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "policia-penal-pe-2026", orgao: "Polícia Penal de Pernambuco (SEAP-PE)", cargo: "Policial Penal", banca: "Cebraspe", vagas: 700, salarioMin: 5667.92, salarioMax: 5667.92, uf: "PE", area: "policial", inscricoesAte: "2027-01-04", provaData: "2027-03-21", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "defensoria-rn-defensor-2026", orgao: "Defensoria Pública do RN", cargo: "Defensor Substituto", banca: "Cebraspe", vagas: 10, salarioMin: 32379.22, salarioMax: 32379.22, uf: "RN", area: "jurídica", inscricoesAte: "2027-01-13", provaData: "2027-04-04", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "prefeitura-parintins-2026", orgao: "Prefeitura de Parintins", banca: "FGV", vagas: 301, salarioMin: 1621, salarioMax: 4750, uf: "AM", area: "municipal", inscricoesAte: "2027-01-21", provaData: "2027-05-16", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "governo-maranhao-imesc-seduc-2026", orgao: "Governo do Maranhão (IMESC/SEDUC/SEPLAN/STC/SEAD)", banca: "FCC", vagas: 2317, salarioMin: 1631.76, salarioMax: 14950.78, uf: "MA", area: "administrativa/educação", inscricoesAte: "2027-01-29", provaData: "2027-04-04", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "governo-maranhao-aged-detran-2026", orgao: "Governo do Maranhão (AGED/DETRAN/IPREV/SEMA/FASE)", banca: "FCC", vagas: 446, salarioMin: 2080.24, salarioMax: 11662.98, uf: "MA", area: "administrativa", inscricoesAte: "2027-02-04", provaData: "2027-04-11", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "receita-federal-2026", orgao: "Receita Federal", cargo: "Auditor-Fiscal e Analista-Tributário", banca: "FGV", vagas: 146, salarioMin: 12735.99, salarioMax: 22921.71, uf: "nacional", area: "fiscal", inscricoesAte: "2027-02-04", provaData: "2027-03-21", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "prefeitura-sorocaba-2026", orgao: "Prefeitura de Sorocaba", banca: "FCC", vagas: 37, salarioMin: 2448.26, salarioMax: 9842.77, uf: "SP", area: "municipal", inscricoesAte: "2027-02-12", provaData: "2027-04-04", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "trt-23-regiao-2026", orgao: "TRT 23ª Região", banca: "FCC", vagas: null, salarioMin: 9776.71, salarioMax: 16040.88, uf: "MT", area: "tribunais", inscricoesAte: "2027-02-12", provaData: "2027-05-16", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "educacao-sp-professor-2026", orgao: "Secretaria da Educação de SP", cargo: "Professor PEFM", banca: "FGV", vagas: 5000, salarioMin: 3478.13, salarioMax: 5565, uf: "SP", area: "educação", inscricoesAte: "2027-02-15", provaData: "2027-04-25", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "pge-bahia-2026", orgao: "PGE Bahia — Procuradoria Geral do Estado", banca: "FCC", vagas: 115, salarioMin: 1950.4, salarioMax: 5534.14, uf: "BA", area: "jurídica/administrativa", inscricoesAte: "2027-02-19", provaData: "2027-04-25", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  // Encerrados na data da curadoria, prova a caminho. Banca não confirmada
  // na fonte (cards deslocados) — campo omitido de propósito.
  { id: "ministerio-da-saude-2026", orgao: "Ministério da Saúde", banca: "Cebraspe", vagas: 759, salarioMax: 10354.29, uf: "nacional", area: "saúde/administrativa", inscricoesAte: "2026-12-14", provaData: "2027-01-17", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "camara-dos-deputados-analista-2026", orgao: "Câmara dos Deputados", cargo: "Analista Legislativo", vagas: 184, salarioMin: 32070.88, salarioMax: 32070.88, uf: "nacional", area: "legislativa", inscricoesAte: "2026-11-17", provaData: "2027-01-17", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "ibge-recenseador-2026", orgao: "IBGE", cargo: "Recenseador", vagas: 27279, salarioMin: 1741, salarioMax: 1741, uf: "nacional", area: "administrativa", inscricoesAte: "2026-11-30", provaData: "2027-01-31", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "pmpe-soldado-2026", orgao: "PMPE", cargo: "Soldado", vagas: 1250, salarioMin: 5617.92, salarioMax: 5617.92, uf: "PE", area: "policial", inscricoesAte: "2026-11-23", provaData: "2027-02-21", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
  { id: "tj-amapa-juiz-2026", orgao: "TJ Amapá", cargo: "Juiz Substituto", vagas: 15, salarioMin: 35877.27, salarioMax: 35877.27, uf: "AP", area: "tribunais/jurídica", inscricoesAte: "2026-11-13", provaData: "2027-01-24", fonteUrl: FONTE_CATALOGO_URL, atualizadoEm: CATALOGO_ATUALIZADO_EM, origem: "curadoria" },
];

/* ------------------------------------------------------------------ */
/* Datas (só o dia, sem fuso — prazo de inscrição é data, não hora)   */
/* ------------------------------------------------------------------ */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Converte Date ou "YYYY-MM-DD" para milissegundos UTC do início do dia. */
function dayMs(hoje: Date | string): number {
  if (typeof hoje === "string") return Date.parse(`${hoje.slice(0, 10)}T00:00:00Z`);
  return Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
}

function diffDays(iso: string, hoje: Date | string): number {
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - dayMs(hoje)) / 86_400_000);
}

/** Dias até o fim das inscrições: 0 = hoje é o último dia, negativo = já encerrou. */
export function diasRestantes(item: CatalogoConcurso, hoje: Date | string): number {
  return diffDays(item.inscricoesAte, hoje);
}

/** Dias até a prova, ou null quando a data da prova não é conhecida. */
export function diasParaProva(item: CatalogoConcurso, hoje: Date | string): number | null {
  return item.provaData ? diffDays(item.provaData, hoje) : null;
}

export function statusPorData(item: CatalogoConcurso, hoje: Date | string): StatusCatalogo {
  const dias = diasRestantes(item, hoje);
  if (dias < 0) {
    const prova = diasParaProva(item, hoje);
    return prova !== null && prova >= 0 ? "encerrado-prova-futura" : "encerrado";
  }
  // Fonte viva sabe se a inscrição já abriu; sem isso, início futuro = em breve.
  if (item.emBreve || (item.inscricoesInicio && diffDays(item.inscricoesInicio, hoje) > 0)) {
    return "em-breve";
  }
  if (dias === 0) return "ultimo-dia";
  return dias <= 7 ? "encerrando" : "aberto";
}

export function estaAberto(status: StatusCatalogo): boolean {
  return status === "ultimo-dia" || status === "encerrando" || status === "aberto";
}

/** Catálogo curado envelhece: passou de `limiteDias` desde a atualização? */
export function catalogoDesatualizado(
  atualizadoEm: string,
  hoje: Date | string,
  limiteDias = 7,
): boolean {
  return diffDays(atualizadoEm, hoje) < -limiteDias;
}

/* ------------------------------------------------------------------ */
/* Filtros e ordenação                                                 */
/* ------------------------------------------------------------------ */

export type FiltrosCatalogo = {
  busca?: string;
  area?: string; // "todas" ou uma área (sem a barra)
  uf?: string; // "todas" ou UF/"nacional"
  regiao?: string; // "todas" ou norte/nordeste/centro-oeste/sudeste/sul/nacional
  /** "todos" | "abertos" | um StatusCatalogo específico. */
  status?: string;
  /** Mantém quem tem teto salarial (salarioMax) a partir deste valor. */
  salarioMinimo?: number;
  somenteFavoritos?: boolean;
  favoritos?: ReadonlySet<string> | readonly string[];
};

export type OrdenacaoCatalogo = "prazo" | "salario" | "vagas" | "prova";

function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function areasDoCatalogo(itens: CatalogoConcurso[]): string[] {
  const areas = new Set<string>();
  for (const item of itens) {
    for (const area of item.area.split("/")) {
      const trimmed = area.trim();
      if (trimmed) areas.add(trimmed);
    }
  }
  return [...areas].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export function ufsDoCatalogo(itens: CatalogoConcurso[]): string[] {
  return [...new Set(itens.map((i) => i.uf))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export function filtrarCatalogo(
  itens: CatalogoConcurso[],
  filtros: FiltrosCatalogo,
  hoje: Date | string,
): CatalogoConcurso[] {
  const busca = normalizeText(filtros.busca ?? "");
  const favoritos =
    filtros.favoritos instanceof Set ? filtros.favoritos : new Set(filtros.favoritos ?? []);

  return itens.filter((item) => {
    if (busca) {
      const haystack = normalizeText(
        [item.orgao, item.cargo ?? "", item.banca ?? "", item.area, item.uf].join(" "),
      );
      if (!busca.split(/\s+/).every((termo) => haystack.includes(termo))) return false;
    }
    if (filtros.area && filtros.area !== "todas") {
      const areas = item.area.split("/").map((a) => a.trim());
      if (!areas.includes(filtros.area)) return false;
    }
    if (filtros.uf && filtros.uf !== "todas" && item.uf !== filtros.uf) return false;
    if (filtros.regiao && filtros.regiao !== "todas") {
      const regiaoItem = item.regiao ?? (item.uf === "nacional" ? "nacional" : regiaoDaUf(item.uf));
      if (regiaoItem !== filtros.regiao) return false;
    }
    if (filtros.status && filtros.status !== "todos") {
      const status = statusPorData(item, hoje);
      if (filtros.status === "abertos" ? !estaAberto(status) : status !== filtros.status) {
        return false;
      }
    }
    if (filtros.salarioMinimo && filtros.salarioMinimo > 0) {
      if (item.salarioMax < filtros.salarioMinimo) return false;
    }
    if (filtros.somenteFavoritos && !favoritos.has(item.id)) return false;
    return true;
  });
}

export function ordenarCatalogo(
  itens: CatalogoConcurso[],
  criterio: OrdenacaoCatalogo,
  hoje: Date | string,
): CatalogoConcurso[] {
  const sorted = [...itens];
  switch (criterio) {
    case "salario":
      sorted.sort((a, b) => b.salarioMax - a.salarioMax || a.orgao.localeCompare(b.orgao, "pt-BR"));
      break;
    case "vagas":
      // "Ver edital" (null) vai para o fim, sem fingir que é zero.
      sorted.sort(
        (a, b) => (b.vagas ?? -1) - (a.vagas ?? -1) || a.orgao.localeCompare(b.orgao, "pt-BR"),
      );
      break;
    case "prova":
      sorted.sort((a, b) => {
        if (!a.provaData && !b.provaData) return a.orgao.localeCompare(b.orgao, "pt-BR");
        if (!a.provaData) return 1;
        if (!b.provaData) return -1;
        return a.provaData.localeCompare(b.provaData);
      });
      break;
    case "prazo":
    default:
      // Abertos primeiro, pelo prazo mais perto; encerrados depois,
      // pela prova mais perto (quem já se inscreveu quer saber a prova).
      sorted.sort((a, b) => {
        const abertoA = estaAberto(statusPorData(a, hoje));
        const abertoB = estaAberto(statusPorData(b, hoje));
        if (abertoA !== abertoB) return abertoA ? -1 : 1;
        if (abertoA) return a.inscricoesAte.localeCompare(b.inscricoesAte);
        const provaA = a.provaData ?? "9999-12-31";
        const provaB = b.provaData ?? "9999-12-31";
        return provaA.localeCompare(provaB) || b.inscricoesAte.localeCompare(a.inscricoesAte);
      });
      break;
  }
  return sorted;
}

/* ------------------------------------------------------------------ */
/* Formatação                                                          */
/* ------------------------------------------------------------------ */

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatarSalario(item: CatalogoConcurso): string {
  if (!item.salarioMax) return "salário: ver edital";
  if (item.salarioMin === undefined) return `até ${brl.format(item.salarioMax)}`;
  if (item.salarioMin === item.salarioMax) return brl.format(item.salarioMax);
  return `${brl.format(item.salarioMin)} – ${brl.format(item.salarioMax)}`;
}

export function formatarData(iso: string): string {
  if (!isIsoDate(iso)) return iso;
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

export function formatarVagas(item: CatalogoConcurso): string {
  if (item.vagas === null) return "vagas: ver edital";
  return `${item.vagas.toLocaleString("pt-BR")} vaga${item.vagas === 1 ? "" : "s"}`;
}

/* ------------------------------------------------------------------ */
/* Importação/exportação JSON (manutenção sem backend)                 */
/* ------------------------------------------------------------------ */

/**
 * Valida um objeto qualquer como item do catálogo. Retorna o item
 * saneado ou null — importar arquivo errado não pode quebrar a tela.
 */
export function validarItemCatalogo(raw: unknown): CatalogoConcurso | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const orgao = typeof r.orgao === "string" ? r.orgao.trim() : "";
  const salarioMax = typeof r.salarioMax === "number" ? r.salarioMax : NaN;
  if (!orgao || !Number.isFinite(salarioMax) || salarioMax <= 0) return null;
  if (!isIsoDate(r.inscricoesAte)) return null;

  const salarioMin =
    typeof r.salarioMin === "number" && Number.isFinite(r.salarioMin) && r.salarioMin > 0
      ? Math.min(r.salarioMin, salarioMax)
      : undefined;
  const vagas =
    typeof r.vagas === "number" && Number.isFinite(r.vagas) && r.vagas >= 0
      ? Math.round(r.vagas)
      : null;

  return {
    id: typeof r.id === "string" && r.id.trim() ? r.id.trim() : `importado-${orgao.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    orgao,
    cargo: typeof r.cargo === "string" && r.cargo.trim() ? r.cargo.trim() : undefined,
    banca: typeof r.banca === "string" && r.banca.trim() ? r.banca.trim() : undefined,
    vagas,
    salarioMin,
    salarioMax,
    uf: typeof r.uf === "string" && r.uf.trim() ? r.uf.trim() : "nacional",
    area: typeof r.area === "string" && r.area.trim() ? r.area.trim() : "administrativa",
    inscricoesAte: r.inscricoesAte,
    provaData: isIsoDate(r.provaData) ? r.provaData : undefined,
    fonteUrl: typeof r.fonteUrl === "string" ? r.fonteUrl.trim() : "",
    fonteNome: typeof r.fonteNome === "string" && r.fonteNome.trim() ? r.fonteNome.trim() : undefined,
    regiao: typeof r.regiao === "string" && r.regiao.trim() ? r.regiao.trim() : undefined,
    cargos: Array.isArray(r.cargos)
      ? r.cargos.filter((c): c is string => typeof c === "string" && Boolean(c.trim())).slice(0, 50)
      : undefined,
    cargosTotal: typeof r.cargosTotal === "number" && r.cargosTotal >= 0 ? Math.round(r.cargosTotal) : undefined,
    formacao: typeof r.formacao === "string" && r.formacao.trim() ? r.formacao.trim() : undefined,
    inscricoesInicio: isIsoDate(r.inscricoesInicio) ? r.inscricoesInicio : undefined,
    aberto: typeof r.aberto === "boolean" ? r.aberto : undefined,
    emBreve: typeof r.emBreve === "boolean" ? r.emBreve : undefined,
    atualizadoEm: isIsoDate(r.atualizadoEm) ? r.atualizadoEm : CATALOGO_ATUALIZADO_EM,
    origem: r.origem === "curadoria" || r.origem === "pci" ? r.origem : "voce",
  };
}

/**
 * Lê o JSON exportado (objeto { itens: [...] } ou array puro) e devolve
 * só os itens válidos. Lança Error com mensagem amigável se o arquivo
 * não for JSON ou não tiver nenhum item aproveitável.
 */
export function parseCatalogoJSON(text: string): CatalogoConcurso[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Esse arquivo não é um JSON válido.");
  }
  const lista = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { itens?: unknown }).itens)
      ? ((parsed as { itens: unknown[] }).itens)
      : null;
  if (!lista) throw new Error("JSON sem lista de concursos (esperado { \"itens\": [...] } ou um array).");

  const itens = lista
    .map(validarItemCatalogo)
    .filter((item): item is CatalogoConcurso => item !== null);
  if (itens.length === 0) throw new Error("Nenhum concurso válido nesse arquivo.");
  return itens;
}

export function exportarCatalogoJSON(itens: CatalogoConcurso[], exportadoEm: string): string {
  return JSON.stringify({ app: "facilita-concursos", exportadoEm, itens }, null, 2);
}
