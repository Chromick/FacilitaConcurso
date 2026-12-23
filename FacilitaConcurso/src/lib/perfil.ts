import { addDays, diffDays, dueCards, type Flashcard, type ReviewLogEntry } from "./srs";
import type { Concurso, SimuladoRecord, StudyAnswer } from "./types";

/**
 * Perfil de aprendizagem por medição real (Fase 4, fatia 1).
 *
 * Regra de ouro: nada de rótulo de "estilo de aprendizagem" por
 * questionário e nada de caixa-preta. Cada métrica carrega o tamanho da
 * amostra (n) e uma confiança explícita derivada dele:
 *   n < 10 → baixa · 10–29 → média · 30+ → alta
 * Sem amostra, o valor é null — a UI diz "ainda não dá pra medir"
 * em vez de inventar um número. É esta camada de medição que uma IA
 * futura (fatia com custo a aprovar) vai consumir.
 */

export type Confianca = "baixa" | "media" | "alta";

export type Metrica<T> = {
  valor: T | null;
  /** Tamanho da amostra que sustenta o valor. */
  n: number;
  confianca: Confianca;
};

export function confiancaDe(n: number): Confianca {
  if (n >= 30) return "alta";
  if (n >= 10) return "media";
  return "baixa";
}

function metrica<T>(valor: T | null, n: number): Metrica<T> {
  return { valor: n > 0 ? valor : null, n, confianca: confiancaDe(n) };
}

export type DominioMateria = {
  subjectId: string;
  name: string;
  /** Questões da matéria previstas no edital (peso na prova). */
  examQuestionCount: number;
  bankQuestions: number;
  /** Acurácia % ponderada por recência (meia-vida de 14 dias). */
  dominio: Metrica<number>;
  /** Acurácia bruta %, para comparar com a ponderada. */
  acuraciaBruta: number | null;
  lapses: number;
  cardsDevidos: number;
  totalCards: number;
};

export type DominioTopico = {
  subjectId: string;
  subjectName: string;
  topicId: string;
  topicName: string;
  dominio: Metrica<number>;
};

export type FaixaRetencao = {
  faixa: "ate-1d" | "2-6d" | "7d+";
  rotulo: string;
  /** % de revisões good+easy nessa faixa de intervalo. */
  retencao: Metrica<number>;
};

export type PeriodoDia = "manha" | "tarde" | "noite";

export type PerfilAprendizagem = {
  geradoEm: string;
  totalRespostas: number;
  totalRevisoes: number;
  /** Há dado mínimo para qualquer leitura? (>= 5 respostas ou >= 5 revisões) */
  temDados: boolean;
  dominioPorMateria: DominioMateria[];
  /** Só tópicos com pelo menos 1 resposta, mais fraco primeiro. */
  dominioPorTopico: DominioTopico[];
  formato: {
    multiplaEscolha: Metrica<number>;
    certoErrado: Metrica<number>;
  };
  ritmo: {
    /** Segundos médios por questão quando acerta / quando erra. */
    tempoAcerto: Metrica<number>;
    tempoErro: Metrica<number>;
    /** pressa = erra muito mais rápido do que acerta; travamento = o inverso. */
    sinal: "pressa" | "travamento" | "equilibrado" | null;
  };
  retencao: {
    geral: Metrica<number>;
    porFaixa: FaixaRetencao[];
    /** Revisões antigas sem intervalo registrado (não entram nas faixas). */
    revisoesSemIntervalo: number;
    lapsesPorMateria: { subjectId: string; name: string; lapses: number; cards: number }[];
  };
  consistencia: {
    diasAtivos14: number;
    diasAtivos30: number;
    porPeriodo: { periodo: PeriodoDia; rotulo: string; acuracia: Metrica<number> }[];
    /** Melhor período só é apontado com n >= 10 nele; senão null. */
    melhorPeriodo: PeriodoDia | null;
  };
  tendencia: {
    ultimos7: Metrica<number>;
    anteriores7: Metrica<number>;
    /** Diferença em pontos percentuais (últimos7 − anteriores7). */
    delta: Metrica<number>;
  };
  simulados: {
    total: number;
    ultimaAcuracia: number | null;
  };
};

