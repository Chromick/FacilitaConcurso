/**
 * Lógica pura do simulado fiel à prova (Fase 1, fatia 3).
 *
 * "Fiel" = mesma distribuição de questões por matéria do edital, mesmo
 * tempo total e mesma regra de pontuação (incl. penalidade estilo
 * Cebraspe). Fidelidade honesta: se o banco não cobre uma matéria, o plano
 * diz quanto falta e a montagem completa com excedentes de outras matérias
 * reportando o desvio — nunca finge que a distribuição é a do edital.
 *
 * Funções puras e testáveis (RNG injetável) — ver
 * scripts/test-simulado-fiel.mjs.
 */

import type { Concurso, ExamFormat, Question, StudyAnswer } from "./types";

export const DEFAULT_EXAM_DURATION_MINUTES = 240; // 4h
export const DEFAULT_EXAM_FORMAT: ExamFormat = "multipla-escolha";

export type ExamConfig = {
  durationMinutes: number;
  format: ExamFormat;
  penaltyPerError: 0 | 1;
};

/**
 * Configuração da prova com padrões para dados antigos sem os campos.
 * Sem penalidade registrada, certo/errado assume 1 (estilo Cebraspe) e
 * múltipla escolha assume 0 — tudo editável na tela de preparação.
 */
export function getExamConfig(concurso: Concurso, override?: Partial<ExamConfig>): ExamConfig {
  const format = override?.format ?? concurso.examFormat ?? DEFAULT_EXAM_FORMAT;
  const duration = override?.durationMinutes ?? concurso.examDurationMinutes;
  const penalty = override?.penaltyPerError ?? concurso.penaltyPerError;
  return {
    durationMinutes:
      typeof duration === "number" && Number.isFinite(duration) && duration >= 1
        ? Math.round(duration)
        : DEFAULT_EXAM_DURATION_MINUTES,
    format,
    penaltyPerError: penalty === 0 || penalty === 1 ? penalty : format === "certo-errado" ? 1 : 0,
  };
}

export type SimuladoPlanSubject = {
  subjectId: string;
  subjectName: string;
  /** Questões que o edital prevê para a matéria. */
  required: number;
  /** Questões da matéria que existem no banco. */
  available: number;
  /** max(0, required − available): quanto falta importar. */
  missing: number;
  /** max(0, available − required): excedente que pode completar outras. */
  surplus: number;
};

export type SimuladoPlan = {
  subjects: SimuladoPlanSubject[];
  totalRequired: number;
  /** Questões do banco que pertencem a alguma matéria do edital. */
  totalAvailable: number;
  totalMissing: number;
  /** Quantas questões o simulado terá de fato: min(exigido, banco). */
  buildableQuestions: number;
  /** true só quando o banco cobre a distribuição inteira do edital. */
  canBuildFaithfully: boolean;
  durationMinutes: number;
  format: ExamFormat;
  penaltyPerError: 0 | 1;
};

function requiredOf(examQuestionCount: number): number {
  return Number.isFinite(examQuestionCount) ? Math.max(0, Math.floor(examQuestionCount)) : 0;
}

export function planSimulado(concurso: Concurso, override?: Partial<ExamConfig>): SimuladoPlan {
  const config = getExamConfig(concurso, override);
  const availableBySubject = new Map<string, number>();
  for (const question of concurso.questions) {
    availableBySubject.set(question.subjectId, (availableBySubject.get(question.subjectId) ?? 0) + 1);
  }

  const subjects = concurso.subjects.map((subject) => {
    const required = requiredOf(subject.examQuestionCount);
    const available = availableBySubject.get(subject.id) ?? 0;
    return {
      subjectId: subject.id,
      subjectName: subject.name,
      required,
      available,
      missing: Math.max(0, required - available),
      surplus: Math.max(0, available - required),
    };
  });

  const totalRequired = subjects.reduce((sum, s) => sum + s.required, 0);
  const totalAvailable = subjects.reduce((sum, s) => sum + s.available, 0);
  const totalMissing = subjects.reduce((sum, s) => sum + s.missing, 0);

  return {
    subjects,
    totalRequired,
    totalAvailable,
    totalMissing,
    buildableQuestions: Math.min(totalRequired, totalAvailable),
    canBuildFaithfully: totalRequired > 0 && totalMissing === 0,
    durationMinutes: config.durationMinutes,
    format: config.format,
    penaltyPerError: config.penaltyPerError,
  };
}

export type BuiltSimuladoSubject = SimuladoPlanSubject & {
  /** Questões da matéria que entraram na prova montada. */
  included: number;
  /** included − required (negativo = faltou; positivo = completou outra). */
  deviation: number;
};

export type BuiltSimulado = {
  /** Ordem da prova: agrupada por matéria (ordem do edital), embaralhada dentro. */
  questions: Question[];
  plan: SimuladoPlan;
  distribution: BuiltSimuladoSubject[];
  /** true quando alguma matéria entrou com mais questões que o edital pede. */
  completedWithOtherSubjects: boolean;
};

type AnswerStats = { count: number; lastAt: number };

function statsByQuestion(answersHistory: StudyAnswer[]): Map<string, AnswerStats> {
  const stats = new Map<string, AnswerStats>();
  for (const answer of answersHistory) {
    const at = Date.parse(answer.answeredAt);
    const current = stats.get(answer.questionId) ?? { count: 0, lastAt: 0 };
    current.count += 1;
    if (Number.isFinite(at) && at > current.lastAt) current.lastAt = at;
    stats.set(answer.questionId, current);
  }
  return stats;
}

