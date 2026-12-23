import { dueCards, type Flashcard } from "./srs";
import { pesosSessaoAdaptativa, type PerfilAprendizagem } from "./perfil";
import type { Concurso, StudyAnswer } from "./types";

/**
 * Sessão do dia: monta um bloco curto (~15 min) a partir do estado real
 * do aluno, explicando o porquê de cada item — sem caixa-preta.
 * 1) revisões devidas do SRS; 2) questões da matéria mais fraca (com
 * mínimo de respostas para não chutar; sem dado, vale o peso na prova);
 * 3) um tópico ainda não estudado.
 */

export type SessionItemKind = "revisoes" | "questoes" | "topico";

export type SessionItem = {
  id: SessionItemKind;
  kind: SessionItemKind;
  title: string;
  /** Por que este item entrou na sessão, em uma linha. */
  why: string;
  count: number;
  subjectId?: string;
  subjectName?: string;
  topicId?: string;
  topicName?: string;
};

export type DailySession = {
  date: string;
  estimatedMinutes: number;
  items: SessionItem[];
  /** Matéria escolhida para as questões e o motivo (para a UI explicar). */
  focusSubjectId?: string;
  focusReason: "desempenho" | "peso-na-prova" | "sem-questoes" | "adaptativa";
};

export const MIN_ANSWERS_FOR_WEAKNESS = 5;
export const SESSION_QUESTION_TARGET = 5;
export const SESSION_REVIEW_CAP = 20;

type SubjectStats = {
  subjectId: string;
  name: string;
  examQuestionCount: number;
  bankQuestions: number;
  answers: number;
  correct: number;
  accuracy: number | null;
};

function subjectStats(concurso: Concurso, answers: StudyAnswer[]): SubjectStats[] {
  const questionSubject = new Map(concurso.questions.map((q) => [q.id, q.subjectId]));
  return concurso.subjects.map((subject) => {
    const subjectAnswers = answers.filter((a) => questionSubject.get(a.questionId) === subject.id);
    const correct = subjectAnswers.filter((a) => a.correct).length;
    return {
      subjectId: subject.id,
      name: subject.name,
      examQuestionCount: Math.max(0, subject.examQuestionCount ?? 0),
      bankQuestions: concurso.questions.filter((q) => q.subjectId === subject.id).length,
      answers: subjectAnswers.length,
      correct,
      accuracy: subjectAnswers.length ? Math.round((correct / subjectAnswers.length) * 100) : null,
    };
  });
}