export type PerfilInput = {
  concurso: Concurso;
  answers: StudyAnswer[];
  cards: Flashcard[];
  reviewLog?: ReviewLogEntry[];
  simulados?: SimuladoRecord[];
  /** Dia local de hoje (YYYY-MM-DD). */
  today: string;
};

/** Meia-vida da ponderação por recência: resposta de 14 dias atrás pesa metade. */
export const RECENCY_HALF_LIFE_DAYS = 14;

function answerDay(answeredAt: string): string | null {
  const date = new Date(answeredAt);
  if (Number.isNaN(date.getTime())) return null;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function recencyWeight(day: string, today: string): number {
  const age = Math.max(0, diffDays(day, today));
  return Math.pow(0.5, age / RECENCY_HALF_LIFE_DAYS);
}

/** Acurácia ponderada por recência; null sem respostas. */
function weightedAccuracy(answers: StudyAnswer[], today: string): number | null {
  let weightSum = 0;
  let correctWeight = 0;
  for (const answer of answers) {
    const day = answerDay(answer.answeredAt);
    if (!day) continue;
    const w = recencyWeight(day, today);
    weightSum += w;
    if (answer.correct) correctWeight += w;
  }
  if (weightSum === 0) return null;
  return Math.round((correctWeight / weightSum) * 100);
}

function rawAccuracy(answers: StudyAnswer[]): number | null {
  if (answers.length === 0) return null;
  return Math.round((answers.filter((a) => a.correct).length / answers.length) * 100);
}

export function buildPerfil(input: PerfilInput): PerfilAprendizagem {
  const { concurso, answers, cards, today } = input;
  const reviewLog = input.reviewLog ?? [];
  const simulados = input.simulados ?? [];
  const questionById = new Map(concurso.questions.map((q) => [q.id, q]));
  const due = dueCards(cards, today);

  // Só respostas de questões ainda no banco entram nas leituras por
  // matéria/formato; o total bruto continua visível em totalRespostas.
  const known = answers.filter((a) => questionById.has(a.questionId));

  const dominioPorMateria: DominioMateria[] = concurso.subjects.map((subject) => {
    const subjectAnswers = known.filter((a) => questionById.get(a.questionId)?.subjectId === subject.id);
    const subjectCards = cards.filter((c) => c.subjectId === subject.id);
    return {
      subjectId: subject.id,
      name: subject.name,
      examQuestionCount: Math.max(0, subject.examQuestionCount ?? 0),
      bankQuestions: concurso.questions.filter((q) => q.subjectId === subject.id).length,
      dominio: metrica(weightedAccuracy(subjectAnswers, today), subjectAnswers.length),
      acuraciaBruta: rawAccuracy(subjectAnswers),
      lapses: subjectCards.reduce((sum, c) => sum + c.lapses, 0),
      cardsDevidos: due.filter((c) => c.subjectId === subject.id).length,
      totalCards: subjectCards.length,
    };
  });

  const dominioPorTopico: DominioTopico[] = concurso.subjects
    .flatMap((subject) =>
      subject.topics.map((topic) => {
        const topicAnswers = known.filter((a) => {
          const q = questionById.get(a.questionId);
          return q?.subjectId === subject.id && q?.topicId === topic.id;
        });
        return {
          subjectId: subject.id,
          subjectName: subject.name,
          topicId: topic.id,
          topicName: topic.name,
          dominio: metrica(weightedAccuracy(topicAnswers, today), topicAnswers.length),
        };
      }),
    )
    .filter((t) => t.dominio.n > 0)
    .sort((a, b) => (a.dominio.valor ?? 100) - (b.dominio.valor ?? 100) || b.dominio.n - a.dominio.n);

  const meAnswers = known.filter((a) => (questionById.get(a.questionId)?.options.length ?? 0) > 2);
  const ceAnswers = known.filter((a) => (questionById.get(a.questionId)?.options.length ?? 0) === 2);

  // Ritmo: tempo 0/ausente é "não medido" (dwell desconhecido), não entra.
  const timed = known.filter((a) => (a.timeSpentSeconds ?? 0) > 0);
  const timedCorrect = timed.filter((a) => a.correct);
  const timedWrong = timed.filter((a) => !a.correct);
  const avg = (list: StudyAnswer[]) =>
    list.length ? Math.round(list.reduce((sum, a) => sum + (a.timeSpentSeconds ?? 0), 0) / list.length) : null;
  const tempoAcerto = metrica(avg(timedCorrect), timedCorrect.length);
  const tempoErro = metrica(avg(timedWrong), timedWrong.length);
  let sinal: PerfilAprendizagem["ritmo"]["sinal"] = null;
  if (tempoAcerto.valor !== null && tempoErro.valor !== null && tempoAcerto.n >= 5 && tempoErro.n >= 5) {
    if (tempoErro.valor < tempoAcerto.valor * 0.6) sinal = "pressa";
    else if (tempoErro.valor > tempoAcerto.valor * 1.6) sinal = "travamento";
    else sinal = "equilibrado";
  }

  // Retenção real por faixa de intervalo em que o card foi revisado.
  const kept = (entries: ReviewLogEntry[]) =>
    entries.length
      ? Math.round((entries.filter((e) => e.grade === "good" || e.grade === "easy").length / entries.length) * 100)
      : null;
  const withInterval = reviewLog.filter((e) => typeof e.intervalDays === "number");
  const bands: { faixa: FaixaRetencao["faixa"]; rotulo: string; test: (d: number) => boolean }[] = [
    { faixa: "ate-1d", rotulo: "intervalo até 1 dia", test: (d) => d <= 1 },
    { faixa: "2-6d", rotulo: "intervalo de 2 a 6 dias", test: (d) => d >= 2 && d <= 6 },
    { faixa: "7d+", rotulo: "intervalo de 7+ dias", test: (d) => d >= 7 },
  ];
  const porFaixa: FaixaRetencao[] = bands.map((band) => {
    const entries = withInterval.filter((e) => band.test(e.intervalDays as number));
    return { faixa: band.faixa, rotulo: band.rotulo, retencao: metrica(kept(entries), entries.length) };
  });

  const lapsesPorMateria = dominioPorMateria
    .filter((m) => m.totalCards > 0)
    .map((m) => ({ subjectId: m.subjectId, name: m.name, lapses: m.lapses, cards: m.totalCards }))
    .sort((a, b) => b.lapses - a.lapses);

  // Consistência: dia ativo = respondeu questão ou revisou card.
  const activeDays = new Set<string>();
  for (const answer of answers) {
    const day = answerDay(answer.answeredAt);
    if (day) activeDays.add(day);
  }
  for (const entry of reviewLog) activeDays.add(entry.reviewedAt);
  const countActive = (days: number) => {
    const from = addDays(today, -(days - 1));
    return [...activeDays].filter((d) => d >= from && d <= today).length;
  };

  const periodOf = (answeredAt: string): PeriodoDia | null => {
    const date = new Date(answeredAt);
    if (Number.isNaN(date.getTime())) return null;
    const hour = date.getHours();
    if (hour >= 5 && hour < 12) return "manha";
    if (hour >= 12 && hour < 18) return "tarde";
    return "noite";
  };
  const periodLabels: { periodo: PeriodoDia; rotulo: string }[] = [
    { periodo: "manha", rotulo: "manhã" },
    { periodo: "tarde", rotulo: "tarde" },
    { periodo: "noite", rotulo: "noite" },
  ];
  const porPeriodo = periodLabels.map(({ periodo, rotulo }) => {
    const list = known.filter((a) => periodOf(a.answeredAt) === periodo);
    return { periodo, rotulo, acuracia: metrica(rawAccuracy(list), list.length) };
  });
  const eligiblePeriods = porPeriodo.filter((p) => p.acuracia.n >= 10 && p.acuracia.valor !== null);
  const melhorPeriodo = eligiblePeriods.length
    ? [...eligiblePeriods].sort((a, b) => (b.acuracia.valor ?? 0) - (a.acuracia.valor ?? 0))[0].periodo
    : null;

  const inWindow = (fromOffset: number, toOffset: number) => {
    const from = addDays(today, -fromOffset);
    const to = addDays(today, -toOffset);
    return known.filter((a) => {
      const day = answerDay(a.answeredAt);
      return day !== null && day >= from && day <= to;
    });
  };
  const last7 = inWindow(6, 0);
  const prev7 = inWindow(13, 7);
  const ultimos7 = metrica(rawAccuracy(last7), last7.length);
  const anteriores7 = metrica(rawAccuracy(prev7), prev7.length);
  const delta =
    ultimos7.valor !== null && anteriores7.valor !== null
      ? metrica(ultimos7.valor - anteriores7.valor, Math.min(ultimos7.n, anteriores7.n))
      : metrica<number>(null, 0);

  const lastSimulado = simulados[0];

  return {
    geradoEm: today,
    totalRespostas: answers.length,
    totalRevisoes: reviewLog.length,
    temDados: answers.length >= 5 || reviewLog.length >= 5,
    dominioPorMateria,
    dominioPorTopico,
    formato: {
      multiplaEscolha: metrica(rawAccuracy(meAnswers), meAnswers.length),
      certoErrado: metrica(rawAccuracy(ceAnswers), ceAnswers.length),
    },
    ritmo: { tempoAcerto, tempoErro, sinal },
    retencao: {
      geral: metrica(kept(reviewLog), reviewLog.length),
      porFaixa,
      revisoesSemIntervalo: reviewLog.length - withInterval.length,
      lapsesPorMateria,
    },
    consistencia: {
      diasAtivos14: countActive(14),
      diasAtivos30: countActive(30),
      porPeriodo,
      melhorPeriodo,
    },
    tendencia: { ultimos7, anteriores7, delta },
    simulados: {
      total: simulados.length,
      ultimaAcuracia:
        lastSimulado && lastSimulado.totalQuestions > 0
          ? Math.round((lastSimulado.correctAnswers / lastSimulado.totalQuestions) * 100)
          : null,
    },
  };
}

export type Recomendacao = {
  titulo: string;
  /** O porquê, com os números que sustentam a recomendação. */
  porque: string;
  acao: {
    tipo: "revisar" | "praticar-materia" | "resumo-topico" | "simulado" | "descansar";
    alvo?: string;
    alvoNome?: string;
  };
  prioridade: number;
};

/**
 * Recomendações priorizadas e explicáveis. Cada regra cita os números
 * que a dispararam — se o dado não existe, a regra não dispara.
 */
export function recomendacoes(perfil: PerfilAprendizagem, concurso: Concurso): Recomendacao[] {
  const list: Recomendacao[] = [];
  const totalDevidos = perfil.dominioPorMateria.reduce((sum, m) => sum + m.cardsDevidos, 0);

  if (totalDevidos > 0) {
    list.push({
      titulo: `Revisar ${totalDevidos} flashcard${totalDevidos === 1 ? "" : "s"} devido${totalDevidos === 1 ? "" : "s"}`,
      porque: "Card devido revisado no prazo é o que transforma erro em memória de longo prazo.",
      acao: { tipo: "revisar" },
      prioridade: 40 + Math.min(30, totalDevidos),
    });
  }

  // Fraqueza × peso na prova: matéria fraca que cai muito sobe.
  for (const materia of perfil.dominioPorMateria) {
    const { valor, n } = materia.dominio;
    if (valor === null || n < 5 || valor >= 65 || materia.bankQuestions === 0) continue;
    const fraqueza = (100 - valor) / 100;
    list.push({
      titulo: `Praticar ${materia.name}`,
      porque: `Domínio de ${valor}% em ${n} respostas e vale ${materia.examQuestionCount} quest${materia.examQuestionCount === 1 ? "ão" : "ões"} na prova — é onde o ponto está mais barato.`,
      acao: { tipo: "praticar-materia", alvo: materia.subjectId, alvoNome: materia.name },
      prioridade: Math.round(fraqueza * Math.sqrt(Math.max(1, materia.examQuestionCount)) * 20),
    });
  }

  const topicoFraco = perfil.dominioPorTopico.find((t) => t.dominio.valor !== null && t.dominio.n >= 3 && t.dominio.valor < 50);
  if (topicoFraco) {
    list.push({
      titulo: `Resumo de ${topicoFraco.topicName}`,
      porque: `Domínio de ${topicoFraco.dominio.valor}% em ${topicoFraco.dominio.n} respostas nesse tópico (${topicoFraco.subjectName}). Escrever o resumo com suas palavras fixa mais que reler.`,
      acao: { tipo: "resumo-topico", alvo: topicoFraco.topicId, alvoNome: topicoFraco.topicName },
      prioridade: 45,
    });
  }

  if (perfil.ritmo.sinal === "pressa") {
    list.push({
      titulo: "Treino de ritmo: ler antes de marcar",
      porque: `Quando erra, você leva em média ${perfil.ritmo.tempoErro.valor}s; quando acerta, ${perfil.ritmo.tempoAcerto.valor}s. O erro está vindo da pressa, não do conteúdo.`,
      acao: { tipo: "simulado" },
      prioridade: 50,
    });
  } else if (perfil.ritmo.sinal === "travamento") {
    list.push({
      titulo: "Treino de ritmo: decidir e seguir",
      porque: `Quando erra, você leva em média ${perfil.ritmo.tempoErro.valor}s contra ${perfil.ritmo.tempoAcerto.valor}s nos acertos. Travar numa questão custa tempo das outras.`,
      acao: { tipo: "simulado" },
      prioridade: 50,
    });
  }

  const faixaLonga = perfil.retencao.porFaixa.find((f) => f.faixa === "7d+");
  const faixaCurta = perfil.retencao.porFaixa.find((f) => f.faixa === "ate-1d");
  if (
    faixaLonga?.retencao.valor !== null &&
    faixaLonga !== undefined &&
    faixaLonga.retencao.n >= 10 &&
    faixaLonga.retencao.valor < 70 &&
    (faixaCurta?.retencao.valor === null || faixaCurta === undefined || faixaLonga.retencao.valor < (faixaCurta.retencao.valor ?? 100))
  ) {
    list.push({
      titulo: "Revisar mais cedo o que já espaçou",
      porque: `Sua retenção em intervalo de 7+ dias está em ${faixaLonga.retencao.valor}% (${faixaLonga.retencao.n} revisões) — o espaçamento atual está longo demais para você.`,
      acao: { tipo: "revisar" },
      prioridade: 55,
    });
  }

  const me = perfil.formato.multiplaEscolha;
  const ce = perfil.formato.certoErrado;
  if (me.valor !== null && ce.valor !== null && me.n >= 10 && ce.n >= 10 && Math.abs(me.valor - ce.valor) >= 15) {
    const pior = ce.valor < me.valor ? "certo/errado" : "múltipla escolha";
    list.push({
      titulo: `Praticar formato ${pior}`,
      porque: `Você acerta ${me.valor}% em múltipla escolha (${me.n} respostas) e ${ce.valor}% em certo/errado (${ce.n}). O formato está pesando tanto quanto o conteúdo.`,
      acao: { tipo: "simulado" },
      prioridade: 42,
    });
  }

  if (
    perfil.tendencia.delta.valor !== null &&
    perfil.tendencia.delta.valor <= -10 &&
    perfil.consistencia.diasAtivos14 >= 12
  ) {
    list.push({
      titulo: "Um dia leve pode render mais que forçar",
      porque: `Acurácia caiu ${Math.abs(perfil.tendencia.delta.valor)} pontos nos últimos 7 dias (${perfil.tendencia.ultimos7.valor}% contra ${perfil.tendencia.anteriores7.valor}%) e você estudou ${perfil.consistencia.diasAtivos14} dos últimos 14 dias. Cansaço também aparece no dado.`,
      acao: { tipo: "descansar" },
      prioridade: 60,
    });
  }

  void concurso;
  return list.sort((a, b) => b.prioridade - a.prioridade).slice(0, 5);
}

export type PesoMateria = {
  subjectId: string;
  name: string;
  /** Peso normalizado (soma de todos = 1). */
  peso: number;
  /** Componentes do peso, para a UI/sessão explicar. */
  fraqueza: number;
  pesoProva: number;
  esquecimento: number;
};

/**
 * Pesos adaptativos por matéria para a sessão do dia:
 * peso na prova × fraqueza medida × esquecimento (lapses/devidos).
 * Sem dado de domínio, a fraqueza é neutra (0.5) — não chuta.
 */
export function pesosSessaoAdaptativa(perfil: PerfilAprendizagem, concurso: Concurso): PesoMateria[] {
  const maxExam = Math.max(1, ...perfil.dominioPorMateria.map((m) => m.examQuestionCount));
  const raw = perfil.dominioPorMateria.map((materia) => {
    const pesoProva = materia.examQuestionCount > 0 ? materia.examQuestionCount / maxExam : 0.25;
    const fraqueza =
      materia.dominio.valor !== null && materia.dominio.n >= 5 ? (100 - materia.dominio.valor) / 100 : 0.5;
    const esquecimento =
      materia.totalCards > 0
        ? Math.min(0.5, materia.cardsDevidos / materia.totalCards / 2 + Math.min(0.25, materia.lapses / 20))
        : 0;
    return {
      subjectId: materia.subjectId,
      name: materia.name,
      peso: pesoProva * (0.3 + fraqueza) * (1 + esquecimento),
      fraqueza: Math.round(fraqueza * 100) / 100,
      pesoProva: Math.round(pesoProva * 100) / 100,
      esquecimento: Math.round(esquecimento * 100) / 100,
    };
  });
  const total = raw.reduce((sum, p) => sum + p.peso, 0);
  void concurso;
  if (total <= 0) return raw.map((p) => ({ ...p, peso: raw.length ? 1 / raw.length : 0 }));
  return raw
    .map((p) => ({ ...p, peso: Math.round((p.peso / total) * 1000) / 1000 }))
    .sort((a, b) => b.peso - a.peso);
}

/** Frases de parceiro geradas das métricas (template, não IA). */
export function frasesDoPerfil(perfil: PerfilAprendizagem): string[] {
  const frases: string[] = [];
  if (!perfil.temDados) return frases;

  const medidas = perfil.dominioPorMateria.filter((m) => m.dominio.valor !== null && m.dominio.n >= 5);
  if (medidas.length >= 2) {
    const forte = [...medidas].sort((a, b) => (b.dominio.valor ?? 0) - (a.dominio.valor ?? 0))[0];
    const fraca = [...medidas].sort((a, b) => (a.dominio.valor ?? 0) - (b.dominio.valor ?? 0))[0];
    if (forte.subjectId !== fraca.subjectId) {
      frases.push(
        `Seu ponto forte medido é ${forte.name} (${forte.dominio.valor}% em ${forte.dominio.n} respostas); o que mais pede atenção é ${fraca.name} (${fraca.dominio.valor}% em ${fraca.dominio.n}).`,
      );
    }
  }

  if (perfil.ritmo.sinal === "pressa") {
    frases.push(
      `Você erra rápido: ${perfil.ritmo.tempoErro.valor}s em média nos erros contra ${perfil.ritmo.tempoAcerto.valor}s nos acertos. Ler a questão inteira antes de marcar tende a converter parte desses erros.`,
    );
  } else if (perfil.ritmo.sinal === "travamento") {
    frases.push(
      `Você trava onde erra: ${perfil.ritmo.tempoErro.valor}s em média nos erros contra ${perfil.ritmo.tempoAcerto.valor}s nos acertos. Marcar para revisar e seguir protege o resto da prova.`,
    );
  }

  if (perfil.retencao.geral.valor !== null && perfil.retencao.geral.n >= 10) {
    frases.push(
      `Sua retenção nas revisões está em ${perfil.retencao.geral.valor}% (${perfil.retencao.geral.n} revisões) — é a fração do que você lembrou quando o card voltou.`,
    );
  }

  if (perfil.consistencia.melhorPeriodo) {
    const periodo = perfil.consistencia.porPeriodo.find((p) => p.periodo === perfil.consistencia.melhorPeriodo);
    if (periodo) {
      frases.push(
        `Você rende mais de ${periodo.rotulo}: ${periodo.acuracia.valor}% de acerto em ${periodo.acuracia.n} respostas nesse período.`,
      );
    }
  }

  if (perfil.tendencia.delta.valor !== null && Math.abs(perfil.tendencia.delta.valor) >= 5) {
    frases.push(
      perfil.tendencia.delta.valor > 0
        ? `Tendência subindo: ${perfil.tendencia.ultimos7.valor}% nos últimos 7 dias contra ${perfil.tendencia.anteriores7.valor}% nos 7 anteriores.`
        : `Tendência caindo: ${perfil.tendencia.ultimos7.valor}% nos últimos 7 dias contra ${perfil.tendencia.anteriores7.valor}% nos 7 anteriores. Vale olhar o que mudou — matéria nova, cansaço ou pressa.`,
    );
  }

  if (perfil.consistencia.diasAtivos14 >= 10) {
    frases.push(
      `Consistência forte: você estudou em ${perfil.consistencia.diasAtivos14} dos últimos 14 dias. É isso que faz o resto funcionar.`,
    );
  }

  return frases.slice(0, 5);
}
