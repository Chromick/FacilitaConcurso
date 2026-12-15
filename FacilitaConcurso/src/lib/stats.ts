import type { Concurso, StudyAnswer } from "./types";

export function getTotalTopics(concurso: Concurso) {
  return concurso.subjects.reduce((acc, s) => acc + s.topics.length, 0);
}

export function getStudiedTopics(concurso: Concurso) {
  return concurso.subjects.reduce(
    (acc, s) => acc + s.topics.filter((t) => t.studied).length,
    0,
  );
}

export function getProgressPercent(concurso: Concurso) {
  const total = getTotalTopics(concurso);
  if (total === 0) return 0;
  return Math.round((getStudiedTopics(concurso) / total) * 100);
}

export function getAccuracy(answers: StudyAnswer[]) {
  if (answers.length === 0) return 0;
  const correct = answers.filter((a) => a.correct).length;
  return Math.round((correct / answers.length) * 100);
}

export function getSubjectName(concurso: Concurso, subjectId: string) {
  return concurso.subjects.find((s) => s.id === subjectId)?.name ?? "Matéria";
}

export function getTopicName(concurso: Concurso, subjectId: string, topicId: string) {
  const subject = concurso.subjects.find((s) => s.id === subjectId);
  return subject?.topics.find((t) => t.id === topicId)?.name ?? "Tópico";
}

export function getPerformanceBySubject(concurso: Concurso, answers: StudyAnswer[]) {
  return concurso.subjects.map((subject) => {
    const subjectAnswers = answers.filter((a) => {
      const q = concurso.questions.find((qq) => qq.id === a.questionId);
      return q?.subjectId === subject.id;
    });
    const correct = subjectAnswers.filter((a) => a.correct).length;
    const total = subjectAnswers.length;
    const accuracy = total === 0 ? 0 : Math.round((correct / total) * 100);
    const studied = subject.topics.filter((t) => t.studied).length;
    const topicsTotal = subject.topics.length;
    const coverage = topicsTotal === 0 ? 0 : Math.round((studied / topicsTotal) * 100);
    return {
      subjectId: subject.id,
      name: subject.name,
      total,
      correct,
      accuracy,
      studied,
      topicsTotal,
      coverage,
    };
  });
}
