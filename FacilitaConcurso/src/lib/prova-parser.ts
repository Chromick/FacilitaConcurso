/**
 * Parser heurístico de prova antiga + gabarito (texto puro, sem IA e sem rede).
 *
 * Ele NÃO promete parse perfeito: texto de apoio longo, figuras e tabelas
 * podem quebrar enunciados. A tela de revisão editável é parte do desenho.
 * Funções puras e testáveis — ver scripts/test-prova-parser.mjs.
 */
import { normalizeName } from "./edital-parser";
import type { Subject } from "./types";

export type ProvaFormato = "multipla-escolha" | "certo-errado" | "misto";

export type ParsedQuestion = {
  number: number;
  statement: string;
  options: string[];
};

export type ParsedProva = {
  banca?: string;
  ano?: number;
  cargo?: string;
  formato: ProvaFormato;
  questions: ParsedQuestion[];
};

/** número da questão -> índice da alternativa (0 = A/Certo); -1 = anulada. */
export type Gabarito = Record<number, number>;

export type Classification = {
  subjectId?: string;
  topicId?: string;
  /** 0..1 — sugestão, nunca certeza. Sem match claro, fica sem matéria. */
  confianca: number;
};

const BANCAS: { name: string; pattern: RegExp }[] = [
  { name: "FGV", pattern: /\bfgv\b|funda[cç][aã]o get[uú]lio vargas/i },
  { name: "Cebraspe", pattern: /\bcebraspe\b|\bcespe\b|centro brasileiro de pesquisa/i },
  { name: "FCC", pattern: /\bfcc\b|funda[cç][aã]o carlos chagas/i },
  { name: "Vunesp", pattern: /\bvunesp\b|funda[cç][aã]o para o vestibular/i },
  { name: "IBFC", pattern: /\bibfc\b|instituto brasileiro de forma[cç][aã]o/i },
  { name: "IADES", pattern: /\biades\b/i },
  { name: "Instituto AOCP", pattern: /\baocp\b/i },
  { name: "Consulplan", pattern: /\bconsulplan\b/i },
  { name: "Idecan", pattern: /\bidecan\b/i },
  { name: "Quadrix", pattern: /\bquadrix\b/i },
  { name: "IBADE", pattern: /\bibade\b/i },
  { name: "Fundatec", pattern: /\bfundatec\b/i },
  { name: "Cesgranrio", pattern: /\bcesgranrio\b/i },
];

function cleanLine(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function findBanca(text: string): string | undefined {
  for (const banca of BANCAS) if (banca.pattern.test(text)) return banca.name;
  return undefined;
}

function findAno(text: string): number | undefined {
  const plausible = (y: number) => y >= 2015 && y <= 2035;
  const patterns = [
    /(?:edital|prova|concurso)[^\n]{0,60}?\/\s*(20\d{2})/i,
    /(?:edital|prova|concurso)[^\n]{0,60}?\b(20\d{2})\b/i,
    /\bn[ºo.]?\s*\d+\s*\/\s*(20\d{2})/i,
    /\baplicada em[^\n]{0,40}?\b(20\d{2})\b/i,
  ];
  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (m && plausible(Number(m[1]))) return Number(m[1]);
  }
  return undefined;
}

function findCargo(text: string): string | undefined {
  const patterns = [
    /cargo\s*:\s*([^\n;]{3,70})/i,
    /para o cargo de\s+([^\n;,]{3,70})/i,
    /cargo de\s+([A-ZÀ-Ö][^\n;,]{2,60})/,
  ];
  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (!m) continue;
    const cargo = cleanLine(m[1])
      .replace(/\s+(com|para|no|na|em|de acordo|conforme)\b.*$/i, "")
      .replace(/[.\\-]$/, "")
      .trim();
    if (cargo.length >= 3 && cargo.length <= 70 && !/edital|concurso|prova/i.test(cargo)) {
      return cargo;
    }
  }
  return undefined;
}

