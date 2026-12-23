import { NextRequest, NextResponse } from "next/server";
import {
  isIsoDate,
  regiaoDaUf,
  type CatalogoConcurso,
} from "@/lib/catalogo";

/**
 * Concursos vivos via MCP oficial público da PCI Concursos
 * (POST https://mcp.pciconcursos.com.br/mcp, JSON-RPC 2.0, sem auth).
 *
 * Rota server-side para evitar CORS e centralizar cache: cada consulta
 * fica em memória por ~6h (a base da PCI é atualizada diariamente por
 * eles) e a resposta leva Cache-Control s-maxage equivalente.
 *
 * GET /api/concursos?regiao=sudeste | ?termo=policia&uf=SP |
 *     ?cargo=professor&uf=RJ | ?professores=1
 * Erro da fonte → 502 com mensagem; a UI cai para o catálogo curado.
 */

const MCP_URL = "https://mcp.pciconcursos.com.br/mcp";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const TIMEOUT_MS = 15_000;
const REGIOES_VALIDAS = new Set(["norte", "nordeste", "centro-oeste", "sudeste", "sul"]);

type PciItem = {
  id?: number | string;
  titulo?: string;
  cargos_resumo?: string;
  cargos?: string[];
  cargos_total?: number;
  vagas_salario?: string;
  formacao?: string;
  regiao?: string;
  uf?: string;
  datas?: {
    inicio?: string | null;
    fim?: string | null;
    aberto?: boolean;
    em_breve?: boolean;
    dias_ate_fim?: number | null;
    dias_ate_inicio?: number | null;
  };
  noticia?: { titulo?: string; link?: string; imagem?: string };
};

type PciPayload = {
  meta?: {
    total?: number;
    total_encontrado?: number;
    link_lista?: string;
    data_atual?: string;
    filtros?: unknown;
  };
  data?: PciItem[];
};

export type ConcursosResponse = {
  fonte: "PCI Concursos";
  fonteUrl?: string;
  dataAtual?: string;
  totalEncontrado: number;
  mostrando: number;
  itens: CatalogoConcurso[];
};

const cache = new Map<string, { expiresAt: number; body: ConcursosResponse }>();

function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Área inferida por palavras-chave — sugestão para filtrar, não fato do edital. */
const AREA_KEYWORDS: [string, string[]][] = [
  ["policial", ["policia", "policial", "soldado", "delegado", "escrivao", "agente de policia", "guarda municipal", "bombeiro", "penal", "investigador", "perito criminal"]],
  ["militar", ["exercito", "marinha", "aeronautica", "militar", "sargento", "oficial", "cadete", "fuzileiro"]],
  ["saúde", ["saude", "medico", "enfermeiro", "enfermagem", "odontolog", "farmaceutico", "fisioterapeuta", "psicologo", "hospital", "sus", "agente comunitario", "tecnico em enfermagem", "nutricionista", "biomedico"]],
  ["educação", ["professor", "docente", "educacao", "ensino", "pedagog", "escola", "instituto federal", "universidade", "magisterio", "monitor escolar"]],
  ["tribunais", ["tribunal", "trt", "tre", "trf", "tj ", "tjdft", "justica do trabalho", "justica federal", "justica eleitoral", "cartorio"]],
  ["jurídica", ["defensoria", "procuradoria", "promotor", "juiz", "magistrado", "ministerio publico", "advogado", "juridic", "defensor", "pge", "agu"]],
  ["fiscal", ["receita federal", "auditor fiscal", "fiscal de tributos", "sefaz", "fazenda", "tributario", "fiscalizacao"]],
  ["bancária", ["banco", "caixa economica", "bancario", "bndes", "bacen", "banco central"]],
  ["tecnologia", ["tecnologia da informacao", "analista de ti", "desenvolvedor", "programador", "sistemas de informacao", "dataprev", "serpro", "cientista de dados"]],
  ["conselhos", ["conselho regional", "conselho federal", "crea", "crm", "cro", "crc", "crp", "coren", "oab"]],
  ["municipal", ["prefeitura", "camara municipal", "municipio"]],
  ["administrativa", ["administrativo", "assistente administrativo", "tecnico administrativo", "agente administrativo", "auxiliar administrativo", "analista administrativo"]],
];

function inferirArea(item: PciItem): string {
  const haystack = normalizeText(
    [item.titulo ?? "", item.cargos_resumo ?? "", ...(item.cargos ?? [])].join(" "),
  );
  for (const [area, keywords] of AREA_KEYWORDS) {
    if (keywords.some((k) => haystack.includes(k))) return area;
  }
  return "outras";
}

/** "76 vagas até R$ 10.692,00" → vagas/salários; sem match, não inventa. */
function parseVagasSalario(texto: string | undefined): {
  vagas: number | null;
  salarioMin?: number;
  salarioMax: number;
} {
  const text = texto ?? "";
  const vagasMatch = text.match(/([\d.]+)\s+vagas?\b/i);
  const vagas = vagasMatch ? Number(vagasMatch[1].replace(/\./g, "")) : null;

  const valores = [...text.matchAll(/R\$\s*([\d.]+(?:,\d{2})?)/g)].map((m) =>
    Number(m[1].replace(/\./g, "").replace(",", ".")),
  );
  const validos = valores.filter((v) => Number.isFinite(v) && v > 0);
  if (validos.length === 0) return { vagas, salarioMax: 0 };
  const salarioMax = Math.max(...validos);
  if (validos.length >= 2) {
    return { vagas, salarioMin: Math.min(...validos), salarioMax };
  }
  // Um valor só: "até R$ X" é teto; sem "até", é o salário do cargo.
  return /at[eé]\s*R\$/i.test(text)
    ? { vagas, salarioMax }
    : { vagas, salarioMin: salarioMax, salarioMax };
}

