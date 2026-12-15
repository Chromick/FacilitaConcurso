import type { Concurso, Question, Subject } from "./types";

export type SimDistribution = {
  subjectId: string;
  subjectName: string;
  questionCount: number;
  topicsCount: number;
};

function roundByTopicWeight(concurso: Concurso, total: number) {
  const totalWeight = concurso.subjects.reduce((sum, s) => sum + Math.max(s.examQuestionCount, s.topics.length, 0), 0);
  if (totalWeight === 0) return new Map<string, number>();

  const exact = concurso.subjects.map((subject) => {
    const weight = Math.max(subject.examQuestionCount, subject.topics.length, 0);
    return { subjectId: subject.id, exact: (weight / totalWeight) * total, weight };
  });

  const result = new Map<string, number>();
  for (const item of exact) result.set(item.subjectId, Math.floor(item.exact));

  let used = [...result.values()].reduce((sum, value) => sum + value, 0);
  const remainders = exact
    .map((item) => ({ subjectId: item.subjectId, remainder: item.exact - Math.floor(item.exact), weight: item.weight }))
    .sort((a, b) => b.remainder - a.remainder || b.weight - a.weight);

  let index = 0;
  while (used < total && remainders.length > 0) {
    const current = remainders[index % remainders.length];
    result.set(current.subjectId, (result.get(current.subjectId) ?? 0) + 1);
    used++;
    index++;
  }

  return result;
}

export function getSimuladoDistribution(concurso: Concurso, total: number): SimDistribution[] {
  const quotas = roundByTopicWeight(concurso, total);
  return concurso.subjects.map((subject) => ({
    subjectId: subject.id,
    subjectName: subject.name,
    questionCount: quotas.get(subject.id) ?? 0,
    topicsCount: subject.topics.length,
  }));
}

function shuffle<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}

function pickQuestionsFromSubject(concurso: Concurso, subject: Subject, count: number) {
  const topicIds = new Set(subject.topics.map((topic) => topic.id));
  const pool = shuffle(concurso.questions.filter((q) => q.subjectId === subject.id && topicIds.has(q.topicId)));
  if (pool.length === 0) return { questions: [] as Question[], shortage: count };

  const picked: Question[] = [];
  const topicIdsOrdered = shuffle([...topicIds]);

  // Primeiro tenta distribuir entre os tópicos do edital.
  for (const topicId of topicIdsOrdered) {
    if (picked.length >= count) break;
    const topicQuestion = pool.find((q) => q.topicId === topicId && !picked.some((p) => p.id === q.id));
    if (topicQuestion) picked.push(topicQuestion);
  }

  // Depois completa com questões da matéria, respeitando o tamanho pedido.
  for (const question of pool) {
    if (picked.length >= count) break;
    if (!picked.some((p) => p.id === question.id)) picked.push(question);
  }

  return { questions: picked, shortage: Math.max(0, count - picked.length) };
}

export function buildSimulado(concurso: Concurso, total: number) {
  const distribution = getSimuladoDistribution(concurso, total);
  const questions: Question[] = [];
  const shortages: string[] = [];

  for (const item of distribution) {
    if (item.questionCount === 0) continue;
    const subject = concurso.subjects.find((s) => s.id === item.subjectId);
    if (!subject) continue;
    const result = pickQuestionsFromSubject(concurso, subject, item.questionCount);
    questions.push(...result.questions);
    if (result.shortage > 0) {
      shortages.push(`${subject.name}: ${result.shortage} questão(ões)`);
    }
  }

  return {
    questions: shuffle(questions),
    distribution,
    shortages,
  };
}
