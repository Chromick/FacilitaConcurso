"use client";

import { useMemo, useRef, useState } from "react";
import { normalizeName } from "@/lib/edital-parser";
import { extractPdfText } from "@/lib/pdf-text";
import {
  classifyQuestion,
  parseGabaritoText,
  parseProvaText,
  type Gabarito,
  type ParsedProva,
} from "@/lib/prova-parser";
import { GABARITO_EXEMPLO, PROVA_EXEMPLO } from "@/lib/prova-exemplo";
import type { Concurso, Question } from "@/lib/types";

type QuestionDraft = {
  number: number;
  statement: string;
  options: string[];
  /** null = sem gabarito; -1 = anulada. */
  answerIndex: number | null;
  subjectId: string;
  topicId: string;
  include: boolean;
  confianca: number;
  duplicate: boolean;
};

type Draft = {
  banca: string;
  ano: string;
  cargo: string;
  formato: ParsedProva["formato"];
  questions: QuestionDraft[];
};

const inputClass =
  "w-full rounded-xl border border-[#d7eae6] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0E7C66]";
const labelClass = "mb-1 block text-sm font-medium text-slate-700";
const LETTERS = ["A", "B", "C", "D", "E"];

function formatoLabel(formato: ParsedProva["formato"]): string {
  if (formato === "certo-errado") return "Certo/Errado";
  if (formato === "misto") return "Misto (múltipla escolha + certo/errado)";
  return "Múltipla escolha";
}