/** Início de questão: "QUESTÃO 01", "Questão 1", "01.", "1)", "01 -". */
const QUESTION_START =
  /^(?:quest[aã]o|item)\s*(?:n[ºo.]?\s*)?(\d{1,3})\b\s*[-–—:.)]?\s*(.*)$/i;
const NUMBERED_START = /^(\d{1,3})\s*[.)]\s+(.+)$/;
const DASH_START = /^(\d{1,3})\s*[-–—]\s+(.+)$/;

/** Início de alternativa: "(A)", "A)", "A -", "a)", "A." */
const OPTION_START = /^\(?([A-Ea-e])\s*[).\-–—]\s*(.*)$/;

function isMostlyUppercase(line: string): boolean {
  const letters = line.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "");
  if (letters.length < 4) return false;
  const upper = letters.replace(/[^A-ZÀ-ÖØ-Þ]/g, "").length;
  return upper / letters.length >= 0.85;
}

type Candidate = { index: number; number: number; rest: string; explicit: boolean };

function findCandidates(lines: string[]): Candidate[] {
  const candidates: Candidate[] = [];
  lines.forEach((line, index) => {
    if (!line) return;
    let m = line.match(QUESTION_START);
    if (m) {
      candidates.push({ index, number: Number(m[1]), rest: m[2] ?? "", explicit: true });
      return;
    }
    m = line.match(NUMBERED_START) ?? line.match(DASH_START);
    if (m) {
      const rest = m[2] ?? "";
      // Título de seção numerado ("1. DAS PROVAS") não é questão.
      if (rest.length < 40 && isMostlyUppercase(rest)) return;
      candidates.push({ index, number: Number(m[1]), rest, explicit: false });
    }
  });
  return candidates;
}

/** O bloco tem cara de questão? (alternativas A/B… ou julgamento certo/errado) */
function blockLooksLikeQuestion(block: string[], explicit: boolean, certoErradoGlobal: boolean): boolean {
  const joined = block.join("\n");
  const hasOptions =
    /(?:^|\n)\s*\(?[Aa]\s*[).\-–—]\s/.test(joined) &&
    /(?:^|\n)\s*\(?[Bb]\s*[).\-–—]\s/.test(joined);
  const inlineOptions = /\(A\)[\s\S]*\(B\)/.test(joined);
  const julgamento = /julgue|certo ou errado/i.test(joined);
  if (hasOptions || inlineOptions || julgamento) return true;
  // "QUESTÃO 01" explícito com enunciado de verdade também vale.
  // Em prova certo/errado, a instrução "julgue os itens" vem uma vez só
  // no cabeçalho — item numerado com enunciado de verdade é questão.
  return (explicit || certoErradoGlobal) && joined.replace(/\s/g, "").length >= 40;
}

/** Quebra alternativas inline "(A) ... (B) ..." de um texto corrido. */
function splitInlineOptions(text: string): { before: string; options: string[] } | null {
  const marker = /\(([A-E])\)\s*/g;
  const hits: { letter: string; start: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = marker.exec(text)) !== null) {
    hits.push({ letter: m[1], start: m.index, end: m.index + m[0].length });
  }
  if (hits.length < 2 || hits[0].letter !== "A" || hits[1].letter !== "B") return null;
  const options = hits.map((hit, i) =>
    cleanLine(text.slice(hit.end, i + 1 < hits.length ? hits[i + 1].start : undefined)),
  );
  return { before: cleanLine(text.slice(0, hits[0].start)), options };
}

