"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildSimulado,
  getExamConfig,
  planSimulado,
  scoreSimulado,
  type BuiltSimuladoSubject,
  type ExamConfig,
  type SimuladoScore,
} from "@/lib/simulado-fiel";
import { scopedKey } from "@/lib/auth";
import type { Concurso, Question, StudyAnswer } from "@/lib/types";

export type SimuladoFielCompletion = {
  questions: Question[];
  chosen: Record<string, number>;
  /** Segundos gastos em cada questão (aproximado pelo tempo nela). */
  dwellSeconds: Record<string, number>;
  startedAt: number;
  finishedAt: number;
  elapsedSeconds: number;
  timeLimitSeconds: number;
  timedOut: boolean;
  score: SimuladoScore;
  distribution: BuiltSimuladoSubject[];
  config: ExamConfig;
};

type Phase = "prep" | "running" | "result";

type Draft = {
  concursoId: string;
  questionIds: string[];
  chosen: Record<string, number>;
  marked: string[];
  index: number;
  startedAt: number;
  config: ExamConfig;
  distribution: BuiltSimuladoSubject[];
  dwellSeconds: Record<string, number>;
};

const DRAFT_KEY = "facilita-concurso:simulado-fiel:draft:v1";

/** Relógio de eventos (cliques/timer) — nunca chamado durante o render. */
function clockNow(): number {
  return Date.now();
}

function loadDraft(concurso: Concurso): (Draft & { questions: Question[] }) | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(scopedKey(DRAFT_KEY));
    if (!raw) return null;
    const draft = JSON.parse(raw) as Draft;
    if (draft.concursoId !== concurso.id || !Array.isArray(draft.questionIds) || draft.questionIds.length === 0) {
      return null;
    }
    const byId = new Map(concurso.questions.map((q) => [q.id, q]));
    const questions = draft.questionIds
      .map((id) => byId.get(id))
      .filter((q): q is Question => q !== undefined);
    if (questions.length !== draft.questionIds.length) return null;
    if (!Number.isFinite(draft.startedAt) || !draft.config) return null;
    return { ...draft, questions };
  } catch {
    return null;
  }
}

function fmtDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

function optionLabel(question: Question, index: number): string {
  const text = question.options[index]?.trim().toLowerCase();
  if (text === "certo") return "C";
  if (text === "errado") return "E";
  return String.fromCharCode(65 + index);
}

const inputClass =
  "w-full rounded-xl border border-[#d7eae6] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0E7C66]";
const labelClass = "mb-1 block text-sm font-medium text-slate-700";

