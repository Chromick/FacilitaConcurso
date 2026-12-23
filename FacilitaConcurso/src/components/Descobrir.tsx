"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AREAS_ATUACAO,
  catalogoDesatualizado,
  catalogoSeed,
  CATALOGO_ATUALIZADO_EM,
  diasParaProva,
  diasRestantes,
  estaAberto,
  exportarCatalogoJSON,
  filtrarCatalogo,
  formatarData,
  formatarSalario,
  formatarVagas,
  ordenarCatalogo,
  parseCatalogoJSON,
  REGIOES,
  statusPorData,
  UFS,
  type CatalogoConcurso,
  type OrdenacaoCatalogo,
  type StatusCatalogo,
} from "@/lib/catalogo";
import type { DescobrirPreset } from "@/components/BoasVindas";
import { scopedKey } from "@/lib/auth";
import { uid } from "@/lib/storage";

const FAVORITOS_KEY = "facilita-concurso:catalogo-favoritos:v1";
const LOCAL_KEY = "facilita-concurso:catalogo-local:v1";

function loadJSON<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  localStorage.setItem(key, JSON.stringify(value));
}

function hojeISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Aceita "5.482,51", "5482.51" ou "5482". Retorna NaN se não der. */
function parseMoney(text: string): number {
  const cleaned = text.replace(/[R$\s]/g, "");
  if (!cleaned) return NaN;
  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned;
  return Number(normalized);
}

const statusInfo: Record<StatusCatalogo, { label: string; className: string }> = {
  "ultimo-dia": { label: "Último dia!", className: "border-[#ffc9c0] bg-[#fff0ec] text-[#b23a26]" },
  encerrando: { label: "Encerrando", className: "border-[#f0d48a] bg-[#fff7dd] text-[#8a6100]" },
  aberto: { label: "Inscrições abertas", className: "border-[#bfe3d9] bg-[#ecf8f4] text-[#0f5f50]" },
  "em-breve": { label: "Inscrições em breve", className: "border-[#e6d4a8] bg-[#fffdf6] text-[#8a6100]" },
  "encerrado-prova-futura": { label: "Inscrições encerradas · prova a caminho", className: "border-[#c9d4e8] bg-[#eef2fa] text-[#14213D]" },
  encerrado: { label: "Encerrado", className: "border-slate-200 bg-slate-100 text-slate-500" },
};

function prazoTexto(item: CatalogoConcurso, hoje: Date): string {
  const status = statusPorData(item, hoje);
  const dias = diasRestantes(item, hoje);
  const prova = diasParaProva(item, hoje);
  if (status === "em-breve") {
    return item.inscricoesInicio
      ? `Inscrições de ${formatarData(item.inscricoesInicio)} até ${formatarData(item.inscricoesAte)} — já dá pra começar a estudar.`
      : `Inscrições em breve, até ${formatarData(item.inscricoesAte)} — já dá pra começar a estudar.`;
  }
  if (status === "ultimo-dia") return `Inscrições só até hoje (${formatarData(item.inscricoesAte)}). Se for o seu, não deixa pra amanhã!`;
  if (estaAberto(status)) {
    return `Inscrições até ${formatarData(item.inscricoesAte)} — ${dias === 1 ? "falta 1 dia" : `faltam ${dias} dias`}.`;
  }
  if (status === "encerrado-prova-futura" && prova !== null) {
    return `Inscrições encerradas em ${formatarData(item.inscricoesAte)}. Prova ${prova === 0 ? "é hoje" : prova === 1 ? "amanhã" : `em ${prova} dias`} (${item.provaData ? formatarData(item.provaData) : ""}).`;
  }
  return `Inscrições encerradas em ${formatarData(item.inscricoesAte)}.`;
}

const inputClass =
  "w-full rounded-xl border border-[#d7eae6] bg-white px-3 py-2.5 text-sm text-[#14213D] outline-none focus:border-[#0E7C66]";
const labelClass = "mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500";

type FormState = {
  orgao: string;
  cargo: string;
  banca: string;
  vagas: string;
  salarioMin: string;
  salarioMax: string;
  uf: string;
  area: string;
  inscricoesAte: string;
  provaData: string;
  fonteUrl: string;
};

const emptyForm: FormState = {
  orgao: "",
  cargo: "",
  banca: "",
  vagas: "",
  salarioMin: "",
  salarioMax: "",
  uf: "nacional",
  area: "",
  inscricoesAte: "",
  provaData: "",
  fonteUrl: "",
};

