import { scopedKey } from "./auth";
import { seedConcurso } from "./mock-data";
import type { Concurso, SimuladoRecord, StudyAnswer } from "./types";

// Chaves base; o namespace do usuário logado entra via scopedKey().
const DATA_KEY = "facilita-concurso:data:v1";
const ANSWERS_KEY = "facilita-concurso:answers:v1";
const SIMULADOS_KEY = "facilita-concurso:simulados:v1";

function safeParse<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export function loadConcurso(): Concurso {
  if (typeof window === "undefined") return seedConcurso;
  const parsed = safeParse<Concurso>(localStorage.getItem(scopedKey(DATA_KEY)));
  if (!parsed || !parsed.id || !Array.isArray(parsed.subjects)) {
    localStorage.setItem(scopedKey(DATA_KEY), JSON.stringify(seedConcurso));
    return seedConcurso;
  }

  // Migração leve de dados salvos antes da quantidade por matéria existir.
  let changed = false;
  const subjects = parsed.subjects.map((subject) => {
    if (typeof subject.examQuestionCount === "number") return subject;
    changed = true;
    return { ...subject, examQuestionCount: subject.topics.length };
  });
  if (changed) {
    parsed.subjects = subjects;
    localStorage.setItem(scopedKey(DATA_KEY), JSON.stringify(parsed));
  }
  return parsed;
}

export function saveConcurso(concurso: Concurso) {
  if (typeof window === "undefined") return;
  localStorage.setItem(scopedKey(DATA_KEY), JSON.stringify(concurso));
}

export function resetConcurso(): Concurso {
  if (typeof window !== "undefined") {
    localStorage.setItem(scopedKey(DATA_KEY), JSON.stringify(seedConcurso));
  }
  return seedConcurso;
}

export function loadAnswers(): StudyAnswer[] {
  if (typeof window === "undefined") return [];
  return safeParse<StudyAnswer[]>(localStorage.getItem(scopedKey(ANSWERS_KEY))) ?? [];
}

export function saveAnswers(answers: StudyAnswer[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(scopedKey(ANSWERS_KEY), JSON.stringify(answers));
}

export function addAnswer(answer: StudyAnswer) {
  const answers = loadAnswers();
  answers.unshift(answer);
  saveAnswers(answers.slice(0, 500));
}

export function clearAnswers() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(scopedKey(ANSWERS_KEY));
}

export function loadSimulados(): SimuladoRecord[] {
  if (typeof window === "undefined") return [];
  return safeParse<SimuladoRecord[]>(localStorage.getItem(scopedKey(SIMULADOS_KEY))) ?? [];
}

export function saveSimulados(simulados: SimuladoRecord[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(scopedKey(SIMULADOS_KEY), JSON.stringify(simulados.slice(0, 30)));
}

export function addSimulado(record: SimuladoRecord) {
  const simulados = loadSimulados();
  simulados.unshift(record);
  saveSimulados(simulados);
}

export function clearSimulados() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(scopedKey(SIMULADOS_KEY));
}

export function uid(prefix = "id") {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}
