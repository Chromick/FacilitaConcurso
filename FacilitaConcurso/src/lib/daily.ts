import type { Question, StudyAnswer } from "./types";

export function getLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getDateKeyFromISO(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return getLocalDateKey(date);
}

function hashString(value: string) {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function getDailyQuestion(questions: Question[], dateKey: string): Question | null {
  if (questions.length === 0 || !dateKey) return null;
  return questions[hashString(dateKey) % questions.length] ?? null;
}

export function getAnsweredQuestionIds(answers: StudyAnswer[]) {
  return new Set(answers.map((answer) => answer.questionId));
}

export function getAnswersForDate(answers: StudyAnswer[], dateKey: string) {
  return answers.filter((answer) => getDateKeyFromISO(answer.answeredAt) === dateKey);
}

export function getStreak(answers: StudyAnswer[], dateKey: string) {
  const days = new Set(answers.map((answer) => getDateKeyFromISO(answer.answeredAt)).filter(Boolean));
  if (days.size === 0) return 0;

  let cursor = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(cursor.getTime())) return 0;

  if (!days.has(getLocalDateKey(cursor))) {
    cursor = new Date(cursor);
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;
  while (days.has(getLocalDateKey(cursor))) {
    streak++;
    cursor = new Date(cursor);
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getLongestStreak(answers: StudyAnswer[]) {
  const days = [...new Set(answers.map((answer) => getDateKeyFromISO(answer.answeredAt)).filter(Boolean))].sort();
  if (days.length === 0) return 0;

  let current = 0;
  let longest = 0;
  let previous: Date | null = null;

  for (const day of days) {
    const currentDate = new Date(`${day}T12:00:00`);
    if (Number.isNaN(currentDate.getTime())) continue;
    if (previous && (currentDate.getTime() - previous.getTime()) / 86400000 === 1) {
      current++;
    } else {
      current = 1;
    }
    longest = Math.max(longest, current);
    previous = currentDate;
  }
  return longest;
}