type RespostaApi = {
  fonte: string;
  fonteUrl?: string;
  dataAtual?: string;
  totalEncontrado: number;
  mostrando: number;
  itens: CatalogoConcurso[];
};

export default function Descobrir({
  currentName,
  onEstudar,
  preset,
}: {
  currentName: string;
  onEstudar: (item: CatalogoConcurso) => void;
  preset?: DescobrirPreset;
}) {
  const [hoje] = useState(() => new Date());
  const [busca, setBusca] = useState("");
  const [modoBusca, setModoBusca] = useState<"termo" | "cargo">("termo");
  const [regiao, setRegiao] = useState(preset?.regiao ?? "todas");
  const [area, setArea] = useState(preset?.area ?? "todas");
  const [uf, setUf] = useState("todas");
  const [status, setStatus] = useState("abertos");
  const [aoVivo, setAoVivo] = useState<RespostaApi | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [fallback, setFallback] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [salarioMinimo, setSalarioMinimo] = useState(0);
  const [ordenacao, setOrdenacao] = useState<OrdenacaoCatalogo>("prazo");
  const [somenteFavoritos, setSomenteFavoritos] = useState(false);
  const [favoritos, setFavoritos] = useState<string[]>(() => loadJSON<string[]>(scopedKey(FAVORITOS_KEY), []));
  const [locais, setLocais] = useState<CatalogoConcurso[]>(() => loadJSON<CatalogoConcurso[]>(scopedKey(LOCAL_KEY), []));
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState<{ id: string; tipo: "estudar" | "remover" } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formErro, setFormErro] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Busca viva na PCI (via /api/concursos): região, termo/cargo e UF vão
  // para a API; área/situação/salário filtram aqui sobre o retorno (30).
  // Educação usa a listagem de professores da fonte quando não há busca.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setCarregando(true);
      const params = new URLSearchParams();
      const texto = busca.trim();
      if (texto.length >= 2) params.set(modoBusca, texto);
      else if (regiao !== "todas" && regiao !== "nacional") params.set("regiao", regiao);
      if (uf !== "todas" && uf !== "nacional") params.set("uf", uf);
      if (texto.length < 2 && area === "educação") params.set("professores", "1");
      try {
        const res = await fetch(`/api/concursos?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as RespostaApi;
        setAoVivo(data);
        setFallback(false);
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        // Fonte fora do ar: catálogo curado local, com aviso na tela.
        setAoVivo(null);
        setFallback(true);
      } finally {
        if (!controller.signal.aborted) setCarregando(false);
      }
    }, 500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [busca, modoBusca, regiao, uf, area, tentativa]);

  // Base viva (ou seed no fallback) + itens locais + favoritos do seed
  // que não vieram nos 30 atuais. Local sobrescreve pelo mesmo id.
  const itens = useMemo(() => {
    const base = aoVivo ? aoVivo.itens : catalogoSeed;
    const porId = new Map(base.map((item) => [item.id, item]));
    if (aoVivo) {
      for (const item of catalogoSeed) {
        if (favoritos.includes(item.id) && !porId.has(item.id)) porId.set(item.id, item);
      }
    }
    for (const item of locais) porId.set(item.id, item);
    return [...porId.values()];
  }, [aoVivo, locais, favoritos]);

  const areas = AREAS_ATUACAO;
  const ufs = [...UFS, "nacional"];
  const favoritosSet = useMemo(() => new Set(favoritos), [favoritos]);

  const visiveis = useMemo(
    () =>
      ordenarCatalogo(
        filtrarCatalogo(
          itens,
          {
            // Ao vivo, termo/cargo já foi para a API; no fallback, filtra aqui.
            busca: fallback ? busca : "",
            area,
            uf,
            regiao,
            status,
            salarioMinimo,
            somenteFavoritos,
            favoritos: favoritosSet,
          },
          hoje,
        ),
        ordenacao,
        hoje,
      ),
    [itens, busca, fallback, area, uf, regiao, status, salarioMinimo, somenteFavoritos, favoritosSet, ordenacao, hoje],
  );

  const abertos = itens.filter((i) => estaAberto(statusPorData(i, hoje))).length;
  const encerrando = itens.filter((i) => {
    const s = statusPorData(i, hoje);
    return s === "ultimo-dia" || s === "encerrando";
  }).length;
  const desatualizado = catalogoDesatualizado(CATALOGO_ATUALIZADO_EM, hoje);

  function toggleFavorito(id: string) {
    const next = favoritosSet.has(id) ? favoritos.filter((f) => f !== id) : [...favoritos, id];
    setFavoritos(next);
    saveJSON(scopedKey(FAVORITOS_KEY), next);
  }

  function persistLocais(next: CatalogoConcurso[]) {
    setLocais(next);
    saveJSON(scopedKey(LOCAL_KEY), next);
  }

  function adicionarConcurso() {
    const salarioMax = parseMoney(form.salarioMax);
    const salarioMin = form.salarioMin.trim() ? parseMoney(form.salarioMin) : undefined;
    const vagas = form.vagas.trim() ? Number(form.vagas) : null;
    if (!form.orgao.trim()) return setFormErro("Conta pra gente qual é o órgão.");
    if (!Number.isFinite(salarioMax) || salarioMax <= 0)
      return setFormErro("Informe o salário (o maior valor, se for faixa). Ex.: 5.482,51");
    if (salarioMin !== undefined && (!Number.isFinite(salarioMin) || salarioMin <= 0 || salarioMin > salarioMax))
      return setFormErro("O salário inicial precisa ser menor ou igual ao maior valor.");
    if (vagas !== null && (!Number.isFinite(vagas) || vagas < 0))
      return setFormErro("Vagas precisa ser um número (ou deixe vazio para “ver edital”).");
    if (!form.inscricoesAte) return setFormErro("Informe até quando vão as inscrições.");

    const item: CatalogoConcurso = {
      id: uid("catalogo"),
      orgao: form.orgao.trim(),
      cargo: form.cargo.trim() || undefined,
      banca: form.banca.trim() || undefined,
      vagas: vagas === null ? null : Math.round(vagas),
      salarioMin,
      salarioMax,
      uf: form.uf.trim() || "nacional",
      area: form.area.trim() || "administrativa",
      inscricoesAte: form.inscricoesAte,
      provaData: form.provaData || undefined,
      fonteUrl: form.fonteUrl.trim(),
      atualizadoEm: hojeISO(),
      origem: "voce",
    };
    persistLocais([item, ...locais]);
    setForm(emptyForm);
    setFormErro(null);
    setShowForm(false);
    setStatus("todos");
    setMensagem(`“${item.orgao}” entrou no seu catálogo. Boa sorte!`);
  }

  function removerLocal(id: string) {
    persistLocais(locais.filter((i) => i.id !== id));
    setConfirmando(null);
    setMensagem("Concurso removido do seu catálogo.");
  }

  function exportar() {
    const blob = new Blob([exportarCatalogoJSON(locais, hojeISO())], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "facilita-concursos-catalogo.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importar(file: File) {
    try {
      const importados = parseCatalogoJSON(await file.text()).map((item) => ({
        ...item,
        origem: "voce" as const,
      }));
      const porId = new Map(locais.map((i) => [i.id, i]));
      for (const item of importados) porId.set(item.id, item);
      persistLocais([...porId.values()]);
      setStatus("todos");
      setMensagem(`${importados.length} concurso(s) importado(s) para o seu catálogo.`);
    } catch (error) {
      setMensagem(error instanceof Error ? error.message : "Não consegui importar esse arquivo.");
    }
  }

  function limparFiltros() {
    setBusca("");
    setRegiao("todas");
    setArea("todas");
    setUf("todas");
    setStatus("abertos");
    setSalarioMinimo(0);
    setSomenteFavoritos(false);
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#14213D]">Descobrir concursos</h2>
            <p className="mt-1 text-sm text-slate-600">
              {carregando
                ? "Buscando concursos atualizados…"
                : aoVivo
                  ? `${aoVivo.totalEncontrado.toLocaleString("pt-BR")} concurso(s) encontrado(s)${regiao !== "todas" ? ` — ${REGIOES.find((r) => r.id === regiao)?.label ?? regiao}` : " no Brasil"} · mostrando ${aoVivo.mostrando} (a fonte devolve 30 por consulta; refine por região, UF, área ou cargo)`
                  : `${abertos} com inscrições abertas no catálogo local`}
              {encerrando > 0 ? ` · ${encerrando} encerrando em até 7 dias` : ""}
              {favoritos.length > 0 ? ` · ${favoritos.length} favorito(s)` : ""}. Achou o seu?
              Toque em <strong>Estudar para este</strong> e a gente monta o plano a partir do edital.
            </p>
          </div>
          {fallback && desatualizado && (
            <span className="rounded-full border border-[#f0d48a] bg-[#fff7dd] px-3 py-1 text-xs font-semibold text-[#8a6100]">
              Catálogo local pode estar desatualizado
            </span>
          )}
        </div>
        {fallback ? (
          <p className="mt-3 rounded-xl border border-[#f0d48a] bg-[#fff7dd] px-4 py-3 text-sm text-[#5c4700]">
            Não consegui falar com a fonte viva agora — você está vendo o{" "}
            <strong>catálogo curado local</strong> (curadoria de {formatarData(CATALOGO_ATUALIZADO_EM)}).{" "}
            <button onClick={() => setTentativa((t) => t + 1)} className="font-semibold underline underline-offset-2">
              Tentar de novo
            </button>
          </p>
        ) : (
          <p className="mt-3 rounded-xl bg-[#E6F4F1] px-4 py-3 text-sm text-[#0f5f50]">
            Concursos da base da{" "}
            {aoVivo?.fonteUrl ? (
              <a href={aoVivo.fonteUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
                PCI Concursos ↗
              </a>
            ) : (
              <strong>PCI Concursos</strong>
            )}
            {aoVivo?.dataAtual ? ` (atualizada em ${aoVivo.dataAtual})` : ""}, que eles atualizam
            diariamente. Prazos e valores mudam — confira sempre o{" "}
            <strong>edital oficial na banca</strong> antes de se inscrever. Nada aqui promete
            aprovação: o que a gente promete é caminho claro e constância.
          </p>
        )}
        {mensagem && (
          <p className="mt-3 rounded-xl border border-[#bfe3d9] bg-[#ecf8f4] px-4 py-3 text-sm text-[#0f5f50]">
            {mensagem}
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
          <div className="col-span-2 lg:col-span-1">
            <label className={labelClass} htmlFor="descobrir-busca">Buscar</label>
            <div className="flex gap-2">
              <input
                id="descobrir-busca"
                className={inputClass}
                placeholder={modoBusca === "cargo" ? "Ex.: professor, policial…" : "Órgão ou palavra-chave…"}
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
              <select
                aria-label="Buscar por palavra-chave ou por cargo"
                className="w-32 shrink-0 rounded-xl border border-[#d7eae6] bg-white px-2 py-2.5 text-sm text-[#14213D] outline-none focus:border-[#0E7C66]"
                value={modoBusca}
                onChange={(e) => setModoBusca(e.target.value as "termo" | "cargo")}
              >
                <option value="termo">Palavra-chave</option>
                <option value="cargo">Cargo</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="descobrir-regiao">Região</label>
            <select id="descobrir-regiao" className={inputClass} value={regiao} onChange={(e) => setRegiao(e.target.value)}>
              <option value="todas">Todo o Brasil</option>
              {REGIOES.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="descobrir-area">Área de atuação</label>
            <select id="descobrir-area" className={inputClass} value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="todas">Todas as áreas</option>
              {areas.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="descobrir-uf">UF</label>
            <select id="descobrir-uf" className={inputClass} value={uf} onChange={(e) => setUf(e.target.value)}>
              <option value="todas">Todo o Brasil</option>
              {ufs.map((u) => (
                <option key={u} value={u}>{u === "nacional" ? "Nacional" : u}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="descobrir-status">Situação</label>
            <select id="descobrir-status" className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="abertos">Inscrições abertas</option>
              <option value="em-breve">Inscrições em breve</option>
              <option value="ultimo-dia">Último dia</option>
              <option value="encerrando">Encerrando (até 7 dias)</option>
              <option value="encerrado-prova-futura">Encerradas, prova a caminho</option>
              <option value="todos">Todos</option>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="descobrir-salario">Salário de pelo menos</label>
            <select
              id="descobrir-salario"
              className={inputClass}
              value={salarioMinimo}
              onChange={(e) => setSalarioMinimo(Number(e.target.value))}
            >
              <option value={0}>Qualquer valor</option>
              <option value={3000}>R$ 3 mil</option>
              <option value={5000}>R$ 5 mil</option>
              <option value={8000}>R$ 8 mil</option>
              <option value={12000}>R$ 12 mil</option>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="descobrir-ordem">Ordenar por</label>
            <select
              id="descobrir-ordem"
              className={inputClass}
              value={ordenacao}
              onChange={(e) => setOrdenacao(e.target.value as OrdenacaoCatalogo)}
            >
              <option value="prazo">Prazo de inscrição</option>
              <option value="prova">Data da prova</option>
              <option value="salario">Maior salário</option>
              <option value="vagas">Mais vagas</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={() => setSomenteFavoritos((v) => !v)}
            aria-pressed={somenteFavoritos}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${somenteFavoritos ? "bg-[#FFC53D] text-[#14213D]" : "border border-[#d7eae6] bg-white text-[#14213D] hover:bg-[#f2faf8]"}`}
          >
            ★ Só favoritos
          </button>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-sm font-semibold text-[#14213D] hover:bg-[#f2faf8]"
          >
            + Adicionar concurso
          </button>
          <button
            onClick={exportar}
            disabled={locais.length === 0}
            title={locais.length === 0 ? "Adicione um concurso primeiro para exportar" : undefined}
            className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-sm font-semibold text-[#14213D] hover:bg-[#f2faf8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Exportar meu catálogo (JSON)
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-sm font-semibold text-[#14213D] hover:bg-[#f2faf8]"
          >
            Importar JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importar(file);
              e.target.value = "";
            }}
          />
        </div>

        {showForm && (
          <div className="mt-4 rounded-2xl border border-[#d7eae6] bg-[#f7fcfb] p-4">
            <h3 className="font-semibold text-[#14213D]">Adicionar concurso ao seu catálogo</h3>
            <p className="mt-1 text-sm text-slate-600">
              Fica salvo neste aparelho, marcado como adicionado por você. Dá para exportar em JSON
              e levar para outro lugar.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className={labelClass} htmlFor="form-orgao">Órgão *</label>
                <input id="form-orgao" className={inputClass} value={form.orgao} onChange={(e) => setForm({ ...form, orgao: e.target.value })} placeholder="Ex.: Prefeitura de Maricá" />
              </div>
              <div>
                <label className={labelClass} htmlFor="form-cargo">Cargo</label>
                <input id="form-cargo" className={inputClass} value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} />
              </div>
              <div>
                <label className={labelClass} htmlFor="form-banca">Banca</label>
                <input id="form-banca" className={inputClass} value={form.banca} onChange={(e) => setForm({ ...form, banca: e.target.value })} placeholder="Ex.: FGV, Cebraspe…" />
              </div>
              <div>
                <label className={labelClass} htmlFor="form-vagas">Vagas (vazio = ver edital)</label>
                <input id="form-vagas" className={inputClass} inputMode="numeric" value={form.vagas} onChange={(e) => setForm({ ...form, vagas: e.target.value })} />
              </div>
              <div>
                <label className={labelClass} htmlFor="form-salario-min">Salário inicial (R$)</label>
                <input id="form-salario-min" className={inputClass} inputMode="decimal" value={form.salarioMin} onChange={(e) => setForm({ ...form, salarioMin: e.target.value })} placeholder="Ex.: 2.500,00" />
              </div>
              <div>
                <label className={labelClass} htmlFor="form-salario-max">Salário maior valor (R$) *</label>
                <input id="form-salario-max" className={inputClass} inputMode="decimal" value={form.salarioMax} onChange={(e) => setForm({ ...form, salarioMax: e.target.value })} placeholder="Ex.: 5.482,51" />
              </div>
              <div>
                <label className={labelClass} htmlFor="form-uf">UF (ou nacional)</label>
                <input id="form-uf" className={inputClass} value={form.uf} onChange={(e) => setForm({ ...form, uf: e.target.value })} />
              </div>
              <div>
                <label className={labelClass} htmlFor="form-area">Área</label>
                <input id="form-area" className={inputClass} list="descobrir-areas" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="Ex.: policial, educação…" />
                <datalist id="descobrir-areas">
                  {areas.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className={labelClass} htmlFor="form-inscricoes">Inscrições até *</label>
                <input id="form-inscricoes" type="date" className={inputClass} value={form.inscricoesAte} onChange={(e) => setForm({ ...form, inscricoesAte: e.target.value })} />
              </div>
              <div>
                <label className={labelClass} htmlFor="form-prova">Data da prova</label>
                <input id="form-prova" type="date" className={inputClass} value={form.provaData} onChange={(e) => setForm({ ...form, provaData: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="form-fonte">Link da fonte/edital</label>
                <input id="form-fonte" className={inputClass} value={form.fonteUrl} onChange={(e) => setForm({ ...form, fonteUrl: e.target.value })} placeholder="https://…" />
              </div>
            </div>
            {formErro && <p className="mt-3 text-sm font-medium text-[#b23a26]">{formErro}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={adicionarConcurso} className="rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]">
                Salvar no meu catálogo
              </button>
              <button onClick={() => setShowForm(false)} className="rounded-full border border-[#d7eae6] bg-white px-5 py-2.5 text-sm font-semibold text-[#14213D]">
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>

      <p className="text-sm text-slate-600">
        {carregando ? "Carregando concursos…" : `${visiveis.length} concurso(s) nessa busca.`}
      </p>

      {carregando && visiveis.length === 0 ? (
        <section className="rounded-2xl border border-[#d7eae6] bg-white p-8 text-center shadow-sm">
          <p className="font-semibold text-[#14213D]">Buscando na PCI Concursos…</p>
          <p className="mt-1 text-sm text-slate-600">Um instante — trazendo os concursos mais recentes.</p>
        </section>
      ) : visiveis.length === 0 ? (
        <section className="rounded-2xl border border-[#d7eae6] bg-white p-8 text-center shadow-sm">
          <p className="font-semibold text-[#14213D]">Nenhum concurso bateu com esses filtros.</p>
          <p className="mt-1 text-sm text-slate-600">
            Tenta afrouxar um filtro — ou adiciona o concurso que você está de olho no seu catálogo.
          </p>
          <button onClick={limparFiltros} className="mt-4 rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]">
            Limpar filtros
          </button>
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-2">
          {visiveis.map((item) => {
            const statusItem = statusPorData(item, hoje);
            const info = statusInfo[statusItem];
            const favorito = favoritosSet.has(item.id);
            const expandido = expandidoId === item.id;
            const confirmandoEste = confirmando?.id === item.id ? confirmando.tipo : null;
            return (
              <article key={item.id} className="flex flex-col rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold leading-snug text-[#14213D]">{item.orgao}</h3>
                    {item.cargo && <p className="mt-0.5 text-sm text-slate-600">{item.cargo}</p>}
                  </div>
                  <button
                    onClick={() => toggleFavorito(item.id)}
                    aria-pressed={favorito}
                    aria-label={favorito ? "Tirar dos favoritos" : "Favoritar"}
                    title={favorito ? "Tirar dos favoritos" : "Favoritar"}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-lg leading-none transition ${favorito ? "border-[#FFC53D] bg-[#fff7dd] text-[#b8860b]" : "border-[#d7eae6] bg-white text-slate-400 hover:text-[#b8860b]"}`}
                  >
                    {favorito ? "★" : "☆"}
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${info.className}`}>
                    {info.label}
                  </span>
                  {item.origem === "voce" && (
                    <span className="rounded-full border border-[#d7eae6] bg-[#E6F4F1] px-3 py-1 text-xs font-semibold text-[#0f5f50]">
                      Adicionado por você
                    </span>
                  )}
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-slate-500">Salário</dt>
                    <dd className="font-semibold text-[#14213D]">{formatarSalario(item)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-slate-500">Vagas</dt>
                    <dd className="font-semibold text-[#14213D]">{formatarVagas(item)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-slate-500">Banca</dt>
                    <dd className="font-medium text-[#14213D]">{item.banca ?? "ver na fonte"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-slate-500">Prova</dt>
                    <dd className="font-medium text-[#14213D]">
                      {item.provaData ? formatarData(item.provaData) : "a definir"}
                    </dd>
                  </div>
                </dl>

                <p className={`mt-3 text-sm ${statusItem === "ultimo-dia" ? "font-semibold text-[#b23a26]" : "text-slate-600"}`}>
                  {prazoTexto(item, hoje)}
                </p>

                {expandido && (
                  <div className="mt-3 space-y-1 rounded-xl bg-[#f7fcfb] px-4 py-3 text-sm text-slate-600">
                    <p><strong className="text-[#14213D]">Área:</strong> {item.area}{item.origem === "pci" ? " (inferida do título/cargos)" : ""}</p>
                    <p><strong className="text-[#14213D]">Onde:</strong> {item.uf === "nacional" ? "Nacional" : item.uf}{item.regiao ? ` · ${REGIOES.find((r) => r.id === item.regiao)?.label ?? item.regiao}` : ""}</p>
                    {item.formacao && (
                      <p><strong className="text-[#14213D]">Formação:</strong> {item.formacao}</p>
                    )}
                    {item.cargos && item.cargos.length > 0 && (
                      <p>
                        <strong className="text-[#14213D]">Cargos{item.cargosTotal ? ` (${item.cargosTotal})` : ""}:</strong>{" "}
                        {item.cargos.join(", ")}
                        {item.cargosTotal && item.cargosTotal > item.cargos.length ? "…" : ""}
                      </p>
                    )}
                    {item.inscricoesInicio && (
                      <p><strong className="text-[#14213D]">Inscrições a partir de:</strong> {formatarData(item.inscricoesInicio)}</p>
                    )}
                    <p><strong className="text-[#14213D]">Inscrições até:</strong> {formatarData(item.inscricoesAte)}</p>
                    {item.provaData && (
                      <p>
                        <strong className="text-[#14213D]">Prova:</strong> {formatarData(item.provaData)}
                        {(() => {
                          const d = diasParaProva(item, hoje);
                          return d !== null && d >= 0 ? ` (${d === 0 ? "hoje" : d === 1 ? "amanhã" : `em ${d} dias`})` : "";
                        })()}
                      </p>
                    )}
                    <p>
                      <strong className="text-[#14213D]">Registro:</strong>{" "}
                      {item.origem === "voce"
                        ? "adicionado por você"
                        : item.origem === "pci"
                          ? "PCI Concursos"
                          : "curadoria"}{" "}
                      em {formatarData(item.atualizadoEm)}
                    </p>
                    <p>Taxa, banca e o resto das regras estão no edital oficial — confira na banca.</p>
                  </div>
                )}

                {confirmandoEste === "estudar" && (
                  <div className="mt-3 rounded-xl border border-[#f0d48a] bg-[#fff7dd] px-4 py-3 text-sm text-[#5c4700]">
                    <p>
                      Hoje o app guarda <strong>um concurso ativo</strong> (“{currentName}”). Estudar
                      para este cria um esqueleto novo (ainda sem matérias) e te leva para{" "}
                      <strong>Jogar edital</strong> para completar com o PDF. Ao aplicar o edital,
                      questões de matérias com o mesmo nome são mantidas — e suas respostas e
                      histórico <strong>não são apagados</strong>.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        onClick={() => {
                          setConfirmando(null);
                          onEstudar(item);
                        }}
                        className="rounded-full bg-[#0E7C66] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a6654]"
                      >
                        Confirmar e ir para o edital
                      </button>
                      <button onClick={() => setConfirmando(null)} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-sm font-semibold text-[#14213D]">
                        Ainda não
                      </button>
                    </div>
                  </div>
                )}

                {confirmandoEste === "remover" && (
                  <div className="mt-3 rounded-xl border border-[#ffc9c0] bg-[#fff0ec] px-4 py-3 text-sm text-[#7a2a1b]">
                    <p>Remover “{item.orgao}” do seu catálogo?</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button onClick={() => removerLocal(item.id)} className="rounded-full bg-[#c93a26] px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
                        Remover
                      </button>
                      <button onClick={() => setConfirmando(null)} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-sm font-semibold text-[#14213D]">
                        Manter
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <button
                    onClick={() => setConfirmando({ id: item.id, tipo: "estudar" })}
                    className="rounded-full bg-[#0E7C66] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a6654]"
                  >
                    Estudar para este
                  </button>
                  {item.fonteUrl && (
                    <a
                      href={item.fonteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-sm font-semibold text-[#14213D] hover:bg-[#f2faf8]"
                    >
                      {item.origem === "pci" ? "Ver na PCI ↗" : "Ver na fonte ↗"}
                    </a>
                  )}
                  <button
                    onClick={() => setExpandidoId(expandido ? null : item.id)}
                    aria-expanded={expandido}
                    className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-sm font-semibold text-[#14213D] hover:bg-[#f2faf8]"
                  >
                    {expandido ? "Menos detalhes" : "Detalhes"}
                  </button>
                  {item.origem === "voce" && (
                    <button
                      onClick={() => setConfirmando({ id: item.id, tipo: "remover" })}
                      className="rounded-full border border-[#ffc9c0] bg-white px-4 py-2 text-sm font-semibold text-[#b23a26] hover:bg-[#fff0ec]"
                    >
                      Remover
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
