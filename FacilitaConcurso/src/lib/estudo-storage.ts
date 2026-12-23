import { scopedKey } from "./auth";
import { normalizeName } from "./edital-parser";
import { isValidFlashcard, type Flashcard, type ReviewLogEntry } from "./srs";

/**
 * Persistência da Fase 3 (flashcards, resumos, log de revisão e sessão
 * do dia) em localStorage, versionada e separada dos dados antigos —
 * nada do que já existia é tocado.
 */

export type TopicSummary = {
  text: string;
  topicId: string;
  subjectName: string;
  topicName: string;
  updatedAt: string;
};

export type EstudoState = {
  version: 1;
  cards: Flashcard[];
  /** Chave = matéria normalizada + tópico normalizado (sobrevive a reimportar o edital). */
  summaries: Record<string, TopicSummary>;
  reviewLog: ReviewLogEntry[];
  session: { date: string; done: string[] };
};

const ESTUDO_KEY = "facilita-concurso:estudo:v1";

export function emptyEstudo(): EstudoState {
  return { version: 1, cards: [], summaries: {}, reviewLog: [], session: { date: "", done: [] } };
}

export function summaryKey(subjectName: string, topicName: string): string {
  return `${normalizeName(subjectName)}::${normalizeName(topicName)}`;
}

function sanitize(value: unknown): EstudoState {
  const base = emptyEstudo();
  if (!value || typeof value !== "object") return base;
  const raw = value as Partial<EstudoState>;
  const cards = Array.isArray(raw.cards) ? raw.cards.filter(isValidFlashcard) : [];
  const summaries: Record<string, TopicSummary> = {};
  if (raw.summaries && typeof raw.summaries === "object") {
    for (const [key, summary] of Object.entries(raw.summaries)) {
      if (
        summary &&
        typeof summary === "object" &&
        typeof (summary as TopicSummary).text === "string" &&
        typeof (summary as TopicSummary).topicName === "string"
      ) {
        summaries[key] = summary as TopicSummary;
      }
    }
  }
  const reviewLog = Array.isArray(raw.reviewLog)
    ? raw.reviewLog.filter(
        (entry): entry is ReviewLogEntry =>
          !!entry &&
          typeof entry === "object" &&
          typeof (entry as ReviewLogEntry).cardId === "string" &&
          ["again", "hard", "good", "easy"].includes((entry as ReviewLogEntry).grade) &&
          typeof (entry as ReviewLogEntry).reviewedAt === "string",
      )
    : [];
  const session =
    raw.session && typeof raw.session === "object" && typeof raw.session.date === "string" && Array.isArray(raw.session.done)
      ? { date: raw.session.date, done: raw.session.done.filter((d): d is string => typeof d === "string") }
      : base.session;
  return { version: 1, cards, summaries, reviewLog: reviewLog.slice(0, 2000), session };
}

export function loadEstudo(): EstudoState {
  if (typeof window === "undefined") return emptyEstudo();
  try {
    const raw = localStorage.getItem(scopedKey(ESTUDO_KEY));
    if (!raw) return emptyEstudo();
    return sanitize(JSON.parse(raw));
  } catch {
    return emptyEstudo();
  }
}

export function saveEstudo(state: EstudoState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(scopedKey(ESTUDO_KEY), JSON.stringify(state));
  } catch {
    // localStorage cheio/indisponível: o estado segue em memória na sessão.
  }
}

export function clearEstudo() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(scopedKey(ESTUDO_KEY));
  } catch {
    // nada a limpar
  }
}

/** Exportação portátil: flashcards + resumos + log (a sessão do dia não vai). */
export function exportEstudoJSON(state: EstudoState): string {
  return JSON.stringify(
    { app: "facilita-concursos", kind: "estudo", version: 1, cards: state.cards, summaries: state.summaries, reviewLog: state.reviewLog },
    null,
    2,
  );
}

/**
 * Importa um JSON exportado, mesclando com o estado atual: card com o
 * mesmo id é substituído pelo importado, resumo idem pela chave, log é
 * concatenado. Retorna null se o arquivo não for reconhecível.
 */
export function importEstudoJSON(current: EstudoState, text: string): { state: EstudoState; cards: number; summaries: number } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const incoming = sanitize({ ...(parsed as object), session: current.session });
  const raw = parsed as { cards?: unknown; summaries?: unknown };
  if (!Array.isArray(raw.cards) && !(raw.summaries && typeof raw.summaries === "object")) return null;

  const cardsById = new Map(current.cards.map((card) => [card.id, card]));
  for (const card of incoming.cards) cardsById.set(card.id, card);
  const summaries = { ...current.summaries, ...incoming.summaries };
  return {
    state: {
      ...current,
      cards: [...cardsById.values()],
      summaries,
      reviewLog: [...incoming.reviewLog, ...current.reviewLog].slice(0, 2000),
    },
    cards: incoming.cards.length,
    summaries: Object.keys(incoming.summaries).length,
  };
}
