/**
 * Parser heurístico de edital (texto puro, sem IA e sem rede).
 *
 * Ele NÃO promete extração perfeita: o que não encontra fica vazio ou com
 * padrão razoável, e a tela de revisão editável é parte do desenho.
 * Função pura e testável — ver scripts/test-edital-parser.cjs.
 */

export type ParsedSubject = {
  name: string;
  examQuestionCount: number;
  topics: string[];
};

export type ParsedEdital = {
  /** Nome sugerido do concurso (derivado de órgão/cargo), editável na revisão. */
  name?: string;
  orgao?: string;
  cargo?: string;
  banca?: string;
  ano?: number;
  subjects: ParsedSubject[];
  /** Duração da prova em minutos, quando o texto a declara. Ausente = não achou (revisão usa padrão editável de 4h). */
  examDurationMinutes?: number;
  /** Formato, só quando o texto o declara (ex.: "certo ou errado"). Ausente = revisão sugere pela banca. */
  examFormat?: "multipla-escolha" | "certo-errado";
  /** 1 só quando o texto declara que erro anula acerto. Ausente = revisão sugere. */
  penaltyPerError?: 0 | 1;
};

export const DEFAULT_QUESTION_COUNT = 10;

/** Remove acentos, baixa a caixa e colapsa espaços — para comparar nomes. */
export function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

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
  { name: "FGV", pattern: /conhecimento fgv/i },
];

/** Matérias conhecidas: nome canônico -> aliases (já normalizados). */
const KNOWN_SUBJECTS: { name: string; aliases: string[] }[] = [
  { name: "Língua Portuguesa", aliases: ["lingua portuguesa", "portugues", "lingua portuguesa e interpretacao de texto", "portugues e interpretacao de texto"] },
  { name: "Matemática", aliases: ["matematica", "matematica basica", "conhecimentos de matematica"] },
  { name: "Raciocínio Lógico", aliases: ["raciocinio logico", "raciocinio logico matematico", "logica", "raciocinio logico e matematico"] },
  { name: "Matemática / Raciocínio Lógico", aliases: ["matematica e raciocinio logico", "matematica raciocinio logico"] },
  { name: "Noções de Informática", aliases: ["nocoes de informatica", "informatica", "conhecimentos de informatica", "informatica basica"] },
  { name: "Direito Constitucional", aliases: ["direito constitucional", "nocoes de direito constitucional"] },
  { name: "Direito Administrativo", aliases: ["direito administrativo", "nocoes de direito administrativo"] },
  { name: "Direito Penal", aliases: ["direito penal", "nocoes de direito penal"] },
  { name: "Direito Processual Penal", aliases: ["direito processual penal"] },
  { name: "Direito Civil", aliases: ["direito civil", "nocoes de direito civil"] },
  { name: "Direito Tributário", aliases: ["direito tributario"] },
  { name: "Direito do Trabalho", aliases: ["direito do trabalho"] },
  { name: "Direitos Humanos", aliases: ["direitos humanos", "direitos humanos e legislacao"] },
  { name: "Legislação", aliases: ["legislacao", "legislacao especifica", "legislacao aplicada"] },
  { name: "Atualidades", aliases: ["atualidades", "conhecimentos gerais", "atualidades e conhecimentos gerais"] },
  { name: "História", aliases: ["historia", "historia do brasil"] },
  { name: "Geografia", aliases: ["geografia", "geografia do brasil"] },
  { name: "Língua Inglesa", aliases: ["lingua inglesa", "ingles", "lingua estrangeira ingles"] },
  { name: "Língua Espanhola", aliases: ["lingua espanhola", "espanhol"] },
  { name: "Conhecimentos Específicos", aliases: ["conhecimentos especificos", "conhecimento especifico"] },
  { name: "Administração", aliases: ["administracao", "administracao geral", "nocoes de administracao"] },
  { name: "Contabilidade", aliases: ["contabilidade", "contabilidade geral"] },
  { name: "Estatística", aliases: ["estatistica"] },
  { name: "Física", aliases: ["fisica"] },
  { name: "Química", aliases: ["quimica"] },
  { name: "Biologia", aliases: ["biologia"] },
  { name: "Ética", aliases: ["etica", "etica no servico publico"] },
  { name: "Redação", aliases: ["redacao", "prova discursiva", "discursiva"] },
];