function parseBlock(block: string[], certoErradoGlobal: boolean): Omit<ParsedQuestion, "number"> {
  const statementLines: string[] = [];
  const options: string[] = [];
  let expectedLetter = "A";

  for (const rawLine of block) {
    const line = cleanLine(rawLine);
    if (!line) continue;
    if (/^\d{1,3}$/.test(line)) continue; // número de página
    if (/^p[aá]gina\s+\d+/i.test(line)) continue;

    const opt = line.match(OPTION_START);
    if (opt && opt[1].toUpperCase() === expectedLetter) {
      options.push(cleanLine(opt[2]));
      expectedLetter = String.fromCharCode(expectedLetter.charCodeAt(0) + 1);
      continue;
    }
    if (options.length > 0) {
      // Continuação da alternativa anterior (quebra de linha do PDF).
      options[options.length - 1] = cleanLine(`${options[options.length - 1]} ${line}`);
    } else {
      statementLines.push(line);
    }
  }

  let statement = cleanLine(statementLines.join(" "));

  // Alternativas inline no enunciado corrido: "... (A) x (B) y (C) z"
  if (options.length === 0) {
    const inline = splitInlineOptions(statement);
    if (inline) {
      statement = inline.before;
      options.push(...inline.options);
    }
  }

  if (options.length === 0 && (certoErradoGlobal || /julgue|certo ou errado/i.test(statement))) {
    return { statement, options: ["Certo", "Errado"] };
  }
  return { statement, options };
}

export function parseProvaText(rawText: string): ParsedProva {
  const text = (rawText ?? "").replace(/\r\n?/g, "\n");
  const lines = text.split("\n").map(cleanLine);
  const banca = findBanca(text);
  const ano = findAno(text);
  const cargo = findCargo(text);
  const certoErradoGlobal =
    /julgue\s+(o|os)\s+(item|itens)|julgue\s+os\s+itens|certo ou errado/i.test(text);

  const candidates = findCandidates(lines);
  const questions: ParsedQuestion[] = [];

  candidates.forEach((candidate, i) => {
    const end = i + 1 < candidates.length ? candidates[i + 1].index : lines.length;
    const block = [candidate.rest, ...lines.slice(candidate.index + 1, end)];
    if (!blockLooksLikeQuestion(block, candidate.explicit, certoErradoGlobal)) return;
    // Numeração que volta muito para trás no meio costuma ser lista interna
    // do enunciado, não questão nova (restart por matéria volta para 1).
    const last = questions[questions.length - 1];
    if (last && candidate.number < last.number && candidate.number !== 1 && !candidate.explicit) {
      return;
    }
    const parsed = parseBlock(block, certoErradoGlobal);
    if (!parsed.statement) return;
    questions.push({ number: candidate.number, ...parsed });
  });

  const isCE = (q: ParsedQuestion) =>
    q.options.length === 2 && normalizeName(q.options[0]) === "certo" && normalizeName(q.options[1]) === "errado";
  const ceCount = questions.filter(isCE).length;
  const formato: ProvaFormato =
    questions.length === 0
      ? "multipla-escolha"
      : ceCount === questions.length
        ? "certo-errado"
        : ceCount > 0
          ? "misto"
          : "multipla-escolha";

  return { banca, ano, cargo, formato, questions };
}

function answerValue(raw: string, certoErrado: boolean): number {
  const norm = normalizeName(raw);
  if (norm === "certo") return 0;
  if (norm === "errado") return 1;
  // "C"/"E" só viram Certo/Errado em prova certo/errado;
  // em múltipla escolha são as alternativas C (2) e E (4).
  if (certoErrado && norm === "c") return 0;
  if (certoErrado && norm === "e") return 1;
  if (norm.startsWith("anulad") || norm === "x") return -1;
  const letter = norm.toUpperCase();
  if (/^[A-E]$/.test(letter)) return letter.charCodeAt(0) - 65;
  return -2;
}