export default function SimuladoFiel({
  concurso,
  answers,
  onConfigChange,
  onComplete,
  onGoPractice,
}: {
  concurso: Concurso;
  answers: StudyAnswer[];
  onConfigChange: (config: ExamConfig) => void;
  onComplete: (completion: SimuladoFielCompletion) => void;
  onGoPractice?: () => void;
}) {
  // Restaura prova em andamento (refresh no meio de uma prova de 4h não
  // pode apagar tudo). Este componente só monta após clique na aba, já
  // hidratado, então ler o localStorage no estado inicial é seguro.
  const [restored] = useState(() => loadDraft(concurso));
  const initialConfig = restored?.config ?? getExamConfig(concurso);

  const [phase, setPhase] = useState<Phase>(restored ? "running" : "prep");
  const [hoursText, setHoursText] = useState(String(Math.floor(initialConfig.durationMinutes / 60)));
  const [minutesText, setMinutesText] = useState(String(initialConfig.durationMinutes % 60));
  const [format, setFormat] = useState<ExamConfig["format"]>(initialConfig.format);
  const [penalty, setPenalty] = useState<0 | 1>(initialConfig.penaltyPerError);

  const [questions, setQuestions] = useState<Question[]>(restored?.questions ?? []);
  const [distribution, setDistribution] = useState<BuiltSimuladoSubject[]>(restored?.distribution ?? []);
  const [examConfig, setExamConfig] = useState<ExamConfig>(initialConfig);
  const [chosen, setChosen] = useState<Record<string, number>>(restored?.chosen ?? {});
  const [marked, setMarked] = useState<string[]>(restored?.marked ?? []);
  const [index, setIndex] = useState(
    Math.min(restored?.index ?? 0, Math.max(0, (restored?.questions.length ?? 1) - 1)),
  );
  const [startedAt, setStartedAt] = useState<number | null>(restored?.startedAt ?? null);
  const [now, setNow] = useState(() => clockNow());
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [result, setResult] = useState<{
    score: SimuladoScore;
    elapsedSeconds: number;
    timedOut: boolean;
  } | null>(null);

  const finishedRef = useRef(false);
  const dwellRef = useRef<Record<string, number>>({ ...(restored?.dwellSeconds ?? {}) });
  const segmentRef = useRef<{ questionId: string; since: number } | null>(
    restored ? { questionId: restored.questions[0].id, since: clockNow() } : null,
  );

  const durationTotal = (Number(hoursText) || 0) * 60 + (Number(minutesText) || 0);
  const durationValid = durationTotal >= 1 && durationTotal <= 720;
  const config: ExamConfig = {
    durationMinutes: durationValid ? durationTotal : initialConfig.durationMinutes,
    format,
    penaltyPerError: penalty,
  };
  const plan = useMemo(
    () => planSimulado(concurso, { durationMinutes: config.durationMinutes, format, penaltyPerError: penalty }),
    [concurso, config.durationMinutes, format, penalty],
  );

  const timeLimitSeconds = examConfig.durationMinutes * 60;
  const elapsedSeconds = startedAt ? Math.floor((now - startedAt) / 1000) : 0;
  const remainingSeconds = Math.max(0, timeLimitSeconds - elapsedSeconds);
  const answeredCount = questions.filter((q) => chosen[q.id] !== undefined).length;
  const blankCount = questions.length - answeredCount;
  const current = questions[index] ?? null;

  function subjectName(subjectId: string): string {
    return concurso.subjects.find((s) => s.id === subjectId)?.name ?? "Matéria";
  }
  function topicName(question: Question): string {
    const subject = concurso.subjects.find((s) => s.id === question.subjectId);
    return subject?.topics.find((t) => t.id === question.topicId)?.name ?? "Tópico";
  }

  function flushDwell() {
    const segment = segmentRef.current;
    if (!segment) return;
    const seconds = Math.max(0, Math.round((clockNow() - segment.since) / 1000));
    dwellRef.current[segment.questionId] = (dwellRef.current[segment.questionId] ?? 0) + seconds;
    segmentRef.current = null;
  }

  function goTo(nextIndex: number) {
    if (nextIndex < 0 || nextIndex >= questions.length || nextIndex === index) return;
    flushDwell();
    setIndex(nextIndex);
    segmentRef.current = { questionId: questions[nextIndex].id, since: clockNow() };
  }

  function start() {
    if (!durationValid || plan.buildableQuestions === 0) return;
    const built = buildSimulado(concurso, answers, Math.random, config);
    if (built.questions.length === 0) return;
    finishedRef.current = false;
    dwellRef.current = {};
    segmentRef.current = { questionId: built.questions[0].id, since: clockNow() };
    setQuestions(built.questions);
    setDistribution(built.distribution);
    setExamConfig(config);
    setChosen({});
    setMarked([]);
    setIndex(0);
    setResult(null);
    setConfirmFinish(false);
    setConfirmAbandon(false);
    setStartedAt(clockNow());
    setNow(clockNow());
    setPhase("running");
  }

  function finish(timedOut: boolean) {
    if (finishedRef.current || phase !== "running" || !startedAt || questions.length === 0) return;
    finishedRef.current = true;
    flushDwell();
    const finishedAt = clockNow();
    const elapsed = timedOut
      ? timeLimitSeconds
      : Math.min(timeLimitSeconds, Math.max(0, Math.round((finishedAt - startedAt) / 1000)));
    const score = scoreSimulado(questions, chosen, examConfig.penaltyPerError);
    try {
      localStorage.removeItem(scopedKey(DRAFT_KEY));
    } catch {
      // sem localStorage: segue sem rascunho
    }
    setResult({ score, elapsedSeconds: elapsed, timedOut });
    setConfirmFinish(false);
    setPhase("result");
    onComplete({
      questions,
      chosen,
      dwellSeconds: { ...dwellRef.current },
      startedAt,
      finishedAt,
      elapsedSeconds: elapsed,
      timeLimitSeconds,
      timedOut,
      score,
      distribution,
      config: examConfig,
    });
  }

  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });

  // Cronômetro da prova.
  useEffect(() => {
    if (phase !== "running") return;
    const timer = setInterval(() => setNow(clockNow()), 500);
    return () => clearInterval(timer);
  }, [phase]);

  // Entrega automática ao zerar o tempo.
  useEffect(() => {
    if (phase === "running" && startedAt && remainingSeconds <= 0) {
      finishRef.current(true);
    }
  }, [phase, startedAt, remainingSeconds]);

  // Rascunho da prova em andamento (sobrevive a refresh/fechar a aba).
  useEffect(() => {
    if (phase !== "running" || !startedAt || questions.length === 0) return;
    const draft: Draft = {
      concursoId: concurso.id,
      questionIds: questions.map((q) => q.id),
      chosen,
      marked,
      index,
      startedAt,
      config: examConfig,
      distribution,
      dwellSeconds: { ...dwellRef.current },
    };
    try {
      localStorage.setItem(scopedKey(DRAFT_KEY), JSON.stringify(draft));
    } catch {
      // sem localStorage: prova segue só em memória
    }
  }, [phase, startedAt, questions, chosen, marked, index, examConfig, distribution, concurso.id]);

  function abandon() {
    finishedRef.current = true;
    try {
      localStorage.removeItem(scopedKey(DRAFT_KEY));
    } catch {
      // idem
    }
    segmentRef.current = null;
    setQuestions([]);
    setDistribution([]);
    setChosen({});
    setMarked([]);
    setIndex(0);
    setStartedAt(null);
    setConfirmAbandon(false);
    setConfirmFinish(false);
    setPhase("prep");
  }

  function backToPrep() {
    setResult(null);
    setQuestions([]);
    setDistribution([]);
    setChosen({});
    setMarked([]);
    setIndex(0);
    setStartedAt(null);
    setPhase("prep");
  }

  function updateConfig(patch: Partial<ExamConfig>) {
    const next: ExamConfig = { ...config, ...patch };
    if (patch.format !== undefined) setFormat(patch.format);
    if (patch.penaltyPerError !== undefined) setPenalty(patch.penaltyPerError);
    if (patch.durationMinutes !== undefined) {
      setHoursText(String(Math.floor(patch.durationMinutes / 60)));
      setMinutesText(String(patch.durationMinutes % 60));
    }
    onConfigChange(next);
  }

  function updateDuration(hours: string, minutes: string) {
    setHoursText(hours);
    setMinutesText(minutes);
    const total = (Number(hours) || 0) * 60 + (Number(minutes) || 0);
    if (total >= 1 && total <= 720) {
      onConfigChange({ ...config, durationMinutes: total });
    }
  }

  /* ------------------------------ Preparação ------------------------------ */
  if (phase === "prep") {
    const missingSubjects = plan.subjects.filter((s) => s.missing > 0);
    const coverage =
      plan.totalRequired > 0
        ? Math.min(100, Math.round((plan.buildableQuestions / plan.totalRequired) * 100))
        : 0;
    return (
      <div className="space-y-5">
        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-[#14213D]">Simulado fiel à prova 🎯</h2>
          <p className="mt-1 text-sm text-slate-600">
            Mesma distribuição de questões por matéria do edital, mesmo tempo total e mesma regra de
            pontuação — sem correção durante a prova, como no dia real. As questões preferem as que
            você ainda não respondeu e vêm agrupadas por matéria, na ordem do edital.
          </p>

          <div className="mt-4 grid gap-4 rounded-2xl border border-[#e6f1ef] bg-[#F7FCFB] p-4 md:grid-cols-4">
            <label className="block">
              <span className={labelClass}>Duração — horas</span>
              <input value={hoursText} onChange={(e) => updateDuration(e.target.value, minutesText)} inputMode="numeric" className={inputClass} />
            </label>
            <label className="block">
              <span className={labelClass}>Duração — minutos</span>
              <input value={minutesText} onChange={(e) => updateDuration(hoursText, e.target.value)} inputMode="numeric" className={inputClass} />
            </label>
            <label className="block">
              <span className={labelClass}>Formato</span>
              <select
                value={format}
                onChange={(e) => {
                  const nextFormat = e.target.value as ExamConfig["format"];
                  updateConfig({
                    format: nextFormat,
                    penaltyPerError: nextFormat === "certo-errado" ? 1 : 0,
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
                value={String(penalty)}
                onChange={(e) => updateConfig({ penaltyPerError: e.target.value === "1" ? 1 : 0 })}
                className={inputClass}
              >
                <option value="0">Sem penalidade</option>
                <option value="1">Um erro anula um acerto</option>
              </select>
            </label>
            {!durationValid && (
              <p className="text-sm text-[#b44a3f] md:col-span-4">
                Informe uma duração entre 1 minuto e 12 horas para começar.
              </p>
            )}
            <p className="text-xs text-slate-500 md:col-span-4">
              Duração, formato e penalidade vêm do edital (ajustáveis aqui e salvos no concurso). As
              questões vêm do seu banco do jeito que foram importadas — o formato registrado não
              converte questão de múltipla escolha em certo/errado.
            </p>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="min-w-[540px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#e6f1ef] text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Matéria</th>
                  <th className="py-2 pr-3 font-semibold">Na prova</th>
                  <th className="py-2 pr-3 font-semibold">No banco</th>
                  <th className="py-2 font-semibold">Faltam</th>
                </tr>
              </thead>
              <tbody>
                {plan.subjects.map((s) => (
                  <tr key={s.subjectId} className="border-b border-[#f0f6f5]">
                    <td className="py-2.5 pr-3 font-medium text-[#14213D]">{s.subjectName}</td>
                    <td className="py-2.5 pr-3">{s.required}</td>
                    <td className="py-2.5 pr-3">{s.available}</td>
                    <td className="py-2.5">
                      {s.missing > 0 ? (
                        <span className="rounded-full bg-[#FFF3F1] px-2.5 py-1 text-xs font-semibold text-[#b44a3f]">
                          faltam {s.missing}
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                          cobre ✓
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                <tr className="font-semibold text-[#14213D]">
                  <td className="py-2.5 pr-3">Total</td>
                  <td className="py-2.5 pr-3">{plan.totalRequired}</td>
                  <td className="py-2.5 pr-3">{plan.totalAvailable}</td>
                  <td className="py-2.5">{plan.totalMissing > 0 ? plan.totalMissing : "—"}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
              <span>Cobertura do banco para a prova do edital</span>
              <span className="font-semibold text-[#0E7C66]">
                {plan.buildableQuestions}/{plan.totalRequired} questões ({coverage}%)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-[#dcefeb]">
              <div
                className={`h-2.5 rounded-full ${plan.canBuildFaithfully ? "bg-[#0E7C66]" : "bg-[#FFC53D]"}`}
                style={{ width: `${coverage}%` }}
              />
            </div>
          </div>

          {plan.totalRequired === 0 ? (
            <div className="mt-4 rounded-xl border border-[#f0dfb7] bg-[#FFF9E8] px-4 py-3 text-sm text-[#7a5b00]">
              O edital atual não prevê questões por matéria, então não dá para montar a prova fiel.
              Jogue o edital em PDF ou ajuste as quantidades no cadastro.
            </div>
          ) : plan.totalAvailable === 0 ? (
            <div className="mt-4 rounded-xl border border-[#f0dfb7] bg-[#FFF9E8] px-4 py-3 text-sm text-[#7a5b00]">
              Seu banco ainda não tem questões das matérias do edital. Importe uma prova antiga na aba{" "}
              <strong>Prova antiga</strong> e volte aqui — sem questão no banco, não há simulado.
            </div>
          ) : plan.canBuildFaithfully ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              Seu banco cobre a distribuição inteira do edital: {plan.totalRequired} questões em{" "}
              {fmtDuration(config.durationMinutes)}
              {config.penaltyPerError === 1 ? ", com um erro anulando um acerto" : ""}. Bora simular o dia da prova?
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-[#f0dfb7] bg-[#FFF9E8] px-4 py-3 text-sm text-[#7a5b00]">
              <p className="font-semibold">O banco ainda não cobre o edital inteiro — sendo honesto:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {missingSubjects.map((s) => (
                  <li key={s.subjectId}>
                    faltam {s.missing} questões de {s.subjectName} — importe uma prova antiga ou o
                    simulado completa com outras matérias
                  </li>
                ))}
              </ul>
              <p className="mt-1">
                {plan.buildableQuestions < plan.totalRequired
                  ? `Como o banco total é menor que a prova, o simulado terá ${plan.buildableQuestions} questões em vez de ${plan.totalRequired}.`
                  : `O simulado terá as ${plan.totalRequired} questões, mas com a distribuição desviada do edital (mostro o desvio no resultado).`}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={start}
            disabled={!durationValid || plan.buildableQuestions === 0}
            className="mt-5 w-full rounded-full bg-[#0E7C66] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#0a6654] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
          >
            Começar simulado fiel ({plan.buildableQuestions} questões · {fmtDuration(config.durationMinutes)})
          </button>
        </section>
      </div>
    );
  }

  /* ------------------------------- Resultado ------------------------------ */
  if (phase === "result" && result) {
    const { score } = result;
    const bySubject = new Map(score.bySubject.map((s) => [s.subjectId, s]));
    const deviations = distribution.filter((d) => d.deviation !== 0);
    const avgSeconds = score.total > 0 ? Math.round(result.elapsedSeconds / score.total) : 0;
    return (
      <div className="space-y-5">
        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm sm:p-6">
          <p className="text-sm font-semibold uppercase tracking-wide text-[#0E7C66]">
            Simulado fiel concluído{result.timedOut ? " (tempo esgotado — entregue automaticamente)" : ""}
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-2">
            <p className="text-5xl font-bold text-[#14213D]">
              {score.netScore}
              <span className="text-2xl text-slate-400">/{score.total}</span>
            </p>
            <div className="text-sm text-slate-600">
              <p>
                Nota líquida: <strong className="text-[#14213D]">{score.netPercent}%</strong>
                {score.penaltyPerError === 1 ? " (um erro anulou um acerto)" : ""}
              </p>
              <p>
                Aproveitamento bruto: <strong className="text-[#14213D]">{score.grossPercent}%</strong> de acertos
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Acertos", value: String(score.correct), color: "#0E7C66" },
              { label: "Erros", value: String(score.wrong), color: "#b44a3f" },
              { label: "Em branco", value: String(score.blank), color: "#64748b" },
              { label: "Tempo usado", value: fmtClock(result.elapsedSeconds), color: "#14213D" },
              { label: "Média/questão", value: fmtClock(avgSeconds), color: "#14213D" },
              { label: "Tempo da prova", value: fmtDuration(examConfig.durationMinutes), color: "#14213D" },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl border border-[#d7eae6] bg-[#F7FCFB] p-3">
                <p className="text-xs text-slate-500">{card.label}</p>
                <p className="mt-1 text-2xl font-bold" style={{ color: card.color }}>{card.value}</p>
              </div>
            ))}
          </div>

          {deviations.length > 0 && (
            <div className="mt-4 rounded-xl border border-[#f0dfb7] bg-[#FFF9E8] px-4 py-3 text-sm text-[#7a5b00]">
              A distribuição desviou do edital porque o banco não cobria tudo:{" "}
              {deviations
                .map((d) => `${d.subjectName} entrou com ${d.included} em vez de ${d.required}`)
                .join("; ")}
              . Importar mais provas antigas deixa o próximo simulado mais fiel.
            </div>
          )}

          <div className="mt-5 overflow-x-auto">
            <table className="min-w-[540px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#e6f1ef] text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Matéria</th>
                  <th className="py-2 pr-3 font-semibold">Acertos/exigido</th>
                  <th className="py-2 pr-3 font-semibold">Erros</th>
                  <th className="py-2 pr-3 font-semibold">Brancos</th>
                  <th className="py-2 font-semibold">Líquida</th>
                </tr>
              </thead>
              <tbody>
                {distribution.map((d) => {
                  const s = bySubject.get(d.subjectId);
                  return (
                    <tr key={d.subjectId} className="border-b border-[#f0f6f5]">
                      <td className="py-2.5 pr-3 font-medium text-[#14213D]">{d.subjectName}</td>
                      <td className="py-2.5 pr-3">
                        {s?.correct ?? 0}/{d.required}
                        {d.included !== d.required && (
                          <span className="text-xs text-slate-400"> (entraram {d.included})</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">{s?.wrong ?? 0}</td>
                      <td className="py-2.5 pr-3">{s?.blank ?? 0}</td>
                      <td className="py-2.5 font-semibold">{s?.net ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={backToPrep} className="rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]">
              Fazer outro simulado
            </button>
            {onGoPractice && (
              <button type="button" onClick={onGoPractice} className="rounded-full border border-[#d7eae6] bg-white px-5 py-2.5 text-sm font-semibold text-[#14213D]">
                Praticar por tópico
              </button>
            )}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            As respostas respondidas entraram no seu histórico e contam no desempenho/insights. Questões
            em branco não contam como erro no histórico.
          </p>
        </section>

        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold text-[#14213D]">Revisão questão a questão</h3>
          <p className="mt-1 text-sm text-slate-600">Abra cada questão para ver o gabarito e a explicação, quando houver.</p>
          <div className="mt-4 space-y-2">
            {questions.map((q, i) => {
              const pick = chosen[q.id];
              const status = pick === undefined ? "branco" : pick === q.answerIndex ? "acerto" : "erro";
              return (
                <details key={q.id} className="rounded-2xl border border-[#e6f1ef] bg-[#F7FCFB] px-4 py-3">
                  <summary className="cursor-pointer text-sm font-medium text-[#14213D]">
                    <span
                      className={`mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white ${
                        status === "acerto" ? "bg-emerald-600" : status === "erro" ? "bg-[#FF6B57]" : "bg-slate-400"
                      }`}
                    >
                      {status === "acerto" ? "✓" : status === "erro" ? "✗" : "—"}
                    </span>
                    Questão {i + 1} · {subjectName(q.subjectId)} ·{" "}
                    {status === "branco" ? "em branco" : status === "acerto" ? "acertou" : "errou"}
                    {status === "erro" && (
                      <span className="ml-2 rounded-full bg-[#FFF6D8] px-2 py-0.5 text-[11px] font-semibold text-[#9a6b00]">
                        entrou na revisão
                      </span>
                    )}
                  </summary>
                  <p className="mt-3 text-sm leading-6 text-[#14213D]">{q.statement}</p>
                  <div className="mt-3 space-y-2">
                    {q.options.map((opt, idx) => {
                      const isCorrect = idx === q.answerIndex;
                      const isPick = pick === idx;
                      return (
                        <div
                          key={idx}
                          className={`flex items-start gap-3 rounded-xl border px-3 py-2 text-sm ${
                            isCorrect
                              ? "border-emerald-300 bg-emerald-50"
                              : isPick
                                ? "border-[#f3c9c4] bg-[#FFF3F1]"
                                : "border-[#e6f1ef] bg-white"
                          }`}
                        >
                          <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                            {optionLabel(q, idx)}
                          </span>
                          <span className="text-slate-700">
                            {opt}
                            {isCorrect && <strong className="text-emerald-700"> · gabarito</strong>}
                            {isPick && !isCorrect && <strong className="text-[#b44a3f]"> · sua resposta</strong>}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-sm text-slate-600">
                    Gabarito: <strong>{optionLabel(q, q.answerIndex)}</strong>
                    {pick !== undefined && (
                      <>
                        {" "}· Sua resposta: <strong>{optionLabel(q, pick)}</strong>
                      </>
                    )}
                    {q.explanation ? ` — ${q.explanation}` : ""}
                  </p>
                </details>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  /* --------------------------------- Prova -------------------------------- */
  if (!current) return null;
  const lowTime = remainingSeconds < 15 * 60;
  const criticalTime = remainingSeconds < 5 * 60;
  const isMarked = marked.includes(current.id);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`rounded-2xl px-4 py-2 text-center ${
              criticalTime
                ? "bg-[#FFEAE7] text-[#c44a3a]"
                : lowTime
                  ? "bg-[#FFF6D8] text-[#9a6b00]"
                  : "bg-[#F0FAF8] text-[#0E7C66]"
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide">Tempo restante</p>
            <p className="text-2xl font-bold leading-none tabular-nums">{fmtClock(remainingSeconds)}</p>
          </div>
          <div className="text-sm text-slate-600">
            <p>
              <strong className="text-[#14213D]">{answeredCount}</strong>/{questions.length} respondidas ·{" "}
              {blankCount} em branco · {marked.length} marcadas p/ revisar
            </p>
            <p className="text-xs text-slate-500">
              Sem correção durante a prova
              {examConfig.penaltyPerError === 1 ? " · um erro anula um acerto: branco pode valer mais que chute" : ""}
              . Se atualizar a página, a prova continua de onde parou.
            </p>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setConfirmAbandon((v) => !v)}
              className="rounded-full border border-[#e7caca] bg-white px-4 py-2.5 text-sm font-semibold text-[#b44a3f] hover:bg-[#fff8f7]"
            >
              Desistir
            </button>
            <button
              type="button"
              onClick={() => setConfirmFinish((v) => !v)}
              className="rounded-full bg-[#14213D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1f325a]"
            >
              Finalizar prova
            </button>
          </div>
        </div>

        <div className="mt-4 h-2 rounded-full bg-[#e7f1ef]">
          <div
            className="h-2 rounded-full bg-[#0E7C66] transition-all"
            style={{ width: `${questions.length ? (answeredCount / questions.length) * 100 : 0}%` }}
          />
        </div>
        {lowTime && (
          <p className={`mt-3 text-sm font-semibold ${criticalTime ? "text-[#c44a3a]" : "text-[#9a6b00]"}`}>
            {criticalTime ? "Menos de 5 minutos! Confira as marcadas e prepare a entrega." : "Menos de 15 minutos para o fim da prova."}
          </p>
        )}

        {confirmFinish && (
          <div className="mt-4 rounded-2xl border border-[#f0dfb7] bg-[#FFF9E8] p-4 text-sm text-[#7a5b00]">
            <p className="font-semibold">Entregar a prova agora?</p>
            <p className="mt-1">
              Você respondeu {answeredCount} de {questions.length} questões
              {blankCount > 0 ? `, com ${blankCount} em branco` : ""}
              {marked.length > 0 ? ` e ${marked.length} marcada(s) para revisar` : ""}. Depois de entregar,
              não dá para voltar.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => finish(false)} className="rounded-full bg-[#14213D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1f325a]">
                Entregar mesmo assim
              </button>
              <button type="button" onClick={() => setConfirmFinish(false)} className="rounded-full border border-[#e6d4a8] bg-white px-5 py-2.5 text-sm font-semibold text-[#14213D]">
                Voltar para a prova
              </button>
            </div>
          </div>
        )}
        {confirmAbandon && (
          <div className="mt-4 rounded-2xl border border-[#f3c9c4] bg-[#FFF8F7] p-4 text-sm text-[#7a3b33]">
            <p className="font-semibold">Desistir deste simulado?</p>
            <p className="mt-1">Nada será registrado no histórico e as respostas desta prova serão descartadas.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={abandon} className="rounded-full bg-[#b44a3f] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9c3f35]">
                Desistir e descartar
              </button>
              <button type="button" onClick={() => setConfirmAbandon(false)} className="rounded-full border border-[#e7caca] bg-white px-5 py-2.5 text-sm font-semibold text-[#14213D]">
                Continuar a prova
              </button>
            </div>
          </div>
        )}

        <div className="mt-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Grade de questões — verde: respondida · amarelo: marcada p/ revisar
          </p>
          <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto pr-1">
            {questions.map((q, i) => {
              const answered = chosen[q.id] !== undefined;
              const qMarked = marked.includes(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`Ir para a questão ${i + 1}${answered ? ", respondida" : ""}${qMarked ? ", marcada para revisar" : ""}`}
                  className={`relative h-11 w-11 rounded-lg text-sm font-bold transition ${
                    i === index
                      ? "bg-[#14213D] text-white ring-2 ring-[#FFC53D]"
                      : answered
                        ? "bg-[#0E7C66] text-white hover:bg-[#0a6654]"
                        : "border border-[#d7eae6] bg-white text-[#14213D] hover:bg-[#f2faf8]"
                  }`}
                >
                  {i + 1}
                  {qMarked && (
                    <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#FFC53D] ring-1 ring-white" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-[#F0FAF8] px-2.5 py-1 font-semibold text-[#0E7C66]">{subjectName(current.subjectId)}</span>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">{topicName(current)}</span>
          <span className="rounded-full bg-[#FFF6D8] px-2.5 py-1 font-medium text-[#9a6b00]">{current.source} • {current.year}</span>
          <span className="ml-auto font-medium text-slate-500">Questão {index + 1} de {questions.length}</span>
        </div>
        <p className="text-base leading-7 text-[#14213D] sm:text-lg">{current.statement}</p>
        <div className="mt-5 space-y-3">
          {current.options.map((opt, idx) => {
            const isSelected = chosen[current.id] === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() =>
                  setChosen((prev) => {
                    const next = { ...prev };
                    if (next[current.id] === idx) delete next[current.id];
                    else next[current.id] = idx;
                    return next;
                  })
                }
                className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition sm:text-base ${
                  isSelected
                    ? "border-[#0E7C66] bg-[#F2FAF8] ring-1 ring-[#0E7C66]"
                    : "border-[#dcebea] bg-white hover:bg-[#f8fcfb]"
                }`}
              >
                <span
                  className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isSelected ? "bg-[#0E7C66] text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {optionLabel(current, idx)}
                </span>
                <span className="pt-0.5 text-slate-700">{opt}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Toque de novo na alternativa marcada para deixar a questão em branco.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => goTo(index - 1)} disabled={index === 0} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2.5 text-sm font-semibold text-[#14213D] disabled:opacity-40">
              Anterior
            </button>
            <button type="button" onClick={() => goTo(index + 1)} disabled={index >= questions.length - 1} className="rounded-full border border-[#d7eae6] bg-white px-4 py-2.5 text-sm font-semibold text-[#14213D] disabled:opacity-40">
              Próxima
            </button>
            <button
              type="button"
              onClick={() =>
                setMarked((prev) =>
                  prev.includes(current.id) ? prev.filter((id) => id !== current.id) : [...prev, current.id],
                )
              }
              className={`rounded-full border px-4 py-2.5 text-sm font-semibold ${
                isMarked
                  ? "border-[#FFC53D] bg-[#FFF6D8] text-[#9a6b00]"
                  : "border-[#d7eae6] bg-white text-[#14213D]"
              }`}
            >
              {isMarked ? "★ Marcada p/ revisar" : "☆ Marcar p/ revisar"}
            </button>
          </div>
          {index < questions.length - 1 ? (
            <button type="button" onClick={() => goTo(index + 1)} className="rounded-full bg-[#0E7C66] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0a6654]">
              Próxima questão
            </button>
          ) : (
            <button type="button" onClick={() => setConfirmFinish(true)} className="rounded-full bg-[#14213D] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1f325a]">
              Revisar e finalizar
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