const SECTION_STOP = [
  /^anexo\s+(ii|iii|iv|v|2|3|4|5)\b/,
  /^disposicoes (finais|gerais)/,
  /^das disposicoes/,
  /^cronograma/,
  /^referencias bibliograficas/,
];

const HEADING_STOPWORDS = new Set([
  "conteudo programatico",
  "conhecimentos gerais",
  "conhecimentos basicos",
  "conhecimentos especificos e",
  "anexo",
  "anexo i",
  "anexo 1",
  "cargo",
  "cargos",
  "prova objetiva",
  "provas objetivas",
  "quadro de vagas",
  "requisitos",
]);

function cleanLine(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/** Remove numeração inicial tipo "1.", "1.1 -", "I -", "a)", "•". */
function stripNumbering(line: string): string {
  return line
    .replace(/^[•\-–—*]\s*/, "")
    .replace(/^(?:\d+(?:\.\d+)*|[IVX]+|[a-z])\s*[.)\-–—:]\s+/i, "")
    .trim();
}

function titleCase(value: string): string {
  const small = new Set(["de", "da", "do", "das", "dos", "e", "em", "a", "o", "para"]);
  return value
    .toLowerCase()
    .split(" ")
    .map((w, i) => (i > 0 && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

function isMostlyUppercase(line: string): boolean {
  const letters = line.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "");
  if (letters.length < 4) return false;
  const upper = letters.replace(/[^A-ZÀ-ÖØ-Þ]/g, "").length;
  return upper / letters.length >= 0.85;
}

function knownSubjectFor(normalized: string): string | null {
  for (const subject of KNOWN_SUBJECTS) {
    if (subject.aliases.includes(normalized)) return subject.name;
  }
  return null;
}

/**
 * Se a linha é um título de matéria, devolve { name, rest } onde `rest` é o
 * texto que veio depois dos dois-pontos na mesma linha (tópicos inline).
 */
function matchSubjectHeading(
  line: string,
  inContentSection: boolean,
): { name: string; rest: string } | null {
  const stripped = stripNumbering(line);
  if (!stripped) return null;

  const colonIdx = stripped.indexOf(":");
  const head = colonIdx >= 0 ? stripped.slice(0, colonIdx).trim() : stripped;
  if (head.length > 70) return null;
  const rest = colonIdx >= 0 ? stripped.slice(colonIdx + 1).trim() : "";
  const headNorm = normalizeName(head);
  if (!headNorm || HEADING_STOPWORDS.has(headNorm)) return null;

  // Matéria conhecida, sozinha ou seguida de ":" / "(20 questões)".
  const known = knownSubjectFor(headNorm);
  if (known) return { name: known, rest };
  const headNoParens = normalizeName(head.replace(/\([^)]*\)/g, ""));
  const knownNoParens = knownSubjectFor(headNoParens);
  if (knownNoParens) return { name: knownNoParens, rest };

  // Título genérico em maiúsculas dentro da seção de conteúdo programático.
  // Exige cara de título: poucas palavras, sem ponto final, sem dígitos soltos.
  if (inContentSection && isMostlyUppercase(head)) {
    const words = head.split(" ").filter(Boolean);
    if (words.length >= 1 && words.length <= 7 && !/[.;]$/.test(head) && !/\d/.test(head)) {
      return { name: titleCase(head), rest };
    }
  }
  return null;
}

/** Quebra um bloco de texto de tópicos em itens limpos. */
function splitTopics(block: string): string[] {
  const topics: string[] = [];
  // Primeiro por ponto e vírgula; dentro de cada parte, por numeração "1. ... 2. ..."
  for (const part of block.split(";")) {
    const numbered = part
      .split(/(?:^|\s)(?:\d{1,2}|[a-z])\s*[.)]\s+/i)
      .map((s) => cleanLine(s).replace(/\.$/, "").trim())
      .filter(Boolean);
    for (const item of numbered) {
      const topic = stripNumbering(item).replace(/\.$/, "").trim();
      if (topic.length >= 3 && topic.length <= 200 && !/^\d+$/.test(topic)) {
        topics.push(topic.charAt(0).toUpperCase() + topic.slice(1));
      }
    }
  }
  return topics;
}

