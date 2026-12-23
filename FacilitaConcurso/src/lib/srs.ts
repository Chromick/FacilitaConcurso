import type { Question } from "./types";

/**
 * Revisão espaçada (SRS) simplificada, estilo SM-2 previsível.
 * Não é FSRS: intervalos fixos e explicáveis, para o aluno entender
 * por que o card volta quando volta. Datas são dias locais no formato
 * YYYY-MM-DD — a aritmética usa UTC ao meio-dia para nunca escorregar
 * de dia por fuso horário.
 */

export type FlashcardSource = "erro" | "manual" | "questao";
export type ReviewGrade = "again" | "hard" | "good" | "easy";

export type Flashcard = {
  id: string;
  front: string;
  back: string;
  subjectId?: string;
  topicId?: string;
  source: FlashcardSource;
  questionId?: string;
  /** Fator de facilidade (SM-2): começa em 2.5, piso 1.3, teto 2.8. */
  ease: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  /** Dia em que o card volta para a fila (YYYY-MM-DD, dia local). */
  dueAt: string;
  createdAt: string;
  lastReviewedAt?: string;
};

export type ReviewLogEntry = {
  cardId: string;
  grade: ReviewGrade;
  /** Dia local da revisão (YYYY-MM-DD). */
  reviewedAt: string;
  /**
   * Intervalo (dias) em que o card estava quando foi revisado — é o que
   * permite medir retenção por faixa de espaçamento (Fase 4). Ausente em
   * revisões registradas antes desta fatia.
   */
  intervalDays?: number;
};

