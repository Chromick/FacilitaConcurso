"use client";

import { REGIOES } from "@/lib/catalogo";

export type BoasVindasDestino = "importar" | "descobrir" | "explorar";
export type DescobrirPreset = { regiao?: string; area?: string };

const AREAS_RAPIDAS = ["policial", "saúde", "educação", "administrativa"];

/**
 * Apresentação rápida na primeira entrada de cada conta: o que é o
 * Facilita em 3 linhas e dois caminhos grandes — já tenho o edital
 * (PDF) ou quero descobrir concursos (com atalhos de região/área).
 */
export default function BoasVindas({
  userName,
  onEscolher,
}: {
  userName: string;
  onEscolher: (destino: BoasVindasDestino, preset?: DescobrirPreset) => void;
}) {
  const primeiroNome = userName.trim().split(/\s+/)[0] || userName;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E6F4F1] px-4 py-8 text-[#14213D]">
      <main className="w-full max-w-2xl rounded-3xl border border-[#d7eae6] bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#0E7C66]">
          Seu concurso, mais perto.
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
          Bem-vindo(a), {primeiroNome}! 👋
        </h1>

        <ul className="mt-5 space-y-2 text-sm text-slate-700 sm:text-base">
          <li>🔎 <strong>Descobre</strong> concursos abertos pelo Brasil, por região e área.</li>
          <li>📄 <strong>Lê o seu edital</strong> em PDF e monta matérias e tópicos pra você.</li>
          <li>🎯 <strong>Monta seu estudo diário</strong> — questão do dia, revisão do que você erra e simulado igual à prova.</li>
        </ul>
        <p className="mt-3 text-sm text-slate-500">
          Sem promessa milagrosa: caminho claro e constância, no seu ritmo.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <button
            onClick={() => onEscolher("importar")}
            className="rounded-2xl border-2 border-[#0E7C66] bg-[#F0FAF8] p-5 text-left transition hover:bg-[#E6F4F1]"
          >
            <span className="text-3xl" aria-hidden="true">📄</span>
            <span className="mt-2 block text-lg font-bold text-[#14213D]">Já tenho o edital</span>
            <span className="mt-1 block text-sm text-slate-600">
              Joga o PDF aqui e a gente monta seu plano de estudo a partir dele.
            </span>
          </button>

          <div className="rounded-2xl border-2 border-[#d7eae6] bg-white p-5">
            <button
              onClick={() => onEscolher("descobrir")}
              className="block w-full text-left"
            >
              <span className="text-3xl" aria-hidden="true">🔎</span>
              <span className="mt-2 block text-lg font-bold text-[#14213D]">Quero descobrir concursos</span>
              <span className="mt-1 block text-sm text-slate-600">
                Concursos abertos e a caminho, atualizados pela PCI Concursos.
              </span>
            </button>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {REGIOES.filter((r) => r.id !== "nacional").map((r) => (
                <button
                  key={r.id}
                  onClick={() => onEscolher("descobrir", { regiao: r.id })}
                  className="rounded-full border border-[#d7eae6] bg-white px-3 py-1 text-xs font-semibold text-[#0E7C66] transition hover:bg-[#f2faf8]"
                >
                  {r.label}
                </button>
              ))}
              {AREAS_RAPIDAS.map((area) => (
                <button
                  key={area}
                  onClick={() => onEscolher("descobrir", { area })}
                  className="rounded-full bg-[#E6F4F1] px-3 py-1 text-xs font-semibold capitalize text-[#0f5f50] transition hover:bg-[#d7eae6]"
                >
                  {area}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          onClick={() => onEscolher("explorar")}
          className="mt-6 text-sm font-semibold text-slate-500 underline-offset-4 transition hover:text-[#0E7C66] hover:underline"
        >
          Explorar por conta própria
        </button>
      </main>
    </div>
  );
}