function findBanca(text: string): string | undefined {
  // Prioriza menção perto de "banca/organizadora/executora".
  const near = text.match(/(?:banca|organizadora|executora|organizado por|realizado por)[^\n]{0,80}/gi) ?? [];
  for (const chunk of near) {
    for (const banca of BANCAS) if (banca.pattern.test(chunk)) return banca.name;
  }
  for (const banca of BANCAS) if (banca.pattern.test(text)) return banca.name;
  return undefined;
}

function findAno(text: string): number | undefined {
  const plausible = (y: number) => y >= 2020 && y <= 2035;
  const slash = text.match(/edital[^\n]{0,40}?\/\s*(20\d{2})/i);
  if (slash && plausible(Number(slash[1]))) return Number(slash[1]);
  const editalYear = text.match(/edital[^\n]{0,60}?\b(20\d{2})\b/i);
  if (editalYear && plausible(Number(editalYear[1]))) return Number(editalYear[1]);
  const anySlash = text.match(/n[ºo.]?\s*\d+\s*\/\s*(20\d{2})/i);
  if (anySlash && plausible(Number(anySlash[1]))) return Number(anySlash[1]);
  return undefined;
}

const ORGAO_KEYWORDS =
  /(pol[ií]cia|prefeitura|tribunal|secretaria|universidade|instituto federal|c[aâ]mara|minist[eé]rio|banco|caixa econ[oô]mica|corpo de bombeiros|guarda municipal|assembleia|defensoria|procuradoria|receita federal|inss|detran|fundac[aã]o|autarquia|conselho regional|empresa brasileira|correios|petrobras)/i;

function findOrgao(lines: string[]): string | undefined {
  for (const line of lines.slice(0, 80)) {
    const clean = cleanLine(line);
    if (clean.length < 8 || clean.length > 95) continue;
    if (/edital|concurso p[uú]blico|processo seletivo/i.test(clean) && clean.length > 60) continue;
    if (ORGAO_KEYWORDS.test(clean) && !/[.;]$/.test(clean)) {
      return isMostlyUppercase(clean) ? titleCase(clean) : clean;
    }
  }
  return undefined;
}

function findCargo(text: string): string | undefined {
  const patterns = [
    /cargo\s*:\s*([^\n;]{3,70})/i,
    /para o cargo de\s+([^\n;,]{3,70})/i,
    /cargo de\s+([A-ZÀ-Ö][^\n;,]{2,60})/,
    /vagas?\s+para\s+(?:o cargo de\s+)?([A-ZÀ-Ö][^\n;,]{2,60})/,
  ];
  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (!m) continue;
    const cargo = cleanLine(m[1])
      .replace(/\s+(com|para|no|na|em|de acordo|conforme)\b.*$/i, "")
      .replace(/[.\-]$/, "")
      .trim();
    if (cargo.length >= 3 && cargo.length <= 70 && !/edital|concurso/i.test(cargo)) {
      return isMostlyUppercase(cargo) ? titleCase(cargo) : cargo;
    }
  }
  return undefined;
}