export const INITIAL_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_EASE = 2.8;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDay(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DAY.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Dia local de hoje (ou da data dada) como YYYY-MM-DD, sem bug de fuso. */
export function localToday(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  date.setUTCDate(date.getUTCDate() + days);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** Diferença em dias de `from` até `to` (positivo = `to` está no futuro). */
export function diffDays(from: string, to: string): number {
  const parse = (day: string) => {
    const [y, m, d] = day.split("-").map(Number);
    return Date.UTC(y, m - 1, d, 12);
  };
  return Math.round((parse(to) - parse(from)) / 86400000);
}

function clampEase(ease: number): number {
  return Math.min(MAX_EASE, Math.max(MIN_EASE, Math.round(ease * 100) / 100));
}

export function newCard(input: {
  id: string;
  front: string;
  back: string;
  subjectId?: string;
  topicId?: string;
  source?: FlashcardSource;
  questionId?: string;
  today: string;
}): Flashcard {
  return {
    id: input.id,
    front: input.front.trim(),
    back: input.back.trim(),
    subjectId: input.subjectId,
    topicId: input.topicId,
    source: input.source ?? "manual",
    questionId: input.questionId,
    ease: INITIAL_EASE,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    dueAt: input.today,
    createdAt: input.today,
  };
}

/** Intervalo que o grade "good" geraria a partir do estado atual. */
function goodInterval(card: Flashcard): number {
  if (card.repetitions <= 0) return 1;
  if (card.repetitions === 1) return 3;
  return Math.max(card.intervalDays + 1, Math.round(card.intervalDays * card.ease));
}

/**
 * Aplica uma revisão e devolve o card atualizado (não muta o original).
 * - again: zera repetições, volta hoje, conta lapse, ease −0.2 (piso 1.3)
 * - hard: intervalo ×1.2 (mín. 1 dia), ease −0.15
 * - good: 1d → 3d → intervalo × ease
 * - easy: intervalo do "good" ×1.3 (sempre maior que o good), ease +0.15
 */
export function reviewCard(card: Flashcard, grade: ReviewGrade, today: string): Flashcard {
  const base = { ...card, lastReviewedAt: today };
  switch (grade) {
    case "again":
      return {
        ...base,
        repetitions: 0,
        intervalDays: 0,
        lapses: card.lapses + 1,
        ease: clampEase(card.ease - 0.2),
        dueAt: today,
      };
    case "hard": {
      const intervalDays = Math.max(1, Math.round(card.intervalDays * 1.2));
      return {
        ...base,
        repetitions: card.repetitions + 1,
        intervalDays,
        ease: clampEase(card.ease - 0.15),
        dueAt: addDays(today, intervalDays),
      };
    }
    case "good": {
      const intervalDays = goodInterval(card);
      return {
        ...base,
        repetitions: card.repetitions + 1,
        intervalDays,
        dueAt: addDays(today, intervalDays),
      };
    }
    case "easy": {
      const good = goodInterval(card);
      const intervalDays = Math.max(good + 1, Math.round(good * 1.3));
      return {
        ...base,
        repetitions: card.repetitions + 1,
        intervalDays,
        ease: clampEase(card.ease + 0.15),
        dueAt: addDays(today, intervalDays),
      };
    }
  }
}

/** Rótulo curto do próximo intervalo, para mostrar no botão de grade. */
export function intervalLabel(intervalDays: number): string {
  if (intervalDays <= 0) return "hoje de novo";
  if (intervalDays === 1) return "amanhã";
  return `em ${intervalDays}d`;
}

export function previewInterval(card: Flashcard, grade: ReviewGrade, today: string): string {
  return intervalLabel(reviewCard(card, grade, today).intervalDays);
}

/** Cards devidos até hoje (inclui atrasados), mais atrasado primeiro. */
export function dueCards(cards: Flashcard[], today: string): Flashcard[] {
  return cards
    .filter((card) => card.dueAt <= today)
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/** Flashcard a partir de uma questão: frente = enunciado + alternativas, verso = gabarito + explicação. */
export function cardFromQuestion(
  question: Question,
  input: { id: string; today: string; subjectName?: string; source?: FlashcardSource },
): Flashcard {
  const options = question.options.map((opt, i) => `${optionLetter(i)}) ${opt}`).join("\n");
  const answer = question.options[question.answerIndex];
  const backParts = [
    `Gabarito: ${optionLetter(question.answerIndex)}${answer ? `) ${answer}` : ""}`,
    question.explanation ? `Por quê: ${question.explanation}` : "",
    input.subjectName ? `Matéria: ${input.subjectName}` : "",
  ].filter(Boolean);
  return newCard({
    id: input.id,
    front: options ? `${question.statement}\n\n${options}` : question.statement,
    back: backParts.join("\n\n"),
    subjectId: question.subjectId,
    topicId: question.topicId,
    source: input.source ?? "erro",
    questionId: question.id,
    today: input.today,
  });
}

/**
 * Erro numa questão vira flashcard — sem duplicar por questionId.
 * Se já existe card da questão, ele conta um lapse e volta para a fila
 * de hoje (mesma regra do grade "again"), com frente/verso atualizados.
 */
export function registerQuestionError(
  cards: Flashcard[],
  question: Question,
  input: { newId: string; today: string; subjectName?: string },
): { cards: Flashcard[]; created: boolean; cardId: string } {
  const existing = cards.find((card) => card.questionId === question.id);
  if (!existing) {
    const card = cardFromQuestion(question, { id: input.newId, today: input.today, subjectName: input.subjectName });
    return { cards: [card, ...cards], created: true, cardId: card.id };
  }
  const fresh = cardFromQuestion(question, { id: existing.id, today: input.today, subjectName: input.subjectName });
  const updated: Flashcard = {
    ...reviewCard(existing, "again", input.today),
    front: fresh.front,
    back: fresh.back,
    subjectId: question.subjectId,
    topicId: question.topicId,
    source: existing.source === "manual" ? "erro" : existing.source,
  };
  return {
    cards: cards.map((card) => (card.id === existing.id ? updated : card)),
    created: false,
    cardId: existing.id,
  };
}

/** Retenção: fração das revisões com grade good/easy. null = sem revisões. */
export function retentionRate(log: ReviewLogEntry[]): number | null {
  if (log.length === 0) return null;
  const kept = log.filter((entry) => entry.grade === "good" || entry.grade === "easy").length;
  return Math.round((kept / log.length) * 100);
}

export function isValidFlashcard(value: unknown): value is Flashcard {
  if (!value || typeof value !== "object") return false;
  const card = value as Partial<Flashcard>;
  return (
    typeof card.id === "string" &&
    typeof card.front === "string" &&
    typeof card.back === "string" &&
    (card.source === "erro" || card.source === "manual" || card.source === "questao") &&
    typeof card.ease === "number" &&
    typeof card.intervalDays === "number" &&
    typeof card.repetitions === "number" &&
    typeof card.lapses === "number" &&
    isIsoDay(card.dueAt) &&
    isIsoDay(card.createdAt)
  );
}
