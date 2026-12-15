export type Topic = {
  id: string;
  name: string;
  studied: boolean;
};

export type Subject = {
  id: string;
  name: string;
  /** Quantidade de questões prevista no edital para a matéria. */
  examQuestionCount: number;
  topics: Topic[];
};

export type Question = {
  id: string;
  subjectId: string;
  topicId: string;
  year: number;
  source: string; // banca/prova
  statement: string;
  options: string[];
  answerIndex: number;
  explanation?: string;
};

export type Concurso = {
  id: string;
  name: string;
  orgao: string;
  cargo: string;
  banca: string;
  ano: number;
  status: "previsto" | "edital-publicado" | "inscricoes-abertas";
  subjects: Subject[];
  questions: Question[];
};

export type StudyAnswer = {
  questionId: string;
  selectedIndex: number;
  correct: boolean;
  answeredAt: string;
  /** Tempo gasto para responder, em segundos. */
  timeSpentSeconds?: number;
  /** Identificador do simulado, quando a resposta veio de um simulado. */
  simuladoId?: string;
  /** Tempo limite configurado para a questão no simulado. */
  timeLimitSeconds?: number;
  /** Se o tempo da questão estourou. */
  timedOut?: boolean;
};

export type SimuladoRecord = {
  id: string;
  startedAt: string;
  finishedAt: string;
  totalQuestions: number;
  correctAnswers: number;
  elapsedSeconds: number;
  timeLimitSeconds: number;
  timedOut: boolean;
  distribution: { subjectId: string; subjectName: string; questionCount: number }[];
};

export type LearningSignal = {
  kind: "erro-repetido" | "lento" | "muito-rapido" | "tempo-esgotado" | "boa-evolucao";
  subjectId: string;
  topicId: string;
  title: string;
  detail: string;
  severity: "alta" | "media" | "baixa";
};
