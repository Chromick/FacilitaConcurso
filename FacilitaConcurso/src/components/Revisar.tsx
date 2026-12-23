"use client";

import { useMemo, useRef, useState } from "react";
import {
  dueCards,
  intervalLabel,
  previewInterval,
  retentionRate,
  reviewCard,
  type Flashcard,
  type ReviewGrade,
} from "@/lib/srs";
import { exportEstudoJSON, type EstudoState } from "@/lib/estudo-storage";
import { getSubjectName, getTopicName } from "@/lib/stats";
import type { Concurso, Question, StudyAnswer } from "@/lib/types";

const GRADES: { grade: ReviewGrade; label: string; hint: string; className: string }[] = [
  { grade: "again", label: "Errei", hint: "volta hoje", className: "border-[#f3c9c4] bg-[#FFF8F7] text-[#b44a3f] hover:bg-[#FFF3F1]" },
  { grade: "hard", label: "Difícil", hint: "quase lá", className: "border-[#f0dfb7] bg-[#FFF9E8] text-[#9a6b00] hover:bg-[#FFF6D8]" },
  { grade: "good", label: "Lembrei", hint: "no ritmo", className: "border-[#bfe3d9] bg-[#F2FAF8] text-[#0f5f50] hover:bg-[#e7f5f1]" },
  { grade: "easy", label: "Fácil", hint: "dominado", className: "border-[#0E7C66] bg-[#0E7C66] text-white hover:bg-[#0a6654]" },
];

const SOURCE_LABEL: Record<Flashcard["source"], string> = {
  erro: "veio de um erro",
  manual: "criado por você",
  questao: "veio de uma questão",
};

export type RevisarProps = {
  concurso: Concurso;
  answers: StudyAnswer[];
  estudo: EstudoState;
  today: string;
  onGrade: (card: Flashcard, grade: ReviewGrade) => void;
  onAddCard: (input: { front: string; back: string; subjectId?: string; topicId?: string }) => void;
  onUpdateCard: (id: string, front: string, back: string) => void;
  onDeleteCard: (id: string) => void;
  onMakeCardFromQuestion: (question: Question) => void;
  onRefazer: (question: Question) => void;
  onImport: (text: string) => void;
};