/**
 * Ordena o pool por preferência de uso: nunca respondidas primeiro; depois
 * as respondidas menos vezes; em empate, as respondidas há mais tempo.
 * O RNG só desempata — não fura a preferência.
 */
function byPreference(pool: Question[], stats: Map<string, AnswerStats>, rng: () => number): Question[] {
  return pool
    .map((question) => {
      const s = stats.get(question.id);
      return {
        question,
        count: s?.count ?? 0,
        lastAt: s?.lastAt ?? 0,
        tie: rng(),
      };
    })
    .sort((a, b) => a.count - b.count || a.lastAt - b.lastAt || a.tie - b.tie)
    .map((item) => item.question);
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Monta a prova fiel: por matéria sorteia até o exigido no edital,
 * preferindo questões inéditas para o aluno. Se faltar questão numa
 * matéria, completa com excedentes das outras (rodízio entre matérias,
 * para não despejar tudo numa só) e reporta o desvio por matéria.
 * Nunca repete questão na mesma prova. Se o banco inteiro é menor que a
 * prova, monta com tudo que existe — e o plano/distribuição dizem isso.
 */
export function buildSimulado(
  concurso: Concurso,
  answersHistory: StudyAnswer[],
  rng: () => number = Math.random,
  override?: Partial<ExamConfig>,
): BuiltSimulado {
  const plan = planSimulado(concurso, override);
  const stats = statsByQuestion(answersHistory);

  const queues = new Map<string, Question[]>();
  for (const subject of concurso.subjects) {
    const pool = concurso.questions.filter((q) => q.subjectId === subject.id);
    queues.set(subject.id, byPreference(pool, stats, rng));
  }

  const pickedBySubject = new Map<string, Question[]>();
  let pickedTotal = 0;

  // 1) Cota de cada matéria, na ordem do edital.
  for (const item of plan.subjects) {
    const queue = queues.get(item.subjectId) ?? [];
    const take = Math.min(item.required, queue.length);
    pickedBySubject.set(item.subjectId, queue.splice(0, take));
    pickedTotal += take;
  }

  // 2) Completa o total da prova com excedentes, em rodízio entre matérias.
  let deficit = plan.totalRequired - pickedTotal;
  while (deficit > 0) {
    let progressed = false;
    for (const item of plan.subjects) {
      if (deficit <= 0) break;
      const queue = queues.get(item.subjectId) ?? [];
      const next = queue.shift();
      if (!next) continue;
      pickedBySubject.get(item.subjectId)?.push(next);
      pickedTotal += 1;
      deficit -= 1;
      progressed = true;
    }
    if (!progressed) break; // banco acabou: prova menor que o edital
  }

  const distribution: BuiltSimuladoSubject[] = plan.subjects.map((item) => {
    const included = pickedBySubject.get(item.subjectId)?.length ?? 0;
    return { ...item, included, deviation: included - item.required };
  });

  const questions = plan.subjects.flatMap((item) =>
    shuffle(pickedBySubject.get(item.subjectId) ?? [], rng),
  );

  return {
    questions,
    plan,
    distribution,
    completedWithOtherSubjects: distribution.some((d) => d.deviation > 0),
  };
}

export type SimuladoScoreSubject = {
  subjectId: string;
  total: number;
  correct: number;
  wrong: number;
  blank: number;
  net: number;
};

export type SimuladoScore = {
  total: number;
  correct: number;
  wrong: number;
  blank: number;
  /** acertos − penalidade × erros; pode ser negativa (como no Cebraspe). */
  netScore: number;
  /** % de acertos sobre o total da prova montada. */
  grossPercent: number;
  /** % da nota líquida sobre o total (pode ser negativo). */
  netPercent: number;
  penaltyPerError: 0 | 1;
  bySubject: SimuladoScoreSubject[];
};

function percent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

/**
 * Corrige a prova. `chosen` mapeia questionId → índice escolhido;
 * ausente/null/−1 = em branco (branco não sofre penalidade).
 */
export function scoreSimulado(
  questions: Question[],
  chosen: Record<string, number | null | undefined>,
  penaltyPerError: 0 | 1,
): SimuladoScore {
  let correct = 0;
  let wrong = 0;
  let blank = 0;
  const bySubjectMap = new Map<string, SimuladoScoreSubject>();

  for (const question of questions) {
    const subjectScore =
      bySubjectMap.get(question.subjectId) ??
      ({ subjectId: question.subjectId, total: 0, correct: 0, wrong: 0, blank: 0, net: 0 } satisfies SimuladoScoreSubject);
    subjectScore.total += 1;

    const pick = chosen[question.id];
    if (pick === undefined || pick === null || pick < 0 || pick >= question.options.length) {
      blank += 1;
      subjectScore.blank += 1;
    } else if (pick === question.answerIndex) {
      correct += 1;
      subjectScore.correct += 1;
    } else {
      wrong += 1;
      subjectScore.wrong += 1;
    }
    bySubjectMap.set(question.subjectId, subjectScore);
  }

  const bySubject = [...bySubjectMap.values()].map((s) => ({
    ...s,
    net: s.correct - penaltyPerError * s.wrong,
  }));
  const total = questions.length;
  const netScore = correct - penaltyPerError * wrong;

  return {
    total,
    correct,
    wrong,
    blank,
    netScore,
    grossPercent: percent(correct, total),
    netPercent: percent(netScore, total),
    penaltyPerError,
    bySubject,
  };
}