/** Quantidade de questões por matéria, quando aparece no texto. */
function findQuestionCounts(lines: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  const knownByNorm = new Map<string, string>();
  for (const s of KNOWN_SUBJECTS) for (const a of s.aliases) knownByNorm.set(a, s.name);

  for (const rawLine of lines) {
    const line = cleanLine(rawLine);
    const norm = normalizeName(line);
    for (const [alias, canonical] of knownByNorm) {
      if (counts.has(canonical) || !norm.includes(alias)) continue;
      // "Língua Portuguesa 20" / "Língua Portuguesa: 20 questões" / "20 questões de Língua Portuguesa"
      const after = norm.slice(norm.indexOf(alias) + alias.length);
      const afterMatch = after.match(/^\s*(?:de|:|-)?\s*(\d{1,3})\s*(?:questoes|itens|questao)?\b/);
      const beforeMatch = norm.match(new RegExp(`(\\d{1,3})\\s*(?:questoes|itens)\\s+de\\s+${alias.replace(/ /g, "\\s+")}`));
      const value = beforeMatch ? Number(beforeMatch[1]) : afterMatch ? Number(afterMatch[1]) : NaN;
      if (Number.isFinite(value) && value >= 1 && value <= 200) counts.set(canonical, value);
    }
  }
  return counts;
}

const NUMBER_WORDS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
};

const HOURS_TOKEN = String.raw`(\d{1,2}|uma?|duas?|tres|quatro|cinco|seis|sete|oito)`;

/**
 * Duração da prova em minutos, quando o edital a declara perto de
 * "duração"/"tempo de prova" ("duração de 4 horas", "4h30min de duração",
 * "tempo de prova: 4h30"). Horário solto ("início às 13h30") NÃO conta.
 * Não achou → undefined, sem inventar; a revisão usa o padrão editável.
 */