export function buildDailySession(
  concurso: Concurso,
  answers: StudyAnswer[],
  cards: Flashcard[],
  today: string,
  perfil?: PerfilAprendizagem | null,
): DailySession {
  const items: SessionItem[] = [];

  const due = dueCards(cards, today);
  const reviewTarget = Math.min(due.length, SESSION_REVIEW_CAP);
  items.push({
    id: "revisoes",
    kind: "revisoes",
    title: due.length === 0 ? "Nenhuma revisão devida hoje" : `Revisar ${reviewTarget} flashcard${reviewTarget === 1 ? "" : "s"}`,
    why:
      due.length === 0
        ? "Sua fila está em dia — erro novo entra aqui automaticamente."
        : due.length > reviewTarget
          ? `${due.length} cards devidos; a sessão pega os ${reviewTarget} mais atrasados para caber no bloco curto.`
          : "Cards que venceram hoje — revisar no prazo é o que fixa.",
    count: reviewTarget,
  });

  const stats = subjectStats(concurso, answers);
  const withBank = stats.filter((s) => s.bankQuestions > 0);
  const measured = withBank.filter((s) => s.answers >= MIN_ANSWERS_FOR_WEAKNESS && s.accuracy !== null);

  let focus: SubjectStats | undefined;
  let focusReason: DailySession["focusReason"];
  let adaptativeWhy: string | null = null;

  // Com perfil medido, a matéria foco sai dos pesos adaptativos
  // (fraqueza × peso na prova × esquecimento), não só da mais fraca.
  const perfilMedido = perfil?.dominioPorMateria.some((m) => m.dominio.n >= MIN_ANSWERS_FOR_WEAKNESS);
  if (perfil && perfilMedido && withBank.length > 0) {
    const pesos = pesosSessaoAdaptativa(perfil, concurso);
    const bankIds = new Set(withBank.map((s) => s.subjectId));
    const top = pesos.find((p) => bankIds.has(p.subjectId));
    if (top) {
      focus = withBank.find((s) => s.subjectId === top.subjectId);
      focusReason = "adaptativa";
      const dominio = perfil.dominioPorMateria.find((m) => m.subjectId === top.subjectId);
      adaptativeWhy =
        dominio && dominio.dominio.valor !== null
          ? `Escolhida pelo seu perfil: domínio de ${dominio.dominio.valor}% em ${dominio.dominio.n} respostas, vale ${dominio.examQuestionCount} questões na prova${dominio.cardsDevidos > 0 ? ` e tem ${dominio.cardsDevidos} card(s) devido(s)` : ""}.`
          : `Escolhida pelo seu perfil (peso na prova e esquecimento medidos).`;
    } else {
      focusReason = "sem-questoes";
    }
  } else if (measured.length > 0) {
    // Mais fraca = menor aproveitamento; empate vai para quem tem mais
    // respostas (dado mais confiável) e depois maior peso na prova.
    focus = [...measured].sort(
      (a, b) =>
        (a.accuracy ?? 100) - (b.accuracy ?? 100) ||
        b.answers - a.answers ||
        b.examQuestionCount - a.examQuestionCount,
    )[0];
    focusReason = "desempenho";
  } else if (withBank.length > 0) {
    focus = [...withBank].sort(
      (a, b) => b.examQuestionCount - a.examQuestionCount || b.bankQuestions - a.bankQuestions,
    )[0];
    focusReason = "peso-na-prova";
  } else {
    focusReason = "sem-questoes";
  }

  if (focus) {
    const count = Math.min(SESSION_QUESTION_TARGET, focus.bankQuestions);
    items.push({
      id: "questoes",
      kind: "questoes",
      title: `${count} quest${count === 1 ? "ão" : "ões"} de ${focus.name}`,
      why:
        focusReason === "adaptativa" && adaptativeWhy
          ? adaptativeWhy
          : focusReason === "desempenho"
            ? `É sua matéria mais fraca: ${focus.accuracy}% de acerto em ${focus.answers} respostas.`
            : `Ainda sem respostas suficientes para medir fraqueza — ${focus.name} é a que mais cai na prova (${focus.examQuestionCount} questões no edital).`,
      count,
      subjectId: focus.subjectId,
      subjectName: focus.name,
    });
  } else {
    items.push({
      id: "questoes",
      kind: "questoes",
      title: "Importe uma prova antiga para praticar",
      why: "O banco ainda não tem questões — a aba Prova antiga alimenta a sessão.",
      count: 0,
    });
  }

  // Tópico novo: primeiro não estudado da matéria foco; senão, de qualquer
  // matéria na ordem do edital.
  const orderedSubjects = focus
    ? [...concurso.subjects].sort((a, b) => Number(b.id === focus?.subjectId) - Number(a.id === focus?.subjectId))
    : concurso.subjects;
  let topicItem: SessionItem | null = null;
  for (const subject of orderedSubjects) {
    const topic = subject.topics.find((t) => !t.studied);
    if (topic) {
      topicItem = {
        id: "topico",
        kind: "topico",
        title: `Estudar: ${topic.name}`,
        why:
          focus && subject.id === focus.subjectId
            ? `Tópico ainda não coberto justamente na matéria foco (${subject.name}).`
            : `Próximo tópico não coberto do edital (${subject.name}).`,
        count: 1,
        subjectId: subject.id,
        subjectName: subject.name,
        topicId: topic.id,
        topicName: topic.name,
      };
      break;
    }
  }
  items.push(
    topicItem ?? {
      id: "topico",
      kind: "topico",
      title: "Edital todo coberto 🎉",
      why: "Todos os tópicos marcados como estudados — hoje é só revisar e praticar.",
      count: 0,
    },
  );

  return {
    date: today,
    estimatedMinutes: 15,
    items,
    focusSubjectId: focus?.subjectId,
    focusReason,
  };
}
