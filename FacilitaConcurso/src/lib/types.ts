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

/** Formato da prova objetiva previsto no edital. */
export type ExamFormat = "multipla-escolha" | "certo-errado";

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
  /**
   * Configuração da prova para o simulado fiel. Opcionais para não quebrar
   * dados salvos antes da fatia 3 — quem lê usa os padrões de
   * `getExamConfig` (4h, múltipla escolha, sem penalidade).
   */
  examDurationMinutes?: number;
  examFormat?: ExamFormat;
  /** Pontos descontados por erro (0 = sem penalidade; 1 = estilo Cebraspe). */
  penaltyPerError?: 0 | 1;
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
  /** "rapido" = bloco curto antigo; "fiel" = simulado fiel à prova (fatia 3). Ausente = rápido (registros antigos). */
  mode?: "rapido" | "fiel";
  /** Campos do simulado fiel; ausentes nos registros do simulado rápido. */
  wrongAnswers?: number;
  blankAnswers?: number;
  /** Nota líquida: acertos − penalidade × erros (pode ser negativa). */
  netScore?: number;
  penaltyPerError?: 0 | 1;
  examFormat?: ExamFormat;
};

export type LearningSignal = {
  kind: "erro-repetido" | "lento" | "muito-rapido" | "tempo-esgotado" | "boa-evolucao";
  subjectId: string;
  topicId: string;
  title: string;
  detail: string;
  severity: "alta" | "media" | "baixa";
};