export function parseGabaritoText(rawText: string, formato?: ProvaFormato): Gabarito {
  const text = (rawText ?? "").replace(/\r\n?/g, "\n");
  const gabarito: Gabarito = {};
  const certoErrado =
    formato === "certo-errado" || /\bcerto\b|\berrado\b/i.test(text);
  const lines = text.split("\n").map(cleanLine);

  // Tabela simples: linha só de números, linha seguinte só de letras/C/E.
  const consumed = new Set<number>();
  for (let i = 0; i + 1 < lines.length; i++) {
    const numbers = lines[i].split(/[\s|]+/).filter(Boolean);
    const answers = lines[i + 1].split(/[\s|]+/).filter(Boolean);
    if (
      numbers.length >= 3 &&
      numbers.length === answers.length &&
      numbers.every((n) => /^\d{1,3}$/.test(n)) &&
      answers.every((a) => /^(certo|errado|anulad[ao]|[a-e]|x)$/i.test(a))
    ) {
      numbers.forEach((n, j) => {
        gabarito[Number(n)] = answerValue(answers[j], certoErrado);
      });
      consumed.add(i);
      consumed.add(i + 1);
      i++;
    }
  }

  const rest = lines.filter((_, i) => !consumed.has(i)).join("\n");
  // Pares: "1-A", "01 C", "1. Certo", "1 - B", "Questão 1: A", "2 ANULADA".
  const pair =
    /(?:quest[aã]o\s*)?\b(\d{1,3})\s*(?:[-–—.:)=]|\s)\s*(certo|errado|anulad[ao]|[a-e]|x)(?![a-zà-ÿ])/gi;
  let m: RegExpExecArray | null;
  while ((m = pair.exec(rest)) !== null) {
    const number = Number(m[1]);
    const value = answerValue(m[2], certoErrado);
    if (number >= 1 && number <= 300 && value >= -1 && !(number in gabarito)) {
      gabarito[number] = value;
    }
  }
  return gabarito;
}

/** Termos por área: só contam para matéria cujo nome combina com a área. */
const AREA_TERMS: { subjectPattern: RegExp; terms: string[] }[] = [
  {
    subjectPattern: /portugues|lingua portuguesa/,
    terms: ["interpretacao de texto", "compreensao de texto", "gramatica", "sintaxe", "ortografia", "acentuacao", "concordancia", "crase", "pontuacao", "classes de palavras", "verbo", "pronome", "coesao", "coerencia", "redacao oficial"],
  },
  {
    subjectPattern: /matematica|raciocinio|logica|estatistica/,
    terms: ["equacao", "porcentagem", "probabilidade", "regra de tres", "razao e proporcao", "juros", "geometria", "sequencia numerica", "tabela verdade", "proposicao", "conectivo", "media aritmetica", "fracao", "conjunto", "analise combinatoria"],
  },
  {
    subjectPattern: /informatica|computacao|tecnologia da informacao/,
    terms: ["planilha", "sistema operacional", "windows", "excel", "word", "navegador", "correio eletronico", "seguranca da informacao", "malware", "phishing", "rede de computadores", "internet", "arquivo", "backup"],
  },
  {
    subjectPattern: /constitucional/,
    terms: ["constituicao federal", "constituicao", "direitos fundamentais", "direitos e garantias", "organizacao do estado", "poder legislativo", "poder executivo", "poder judiciario", "controle de constitucionalidade", "remedios constitucionais", "habeas corpus"],
  },
  {
    subjectPattern: /administrativo/,
    terms: ["ato administrativo", "atos administrativos", "licitacao", "contrato administrativo", "poderes administrativos", "responsabilidade civil do estado", "servidor publico", "administracao publica", "improbidade", "processo administrativo"],
  },
  {
    subjectPattern: /penal/,
    terms: ["crime", "pena", "tipicidade", "culpabilidade", "codigo penal", "homicidio", "furto", "roubo", "legitima defesa", "inquerito", "prisao"],
  },
  {
    subjectPattern: /civil/,
    terms: ["codigo civil", "obrigacao", "contrato", "responsabilidade civil", "prescricao", "capacidade civil", "bens", "posse", "propriedade"],
  },
  {
    subjectPattern: /direitos humanos|legislacao/,
    terms: ["direitos humanos", "declaracao universal", "constituicao federal", "dignidade da pessoa humana", "uso da forca", "tratado internacional"],
  },
  {
    subjectPattern: /atualidades|conhecimentos gerais/,
    terms: ["atualidade", "cenario politico", "economia brasileira", "meio ambiente", "mudanca climatica", "seguranca publica", "tecnologia e sociedade"],
  },
  {
    subjectPattern: /ingles|espanhol|lingua estrangeira/,
    terms: ["according to the text", "the text", "in english", "segun el texto"],
  },
  {
    subjectPattern: /historia/,
    terms: ["historia do brasil", "republica", "imperio", "colonial", "segunda guerra", "ditadura"],
  },
  {
    subjectPattern: /geografia/,
    terms: ["geografia", "clima", "relevo", "bacia hidrografica", "urbanizacao", "regiao norte", "regiao nordeste"],
  },
  {
    subjectPattern: /contabilidade/,
    terms: ["contabilidade", "balanco patrimonial", "ativo", "passivo", "patrimonio liquido", "depreciacao", "lancamento contabil"],
  },
  {
    subjectPattern: /administracao(?!.*direito)/,
    terms: ["gestao de pessoas", "planejamento estrategico", "estrutura organizacional", "lideranca", "motivacao", "cultura organizacional"],
  },
];

