"use client";

import { useEffect, useMemo, useState } from "react";
import { seedConcurso } from "@/lib/mock-data";
import {
  addAnswer,
  addSimulado,
  clearAnswers,
  clearSimulados,
  loadAnswers,
  loadConcurso,
  loadSimulados,
  resetConcurso,
  saveConcurso,
  uid,
} from "@/lib/storage";
import {
  getAnswersForDate,
  getDailyQuestion,
  getLocalDateKey,
  getLongestStreak,
  getStreak,
} from "@/lib/daily";
import { buildLearningSignals, suggestNextTopic } from "@/lib/insights";
import { buildSimulado, getSimuladoDistribution } from "@/lib/simulado";
import {
  getAccuracy,
  getPerformanceBySubject,
  getProgressPercent,
  getStudiedTopics,
  getSubjectName,
  getTopicName,
  getTotalTopics,
} from "@/lib/stats";
import type { Concurso, Question, SimuladoRecord, StudyAnswer } from "@/lib/types";

type Tab = "dashboard" | "edital" | "questoes" | "simulado" | "insights" | "cadastro";

const tabs: { id: Tab; label: string; short: string }[] = [
  { id: "dashboard", label: "Painel", short: "Painel" },
  { id: "edital", label: "Edital e tópicos", short: "Edital" },
  { id: "questoes", label: "Praticar questões", short: "Praticar" },
  { id: "simulado", label: "Simulado", short: "Simulado" },
  { id: "insights", label: "Insights da IA", short: "IA" },
  { id: "cadastro", label: "Cadastro manual", short: "Cadastro" },
];

function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function statusLabel(status: Concurso["status"]) {
  switch (status) {
    case "edital-publicado":
      return "Edital publicado";
    case "inscricoes-abertas":
      return "Inscrições abertas";
    default:
      return "Previsto";
  }
}

function statusClass(status: Concurso["status"]) {
  switch (status) {
    case "edital-publicado":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "inscricoes-abertas":
      return "bg-amber-100 text-amber-800 border-amber-200";
    default:
      return "bg-sky-100 text-sky-800 border-sky-200";
  }
}

function LogoMark({ className = "h-11 w-11" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1aa88a" />
          <stop offset="100%" stopColor="#0E7C66" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="18" fill="url(#lg)" />
      <path d="M18 22c6-2 10-2 14 1v18c-4-2-8-2-14 0V22Z" fill="rgba(255,255,255,0.92)" />
      <path d="M46 22c-6-2-10-2-14 1v18c4-2 8-2 14 0V22Z" fill="rgba(255,255,255,0.78)" />
      <path d="M24 33l5 5 10-12" stroke="#0E7C66" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M44 18l3-1 1-3 1 3 3 1-3 1-1 3-1-3-3-1Z" fill="#FFC53D" />
    </svg>
  );
}