export default function ProvaImport({
  concurso,
  onApply,
}: {
  concurso: Concurso;
  onApply: (questions: Omit<Question, "id">[]) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [gabarito, setGabarito] = useState<Gabarito>({});
  const [gabaritoLabel, setGabaritoLabel] = useState("");
  const [pastedProva, setPastedProva] = useState("");
  const [pastedGabarito, setPastedGabarito] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState("");
  const provaFileRef = useRef<HTMLInputElement>(null);
  const gabaritoFileRef = useRef<HTMLInputElement>(null);

  const existingStatements = useMemo(
    () => new Set(concurso.questions.map((q) => normalizeName(q.statement))),
    [concurso.questions],
  );

  function applyGabaritoToDraft(base: Draft, map: Gabarito): Draft {
    return {
      ...base,
      questions: base.questions.map((q) => {
        const value = map[q.number];
        if (value === undefined) return q;
        return {
          ...q,
          answerIndex: value,
          include: value >= 0 && !q.duplicate ? q.include : false,
        };
      }),
    };
  }

  function parseAndReview(text: string, source: string, gabaritoOverride?: Gabarito) {
    const parsed = parseProvaText(text);
    if (parsed.questions.length === 0) {
      setError(
        "Não achei questões nesse texto. Confira se é a prova completa (com as questões numeradas) ou cole o texto da prova manualmente abaixo.",
      );
      setShowPaste(true);
      return;
    }
    const seen = new Set<string>();
    const questions: QuestionDraft[] = parsed.questions.map((q) => {
      const classification = classifyQuestion(q.statement, concurso.subjects);
      const subject = concurso.subjects.find((s) => s.id === classification.subjectId);
      const key = normalizeName(q.statement);
      const duplicate = existingStatements.has(key) || seen.has(key);
      seen.add(key);
      return {
        number: q.number,
        statement: q.statement,
        options: q.options,
        answerIndex: null,
        subjectId: classification.subjectId ?? "",
        topicId: classification.topicId ?? subject?.topics[0]?.id ?? "",
        include: !duplicate,
        confianca: classification.confianca,
        duplicate,
      };
    });
    const base: Draft = {
      banca: parsed.banca ?? "",
      ano: parsed.ano ? String(parsed.ano) : "",
      cargo: parsed.cargo ?? "",
      formato: parsed.formato,
      questions,
    };
    setError(null);
    setSourceLabel(source);
    setDraft(applyGabaritoToDraft(base, gabaritoOverride ?? gabarito));
  }

  function loadGabarito(text: string, source: string) {
    const map = parseGabaritoText(text, draft?.formato);
    if (Object.keys(map).length === 0) {
      setError(
        "Não achei respostas nesse gabarito. Formatos aceitos: “1-A 2-B”, “01 C”, tabela de números e letras, “1. Certo 2. Errado”.",
      );
      return;
    }
    setError(null);
    setGabarito(map);
    setGabaritoLabel(source);
    setDraft((prev) => (prev ? applyGabaritoToDraft(prev, map) : prev));
  }

  async function handlePdf(
    file: File | undefined,
    kind: "prova" | "gabarito",
    ref: React.RefObject<HTMLInputElement | null>,
  ) {
    if (!file) return;
    setBusy(kind);
    setError(null);
    try {
      const text = await extractPdfText(file);
      if (text.replace(/\s/g, "").length < 100) {
        setError(
          `Esse PDF (${kind}) parece ser escaneado (imagem, sem texto selecionável). Cole o texto manualmente abaixo que eu uso o mesmo caminho.`,
        );
        setShowPaste(true);
        return;
      }
      if (kind === "prova") parseAndReview(text, file.name);
      else loadGabarito(text, file.name);
    } catch {
      setError(`Não consegui abrir esse PDF (${kind}) no navegador. Tente outro arquivo ou cole o texto abaixo.`);
      setShowPaste(true);
    } finally {
      setBusy(null);
      if (ref.current) ref.current.value = "";
    }
  }

  function testExample() {
    const map = parseGabaritoText(GABARITO_EXEMPLO);
    setGabarito(map);
    setGabaritoLabel("gabarito de exemplo");
    parseAndReview(PROVA_EXEMPLO, "prova de exemplo", map);
  }

  function updateQuestion(index: number, patch: Partial<QuestionDraft>) {
    setDraft((prev) =>
      prev
        ? { ...prev, questions: prev.questions.map((q, i) => (i === index ? { ...q, ...patch } : q)) }
        : prev,
    );
  }

  const summary = useMemo(() => {
    if (!draft) return null;
    const qs = draft.questions;
    const ready = qs.filter(
      (q) =>
        q.include &&
        q.answerIndex !== null &&
        q.answerIndex >= 0 &&
        q.subjectId &&
        q.topicId &&
        q.statement.trim() &&
        q.options.length >= 2 &&
        q.options.every((o) => o.trim()),
    );
    return {
      total: qs.length,
      withAnswer: qs.filter((q) => q.answerIndex !== null && q.answerIndex >= 0).length,
      anuladas: qs.filter((q) => q.answerIndex === -1).length,
      classified: qs.filter((q) => q.subjectId).length,
      duplicates: qs.filter((q) => q.duplicate).length,
      ready: ready.length,
    };
  }, [draft]);

  function apply() {
    if (!draft || !summary || summary.ready === 0) return;
    const ano = Number(draft.ano);
    const year = Number.isFinite(ano) && ano >= 2015 && ano <= 2035 ? ano : new Date().getFullYear();
    const source = draft.banca.trim()
      ? `${draft.banca.trim()} ${year}`
      : "Prova importada";
    const questions: Omit<Question, "id">[] = draft.questions
      .filter(
        (q) =>
          q.include &&
          q.answerIndex !== null &&
          q.answerIndex >= 0 &&
          q.subjectId &&
          q.topicId &&
          q.statement.trim() &&
          q.options.length >= 2 &&
          q.options.every((o) => o.trim()),
      )
      .map((q) => ({
        subjectId: q.subjectId,
        topicId: q.topicId,
        year,
        source,
        statement: q.statement.trim(),
        options: q.options.map((o) => o.trim()),
        answerIndex: q.answerIndex as number,
      }));
    onApply(questions);
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-[#14213D]">Importar prova antiga 📝</h2>
        <p className="mt-1 text-sm text-slate-600">
          Suba o PDF de uma prova anterior (e o gabarito, se tiver) e eu separo as questões,
          sugiro a matéria de cada uma e você revisa antes de entrar no seu banco.
          A leitura acontece <strong>só no seu navegador</strong> — nada é enviado para lugar nenhum.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="cursor-pointer rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654]">
            {busy === "prova" ? "Lendo a prova…" : "Escolher PDF da prova"}
            <input
              ref={provaFileRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              disabled={busy !== null}
              onChange={(e) => handlePdf(e.target.files?.[0], "prova", provaFileRef)}
            />
          </label>
          <label className="cursor-pointer rounded-full border border-[#d7eae6] bg-white px-5 py-3 text-sm font-semibold text-[#14213D] hover:bg-[#f7fcfb]">
            {busy === "gabarito" ? "Lendo o gabarito…" : "PDF do gabarito (opcional)"}
            <input
              ref={gabaritoFileRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              disabled={busy !== null}
              onChange={(e) => handlePdf(e.target.files?.[0], "gabarito", gabaritoFileRef)}
            />
          </label>
          <button
            type="button"
            onClick={testExample}
            className="rounded-full border border-[#d7eae6] bg-white px-5 py-3 text-sm font-semibold text-[#14213D] hover:bg-[#f7fcfb]"
          >
            Testar com prova de exemplo
          </button>
          <button
            type="button"
            onClick={() => setShowPaste((v) => !v)}
            className="rounded-full border border-[#d7eae6] bg-white px-5 py-3 text-sm font-semibold text-[#14213D] hover:bg-[#f7fcfb]"
          >
            Colar textos manualmente
          </button>
        </div>

        {gabaritoLabel && (
          <p className="mt-3 text-sm text-[#0f5f50]">
            Gabarito carregado: <strong>{gabaritoLabel}</strong> ({Object.keys(gabarito).length} respostas)
          </p>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-[#f0dfb7] bg-[#FFF9E8] px-4 py-3 text-sm text-[#7a5b00]">
            {error}
          </div>
        )}

        {showPaste && (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="prova-texto">
                Texto da prova (cole aqui, com as questões numeradas)
              </label>
              <textarea
                id="prova-texto"
                value={pastedProva}
                onChange={(e) => setPastedProva(e.target.value)}
                rows={10}
                placeholder="QUESTÃO 01&#10;Enunciado…&#10;(A) …"
                className={inputClass}
              />
              <button
                type="button"
                disabled={pastedProva.trim().length < 50}
                onClick={() => parseAndReview(pastedProva, "texto da prova colado")}
                className="mt-3 rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Ler essa prova
              </button>
            </div>
            <div>
              <label className={labelClass} htmlFor="gabarito-texto">
                Gabarito (cole aqui — ex.: 1-B 2-C 3-A, ou 1. Certo 2. Errado)
              </label>
              <textarea
                id="gabarito-texto"
                value={pastedGabarito}
                onChange={(e) => setPastedGabarito(e.target.value)}
                rows={10}
                placeholder="1-B 2-C 3-A 4-D…"
                className={inputClass}
              />
              <button
                type="button"
                disabled={pastedGabarito.trim().length < 3}
                onClick={() => loadGabarito(pastedGabarito, "gabarito colado")}
                className="mt-3 rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Ler esse gabarito
              </button>
            </div>
          </div>
        )}
      </section>

      {draft && summary && (
        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-[#14213D]">Revisar as questões ✏️</h2>
          <p className="mt-1 text-sm text-slate-600">
            Li {sourceLabel ? <strong>{sourceLabel}</strong> : "a prova"}:{" "}
            <strong>{summary.total} questões</strong> · formato {formatoLabel(draft.formato)} ·{" "}
            {summary.withAnswer} com gabarito
            {summary.anuladas > 0 ? ` · ${summary.anuladas} anulada(s)` : ""} ·{" "}
            {summary.classified} com matéria sugerida
            {summary.duplicates > 0 ? ` · ${summary.duplicates} duplicada(s) do seu banco` : ""}.
          </p>
          <div className="mt-3 rounded-xl border border-[#f0dfb7] bg-[#FFF9E8] px-4 py-3 text-sm text-[#7a5b00]">
            ⚠️ A leitura é automática e pode errar — confira enunciado, alternativas e gabarito.
            Questão <strong>sem gabarito</strong>, <strong>anulada</strong>, <strong>sem matéria</strong> ou{" "}
            <strong>duplicada</strong> não entra no banco. A matéria sugerida é só uma sugestão.
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <label className="block">
              <span className={labelClass}>Banca</span>
              <input value={draft.banca} onChange={(e) => setDraft({ ...draft, banca: e.target.value })} className={inputClass} placeholder="Ex.: FGV, Cebraspe…" />
            </label>
            <label className="block">
              <span className={labelClass}>Ano da prova</span>
              <input value={draft.ano} onChange={(e) => setDraft({ ...draft, ano: e.target.value })} inputMode="numeric" className={inputClass} placeholder="2025" />
            </label>
            <label className="block">
              <span className={labelClass}>Cargo</span>
              <input value={draft.cargo} onChange={(e) => setDraft({ ...draft, cargo: e.target.value })} className={inputClass} />
            </label>
          </div>

          <div className="mt-6 space-y-4">
            {draft.questions.map((q, index) => {
              const subject = concurso.subjects.find((s) => s.id === q.subjectId);
              const blocked =
                q.answerIndex === null || q.answerIndex < 0 || !q.subjectId || !q.topicId;
              return (
                <div
                  key={`${q.number}-${index}`}
                  className={`rounded-2xl border p-4 ${q.include ? "border-[#d7eae6] bg-[#f7fcfb]" : "border-[#e5e7eb] bg-slate-50 opacity-80"}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#14213D]">
                      <input
                        type="checkbox"
                        checked={q.include}
                        onChange={(e) => updateQuestion(index, { include: e.target.checked })}
                        className="h-4 w-4 rounded border-slate-300 text-[#0E7C66] focus:ring-[#0E7C66]"
                      />
                      Questão {q.number}
                    </label>
                    {q.answerIndex === -1 && (
                      <span className="rounded-full bg-[#fdecec] px-2.5 py-1 text-xs font-semibold text-[#b44a3f]">anulada no gabarito</span>
                    )}
                    {q.answerIndex === null && (
                      <span className="rounded-full bg-[#FFF6D8] px-2.5 py-1 text-xs font-semibold text-[#9a6b00]">sem gabarito</span>
                    )}
                    {q.duplicate && (
                      <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700">duplicada — será pulada</span>
                    )}
                    {q.confianca > 0 && subject && (
                      <span className="rounded-full bg-[#F0FAF8] px-2.5 py-1 text-xs font-semibold text-[#0E7C66]">
                        sugestão: {subject.name} ({Math.round(q.confianca * 100)}%)
                      </span>
                    )}
                    {q.include && blocked && q.answerIndex !== -1 && (
                      <span className="text-xs font-medium text-[#b44a3f]">não entra até ter gabarito e matéria</span>
                    )}
                  </div>

                  <label className="mt-3 block">
                    <span className={labelClass}>Enunciado</span>
                    <textarea
                      value={q.statement}
                      onChange={(e) => updateQuestion(index, { statement: e.target.value })}
                      rows={Math.min(6, Math.max(2, Math.ceil(q.statement.length / 90)))}
                      className={inputClass}
                    />
                  </label>

                  {q.options.length > 0 ? (
                    <div className="mt-3 grid gap-2 md:grid-cols-2">
                      {q.options.map((option, optIndex) => (
                        <label key={optIndex} className="flex items-center gap-2">
                          <span className="w-6 shrink-0 text-center text-sm font-bold text-[#14213D]">
                            {q.options.length === 2 && normalizeName(q.options[0]) === "certo"
                              ? optIndex === 0
                                ? "C"
                                : "E"
                              : LETTERS[optIndex]}
                          </span>
                          <input
                            value={option}
                            onChange={(e) =>
                              updateQuestion(index, {
                                options: q.options.map((o, i) => (i === optIndex ? e.target.value : o)),
                              })
                            }
                            className={inputClass}
                          />
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-[#b44a3f]">
                      Não achei alternativas nessa questão — ela não entra. Se for certo/errado, cole a prova com a instrução de julgamento.
                    </p>
                  )}

                  <div className="mt-3 grid gap-3 md:grid-cols-3">
                    <label className="block">
                      <span className={labelClass}>Gabarito</span>
                      <select
                        value={q.answerIndex === null ? "" : String(q.answerIndex)}
                        onChange={(e) =>
                          updateQuestion(index, {
                            answerIndex: e.target.value === "" ? null : Number(e.target.value),
                            include: e.target.value === "-1" ? false : q.include,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="">Sem gabarito</option>
                        {q.options.map((_, optIndex) => (
                          <option key={optIndex} value={optIndex}>
                            {q.options.length === 2 && normalizeName(q.options[0]) === "certo"
                              ? q.options[optIndex]
                              : `Alternativa ${LETTERS[optIndex]}`}
                          </option>
                        ))}
                        <option value="-1">Anulada</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className={labelClass}>Matéria</span>
                      <select
                        value={q.subjectId}
                        onChange={(e) => {
                          const next = concurso.subjects.find((s) => s.id === e.target.value);
                          updateQuestion(index, {
                            subjectId: e.target.value,
                            topicId: next?.topics[0]?.id ?? "",
                          });
                        }}
                        className={inputClass}
                      >
                        <option value="">Sem matéria (não entra)</option>
                        {concurso.subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className={labelClass}>Tópico</span>
                      <select
                        value={q.topicId}
                        disabled={!subject}
                        onChange={(e) => updateQuestion(index, { topicId: e.target.value })}
                        className={`${inputClass} disabled:bg-slate-50`}
                      >
                        <option value="">Sem tópico</option>
                        {(subject?.topics ?? []).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={apply}
              disabled={summary.ready === 0}
              className="rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Adicionar {summary.ready} questão(ões) ao banco
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-full border border-[#d7eae6] bg-white px-5 py-3 text-sm font-semibold text-[#14213D] hover:bg-[#f7fcfb]"
            >
              Cancelar
            </button>
            <span className="text-sm text-slate-500">
              {summary.ready} de {summary.total} prontas para entrar
            </span>
          </div>
        </section>
      )}
    </div>
  );
}