/** Aceita ISO ou dd/mm/aaaa; devolve ISO ou undefined. */
function paraIso(data: string | null | undefined): string | undefined {
  if (!data) return undefined;
  const trimmed = data.trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed) && isIsoDate(trimmed)) return trimmed;
  const br = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) {
    const iso = `${br[3]}-${br[2]}-${br[1]}`;
    if (isIsoDate(iso)) return iso;
  }
  return undefined;
}

function normalizar(item: PciItem, atualizadoEm: string): CatalogoConcurso | null {
  const titulo = (item.titulo ?? "").trim();
  const inscricoesAte = paraIso(item.datas?.fim);
  // Sem órgão ou sem prazo de inscrição, o card não ajuda — fora.
  if (!titulo || item.id === undefined || !inscricoesAte) return null;

  const { vagas, salarioMin, salarioMax } = parseVagasSalario(item.vagas_salario);
  const uf = (item.uf ?? "").trim().toUpperCase();
  const regiao = (item.regiao ?? "").trim().toLowerCase() || undefined;

  return {
    id: `pci-${item.id}`,
    orgao: titulo,
    cargo: item.cargos_resumo?.trim() || undefined,
    // A PCI não informa a banca nesta fonte — "ver na fonte", sem chutar.
    banca: undefined,
    vagas,
    salarioMin,
    salarioMax,
    uf: uf || "nacional",
    regiao: regiao ?? (uf ? regiaoDaUf(uf) : "nacional"),
    cargos: Array.isArray(item.cargos) ? item.cargos.filter(Boolean).slice(0, 50) : undefined,
    cargosTotal: typeof item.cargos_total === "number" ? item.cargos_total : undefined,
    formacao: item.formacao?.trim() || undefined,
    area: inferirArea(item),
    inscricoesInicio: paraIso(item.datas?.inicio),
    inscricoesAte,
    aberto: typeof item.datas?.aberto === "boolean" ? item.datas.aberto : undefined,
    emBreve: typeof item.datas?.em_breve === "boolean" ? item.datas.em_breve : undefined,
    fonteUrl: item.noticia?.link?.trim() ?? "",
    fonteNome: "PCI Concursos",
    atualizadoEm,
    origem: "pci",
  };
}

async function chamarMcp(tool: string, args: Record<string, unknown>): Promise<PciPayload> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(MCP_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: tool, arguments: args },
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`PCI respondeu HTTP ${res.status}`);
    const rpc = (await res.json()) as {
      result?: { content?: { type?: string; text?: string }[]; isError?: boolean };
      error?: { message?: string };
    };
    if (rpc.error) throw new Error(rpc.error.message ?? "Erro no MCP da PCI");
    const text = rpc.result?.content?.find((c) => c.type === "text")?.text;
    if (!text) throw new Error("Resposta da PCI sem conteúdo");
    return JSON.parse(text) as PciPayload;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const regiaoParam = (params.get("regiao") ?? "").toLowerCase();
  const termo = (params.get("termo") ?? "").trim().slice(0, 120);
  const cargo = (params.get("cargo") ?? "").trim().slice(0, 120);
  const uf = (params.get("uf") ?? "").trim().toUpperCase().slice(0, 2);
  const professores = params.get("professores") === "1";

  // Escolhe a tool: cargo > termo > listagem (região/professores).
  // UF sozinha não tem tool própria: lista a região da UF e filtra aqui.
  let tool = "listar_concursos";
  let args: Record<string, unknown> = {};
  let filtrarUf: string | undefined;

  if (cargo) {
    tool = "buscar_por_cargo";
    args = { cargo, ...(uf ? { uf } : {}) };
  } else if (termo) {
    tool = "pesquisar_concursos";
    args = { termo, ...(uf ? { uf } : {}) };
  } else {
    const regiao = REGIOES_VALIDAS.has(regiaoParam)
      ? regiaoParam
      : uf
        ? regiaoDaUf(uf)
        : undefined;
    args = {
      ...(regiao ? { regiao } : {}),
      ...(professores ? { professores: true } : {}),
    };
    if (uf) filtrarUf = uf;
  }

  const cacheKey = JSON.stringify({ tool, args, filtrarUf });
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.body, {
      headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" },
    });
  }

  try {
    const payload = await chamarMcp(tool, args);
    const hoje = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const atualizadoEm =
      paraIso(payload.meta?.data_atual) ??
      `${hoje.getFullYear()}-${pad(hoje.getMonth() + 1)}-${pad(hoje.getDate())}`;

    let itens = (payload.data ?? [])
      .map((item) => normalizar(item, atualizadoEm))
      .filter((item): item is CatalogoConcurso => item !== null);
    if (filtrarUf) itens = itens.filter((item) => item.uf === filtrarUf);

    const body: ConcursosResponse = {
      fonte: "PCI Concursos",
      fonteUrl: payload.meta?.link_lista,
      dataAtual: payload.meta?.data_atual,
      totalEncontrado: payload.meta?.total_encontrado ?? payload.meta?.total ?? itens.length,
      mostrando: itens.length,
      itens,
    };
    cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, body });
    return NextResponse.json(body, {
      headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        erro:
          error instanceof Error && error.name === "AbortError"
            ? "A fonte de concursos (PCI) demorou demais para responder."
            : "Não consegui buscar concursos agora na PCI Concursos.",
      },
      { status: 502 },
    );
  }
}
