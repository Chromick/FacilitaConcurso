import type { Concurso, LearningSignal, SimuladoRecord, StudyAnswer } from "./types";

const SLOW_THRESHOLD_SECONDS = 120;
const FAST_THRESHOLD_SECONDS = 8;
const REPEATED_ERROR_THRESHOLD = 2;

function subjectTopic(concurso: Concurso, questionId: string) {
  const question = concurso.questions.find((q) => q.id === questionId);
  if (!question) return null;
  return { subjectId: question.subjectId, topicId: question.topicId };
}

function label(concurso: Concurso, subjectId: string, topicId: string) {
  const subject = concurso.subjects.find((s) => s.id === subjectId);
  const topic = subject?.topics.find((t) => t.id === topicId);
  return {
    subjectName: subject?.name ?? "Matéria",
    topicName: topic?.name ?? "Tópico",
  };
}

export function buildLearningSignals(
  concurso: Concurso,
  answers: StudyAnswer[],
  simulados: SimuladoRecord[],
): LearningSignal[] {
  const signals: LearningSignal[] = [];
  const questionStats = new Map<string, { attempts: number; wrong: number; totalTime: number; timedOut: number }>();

  for (const answer of answers) {
    const ref = subjectTopic(concurso, answer.questionId);
    if (!ref) continue;
    const current = questionStats.get(answer.questionId) ?? { attempts: 0, wrong: 0, totalTime: 0, timedOut: 0 };
    current.attempts++;
    if (!answer.correct) current.wrong++;
    current.totalTime += answer.timeSpentSeconds ?? 0;
    if (answer.timedOut) current.timedOut++;
    questionStats.set(answer.questionId, current);
  }

  for (const [questionId, stats] of questionStats) {
    const ref = subjectTopic(concurso, questionId);
    if (!ref) continue;
    const names = label(concurso, ref.subjectId, ref.topicId);

    if (stats.wrong >= REPEATED_ERROR_THRESHOLD) {
      signals.push({
        kind: "erro-repetido",
        subjectId: ref.subjectId,
        topicId: ref.topicId,
        title: `${names.topicName}: revise a base`,
        detail: `Você errou ${stats.wrong} vezes questões desse tópico. Vale reler o conteúdo e refazer uma versão comentada.`,
        severity: "alta",
      });
    }

    const avgTime = stats.attempts ? stats.totalTime / stats.attempts : 0;
    if (avgTime >= SLOW_THRESHOLD_SECONDS) {
      signals.push({
        kind: "lento",
        subjectId: ref.subjectId,
        topicId: ref.topicId,
        title: `${names.topicName}: tempo acima do esperado`,
        detail: `Média de ${Math.round(avgTime)}s por questão. Isso pode indicar insegurança no conteúdo ou na leitura do enunciado.`,
        severity: "media",
      });
    }

    if (stats.timedOut > 0) {
      signals.push({
        kind: "tempo-esgotado",
        subjectId: ref.subjectId,
        topicId: ref.topicId,
        title: `${names.topicName}: treine sob tempo`,
        detail: `O tempo esgotou ${stats.timedOut} vez(es) nesse tópico. Faça blocos curtos com cronômetro para ganhar fluência.`,
        severity: "alta",
      });
    }

    if (avgTime > 0 && avgTime < FAST_THRESHOLD_SECONDS) {
      signals.push({
        kind: "muito-rapido",
        subjectId: ref.subjectId,
        topicId: ref.topicId,
        title: `${names.topicName}: ritmo muito acelerado`,
        detail: `Média de ${Math.round(avgTime)}s. Se os acertos estiverem altos, ótimo; se não, tente ler as palavras-chave com mais calma.`,
        severity: "baixa",
      });
    }
  }

  const recentSimulados = simulados.slice(0, 3);
  if (recentSimulados.length >= 2) {
    const first = recentSimulados[recentSimulados.length - 1].correctAnswers / Math.max(recentSimulados[recentSimulados.length - 1].totalQuestions, 1);
    const last = recentSimulados[0].correctAnswers / Math.max(recentSimulados[0].totalQuestions, 1);
    if (last > first) {
      signals.push({
        kind: "boa-evolucao",
        subjectId: "geral",
        topicId: "geral",
        title: "Seu desempeno está subindo",
        detail: `Aproveitamento do último simulado: ${Math.round(last * 100)}%, contra ${Math.round(first * 100)}% no primeiro. Continue com blocos curtos e constantes.`,
        severity: "baixa",
      });
    }
  }

  const unique = new Map<string, LearningSignal>();
  for (const signal of signals) {
    const key = `${signal.kind}-${signal.subjectId}-${signal.topicId}`;
    if (!unique.has(key)) unique.set(key, signal);
  }
  return [...unique.values()].slice(0, 8);
}

export function suggestNextTopic(concurso: Concurso, answers: StudyAnswer[]) {
  const wrongByTopic = new Map<string, number>();

  for (const answer of answers) {
    if (answer.correct) continue;
    const ref = subjectTopic(concurso, answer.questionId);
    if (!ref) continue;
    const key = `${ref.subjectId}:${ref.topicId}`;
    wrongByTopic.set(key, (wrongByTopic.get(key) ?? 0) + 1);
  }

  const candidates = concurso.subjects.flatMap((subject) =>
    subject.topics.map((topic) => {
      const wrong = wrongByTopic.get(`${subject.id}:${topic.id}`) ?? 0;
      return { subjectId: subject.id, subjectName: subject.name, topicId: topic.id, topicName: topic.name, wrong, studied: topic.studied };
    }),
  );

  candidates.sort((a, b) => b.wrong - a.wrong || Number(a.studied) - Number(b.studied));
  return candidates[0] ?? null;
}