const STOPWORDS = new Set([
  "de", "da", "do", "das", "dos", "e", "em", "a", "o", "para", "com", "nocoes", "conhecimentos", "gerais", "basico", "basica", "aplicada", "aplicado",
]);

function significantWords(normalized: string): string[] {
  return normalized.split(" ").filter((w) => w.length > 3 && !STOPWORDS.has(w));
}

function containsPhrase(normalizedText: string, normalizedPhrase: string): boolean {
  if (!normalizedPhrase) return false;
  return ` ${normalizedText} `.includes(` ${normalizedPhrase} `);
}

export function classifyQuestion(statement: string, subjects: Subject[]): Classification {
  const text = normalizeName(statement ?? "");
  if (!text || !subjects?.length) return { confianca: 0 };

  const scored = subjects.map((subject) => {
    const subjectNorm = normalizeName(subject.name);
    let score = 0;

    if (containsPhrase(text, subjectNorm)) score += 5;
    for (const word of significantWords(subjectNorm)) {
      if (containsPhrase(text, word)) score += 1;
    }
    for (const area of AREA_TERMS) {
      if (!area.subjectPattern.test(subjectNorm)) continue;
      let hits = 0;
      for (const term of area.terms) {
        if (containsPhrase(text, term)) hits++;
      }
      score += Math.min(hits, 3) * 2;
    }

    // Melhor tópico dentro da matéria.
    let bestTopicId: string | undefined;
    let bestTopicScore = 0;
    for (const topic of subject.topics) {
      const topicNorm = normalizeName(topic.name);
      let topicScore = 0;
      if (containsPhrase(text, topicNorm)) topicScore += 6;
      for (const word of significantWords(topicNorm)) {
        if (containsPhrase(text, word)) topicScore += word.length >= 6 ? 2 : 1;
      }
      if (topicScore > bestTopicScore) {
        bestTopicScore = topicScore;
        bestTopicId = topic.id;
      }
    }
    score += Math.min(bestTopicScore, 6);
    return { subject, score, topicId: bestTopicScore >= 2 ? bestTopicId : undefined };
  });

  scored.sort((a, b) => b.score - a.score);
  const [best, second] = scored;
  // Sem match claro ou empate: não chuta — o usuário escolhe na revisão.
  // Um termo forte de área (score 2) já vale como sugestão; palavra solta
  // do nome da matéria (score 1), não.
  if (!best || best.score < 2 || (second && second.score === best.score)) {
    return { confianca: 0 };
  }
  return {
    subjectId: best.subject.id,
    topicId: best.topicId,
    confianca: Math.min(0.95, 0.5 + best.score * 0.06),
  };
}
