"use client";

import { useRef, useState } from "react";
import { EDITAL_EXEMPLO } from "@/lib/edital-exemplo";
import { DEFAULT_QUESTION_COUNT, parseEditalText, type ParsedEdital } from "@/lib/edital-parser";
import { extractPdfText } from "@/lib/pdf-text";

type SubjectDraft = {
  name: string;
  questionCount: string;
  topicsText: string;
};

type Draft = {
  name: string;
  orgao: string;
  cargo: string;
  banca: string;
  ano: string;
  /** Configuração da prova p/ o simulado fiel — sempre editável na revisão. */
  durationHours: string;
  durationMinutes: string;
  durationFound: boolean;
  examFormat: "multipla-escolha" | "certo-errado";
  penaltyPerError: "0" | "1";
  subjects: SubjectDraft[];
};

function toDraft(parsed: ParsedEdital): Draft {
  const duration = parsed.examDurationMinutes ?? 240; // padrão editável: 4h
  // Sugestão (não fato): Cebraspe costuma ser certo/errado com um erro
  // anulando um acerto. Se o texto declarou formato/penalidade, vale o texto.
  const cebraspe = /cebraspe|cespe/i.test(parsed.banca ?? "");
  const examFormat = parsed.examFormat ?? (cebraspe ? "certo-errado" : "multipla-escolha");
  const penaltyPerError =
    parsed.penaltyPerError ?? (examFormat === "certo-errado" ? 1 : 0);
  return {
    name: parsed.name ?? "",
    orgao: parsed.orgao ?? "",
    cargo: parsed.cargo ?? "",
    banca: parsed.banca ?? "",
    ano: parsed.ano ? String(parsed.ano) : "",
    durationHours: String(Math.floor(duration / 60)),
    durationMinutes: String(duration % 60),
    durationFound: parsed.examDurationMinutes !== undefined,
    examFormat,
    penaltyPerError: penaltyPerError === 1 ? "1" : "0",
    subjects: parsed.subjects.map((s) => ({
      name: s.name,
      questionCount: String(s.examQuestionCount),
      topicsText: s.topics.join("\n"),
    })),
  };
}

const inputClass =
  "w-full rounded-xl border border-[#d7eae6] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0E7C66]";
const labelClass = "mb-1 block text-sm font-medium text-slate-700";