export default function Revisar({
  concurso,
  answers,
  estudo,
  today,
  onGrade,
  onAddCard,
  onUpdateCard,
  onDeleteCard,
  onMakeCardFromQuestion,
  onRefazer,
  onImport,
}: RevisarProps) {
  const due = useMemo(() => dueCards(estudo.cards, today), [estudo.cards, today]);
  const retention = useMemo(() => retentionRate(estudo.reviewLog), [estudo.reviewLog]);
  const reviewedToday = useMemo(
    () => estudo.reviewLog.filter((entry) => entry.reviewedAt === today).length,
    [estudo.reviewLog, today],
  );

  // Fila da sessão: foto dos devidos ao começar; "errei" volta pro fim.
  const [queue, setQueue] = useState<string[] | null>(null);
  const [queueTotal, setQueueTotal] = useState(0);
  const [reviewedInSession, setReviewedInSession] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const currentCard = queue?.length ? estudo.cards.find((card) => card.id === queue[0]) ?? null : null;
  const sessionDone = queue !== null && queue.length === 0;

  function startSession() {
    setQueue(due.map((card) => card.id));
    setQueueTotal(due.length);
    setReviewedInSession(0);
    setRevealed(false);
  }

  function gradeCurrent(grade: ReviewGrade) {
    if (!currentCard || !queue) return;
    onGrade(currentCard, grade);
    setReviewedInSession((n) => n + 1);
    setRevealed(false);
    setQueue(grade === "again" ? [...queue.slice(1), currentCard.id] : queue.slice(1));
  }

  // Caderno de erros: questões erradas mais recentes, sem repetir.
  const errorNotebook = useMemo(() => {
    const seen = new Set<string>();
    const items: { question: Question; answeredAt: string }[] = [];
    for (const answer of answers) {
      if (answer.correct || seen.has(answer.questionId)) continue;
      const question = concurso.questions.find((q) => q.id === answer.questionId);
      if (!question) continue;
      seen.add(answer.questionId);
      items.push({ question, answeredAt: answer.answeredAt });
      if (items.length >= 20) break;
    }
    return items;
  }, [answers, concurso.questions]);
  const cardQuestionIds = useMemo(
    () => new Set(estudo.cards.map((card) => card.questionId).filter(Boolean)),
    [estudo.cards],
  );

  // Criar card manual
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [cardSubjectId, setCardSubjectId] = useState("");
  const [cardTopicId, setCardTopicId] = useState("");
  const topicOptions = concurso.subjects.find((s) => s.id === cardSubjectId)?.topics ?? [];

  function submitManual(e: React.FormEvent) {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    onAddCard({
      front,
      back,
      subjectId: cardSubjectId || undefined,
      topicId: cardTopicId || undefined,
    });
    setFront("");
    setBack("");
  }

  // Lista/busca/edição
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFront, setEditFront] = useState("");
  const [editBack, setEditBack] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const visibleCards = useMemo(() => {
    const term = search.trim().toLowerCase();
    const sorted = [...estudo.cards].sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    if (!term) return sorted;
    return sorted.filter(
      (card) => card.front.toLowerCase().includes(term) || card.back.toLowerCase().includes(term),
    );
  }, [estudo.cards, search]);

  const fileRef = useRef<HTMLInputElement>(null);

  function exportJSON() {
    const blob = new Blob([exportEstudoJSON(estudo)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "facilita-flashcards-e-resumos.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    onImport(await file.text());
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#14213D]">Revisar para fixar</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Erro vira flashcard e volta no prazo certo: hoje, amanhã, em 3 dias… Sessões curtas,
              sem punição — errar aqui só agenda outra chance.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#F7FCFB] px-3 py-2">
              <p className="text-lg font-bold leading-none text-[#0E7C66]">{due.length}</p>
              <p className="mt-1 text-[11px] text-slate-600">devidos hoje</p>
            </div>
            <div className="rounded-xl bg-[#F7FCFB] px-3 py-2">
              <p className="text-lg font-bold leading-none text-[#14213D]">{estudo.cards.length}</p>
              <p className="mt-1 text-[11px] text-slate-600">cards no total</p>
            </div>
            <div className="rounded-xl bg-[#F7FCFB] px-3 py-2">
              <p className="text-lg font-bold leading-none text-[#b7791f]">{retention === null ? "—" : `${retention}%`}</p>
              <p className="mt-1 text-[11px] text-slate-600">retenção{reviewedToday ? ` • ${reviewedToday} hoje` : ""}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm sm:p-6">
        {queue === null && (
          <div className="py-4 text-center">
            {due.length > 0 ? (
              <>
                <p className="text-base font-semibold text-[#14213D]">
                  {due.length} card{due.length === 1 ? "" : "s"} esperando por você hoje.
                </p>
                <p className="mt-2 text-sm text-slate-600">Uns minutinhos e a fila zera. Bora?</p>
                <button onClick={startSession} className="mt-4 rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654]">
                  Começar revisão
                </button>
              </>
            ) : (
              <>
                <p className="text-base font-semibold text-[#14213D]">Fila zerada por hoje 🎉</p>
                <p className="mt-2 text-sm text-slate-600">
                  {estudo.cards.length === 0
                    ? "Erre uma questão praticando (acontece!) ou crie um card manual abaixo — ele aparece aqui no prazo certo."
                    : "Nada devido agora. Os próximos cards voltam nas datas agendadas."}
                </p>
              </>
            )}
          </div>
        )}

        {sessionDone && (
          <div className="py-4 text-center">
            <p className="text-2xl" aria-hidden="true">🎉</p>
            <p className="mt-2 text-base font-semibold text-[#14213D]">Revisão de hoje concluída!</p>
            <p className="mt-2 text-sm text-slate-600">
              {reviewedInSession} revisão(ões) nesta sessão. Constância curta vence maratona — até amanhã.
            </p>
            <button onClick={() => setQueue(null)} className="mt-4 rounded-full border border-[#d7eae6] bg-white px-5 py-2.5 text-sm font-semibold text-[#14213D] hover:bg-[#f7fcfb]">
              Voltar
            </button>
          </div>
        )}

        {queue !== null && !sessionDone && currentCard && (
          <div>
            <div className="mb-4 flex items-center justify-between gap-3 text-xs text-slate-500">
              <span>
                Card {Math.min(reviewedInSession + 1, queueTotal)} de {queueTotal}
                {queue.length > queueTotal - reviewedInSession ? " (+ repetição de hoje)" : ""}
              </span>
              <span className="rounded-full bg-[#F0FAF8] px-2.5 py-1 font-semibold text-[#0E7C66]">
                {currentCard.subjectId ? getSubjectName(concurso, currentCard.subjectId) : SOURCE_LABEL[currentCard.source]}
              </span>
            </div>
            <div className="mb-5 h-2 rounded-full bg-[#e7f1ef]">
              <div
                className="h-2 rounded-full bg-[#0E7C66] transition-all"
                style={{ width: `${queueTotal ? Math.min(100, (reviewedInSession / queueTotal) * 100) : 0}%` }}
              />
            </div>

            <div className="rounded-2xl border border-[#d7eae6] bg-[#F7FCFB] p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#0E7C66]">Frente</p>
              <p className="mt-2 whitespace-pre-line text-base leading-7 text-[#14213D]">{currentCard.front}</p>
              {revealed && (
                <div className="mt-5 border-t border-[#d7eae6] pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#b7791f]">Verso</p>
                  <p className="mt-2 whitespace-pre-line text-base leading-7 text-slate-700">{currentCard.back}</p>
                </div>
              )}
            </div>

            {!revealed ? (
              <div className="mt-5 text-center">
                <button onClick={() => setRevealed(true)} className="rounded-full bg-[#14213D] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1f325a]">
                  Mostrar resposta
                </button>
                <p className="mt-2 text-xs text-slate-500">Tente lembrar antes de virar — é esse esforço que fixa.</p>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {GRADES.map(({ grade, label, hint, className }) => (
                  <button
                    key={grade}
                    onClick={() => gradeCurrent(grade)}
                    className={`rounded-2xl border px-3 py-3 text-sm font-semibold transition ${className}`}
                  >
                    {label}
                    <span className="mt-0.5 block text-[11px] font-medium opacity-80">
                      {hint} • {previewInterval(currentCard, grade, today)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {queue !== null && !sessionDone && !currentCard && (
          <div className="py-4 text-center">
            <p className="text-sm text-slate-600">Esse card saiu da fila.</p>
            <button onClick={() => setQueue((q) => (q ? q.slice(1) : q))} className="mt-3 rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]">
              Continuar
            </button>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
        <h3 className="text-base font-semibold text-[#14213D]">Caderno de erros</h3>
        <p className="mt-1 text-sm text-slate-600">Suas questões erradas mais recentes. Erro aqui é material de estudo, não castigo.</p>
        {errorNotebook.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Nenhum erro registrado ainda. Quando errar praticando, a questão aparece aqui e vira flashcard.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {errorNotebook.map(({ question }) => (
              <li key={question.id} className="rounded-2xl border border-[#edf3f2] p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-[#F0FAF8] px-2.5 py-1 font-semibold text-[#0E7C66]">{getSubjectName(concurso, question.subjectId)}</span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">{getTopicName(concurso, question.subjectId, question.topicId)}</span>
                  {cardQuestionIds.has(question.id) && (
                    <span className="rounded-full bg-[#FFF6D8] px-2.5 py-1 font-semibold text-[#9a6b00]">na revisão ✓</span>
                  )}
                </div>
                <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-700">{question.statement}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={() => onRefazer(question)} className="rounded-full bg-[#0E7C66] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0a6654]">
                    Refazer questão
                  </button>
                  {!cardQuestionIds.has(question.id) && (
                    <button onClick={() => onMakeCardFromQuestion(question)} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-xs font-semibold text-[#14213D] hover:bg-[#f7fcfb]">
                      Virar flashcard
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold text-[#14213D]">Criar flashcard manual</h3>
          <p className="mt-1 text-sm text-slate-600">Uma pergunta curta na frente, a resposta direta no verso.</p>
          <form onSubmit={submitManual} className="mt-4 space-y-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Frente (pergunta)</span>
              <textarea value={front} onChange={(e) => setFront(e.target.value)} rows={3} required className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 text-sm outline-none focus:border-[#0E7C66]" placeholder="Ex.: Qual o prazo do recurso administrativo?" />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Verso (resposta)</span>
              <textarea value={back} onChange={(e) => setBack(e.target.value)} rows={3} required className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 text-sm outline-none focus:border-[#0E7C66]" placeholder="Resposta curta, com suas palavras." />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Matéria (opcional)</span>
                <select value={cardSubjectId} onChange={(e) => { setCardSubjectId(e.target.value); setCardTopicId(""); }} className="w-full rounded-xl border border-[#d7eae6] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0E7C66]">
                  <option value="">Sem matéria</option>
                  {concurso.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Tópico (opcional)</span>
                <select value={cardTopicId} onChange={(e) => setCardTopicId(e.target.value)} disabled={!cardSubjectId} className="w-full rounded-xl border border-[#d7eae6] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0E7C66] disabled:bg-slate-50">
                  <option value="">Sem tópico</option>
                  {topicOptions.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
            </div>
            <button type="submit" className="rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]">
              Adicionar à revisão
            </button>
          </form>

          <div className="mt-6 border-t border-[#edf3f2] pt-4">
            <p className="text-sm font-semibold text-[#14213D]">Levar para outro aparelho</p>
            <p className="mt-1 text-xs text-slate-500">Exporta flashcards, resumos e o log de revisão em JSON. Importar mescla com o que já existe.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={exportJSON} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-xs font-semibold text-[#14213D] hover:bg-[#f7fcfb]">
                Exportar JSON
              </button>
              <button onClick={() => fileRef.current?.click()} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-xs font-semibold text-[#14213D] hover:bg-[#f7fcfb]">
                Importar JSON
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => void importFile(e.target.files?.[0])}
              />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-[#14213D]">Seus cards</h3>
            <span className="text-xs text-slate-500">{visibleCards.length} de {estudo.cards.length}</span>
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar na frente ou no verso…"
            className="mt-3 w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 text-sm outline-none focus:border-[#0E7C66]"
          />
          {visibleCards.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Nenhum card por aqui ainda.</p>
          ) : (
            <ul className="mt-4 max-h-[560px] space-y-3 overflow-y-auto pr-1">
              {visibleCards.map((card) => {
                const next = reviewCard(card, "good", today);
                return (
                  <li key={card.id} className="rounded-2xl border border-[#edf3f2] p-4">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className={`rounded-full px-2 py-0.5 font-semibold ${card.dueAt <= today ? "bg-[#FFF6D8] text-[#9a6b00]" : "bg-slate-100 text-slate-600"}`}>
                        {card.dueAt <= today ? "devido hoje" : `volta ${card.dueAt.split("-").reverse().join("/")}`}
                      </span>
                      <span className="text-slate-500">{SOURCE_LABEL[card.source]}</span>
                      {card.subjectId && <span className="text-slate-500">• {getSubjectName(concurso, card.subjectId)}</span>}
                      <span className="ml-auto text-slate-400">intervalo {intervalLabel(card.intervalDays)} • próximo “lembrei”: {intervalLabel(next.intervalDays)}</span>
                    </div>
                    {editingId === card.id ? (
                      <div className="mt-3 space-y-2">
                        <textarea value={editFront} onChange={(e) => setEditFront(e.target.value)} rows={3} className="w-full rounded-xl border border-[#d7eae6] px-3 py-2 text-sm outline-none focus:border-[#0E7C66]" />
                        <textarea value={editBack} onChange={(e) => setEditBack(e.target.value)} rows={3} className="w-full rounded-xl border border-[#d7eae6] px-3 py-2 text-sm outline-none focus:border-[#0E7C66]" />
                        <div className="flex gap-2">
                          <button
                            onClick={() => { onUpdateCard(card.id, editFront, editBack); setEditingId(null); }}
                            className="rounded-full bg-[#0E7C66] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0a6654]"
                          >
                            Salvar
                          </button>
                          <button onClick={() => setEditingId(null)} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-xs font-semibold text-[#14213D]">
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="mt-2 line-clamp-2 whitespace-pre-line text-sm font-medium leading-6 text-[#14213D]">{card.front}</p>
                        <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm leading-6 text-slate-600">{card.back}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            onClick={() => { setEditingId(card.id); setEditFront(card.front); setEditBack(card.back); }}
                            className="rounded-full border border-[#d7eae6] bg-white px-3 py-1.5 text-xs font-semibold text-[#14213D] hover:bg-[#f7fcfb]"
                          >
                            Editar
                          </button>
                          {confirmDeleteId === card.id ? (
                            <>
                              <button onClick={() => { onDeleteCard(card.id); setConfirmDeleteId(null); }} className="rounded-full bg-[#FF6B57] px-3 py-1.5 text-xs font-semibold text-white">
                                Excluir mesmo
                              </button>
                              <button onClick={() => setConfirmDeleteId(null)} className="rounded-full border border-[#d7eae6] bg-white px-3 py-1.5 text-xs font-semibold text-[#14213D]">
                                Manter
                              </button>
                            </>
                          ) : (
                            <button onClick={() => setConfirmDeleteId(card.id)} className="rounded-full border border-[#d7eae6] bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-[#f7fcfb]">
                              Excluir
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

const SUMMARY_TEMPLATE = `Ideia central:
• 

Pegadinhas da banca:
• 

Exemplos:
• `;

/** Resumo do próprio aluno por tópico (aba Edital), com modelo-guia e virar flashcard. */
export function TopicSummaryEditor({
  subjectName,
  topicName,
  value,
  onSave,
  onMakeCard,
}: {
  subjectName: string;
  topicName: string;
  value: string;
  onSave: (text: string) => void;
  onMakeCard: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [syncedValue, setSyncedValue] = useState(value);
  if (value !== syncedValue) {
    setSyncedValue(value);
    setDraft(value);
  }
  const hasSummary = value.trim().length > 0;

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="text-xs font-semibold text-[#0E7C66] hover:underline"
        aria-expanded={open}
      >
        {open ? "Fechar resumo" : hasSummary ? "✎ Ver/editar meu resumo" : "+ Escrever meu resumo"}
      </button>
      {open && (
        <div className="mt-2 rounded-xl border border-[#d7eae6] bg-[#F7FCFB] p-3">
          <p className="text-xs text-slate-500">
            Resumo seu, com suas palavras — é isso que fixa. Fica salvo neste aparelho e sobrevive a
            reimportar o edital (casa por matéria + tópico).
          </p>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={6}
            placeholder={`O que você precisa lembrar de ${topicName}?`}
            className="mt-2 w-full rounded-xl border border-[#d7eae6] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0E7C66]"
            aria-label={`Resumo de ${topicName} (${subjectName})`}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => onSave(draft)} className="rounded-full bg-[#0E7C66] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0a6654]">
              Salvar resumo
            </button>
            {!draft.trim() && (
              <button type="button" onClick={() => setDraft(SUMMARY_TEMPLATE)} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-xs font-semibold text-[#14213D] hover:bg-[#f7fcfb]">
                Usar modelo-guia
              </button>
            )}
            <button
              type="button"
              disabled={!draft.trim()}
              onClick={() => { onSave(draft); onMakeCard(draft); }}
              className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-xs font-semibold text-[#14213D] hover:bg-[#f7fcfb] disabled:opacity-40"
            >
              Transformar em flashcard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