export function parseExamDurationMinutes(rawText: string): number | undefined {
  const text = normalizeName(rawText);
  const toMinutes = (hoursToken: string, minutesToken?: string): number | undefined => {
    const hours = /^\d+$/.test(hoursToken) ? Number(hoursToken) : NUMBER_WORDS[hoursToken];
    const minutes = minutesToken ? Number(minutesToken) : 0;
    if (!hours || hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return undefined;
    const total = hours * 60 + minutes;
    return total >= 30 && total <= 720 ? total : undefined;
  };

  const patterns: RegExp[] = [
    // "duracao de 4 horas e 30 minutos" / "duracao maxima de 4h30" / "tempo de prova 4h30min"
    new RegExp(
      String.raw`(?:duracao|tempo de prova|tempo maximo|tempo total|periodo de aplicacao)(?:\s+(?:maxima|total|de|da prova|do exame|prevista|objetiva|sera|e|ate))*?\s+${HOURS_TOKEN}\s*(?:horas?|h)\s*(?:e\s*)?(\d{1,2})?\s*(?:minutos?|min)?\b`,
    ),
    // "4 horas e 30 minutos de duracao" / "4h30 de duracao"
    new RegExp(
      String.raw`\b${HOURS_TOKEN}\s*(?:horas?|h)\s*(?:e\s*)?(\d{1,2})?\s*(?:minutos?|min)?\s+de\s+duracao\b`,
    ),
    // "prova com duracao de ..." já cai no primeiro; "duracao: 240 minutos"
    /(?:duracao|tempo de prova|tempo maximo)(?:\s+(?:maxima|total|de|da prova|do exame|prevista|objetiva|sera|e|ate))*?\s+(\d{2,3})\s*(?:minutos?|min)\b/,
  ];

  for (let i = 0; i < patterns.length; i++) {
    const match = text.match(patterns[i]);
    if (!match) continue;
    if (i === 2) {
      const total = Number(match[1]);
      if (total >= 30 && total <= 720) return total;
      continue;
    }
    const total = toMinutes(match[1], match[2]);
    if (total !== undefined) return total;
  }
  return undefined;
}

/** Formato/penalidade só quando o texto declara; senão undefined (revisão sugere pela banca). */
function findExamFormat(text: string): Pick<ParsedEdital, "examFormat" | "penaltyPerError"> {
  const norm = normalizeName(text);
  const certoErrado =
    /\bcerto ou errado\b/.test(norm) ||
    /\bjulgue (?:os|o|cada) itens?\b/.test(norm) ||
    /\bitens? de julgamento\b/.test(norm);
  const penaltyDeclared =
    /(?:um|1|cada) (?:erro|resposta errada|item errado)[^.]{0,40}anula/.test(norm) ||
    /resposta errada anula/.test(norm) ||
    /penalidade[^.]{0,40}(?:erro|item errado)/.test(norm);
  return {
    examFormat: certoErrado ? "certo-errado" : undefined,
    penaltyPerError: penaltyDeclared ? 1 : undefined,
  };
}

export function parseEditalText(rawText: string): ParsedEdital {
  const text = rawText.replace(/\r\n?/g, "\n");
  const lines = text.split("\n").map(cleanLine);

  const banca = findBanca(text);
  const ano = findAno(text);
  const orgao = findOrgao(lines);
  const cargo = findCargo(text);
  const counts = findQuestionCounts(lines);

  // Onde começa o conteúdo programático (se houver marcador).
  let contentStart = lines.findIndex((l) =>
    /conte[uú]do program[aá]tico|programa das provas|objetos de avalia[cç][aã]o/i.test(l),
  );
  if (contentStart < 0) contentStart = 0;

  const subjects: ParsedSubject[] = [];
  const byNorm = new Map<string, ParsedSubject>();
  let current: ParsedSubject | null = null;
  let topicBuffer: string[] = [];

  const flushTopics = () => {
    if (current && topicBuffer.length) {
      for (const topic of splitTopics(topicBuffer.join(" "))) {
        if (!current.topics.some((t) => normalizeName(t) === normalizeName(topic))) {
          current.topics.push(topic);
        }
      }
    }
    topicBuffer = [];
  };

  for (let i = contentStart; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const norm = normalizeName(line);
    if (SECTION_STOP.some((re) => re.test(norm)) && current) {
      flushTopics();
      current = null;
      continue;
    }
    if (/^\d{1,3}$/.test(line)) continue; // número de página

    const heading = matchSubjectHeading(line, i > contentStart || contentStart > 0);
    // Linha do órgão no cabeçalho não é matéria.
    if (heading && orgao && normalizeName(heading.name) === normalizeName(orgao)) continue;
    // "Conhecimentos Específicos" sozinho, seguido de outra matéria, é
    // título de seção (estilo Cebraspe), não uma matéria com tópicos.
    if (heading && heading.name === "Conhecimentos Específicos" && !heading.rest) {
      const nextLines = lines.slice(i + 1).filter(Boolean).slice(0, 3);
      if (nextLines.some((l) => matchSubjectHeading(l, true))) continue;
    }
    if (heading) {
      flushTopics();
      const key = normalizeName(heading.name);
      const existing = byNorm.get(key);
      if (existing) {
        current = existing;
      } else {
        current = {
          name: heading.name,
          examQuestionCount: counts.get(heading.name) ?? DEFAULT_QUESTION_COUNT,
          topics: [],
        };
        byNorm.set(key, current);
        subjects.push(current);
      }
      if (heading.rest) topicBuffer.push(heading.rest);
      continue;
    }

    if (current) {
      // Ignora linhas que são só a contagem/tabela repetida.
      if (/^(questoes|itens|pontos|peso)\b/.test(norm)) continue;
      topicBuffer.push(line);
    }
  }
  flushTopics();

  // Matérias que só apareceram na tabela de questões (sem conteúdo achado).
  for (const [name, count] of counts) {
    if (!byNorm.has(normalizeName(name))) {
      subjects.push({ name, examQuestionCount: count, topics: [] });
    }
  }

  const name =
    orgao && cargo ? `${orgao} — ${cargo}` : orgao ?? (cargo ? `Concurso — ${cargo}` : undefined);

  return {
    name,
    orgao,
    cargo,
    banca,
    ano,
    subjects,
    examDurationMinutes: parseExamDurationMinutes(text),
    ...findExamFormat(text),
  };
}