function StatCard({ label, value, detail, color }: { label: string; value: string; detail: string; color: string }) {
  return (
    <div className="rounded-2xl border border-[#d7eae6] bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-2 text-3xl font-bold" style={{ color }}>{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  );
}

export default function App() {
  const [concurso, setConcurso] = useState<Concurso>(seedConcurso);
  const [answers, setAnswers] = useState<StudyAnswer[]>([]);
  const [simulados, setSimulados] = useState<SimuladoRecord[]>([]);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [hydrated, setHydrated] = useState(false);
  const [todayKey, setTodayKey] = useState("");
  const [dailySelected, setDailySelected] = useState<number | null>(null);
  const [dailyRevealed, setDailyRevealed] = useState(false);

  const [filterSubject, setFilterSubject] = useState("all");
  const [filterTopic, setFilterTopic] = useState("all");
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);

  const [simSize, setSimSize] = useState(10);
  const [simQuestions, setSimQuestions] = useState<Question[]>([]);
  const [simDistribution, setSimDistribution] = useState<ReturnType<typeof getSimuladoDistribution>>([]);
  const [simShortages, setSimShortages] = useState<string[]>([]);
  const [simIndex, setSimIndex] = useState(0);
  const [simSelected, setSimSelected] = useState<number | null>(null);
  const [simAnswers, setSimAnswers] = useState<Record<string, number>>({});
  const [simFinished, setSimFinished] = useState(false);
  const [simStartedAt, setSimStartedAt] = useState<number | null>(null);
  const [simQuestionStartedAt, setSimQuestionStartedAt] = useState<number | null>(null);
  const [simNow, setSimNow] = useState(0);
  const [simTimeLimit, setSimTimeLimit] = useState(300);
  const [simTimedOutIds, setSimTimedOutIds] = useState<string[]>([]);

  const [subjectName, setSubjectName] = useState("");
  const [subjectQuestionCount, setSubjectQuestionCount] = useState("10");
  const [topicSubjectId, setTopicSubjectId] = useState("");
  const [topicName, setTopicName] = useState("");
  const [qSubjectId, setQSubjectId] = useState("");
  const [qTopicId, setQTopicId] = useState("");
  const [qYear, setQYear] = useState("");
  const [qSource, setQSource] = useState("Prova anterior");
  const [qStatement, setQStatement] = useState("");
  const [qOptions, setQOptions] = useState(["", "", "", ""]);
  const [qAnswer, setQAnswer] = useState(0);
  const [qExplanation, setQExplanation] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const c = loadConcurso();
    const a = loadAnswers();
    const s = loadSimulados();
    setConcurso(c);
    setAnswers(a);
    setSimulados(s);
    setTopicSubjectId(c.subjects[0]?.id ?? "");
    setQSubjectId(c.subjects[0]?.id ?? "");
    setQTopicId(c.subjects[0]?.topics[0]?.id ?? "");
    setQYear(String(new Date().getFullYear()));
    setTodayKey(getLocalDateKey(new Date()));
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveConcurso(concurso);
  }, [concurso, hydrated]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 2600);
    return () => clearTimeout(t);
  }, [notice]);

  const totalTopics = useMemo(() => getTotalTopics(concurso), [concurso]);
  const studiedTopics = useMemo(() => getStudiedTopics(concurso), [concurso]);
  const progress = useMemo(() => getProgressPercent(concurso), [concurso]);
  const accuracy = useMemo(() => getAccuracy(answers), [answers]);
  const performance = useMemo(() => getPerformanceBySubject(concurso, answers), [concurso, answers]);
  const filteredTopics = useMemo(() => {
    if (filterSubject === "all") return [];
    return concurso.subjects.find((s) => s.id === filterSubject)?.topics ?? [];
  }, [concurso, filterSubject]);
  const practiceQuestions = useMemo(() => {
    return concurso.questions.filter((q) => {
      if (filterSubject !== "all" && q.subjectId !== filterSubject) return false;
      if (filterTopic !== "all" && q.topicId !== filterTopic) return false;
      return true;
    });
  }, [concurso.questions, filterSubject, filterTopic]);

  useEffect(() => {
    setPracticeIndex(0);
    setSelectedOption(null);
    setRevealed(false);
  }, [filterSubject, filterTopic]);

  const currentQuestion = practiceQuestions[practiceIndex] ?? null;

  function toggleTopic(subjectId: string, topicId: string) {
    setConcurso((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id !== subjectId ? s : { ...s, topics: s.topics.map((t) => (t.id === topicId ? { ...t, studied: !t.studied } : t)) },
      ),
    }));
  }

  function answerCurrentQuestion() {
    if (!currentQuestion || selectedOption === null || revealed) return;
    const correct = selectedOption === currentQuestion.answerIndex;
    const entry: StudyAnswer = { questionId: currentQuestion.id, selectedIndex: selectedOption, correct, answeredAt: new Date().toISOString() };
    addAnswer(entry);
    setAnswers((prev) => [entry, ...prev].slice(0, 500));
    setRevealed(true);
  }

  function nextQuestion() {
    if (practiceIndex < practiceQuestions.length - 1) {
      setPracticeIndex((i) => i + 1);
      setSelectedOption(null);
      setRevealed(false);
    }
  }
  function prevQuestion() {
    if (practiceIndex > 0) {
      setPracticeIndex((i) => i - 1);
      setSelectedOption(null);
      setRevealed(false);
    }
  }

  function startSimulado() {
    const result = buildSimulado(concurso, simSize);
    const now = Date.now();
    setSimQuestions(result.questions);
    setSimDistribution(result.distribution);
    setSimShortages(result.shortages);
    setSimIndex(0);
    setSimSelected(null);
    setSimAnswers({});
    setSimFinished(false);
    setSimStartedAt(now);
    setSimQuestionStartedAt(now);
    setSimNow(now);
    setSimTimedOutIds([]);
    if (result.questions.length === 0) {
      setNotice("Ainda não há questões cadastradas para as matérias do edital. Cadastre algumas na aba Cadastro.");
    } else if (result.shortages.length > 0) {
      setNotice(`Simulado iniciado com ${result.questions.length} questões. Faltaram: ${result.shortages.join("; ")}.`);
    }
  }

  function simAnswerEntry(question: Question, selected: number | null, timedOut: boolean, simuladoId: string) {
    const started = simQuestionStartedAt ?? Date.now();
    const now = Date.now();
    return {
      questionId: question.id,
      selectedIndex: selected ?? -1,
      correct: !timedOut && selected === question.answerIndex,
      answeredAt: new Date(now).toISOString(),
      timeSpentSeconds: Math.min(simTimeLimit, Math.max(0, Math.round((now - started) / 1000))),
      simuladoId,
      timeLimitSeconds: simTimeLimit,
      timedOut,
    } satisfies StudyAnswer;
  }

  function commitSimAnswer(question: Question, selected: number | null, timedOut: boolean, simuladoId: string) {
    const entry = simAnswerEntry(question, selected, timedOut, simuladoId);
    addAnswer(entry);
    setAnswers((prev) => [entry, ...prev].slice(0, 500));
    setSimAnswers((prev) => ({ ...prev, [question.id]: selected ?? -1 }));
    if (timedOut) setSimTimedOutIds((prev) => [...new Set([...prev, question.id])]);
  }

  function confirmSimAnswer() {
    const q = simQuestions[simIndex];
    if (!q || (simSelected === null && !simTimedOutIds.includes(q.id)) || simAnswers[q.id] !== undefined || !simStartedAt) return;
    commitSimAnswer(q, simSelected, false, simuladoId(simStartedAt));
  }

  function simuladoId(startedAt: number) {
    return `sim-${startedAt}`;
  }

  function nextSim() {
    if (simIndex < simQuestions.length - 1) {
      const nextIndex = simIndex + 1;
      setSimIndex(nextIndex);
      setSimSelected(null);
      setSimQuestionStartedAt(Date.now());
    } else {
      finishSimulado();
    }
  }

  function finishSimulado(timedOut = false) {
    if (!simStartedAt || simFinished) return;
    const finishedAt = Date.now();
    const record: SimuladoRecord = {
      id: simuladoId(simStartedAt),
      startedAt: new Date(simStartedAt).toISOString(),
      finishedAt: new Date(finishedAt).toISOString(),
      totalQuestions: simQuestions.length,
      correctAnswers: simQuestions.filter((q) => simAnswers[q.id] === q.answerIndex).length,
      elapsedSeconds: Math.round((finishedAt - simStartedAt) / 1000),
      timeLimitSeconds: simTimeLimit,
      timedOut,
      distribution: simDistribution.map((d) => ({ subjectId: d.subjectId, subjectName: d.subjectName, questionCount: d.questionCount })),
    };
    addSimulado(record);
    setSimulados((prev) => [record, ...prev].slice(0, 30));
    setSimFinished(true);
  }

  useEffect(() => {
    if (!simStartedAt || simFinished) return;
    const timer = setInterval(() => setSimNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [simStartedAt, simFinished]);

  useEffect(() => {
    if (!simStartedAt || simFinished || simQuestions.length === 0) return;
    const elapsed = Math.floor((simNow - simStartedAt) / 1000);
    if (elapsed < simTimeLimit) return;

    const current = simQuestions[simIndex];
    if (current && simAnswers[current.id] === undefined) {
      commitSimAnswer(current, null, true, simuladoId(simStartedAt));
    }
    finishSimulado(true);
  }, [simNow, simStartedAt, simFinished, simQuestions, simIndex, simAnswers, simTimeLimit]);

  const simScore = useMemo(() => {
    let correct = 0;
    for (const q of simQuestions) {
      const a = simAnswers[q.id];
      if (a !== undefined && (a === q.answerIndex || q.answerIndex === -1)) correct++;
    }
    return { correct, total: simQuestions.length };
  }, [simQuestions, simAnswers]);

  const simRemainingSeconds = simStartedAt ? Math.max(0, simTimeLimit - Math.floor((simNow - simStartedAt) / 1000)) : simTimeLimit;
  const learningSignals = useMemo(() => buildLearningSignals(concurso, answers, simulados), [concurso, answers, simulados]);
  const nextTopicSuggestion = useMemo(() => suggestNextTopic(concurso, answers), [concurso, answers]);

  function handleAddSubject(e: React.FormEvent) {
    e.preventDefault();
    const name = subjectName.trim();
    if (!name) return;
    const id = uid("mat");
    setConcurso((prev) => ({
      ...prev,
      subjects: [...prev.subjects, { id, name, examQuestionCount: Math.max(0, Number(subjectQuestionCount) || 0), topics: [] }],
    }));
    setSubjectName("");
    if (!topicSubjectId) setTopicSubjectId(id);
    if (!qSubjectId) setQSubjectId(id);
    setNotice("Matéria adicionada. Agora você pode incluir tópicos.");
  }

  function handleAddTopic(e: React.FormEvent) {
    e.preventDefault();
    const name = topicName.trim();
    if (!name || !topicSubjectId) return;
    const id = uid("top");
    setConcurso((prev) => ({ ...prev, subjects: prev.subjects.map((s) => (s.id === topicSubjectId ? { ...s, topics: [...s.topics, { id, name, studied: false }] } : s)) }));
    setTopicName("");
    setNotice("Tópico adicionado ao edital.");
  }

  function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    const statement = qStatement.trim();
    const options = qOptions.map((o) => o.trim());
    if (!statement || options.some((o) => !o) || !qSubjectId || !qTopicId) {
      setNotice("Preencha o enunciado e todas as alternativas.");
      return;
    }
    const q: Question = { id: uid("q"), subjectId: qSubjectId, topicId: qTopicId, year: Number(qYear) || new Date().getFullYear(), source: qSource.trim() || "Manual", statement, options, answerIndex: qAnswer, explanation: qExplanation.trim() || undefined };
    setConcurso((prev) => ({ ...prev, questions: [q, ...prev.questions] }));
    setQStatement("");
    setQOptions(["", "", "", ""]);
    setQExplanation("");
    setQAnswer(0);
    setNotice("Questão cadastrada. Bora praticar!");
  }

  function handleResetAll() {
    const fresh = resetConcurso();
    clearAnswers();
    setConcurso(fresh);
    setAnswers([]);
    setTopicSubjectId(fresh.subjects[0]?.id ?? "");
    setQSubjectId(fresh.subjects[0]?.id ?? "");
    setQTopicId(fresh.subjects[0]?.topics[0]?.id ?? "");
    setSimQuestions([]);
    setSimDistribution([]);
    setSimShortages([]);
    setSimFinished(false);
    setSimStartedAt(null);
    setSimQuestionStartedAt(null);
    setSimTimedOutIds([]);
    clearSimulados();
    setSimulados([]);
    setDailySelected(null);
    setDailyRevealed(false);
    setNotice("Dados de exemplo restaurados.");
  }

  const qTopicOptions = concurso.subjects.find((s) => s.id === qSubjectId)?.topics ?? [];
  const pendingTopics = Math.max(totalTopics - studiedTopics, 0);
  const totalExamQuestions = concurso.subjects.reduce((sum, s) => sum + Math.max(s.examQuestionCount, 0), 0);
  const plannedDistribution = useMemo(() => getSimuladoDistribution(concurso, simSize), [concurso, simSize]);

  const dailyQuestion = useMemo(() => getDailyQuestion(concurso.questions, todayKey), [concurso.questions, todayKey]);
  const todayAnswers = useMemo(() => (todayKey ? getAnswersForDate(answers, todayKey) : []), [answers, todayKey]);
  const streak = useMemo(() => (todayKey ? getStreak(answers, todayKey) : 0), [answers, todayKey]);
  const longestStreak = useMemo(() => getLongestStreak(answers), [answers]);
  const slowAnswers = useMemo(() => answers.filter((a) => (a.timeSpentSeconds ?? 0) >= 120).length, [answers]);
  const dailyAnswer = useMemo(
    () => (dailyQuestion ? todayAnswers.find((answer) => answer.questionId === dailyQuestion.id) : undefined),
    [dailyQuestion, todayAnswers],
  );

  useEffect(() => {
    if (dailyAnswer) {
      setDailySelected(dailyAnswer.selectedIndex);
      setDailyRevealed(true);
    } else {
      setDailySelected(null);
      setDailyRevealed(false);
    }
  }, [dailyAnswer, dailyQuestion?.id]);

  function answerDailyQuestion() {
    if (!dailyQuestion || dailySelected === null || dailyRevealed || !todayKey) return;
    const correct = dailySelected === dailyQuestion.answerIndex;
    const entry: StudyAnswer = {
      questionId: dailyQuestion.id,
      selectedIndex: dailySelected,
      correct,
      answeredAt: new Date().toISOString(),
    };
    addAnswer(entry);
    setAnswers((prev) => [entry, ...prev].slice(0, 500));
    setDailyRevealed(true);
  }

  return (
    <div className="min-h-screen bg-[#E6F4F1] text-[#14213D]">
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
        <header className="mb-5 rounded-3xl border border-[#d7eae6] bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <LogoMark className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#0E7C66]">Seu concurso, mais perto.</p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#14213D] sm:text-3xl">
                  Facilita <span className="text-[#0E7C66]">Concursos</span>
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">Estude pelo edital, pratique com provas anteriores e acompanhe seu progresso no seu ritmo.</p>
              </div>
            </div>
            <div className="rounded-2xl border border-[#d7eae6] bg-[#F7FCFB] p-4 lg:min-w-[320px]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#14213D]">{concurso.name}</p>
                  <p className="text-xs text-slate-600">{concurso.orgao} • {concurso.cargo}</p>
                  <p className="mt-1 text-xs text-slate-500">Banca ref.: {concurso.banca} • {concurso.ano}</p>
                </div>
                <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusClass(concurso.status)}`}>{statusLabel(concurso.status)}</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-xl bg-white px-2 py-2">
                  <p className="text-lg font-bold leading-none text-[#0E7C66]">{streak}</p>
                  <p className="mt-1 text-[11px] text-slate-600">dias em sequência</p>
                </div>
                <div className="rounded-xl bg-white px-2 py-2">
                  <p className="text-lg font-bold leading-none text-[#b7791f]">{todayAnswers.length}</p>
                  <p className="mt-1 text-[11px] text-slate-600">questões hoje</p>
                </div>
              </div>
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-slate-600">Progresso do edital</span>
                  <span className="font-semibold text-[#0E7C66]">{progress}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-[#dcefeb]">
                  <div className="h-2.5 rounded-full bg-[#0E7C66] transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>
            </div>
          </div>
        </header>

        {notice && <div className="mb-4 rounded-xl border border-[#bfe3d9] bg-[#ecf8f4] px-4 py-3 text-sm text-[#0f5f50]">{notice}</div>}

        <nav className="mb-6 flex gap-2 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold transition ${tab === t.id ? "bg-[#0E7C66] text-white shadow-sm" : "border border-[#d7eae6] bg-white text-[#14213D] hover:bg-[#f2faf8]"}`}>
              <span className="sm:hidden">{t.short}</span>
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          ))}
        </nav>

        {tab === "dashboard" && (
          <div className="space-y-6">
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <StatCard label="Sequência atual" value={`${streak} dia${streak === 1 ? "" : "s"}`} detail={`Recorde: ${longestStreak} dia${longestStreak === 1 ? "" : "s"}`} color="#0E7C66" />
              <StatCard label="Questões hoje" value={String(todayAnswers.length)} detail={todayAnswers.length >= 10 ? "Meta do dia batida" : "Meta do dia: 10 questões"} color="#d97706" />
              <StatCard label="Progresso do edital" value={`${progress}%`} detail={`${studiedTopics}/${totalTopics} tópicos estudados`} color="#0E7C66" />
              <StatCard label="Questões no banco" value={String(concurso.questions.length)} detail="Prontas para praticar" color="#14213D" />
              <StatCard label="Aproveitamento" value={`${accuracy}%`} detail="Acertos nas respostas registradas" color="#0E7C66" />
            </section>

            {(learningSignals.length > 0 || nextTopicSuggestion) && (
              <section className="rounded-3xl border border-[#f0dfb7] bg-gradient-to-r from-[#FFF9E8] to-white p-5 shadow-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#FFC53D] text-lg">✦</span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#9a6b00]">Insight rápido</p>
                      <h2 className="text-lg font-semibold text-[#14213D]">O que a IA observou no seu estudo</h2>
                    </div>
                  </div>
                  <button onClick={() => setTab("insights")} className="self-start rounded-full border border-[#e6d4a8] bg-white px-4 py-2 text-sm font-semibold text-[#14213D] hover:bg-[#fffdf6]">Ver todos</button>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {nextTopicSuggestion && (
                    <div className="rounded-2xl border border-[#f0e4c3] bg-white p-4">
                      <p className="text-sm font-semibold text-[#14213D]">Próximo foco sugerido</p>
                      <p className="mt-1 text-sm text-slate-600">{nextTopicSuggestion.subjectName} • {nextTopicSuggestion.topicName}</p>
                      <button onClick={() => setTab("edital")} className="mt-3 rounded-full bg-[#0E7C66] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a6654]">Ir para o tópico</button>
                    </div>
                  )}
                  {learningSignals[0] && (
                    <div className="rounded-2xl border border-[#f0e4c3] bg-white p-4">
                      <p className="text-sm font-semibold text-[#14213D]">{learningSignals[0].title}</p>
                      <p className="mt-1 text-sm text-slate-600">{learningSignals[0].detail}</p>
                    </div>
                  )}
                </div>
              </section>
            )}

            {dailyQuestion && (
              <section className="overflow-hidden rounded-3xl border border-[#d7eae6] bg-white shadow-sm">
                <div className="flex flex-col gap-4 border-b border-[#eef5f3] bg-gradient-to-r from-[#F0FAF8] to-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#FFC53D] text-lg" aria-hidden="true">✦</span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#0E7C66]">Questão do dia</p>
                      <h2 className="text-lg font-semibold text-[#14213D]">Um passo curto hoje, mais confiança amanhã.</h2>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-white px-2.5 py-1 font-semibold text-[#0E7C66]">{getSubjectName(concurso, dailyQuestion.subjectId)}</span>
                    <span className="rounded-full bg-white px-2.5 py-1 font-medium text-slate-600">{getTopicName(concurso, dailyQuestion.subjectId, dailyQuestion.topicId)}</span>
                    {dailyRevealed && <span className={`rounded-full px-2.5 py-1 font-semibold ${dailySelected === dailyQuestion.answerIndex ? "bg-emerald-100 text-emerald-800" : "bg-[#FFF3F1] text-[#b44a3f]"}`}>{dailySelected === dailyQuestion.answerIndex ? "Acertou ✓" : "Vale revisar"}</span>}
                  </div>
                </div>

                <div className="px-5 py-5 sm:px-6">
                  <p className="text-base leading-7 text-[#14213D] sm:text-lg">{dailyQuestion.statement}</p>

                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {dailyQuestion.options.map((opt, idx) => {
                      const isSelected = dailySelected === idx;
                      const showCorrect = dailyRevealed && idx === dailyQuestion.answerIndex;
                      const showWrong = dailyRevealed && isSelected && idx !== dailyQuestion.answerIndex;
                      return (
                        <button
                          key={idx}
                          onClick={() => !dailyRevealed && setDailySelected(idx)}
                          className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition sm:text-base ${showCorrect ? "border-emerald-300 bg-emerald-50" : showWrong ? "border-[#f3c9c4] bg-[#FFF3F1]" : isSelected ? "border-[#0E7C66] bg-[#F2FAF8] ring-1 ring-[#0E7C66]" : "border-[#dcebea] bg-white hover:bg-[#f8fcfb]"}`}
                        >
                          <span className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${showCorrect ? "bg-emerald-600 text-white" : showWrong ? "bg-[#FF6B57] text-white" : isSelected ? "bg-[#0E7C66] text-white" : "bg-slate-100 text-slate-600"}`}>{String.fromCharCode(65 + idx)}</span>
                          <span className="pt-0.5 text-slate-700">{opt}</span>
                        </button>
                      );
                    })}
                  </div>

                  {dailyRevealed && (
                    <div className={`mt-5 rounded-2xl border p-4 ${dailySelected === dailyQuestion.answerIndex ? "border-emerald-200 bg-emerald-50" : "border-[#f3c9c4] bg-[#FFF8F7]"}`}>
                      <p className={`font-semibold ${dailySelected === dailyQuestion.answerIndex ? "text-emerald-800" : "text-[#b44a3f]"}`}>
                        {dailySelected === dailyQuestion.answerIndex ? "Boa! Você acertou a questão do dia." : "Quase. Vamos aprender com essa."}
                      </p>
                      <p className="mt-1 text-sm text-slate-700">
                        Gabarito: <span className="font-semibold">{String.fromCharCode(65 + dailyQuestion.answerIndex)}</span>
                        {dailyQuestion.explanation ? ` — ${dailyQuestion.explanation}` : ""}
                      </p>
                    </div>
                  )}

                  <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-slate-600">
                      {dailyRevealed ? "Voltamos amanhã com uma nova questão. Bora manter a sequência?" : "Resolva agora: são só 2 minutos de constância."}
                    </p>
                    {!dailyRevealed ? (
                      <button onClick={answerDailyQuestion} disabled={dailySelected === null} className="rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654] disabled:opacity-40">
                        Responder questão do dia
                      </button>
                    ) : (
                      <button onClick={() => setTab("questoes")} className="rounded-full border border-[#d7eae6] bg-white px-6 py-3 text-sm font-semibold text-[#14213D] hover:bg-[#f7fcfb]">
                        Quero praticar mais
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}

            <section className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold text-[#14213D]">Seu desempenho por matéria</h2>
                  <span className="rounded-full bg-[#FFF6D8] px-2.5 py-1 text-xs font-semibold text-[#9a6b00]">foco no progresso</span>
                </div>
                <div className="space-y-4">
                  {performance.map((p) => (
                    <div key={p.subjectId}>
                      <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                        <span className="font-medium text-[#14213D]">{p.name}</span>
                        <span className="text-slate-500">{p.accuracy}% • {p.correct}/{p.total}</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#e7f1ef]">
                        <div className="h-2.5 rounded-full bg-[#0E7C66]" style={{ width: `${p.accuracy}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">Cobertura do edital: {p.coverage}% ({p.studied}/{p.topicsTotal} tópicos)</p>
                    </div>
                  ))}
                  {performance.length === 0 && <p className="text-sm text-slate-500">Cadastre matérias para começar.</p>}
                </div>
              </div>

              <div className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold text-[#14213D]">Vamos continuar de onde parou?</h2>
                  <button onClick={handleResetAll} className="text-xs font-medium text-slate-500 underline decoration-slate-300 hover:text-[#0E7C66]">Restaurar exemplo</button>
                </div>
                <div className="mb-4 rounded-xl bg-[#F7FCFB] p-4 border border-[#d7eae6]">
                  <p className="text-sm font-semibold text-[#14213D]">Meta do dia</p>
                  <p className="mt-1 text-sm text-slate-600">
                    {todayAnswers.length >= 10
                      ? "Meta batida! Você já fez sua parte hoje. Se quiser, faça mais um bloco curto."
                      : `Faltam ${10 - todayAnswers.length} questão(ões) para bater a meta de 10. Constância vale mais que maratona.`}
                  </p>
                  <div className="mt-3 h-2 rounded-full bg-[#dcefeb]">
                    <div className="h-2 rounded-full bg-[#FFC53D]" style={{ width: `${Math.min(100, (todayAnswers.length / 10) * 100)}%` }} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={() => setTab("questoes")} className="rounded-full bg-[#0E7C66] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0a6654]">Praticar agora</button>
                    <button onClick={() => setTab("edital")} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2 text-sm font-semibold text-[#14213D] hover:bg-[#f7fcfb]">Ver edital</button>
                  </div>
                </div>
                <ul className="space-y-3 text-sm text-slate-700">
                  <li className="flex gap-3"><span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FFF6D8] text-xs font-bold text-[#9a6b00]">1</span><span><span className="font-semibold text-[#14213D]">Monte o edital:</span> cadastre matérias e tópicos do concurso alvo.</span></li>
                  <li className="flex gap-3"><span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FFF6D8] text-xs font-bold text-[#9a6b00]">2</span><span><span className="font-semibold text-[#14213D]">Alimente o banco:</span> registre questões de provas anteriores com gabarito.</span></li>
                  <li className="flex gap-3"><span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FFF6D8] text-xs font-bold text-[#9a6b00]">3</span><span><span className="font-semibold text-[#14213D]">Pratique e revise:</span> faça blocos curtos e aprenda com o feedback.</span></li>
                </ul>
                <p className="mt-4 text-xs text-slate-500">{pendingTopics > 0 ? `Faltam ${pendingTopics} tópico(s) para cobrir seu edital.` : "Você cobriu todos os tópicos cadastrados. Ótima constância!"} Dados salvos localmente neste navegador (MVP).</p>
              </div>
            </section>

            <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
              <h2 className="mb-4 text-lg font-semibold text-[#14213D]">Histórico recente</h2>
              {answers.length === 0 ? (
                <p className="text-sm text-slate-600">Nenhuma questão respondida ainda. Que tal começar por um bloco de 5 questões?</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-500">
                      <tr><th className="py-2 pr-4">Data</th><th className="py-2 pr-4">Matéria</th><th className="py-2 pr-4">Tópico</th><th className="py-2 pr-4">Resultado</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf3f2]">
                      {answers.slice(0, 8).map((a, i) => {
                        const q = concurso.questions.find((qq) => qq.id === a.questionId);
                        return (
                          <tr key={`${a.questionId}-${a.answeredAt}-${i}`}>
                            <td className="py-2 pr-4 text-slate-600">{formatDate(a.answeredAt)}</td>
                            <td className="py-2 pr-4 text-slate-700">{q ? getSubjectName(concurso, q.subjectId) : "-"}</td>
                            <td className="py-2 pr-4 text-slate-700">{q ? getTopicName(concurso, q.subjectId, q.topicId) : "-"}</td>
                            <td className="py-2 pr-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${a.correct ? "bg-emerald-100 text-emerald-800" : "bg-[#FFEAE7] text-[#c44a3a]"}`}>{a.correct ? "Acertou" : "Vale revisar"}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {tab === "edital" && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-[#14213D]">Edital verticalizado</h2>
                  <p className="mt-1 text-sm text-slate-600">Marque os tópicos que você já estudou. O progresso aparece no painel.</p>
                </div>
                <div className="min-w-[220px]">
                  <div className="mb-1 flex items-center justify-between text-xs text-slate-600"><span>Cobertura geral</span><span className="font-semibold text-[#0E7C66]">{progress}%</span></div>
                  <div className="h-2.5 rounded-full bg-[#dcefeb]"><div className="h-2.5 rounded-full bg-[#0E7C66]" style={{ width: `${progress}%` }} /></div>
                </div>
              </div>
            </section>
            <div className="grid gap-4 lg:grid-cols-2">
              {concurso.subjects.map((subject) => {
                const studied = subject.topics.filter((t) => t.studied).length;
                const pct = subject.topics.length ? Math.round((studied / subject.topics.length) * 100) : 0;
                return (
                  <section key={subject.id} className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-[#14213D]">{subject.name}</h3>
                        <p className="text-xs text-slate-500">{studied}/{subject.topics.length} tópicos estudados • {subject.examQuestionCount ?? 0} questões no edital</p>
                      </div>
                      <span className="rounded-full bg-[#F0FAF8] px-2.5 py-1 text-xs font-semibold text-[#0E7C66]">{pct}%</span>
                    </div>
                    <div className="mb-4 h-2 rounded-full bg-[#e7f1ef]"><div className="h-2 rounded-full bg-[#0E7C66]" style={{ width: `${pct}%` }} /></div>
                    <div className="space-y-2">
                      {subject.topics.map((topic) => (
                        <label key={topic.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#edf3f2] px-3 py-2.5 hover:bg-[#f8fcfb]">
                          <input type="checkbox" checked={topic.studied} onChange={() => toggleTopic(subject.id, topic.id)} className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0E7C66] focus:ring-[#0E7C66]" />
                          <span className={`text-sm ${topic.studied ? "text-slate-500 line-through" : "text-slate-700"}`}>{topic.name}</span>
                        </label>
                      ))}
                      {subject.topics.length === 0 && <p className="text-sm text-slate-500">Nenhum tópico cadastrado ainda.</p>}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        )}

        {tab === "questoes" && (
          <div className="space-y-5">
            <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-[#14213D]">Praticar questões</h2>
                  <p className="mt-1 text-sm text-slate-600">Uma questão por vez. Responda, veja o feedback e siga em frente.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm">
                    <span className="mb-1 block font-medium text-slate-700">Matéria</span>
                    <select value={filterSubject} onChange={(e) => { setFilterSubject(e.target.value); setFilterTopic("all"); }} className="w-full rounded-xl border border-[#d7eae6] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0E7C66]">
                      <option value="all">Todas as matérias</option>
                      {concurso.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block font-medium text-slate-700">Tópico</span>
                    <select value={filterTopic} onChange={(e) => setFilterTopic(e.target.value)} disabled={filterSubject === "all"} className="w-full rounded-xl border border-[#d7eae6] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0E7C66] disabled:bg-slate-50">
                      <option value="all">Todos os tópicos</option>
                      {filteredTopics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </label>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm sm:p-6">
              {!currentQuestion ? (
                <div className="py-8 text-center">
                  <p className="text-base font-semibold text-[#14213D]">Nenhuma questão encontrada com esse filtro.</p>
                  <p className="mt-2 text-sm text-slate-600">Cadastre questões manualmente ou escolha outra matéria.</p>
                  <button onClick={() => setTab("cadastro")} className="mt-4 rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]">Ir para cadastro</button>
                </div>
              ) : (
                <div>
                  <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-[#F0FAF8] px-2.5 py-1 font-semibold text-[#0E7C66]">{getSubjectName(concurso, currentQuestion.subjectId)}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">{getTopicName(concurso, currentQuestion.subjectId, currentQuestion.topicId)}</span>
                    <span className="rounded-full bg-[#FFF6D8] px-2.5 py-1 font-medium text-[#9a6b00]">{currentQuestion.source} • {currentQuestion.year}</span>
                    <span className="ml-auto font-medium text-slate-500">Questão {practiceIndex + 1} de {practiceQuestions.length}</span>
                  </div>
                  <p className="text-base leading-7 text-[#14213D] sm:text-lg">{currentQuestion.statement}</p>
                  <div className="mt-5 space-y-3">
                    {currentQuestion.options.map((opt, idx) => {
                      const isSelected = selectedOption === idx;
                      const showCorrect = revealed && idx === currentQuestion.answerIndex;
                      const showWrong = revealed && isSelected && idx !== currentQuestion.answerIndex;
                      return (
                        <button key={idx} onClick={() => !revealed && setSelectedOption(idx)} className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition sm:text-base ${showCorrect ? "border-emerald-300 bg-emerald-50" : showWrong ? "border-[#f3c9c4] bg-[#FFF3F1]" : isSelected ? "border-[#0E7C66] bg-[#F2FAF8] ring-1 ring-[#0E7C66]" : "border-[#dcebea] bg-white hover:bg-[#f8fcfb]"}`}>
                          <span className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${showCorrect ? "bg-emerald-600 text-white" : showWrong ? "bg-[#FF6B57] text-white" : isSelected ? "bg-[#0E7C66] text-white" : "bg-slate-100 text-slate-600"}`}>{String.fromCharCode(65 + idx)}</span>
                          <span className="pt-0.5 text-slate-700">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {revealed && (
                    <div className={`mt-5 rounded-2xl border p-4 ${selectedOption === currentQuestion.answerIndex ? "border-emerald-200 bg-emerald-50" : "border-[#f3c9c4] bg-[#FFF8F7]"}`}>
                      <p className={`font-semibold ${selectedOption === currentQuestion.answerIndex ? "text-emerald-800" : "text-[#b44a3f]"}`}>{selectedOption === currentQuestion.answerIndex ? "Boa! Você acertou." : "Quase. Vamos aprender com essa."}</p>
                      <p className="mt-1 text-sm text-slate-700">Gabarito: <span className="font-semibold">{String.fromCharCode(65 + currentQuestion.answerIndex)}</span>{currentQuestion.explanation ? ` — ${currentQuestion.explanation}` : ""}</p>
                    </div>
                  )}
                  <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex gap-2">
                      <button onClick={prevQuestion} disabled={practiceIndex === 0} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2.5 text-sm font-semibold text-[#14213D] disabled:opacity-40">Anterior</button>
                      <button onClick={nextQuestion} disabled={practiceIndex >= practiceQuestions.length - 1} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2.5 text-sm font-semibold text-[#14213D] disabled:opacity-40">Próxima</button>
                    </div>
                    {!revealed ? (
                      <button onClick={answerCurrentQuestion} disabled={selectedOption === null} className="rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654] disabled:opacity-40">Confirmar resposta</button>
                    ) : (
                      <button onClick={nextQuestion} disabled={practiceIndex >= practiceQuestions.length - 1} className="rounded-full bg-[#14213D] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1f325a] disabled:opacity-40">{practiceIndex >= practiceQuestions.length - 1 ? "Fim do bloco" : "Próxima questão"}</button>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {tab === "simulado" && (
          <div className="space-y-5">
            <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-[#14213D]">Simulado rápido</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    A distribuição respeita as matérias e a quantidade de questões informadas no edital cadastrado.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="text-sm">
                    <span className="mb-1 block font-medium text-slate-700">Quantidade do simulado</span>
                    <select value={simSize} onChange={(e) => setSimSize(Number(e.target.value))} className="w-full rounded-xl border border-[#d7eae6] bg-white px-3 py-2.5 text-sm">
                      {[5, 10, 15, 20].map((n) => <option key={n} value={n}>{n} questões</option>)}
                    </select>
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block font-medium text-slate-700">Tempo de prova</span>
                    <select value={simTimeLimit} onChange={(e) => setSimTimeLimit(Number(e.target.value))} className="w-full rounded-xl border border-[#d7eae6] bg-white px-3 py-2.5 text-sm">
                      <option value={300}>5 minutos</option>
                      <option value={600}>10 minutos</option>
                      <option value={900}>15 minutos</option>
                      <option value={1800}>30 minutos</option>
                    </select>
                  </label>
                  <div className="flex items-end gap-2">
                    <button onClick={startSimulado} className="w-full rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]">Iniciar simulado</button>
                  </div>
                </div>
              </div>

              <div className="mt-5 rounded-2xl border border-[#e6f1ef] bg-[#F7FCFB] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#14213D]">Distribuição por matéria</p>
                  <p className="text-xs text-slate-500">Total previsto no edital: {totalExamQuestions} questões</p>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {plannedDistribution.map((item) => (
                    <div key={item.subjectId} className="flex items-center justify-between gap-3 rounded-xl border border-[#e6f1ef] bg-white px-3 py-2.5">
                      <div>
                        <p className="text-sm font-medium text-[#14213D]">{item.subjectName}</p>
                        <p className="text-xs text-slate-500">edital: {concurso.subjects.find((s) => s.id === item.subjectId)?.examQuestionCount ?? 0} • tópicos: {item.topicsCount}</p>
                      </div>
                      <span className="rounded-full bg-[#F0FAF8] px-2.5 py-1 text-xs font-semibold text-[#0E7C66]">{item.questionCount}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  As cotas são proporcionais ao edital. Se faltarem questões cadastradas para alguma matéria, o simulado usa o que existe e avisa.
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm sm:p-6">
              {simQuestions.length === 0 ? (
                <p className="text-sm text-slate-600">Escolha a quantidade e o tempo, depois clique em <span className="font-semibold">Iniciar simulado</span>.</p>
              ) : simFinished ? (
                <div className="py-6 text-center">
                  <p className="text-sm font-semibold uppercase tracking-wide text-[#0E7C66]">Simulado concluído</p>
                  <p className="mt-2 text-4xl font-bold text-[#14213D]">{simScore.correct}/{simScore.total}</p>
                  <p className="mt-2 text-slate-600">Aproveitamento: {simScore.total ? Math.round((simScore.correct / simScore.total) * 100) : 0}%</p>
                  <p className="mt-1 text-sm text-slate-500">Tempo usado: {simStartedAt ? Math.floor((simNow - simStartedAt) / 1000) : 0}s de {simTimeLimit}s</p>
                  <p className="mt-3 text-sm text-slate-600">{simScore.correct === simScore.total ? "Mandou muito bem! Continue mantendo a constância." : "Bom treino. Revise os erros e siga para o próximo bloco."}</p>
                  {simDistribution.length > 0 && (
                    <div className="mx-auto mt-5 max-w-2xl rounded-2xl border border-[#e6f1ef] bg-[#F7FCFB] p-4 text-left">
                      <p className="text-sm font-semibold text-[#14213D]">Distribuição aplicada</p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {simDistribution.map((item) => (
                          <div key={item.subjectId} className="flex items-center justify-between gap-3 text-sm">
                            <span className="text-slate-600">{item.subjectName}</span>
                            <span className="font-semibold text-[#0E7C66]">{item.questionCount}</span>
                          </div>
                        ))}
                      </div>
                      {simShortages.length > 0 && (
                        <p className="mt-3 text-xs text-[#b44a3f]">Faltaram questões no banco: {simShortages.join("; ")}.</p>
                      )}
                    </div>
                  )}
                  <div className="mt-5 flex justify-center gap-3">
                    <button onClick={startSimulado} className="rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]">Fazer outro</button>
                    <button onClick={() => setTab("questoes")} className="rounded-full border border-[#d7eae6] bg-white px-5 py-2.5 text-sm font-semibold text-[#14213D]">Praticar por tópico</button>
                  </div>
                </div>
              ) : (() => {
                const q = simQuestions[simIndex];
                const answered = simAnswers[q.id] !== undefined;
                const chosen = answered ? simAnswers[q.id] : simSelected;
                return (
                  <div>
                    <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-[#F0FAF8] px-2.5 py-1 font-semibold text-[#0E7C66]">{getSubjectName(concurso, q.subjectId)}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">{getTopicName(concurso, q.subjectId, q.topicId)}</span>
                      <span className={`ml-auto rounded-full px-2.5 py-1 font-semibold ${simRemainingSeconds <= 30 ? "bg-[#FFEAE7] text-[#c44a3a]" : "bg-[#FFF6D8] text-[#9a6b00]"}`}>
                        ⏱ {Math.floor(simRemainingSeconds / 60)}:{String(simRemainingSeconds % 60).padStart(2, "0")}
                      </span>
                      <span className="font-medium text-slate-500">Questão {simIndex + 1} de {simQuestions.length}</span>
                    </div>
                    <p className="text-base leading-7 text-[#14213D] sm:text-lg">{q.statement}</p>
                    <div className="mt-5 space-y-3">
                      {q.options.map((opt, idx) => {
                        const isSelected = chosen === idx;
                        const showCorrect = answered && idx === q.answerIndex;
                        const showWrong = answered && isSelected && idx !== q.answerIndex;
                        return (
                          <button key={idx} onClick={() => !answered && setSimSelected(idx)} className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition sm:text-base ${showCorrect ? "border-emerald-300 bg-emerald-50" : showWrong ? "border-[#f3c9c4] bg-[#FFF3F1]" : isSelected ? "border-[#0E7C66] bg-[#F2FAF8] ring-1 ring-[#0E7C66]" : "border-[#dcebea] bg-white hover:bg-[#f8fcfb]"}`}>
                            <span className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${showCorrect ? "bg-emerald-600 text-white" : showWrong ? "bg-[#FF6B57] text-white" : isSelected ? "bg-[#0E7C66] text-white" : "bg-slate-100 text-slate-600"}`}>{String.fromCharCode(65 + idx)}</span>
                            <span className="pt-0.5 text-slate-700">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <div className={`mt-5 rounded-2xl border p-4 ${simAnswers[q.id] === q.answerIndex ? "border-emerald-200 bg-emerald-50" : "border-[#f3c9c4] bg-[#FFF8F7]"}`}>
                        <p className={`font-semibold ${simAnswers[q.id] === q.answerIndex ? "text-emerald-800" : "text-[#b44a3f]"}`}>{simAnswers[q.id] === q.answerIndex ? "Boa! Você acertou." : "Quase. Vamos aprender com essa."}</p>
                        <p className="mt-1 text-sm text-slate-700">Gabarito: <span className="font-semibold">{String.fromCharCode(65 + q.answerIndex)}</span>{q.explanation ? ` — ${q.explanation}` : ""}</p>
                      </div>
                    )}
                    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-sm text-slate-500">Acertos até agora: <span className="font-semibold text-[#14213D]">{simScore.correct}</span></p>
                      {!answered ? (
                        <button onClick={confirmSimAnswer} disabled={simSelected === null} className="rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654] disabled:opacity-40">Confirmar resposta</button>
                      ) : (
                        <button onClick={nextSim} className="rounded-full bg-[#14213D] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1f325a]">{simIndex < simQuestions.length - 1 ? "Próxima questão" : "Ver resultado"}</button>
                      )}
                    </div>
                  </div>
                );
              })()}
            </section>
          </div>
        )}

        {tab === "insights" && (
          <div className="space-y-6">
            <section className="rounded-3xl border border-[#d7eae6] bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-start gap-4">
                <span className="mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FFF6D8] text-xl">✦</span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#9a6b00]">Insights da IA</p>
                  <h2 className="text-lg font-semibold text-[#14213D]">Como você aprende melhor</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Esta primeira versão roda localmente no navegador e observa acertos, erros repetidos, tempo por questão e evolução nos simulados. Ela sugere o próximo foco sem punir erro: o objetivo é ajustar o caminho.
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    Base técnico futura: mover esses sinais para um serviço com modelo open source (ex.: Ollama/Llama) quando o backend entrar, mantendo seus dados sob seu controle.
                  </p>
                </div>
              </div>
            </section>

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Respostas analisadas" value={String(answers.length)} detail="inclui prática, simulado e questão do dia" color="#14213D" />
              <StatCard label="Simulados registrados" value={String(simulados.length)} detail="histórico para comparar evolução" color="#0E7C66" />
              <StatCard label="Respostas lentas" value={String(slowAnswers)} detail="2+ minutos por questão" color="#d97706" />
              <StatCard label="Sinais detectados" value={String(learningSignals.length)} detail="padrões observados pela IA local" color="#0E7C66" />
            </section>

            <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
              <h3 className="text-lg font-semibold text-[#14213D]">Sinais observados</h3>
              {learningSignals.length === 0 ? (
                <p className="mt-2 text-sm text-slate-600">Ainda não há sinais suficientes. Responda algumas questões para a IA aprender seu padrão.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {learningSignals.map((signal, index) => {
                    const severity = signal.severity === "alta" ? "bg-[#FFEAE7] text-[#b44a3f]" : signal.severity === "media" ? "bg-[#FFF6D8] text-[#9a6b00]" : "bg-emerald-100 text-emerald-800";
                    return (
                      <div key={`${signal.kind}-${index}`} className="rounded-2xl border border-[#edf3f2] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-[#14213D]">{signal.title}</p>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${severity}`}>{signal.severity === "alta" ? "prioridade" : signal.severity === "media" ? "atenção" : "ok"}</span>
                        </div>
                        <p className="mt-1 text-sm text-slate-600">{signal.detail}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
              <h3 className="text-lg font-semibold text-[#14213D]">Próximo tópico sugerido</h3>
              {nextTopicSuggestion ? (
                <div className="mt-3 flex flex-col gap-3 rounded-2xl bg-[#F7FCFB] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold text-[#14213D]">{nextTopicSuggestion.subjectName}</p>
                    <p className="text-sm text-slate-600">{nextTopicSuggestion.topicName} • {nextTopicSuggestion.wrong} erro(s) registrado(s)</p>
                  </div>
                  <button onClick={() => setTab("questoes")} className="rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]">Praticar esse tópico</button>
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-600">Responda questões para receber uma sugestão personalizada.</p>
              )}
            </section>
          </div>
        )}

        {tab === "cadastro" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold text-[#14213D]">Adicionar matéria</h2>
              <p className="mt-1 text-sm text-slate-600">Use o edital do concurso para montar a estrutura e informe a quantidade de questões da matéria.</p>
              <form onSubmit={handleAddSubject} className="mt-4 space-y-3">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Nome da matéria</span>
                  <input value={subjectName} onChange={(e) => setSubjectName(e.target.value)} placeholder="Ex.: Direito Penal" className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]" />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Questões no edital</span>
                  <input type="number" min="0" value={subjectQuestionCount} onChange={(e) => setSubjectQuestionCount(e.target.value)} placeholder="Ex.: 10" className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]" />
                </label>
                <button type="submit" className="rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]">Adicionar matéria</button>
              </form>
            </section>

            <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold text-[#14213D]">Adicionar tópico</h2>
              <p className="mt-1 text-sm text-slate-600">Quebre a matéria em tópicos menores para estudar com clareza.</p>
              <form onSubmit={handleAddTopic} className="mt-4 space-y-3">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Matéria</span>
                  <select value={topicSubjectId} onChange={(e) => setTopicSubjectId(e.target.value)} className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]">
                    <option value="">Selecione</option>
                    {concurso.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Nome do tópico</span>
                  <input value={topicName} onChange={(e) => setTopicName(e.target.value)} placeholder="Ex.: Crimes em espécie" className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]" />
                </label>
                <button type="submit" className="rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]">Adicionar tópico</button>
              </form>
            </section>

            <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm lg:col-span-2">
              <h2 className="text-lg font-semibold text-[#14213D]">Cadastrar questão (manual)</h2>
              <p className="mt-1 text-sm text-slate-600">Registre questões de provas anteriores ou similares da área policial.</p>
              <form onSubmit={handleAddQuestion} className="mt-4 grid gap-4 md:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Matéria</span>
                  <select value={qSubjectId} onChange={(e) => { setQSubjectId(e.target.value); const first = concurso.subjects.find((s) => s.id === e.target.value)?.topics[0]?.id ?? ""; setQTopicId(first); }} className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]">
                    <option value="">Selecione</option>
                    {concurso.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Tópico</span>
                  <select value={qTopicId} onChange={(e) => setQTopicId(e.target.value)} className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]">
                    <option value="">Selecione</option>
                    {qTopicOptions.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Ano</span>
                  <input type="number" value={qYear} onChange={(e) => setQYear(e.target.value)} className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]" />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Fonte / banca</span>
                  <input value={qSource} onChange={(e) => setQSource(e.target.value)} placeholder="Ex.: Vunesp - PM-SP 2023" className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]" />
                </label>
                <label className="block text-sm md:col-span-2">
                  <span className="mb-1 block font-medium text-slate-700">Enunciado</span>
                  <textarea value={qStatement} onChange={(e) => setQStatement(e.target.value)} rows={4} className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]" placeholder="Digite o enunciado da questão..." />
                </label>
                <div className="grid gap-3 md:col-span-2 md:grid-cols-2">
                  {qOptions.map((opt, idx) => (
                    <label key={idx} className="block text-sm">
                      <span className="mb-1 block font-medium text-slate-700">Alternativa {String.fromCharCode(65 + idx)}</span>
                      <input value={opt} onChange={(e) => { const next = [...qOptions]; next[idx] = e.target.value; setQOptions(next); }} className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]" />
                    </label>
                  ))}
                </div>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Gabarito</span>
                  <select value={qAnswer} onChange={(e) => setQAnswer(Number(e.target.value))} className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]">
                    {qOptions.map((_, idx) => <option key={idx} value={idx}>Alternativa {String.fromCharCode(65 + idx)}</option>)}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Explicação (opcional)</span>
                  <input value={qExplanation} onChange={(e) => setQExplanation(e.target.value)} placeholder="Explique por que essa é a resposta certa" className="w-full rounded-xl border border-[#d7eae6] px-3 py-2.5 outline-none focus:border-[#0E7C66]" />
                </label>
                <div className="md:col-span-2 flex flex-wrap items-center gap-3">
                  <button type="submit" className="rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654]">Salvar questão</button>
                  <button type="button" onClick={handleResetAll} className="rounded-full border border-[#e7caca] bg-white px-5 py-3 text-sm font-semibold text-[#b44a3f] hover:bg-[#fff8f7]">Restaurar dados de exemplo</button>
                </div>
              </form>
            </section>
          </div>
        )}

        <footer className="mt-8 pb-4 text-center text-xs text-slate-500">
          <p><span className="font-semibold text-[#14213D]">Facilita</span> <span className="font-semibold text-[#0E7C66]">Concursos</span> • IA local explicável + simulados com tempo de prova • foco em constância, não em promessa milagrosa.</p>
        </footer>
      </div>
    </div>
  );
}