export default function EditalImport({
  currentName,
  onApply,
}: {
  currentName: string;
  onApply: (parsed: ParsedEdital) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pastedText, setPastedText] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  function parseAndReview(text: string, source: string) {
    const parsed = parseEditalText(text);
    if (parsed.subjects.length === 0) {
      setError(
        "Não achei matérias nesse texto. Confira se é o edital completo (com o conteúdo programático) ou cole o texto manualmente abaixo — e você também pode montar as matérias na revisão.",
      );
      setShowPaste(true);
      setDraft(toDraft({ ...parsed, subjects: [{ name: "", examQuestionCount: DEFAULT_QUESTION_COUNT, topics: [] }] }));
      setSourceLabel(source);
      return;
    }
    setError(null);
    setSourceLabel(source);
    setDraft(toDraft(parsed));
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const text = await extractPdfText(file);
      if (text.replace(/\s/g, "").length < 200) {
        setError(
          "Esse PDF parece ser escaneado (imagem, sem texto selecionável), então não consegui ler o conteúdo. Cole o texto do edital na caixa abaixo que eu uso o mesmo caminho.",
        );
        setShowPaste(true);
        return;
      }
      parseAndReview(text, file.name);
    } catch {
      setError(
        "Não consegui abrir esse PDF no navegador. Tente outro arquivo ou cole o texto do edital na caixa abaixo.",
      );
      setShowPaste(true);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function updateSubject(index: number, patch: Partial<SubjectDraft>) {
    setDraft((prev) =>
      prev
        ? { ...prev, subjects: prev.subjects.map((s, i) => (i === index ? { ...s, ...patch } : s)) }
        : prev,
    );
  }

  function apply() {
    if (!draft) return;
    const subjects = draft.subjects
      .map((s) => ({
        name: s.name.trim(),
        examQuestionCount: Math.min(200, Math.max(1, Number(s.questionCount) || DEFAULT_QUESTION_COUNT)),
        topics: s.topicsText.split("\n").map((t) => t.trim()).filter(Boolean),
      }))
      .filter((s) => s.name.length > 0);
    if (subjects.length === 0) {
      setError("Dê um nome a pelo menos uma matéria antes de aplicar.");
      return;
    }
    const ano = Number(draft.ano);
    const durationTotal =
      (Number(draft.durationHours) || 0) * 60 + (Number(draft.durationMinutes) || 0);
    onApply({
      name: draft.name.trim() || undefined,
      orgao: draft.orgao.trim() || undefined,
      cargo: draft.cargo.trim() || undefined,
      banca: draft.banca.trim() || undefined,
      ano: Number.isFinite(ano) && ano >= 2020 && ano <= 2035 ? ano : undefined,
      subjects,
      examDurationMinutes: Math.min(720, Math.max(30, durationTotal || 240)),
      examFormat: draft.examFormat,
      penaltyPerError: draft.penaltyPerError === "1" ? 1 : 0,
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-[#14213D]">Jogar o edital 📄</h2>
        <p className="mt-1 text-sm text-slate-600">
          Suba o PDF do edital e eu monto as matérias e os tópicos para você revisar.
          A leitura acontece <strong>só no seu navegador</strong> — o arquivo não é enviado para lugar nenhum.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="cursor-pointer rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654]">
            {busy ? "Lendo o PDF…" : "Escolher PDF do edital"}
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              disabled={busy}
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </label>
          <button
            type="button"
            onClick={() => parseAndReview(EDITAL_EXEMPLO, "edital de exemplo")}
            className="rounded-full border border-[#d7eae6] bg-white px-5 py-3 text-sm font-semibold text-[#14213D] hover:bg-[#f7fcfb]"
          >
            Testar com edital de exemplo
          </button>
          <button
            type="button"
            onClick={() => setShowPaste((v) => !v)}
            className="rounded-full border border-[#d7eae6] bg-white px-5 py-3 text-sm font-semibold text-[#14213D] hover:bg-[#f7fcfb]"
          >
            Colar o texto do edital
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-[#f0dfb7] bg-[#FFF9E8] px-4 py-3 text-sm text-[#7a5b00]">
            {error}
          </div>
        )}

        {showPaste && (
          <div className="mt-4">
            <label className={labelClass} htmlFor="edital-texto">
              Texto do edital (cole aqui, incluindo o conteúdo programático)
            </label>
            <textarea
              id="edital-texto"
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={10}
              placeholder="Cole aqui o texto do edital…"
              className={inputClass}
            />
            <button
              type="button"
              disabled={pastedText.trim().length < 50}
              onClick={() => parseAndReview(pastedText, "texto colado")}
              className="mt-3 rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Ler esse texto
            </button>
          </div>
        )}
      </section>

      {draft && (
        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-[#14213D]">Revisar antes de aplicar ✏️</h2>
          <p className="mt-1 text-sm text-slate-600">
            Li {sourceLabel ? <strong>{sourceLabel}</strong> : "o edital"} e achei o que está abaixo.
            A leitura é automática e pode errar — corrija o que precisar. Campo vazio é campo que não achei, não chute meu.
          </p>
          <div className="mt-3 rounded-xl border border-[#f0dfb7] bg-[#FFF9E8] px-4 py-3 text-sm text-[#7a5b00]">
            ⚠️ Aplicar <strong>substitui o edital atual</strong> ({currentName}). Suas questões existentes
            são mantidas apenas nas matérias com o mesmo nome; seu histórico de respostas e simulados não é apagado.
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="block md:col-span-2">
              <span className={labelClass}>Nome do concurso</span>
              <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputClass} placeholder="Ex.: PM-SP — Soldado" />
            </label>
            <label className="block">
              <span className={labelClass}>Órgão</span>
              <input value={draft.orgao} onChange={(e) => setDraft({ ...draft, orgao: e.target.value })} className={inputClass} />
            </label>
            <label className="block">
              <span className={labelClass}>Cargo</span>
              <input value={draft.cargo} onChange={(e) => setDraft({ ...draft, cargo: e.target.value })} className={inputClass} />
            </label>
            <label className="block">
              <span className={labelClass}>Banca</span>
              <input value={draft.banca} onChange={(e) => setDraft({ ...draft, banca: e.target.value })} className={inputClass} placeholder="Ex.: FGV, Cebraspe, Vunesp…" />
            </label>
            <label className="block">
              <span className={labelClass}>Ano</span>
              <input value={draft.ano} onChange={(e) => setDraft({ ...draft, ano: e.target.value })} inputMode="numeric" className={inputClass} placeholder="2026" />
            </label>
          </div>

          <div className="mt-4 rounded-2xl border border-[#d7eae6] bg-[#f7fcfb] p-4">
            <p className="text-sm font-semibold text-[#14213D]">Configuração da prova (simulado fiel)</p>
            <p className="mt-1 text-xs text-slate-500">
              {draft.durationFound
                ? "Achei a duração no texto do edital — confira se está certa."
                : "Não achei a duração no texto, então deixei o padrão de 4h — ajuste para o tempo real da sua prova."}{" "}
              Formato e penalidade são sugestão pela banca/texto; confirme no edital.
            </p>
            <div className="mt-3 grid gap-4 md:grid-cols-4">
              <label className="block">
                <span className={labelClass}>Duração — horas</span>
                <input value={draft.durationHours} onChange={(e) => setDraft({ ...draft, durationHours: e.target.value })} inputMode="numeric" className={inputClass} placeholder="4" />
              </label>
              <label className="block">
                <span className={labelClass}>Duração — minutos</span>
                <input value={draft.durationMinutes} onChange={(e) => setDraft({ ...draft, durationMinutes: e.target.value })} inputMode="numeric" className={inputClass} placeholder="0" />
              </label>
              <label className="block">
                <span className={labelClass}>Formato</span>
                <select
                  value={draft.examFormat}
                  onChange={(e) => {
                    const examFormat = e.target.value as Draft["examFormat"];
                    setDraft({
                      ...draft,
                      examFormat,
                      penaltyPerError: examFormat === "certo-errado" ? "1" : "0",
                    });
                  }}
                  className={inputClass}
                >
                  <option value="multipla-escolha">Múltipla escolha (A–E)</option>
                  <option value="certo-errado">Certo ou errado</option>
                </select>
              </label>
              <label className="block">
                <span className={labelClass}>Penalidade por erro</span>
                <select
                  value={draft.penaltyPerError}
                  onChange={(e) => setDraft({ ...draft, penaltyPerError: e.target.value as Draft["penaltyPerError"] })}
                  className={inputClass}
                >
                  <option value="0">Sem penalidade</option>
                  <option value="1">Um erro anula um acerto</option>
                </select>
              </label>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            {draft.subjects.map((subject, index) => (
              <div key={index} className="rounded-2xl border border-[#d7eae6] bg-[#f7fcfb] p-4">
                <div className="flex flex-wrap items-end gap-3">
                  <label className="min-w-48 flex-1">
                    <span className={labelClass}>Matéria</span>
                    <input value={subject.name} onChange={(e) => updateSubject(index, { name: e.target.value })} className={inputClass} placeholder="Nome da matéria" />
                  </label>
                  <label className="w-32">
                    <span className={labelClass}>Questões na prova</span>
                    <input value={subject.questionCount} onChange={(e) => updateSubject(index, { questionCount: e.target.value })} inputMode="numeric" className={inputClass} />
                  </label>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, subjects: draft.subjects.filter((_, i) => i !== index) })}
                    className="rounded-full border border-[#e7caca] bg-white px-4 py-2.5 text-sm font-semibold text-[#b44a3f] hover:bg-[#fff8f7]"
                  >
                    Remover
                  </button>
                </div>
                <label className="mt-3 block">
                  <span className={labelClass}>Tópicos (um por linha)</span>
                  <textarea
                    value={subject.topicsText}
                    onChange={(e) => updateSubject(index, { topicsText: e.target.value })}
                    rows={Math.min(8, Math.max(3, subject.topicsText.split("\n").length))}
                    className={inputClass}
                    placeholder={"Um tópico por linha"}
                  />
                </label>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  subjects: [...draft.subjects, { name: "", questionCount: String(DEFAULT_QUESTION_COUNT), topicsText: "" }],
                })
              }
              className="rounded-full border border-[#d7eae6] bg-white px-5 py-3 text-sm font-semibold text-[#14213D] hover:bg-[#f7fcfb]"
            >
              + Adicionar matéria
            </button>
            <button
              type="button"
              onClick={apply}
              className="rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654]"
            >
              Aplicar esse edital
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-full border border-[#d7eae6] bg-white px-5 py-3 text-sm font-semibold text-[#14213D] hover:bg-[#f7fcfb]"
            >
              Cancelar
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
