import type { Concurso } from "./types";

export const seedConcurso: Concurso = {
  id: "pm-sp-soldado-2026",
  name: "Concurso PM-SP (Exemplo)",
  orgao: "Polícia Militar de São Paulo",
  cargo: "Soldado PM 2ª Classe",
  banca: "Vunesp (referência)",
  ano: 2026,
  status: "previsto",
  examDurationMinutes: 240,
  examFormat: "multipla-escolha",
  penaltyPerError: 0,
  subjects: [
    {
      id: "portugues",
      name: "Língua Portuguesa",
      examQuestionCount: 20,
      topics: [
        { id: "interpretacao", name: "Interpretação de texto", studied: false },
        { id: "ortografia", name: "Ortografia e acentuação", studied: false },
        { id: "classes", name: "Classes de palavras", studied: false },
        { id: "concordancia", name: "Concordância verbal e nominal", studied: false },
        { id: "crase", name: "Crase", studied: false },
      ],
    },
    {
      id: "matematica",
      name: "Matemática / Raciocínio Lógico",
      examQuestionCount: 10,
      topics: [
        { id: "razao", name: "Razão e proporção", studied: false },
        { id: "porcentagem", name: "Porcentagem", studied: false },
        { id: "regra-tres", name: "Regra de três", studied: false },
        { id: "equacoes", name: "Equações do 1º grau", studied: false },
        { id: "logica", name: "Raciocínio lógico básico", studied: false },
      ],
    },
    {
      id: "informatica",
      name: "Noções de Informática",
      examQuestionCount: 5,
      topics: [
        { id: "windows", name: "Windows e organização de arquivos", studied: false },
        { id: "office", name: "Word/Excel (noções)", studied: false },
        { id: "internet", name: "Internet, navegadores e e-mail", studied: false },
        { id: "seguranca", name: "Segurança da informação", studied: false },
      ],
    },
    {
      id: "direitos",
      name: "Direitos Humanos e Legislação",
      examQuestionCount: 5,
      topics: [
        { id: "dh-fundamentos", name: "Fundamentos de Direitos Humanos", studied: false },
        { id: "cf88", name: "Constituição Federal (noções aplicadas)", studied: false },
        { id: "uso-forca", name: "Uso diferenciado da força (noções)", studied: false },
      ],
    },
    {
      id: "atualidades",
      name: "Atualidades",
      examQuestionCount: 10,
      topics: [
        { id: "brasil", name: "Atualidades do Brasil", studied: false },
        { id: "seguranca-publica", name: "Temas de segurança pública", studied: false },
      ],
    },
  ],
  questions: [
    {
      id: "q1",
      subjectId: "portugues",
      topicId: "interpretacao",
      year: 2023,
      source: "Prova anterior (modelo)",
      statement:
        "Em um texto informativo, a ideia principal é aquela que organiza as demais informações do parágrafo. Qual alternativa melhor descreve a função da ideia principal?",
      options: [
        "Apresentar um detalhe secundário para ilustrar o tema.",
        "Sintetizar o ponto central que será desenvolvido no texto.",
        "Trazer uma opinião sem relação com o tema.",
        "Apresentar apenas dados numéricos.",
      ],
      answerIndex: 1,
      explanation:
        "A ideia principal resume o ponto central do parágrafo, e os demais elementos servem para desenvolver ou sustentar essa ideia.",
    },
    {
      id: "q2",
      subjectId: "portugues",
      topicId: "crase",
      year: 2022,
      source: "Prova anterior (modelo)",
      statement: "Assinale a alternativa em que o uso da crase está correto.",
      options: [
        "O policial se dirigiu à delegacia.",
        "Ele saiu à pé para o trabalho.",
        "Entregou o relatório à ela.",
        "Voltaremos à estudar amanhã.",
      ],
      answerIndex: 0,
      explanation:
        "Usa-se crase em 'à delegacia' (preposição a + artigo a). As demais opções apresentam usos incorretos antes de palavra masculina, pronome pessoal e verbo.",
    },
    {
      id: "q3",
      subjectId: "matematica",
      topicId: "porcentagem",
      year: 2023,
      source: "Prova anterior (modelo)",
      statement:
        "Em uma turma com 200 candidatos, 35% foram aprovados para a próxima fase. Quantos candidatos foram aprovados?",
      options: ["35", "50", "70", "140"],
      answerIndex: 2,
      explanation: "35% de 200 = 0,35 × 200 = 70.",
    },
    {
      id: "q4",
      subjectId: "matematica",
      topicId: "razao",
      year: 2021,
      source: "Prova anterior (modelo)",
      statement:
        "Em uma operação, a razão entre o número de viaturas e o número de policiais é 1:4. Se há 12 viaturas, quantos policiais há?",
      options: ["24", "36", "48", "60"],
      answerIndex: 2,
      explanation: "Se 1 parte equivale a 12 viaturas, 4 partes equivalem a 48 policiais.",
    },
    {
      id: "q5",
      subjectId: "informatica",
      topicId: "seguranca",
      year: 2024,
      source: "Prova anterior (modelo)",
      statement:
        "Qual prática contribui mais para a segurança de contas em sistemas online?",
      options: [
        "Usar a mesma senha em todos os sites para facilitar.",
        "Compartilhar a senha com colegas de confiança.",
        "Ativar autenticação em dois fatores quando disponível.",
        "Anotar senhas em papel visível na mesa.",
      ],
      answerIndex: 2,
      explanation:
        "A autenticação em dois fatores adiciona uma camada extra de proteção além da senha.",
    },
    {
      id: "q6",
      subjectId: "direitos",
      topicId: "dh-fundamentos",
      year: 2022,
      source: "Prova anterior (modelo)",
      statement:
        "Sobre direitos humanos, é correto afirmar que:",
      options: [
        "São privilégios concedidos apenas a cidadãos sem antecedentes.",
        "São direitos fundamentais inerentes à pessoa humana.",
        "Aplicam-se somente em tempos de paz.",
        "Podem ser usados para justificar violações à dignidade humana.",
      ],
      answerIndex: 1,
      explanation:
        "Direitos humanos são universais, indivisíveis e inerentes à dignidade da pessoa humana.",
    },
  ],
};
