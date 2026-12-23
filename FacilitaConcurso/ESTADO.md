# ESTADO — Fase 1 (edital PDF + prova antiga + simulado fiel) + Fase 2 fatia 1 (descobrir) + Fase 3 fatia 1 (estudo que fixa)

Data: 22/12/2026 · Cópia de trabalho na VM (`workspace/facilita-concursos/fase1-edital-pdf/`).
Nada foi escrito no PC do Bruno e nada foi commitado/pushado — levar os arquivos é passo separado.

## O que foi feito

- Nova aba **"Jogar edital"** no App, com componente separado `src/components/EditalImport.tsx`.
- Upload de PDF com extração de texto **100% no navegador** via `pdfjs-dist` (dynamic import + worker empacotado pelo Next/Turbopack). Sem backend, sem IA paga, o PDF não sai do aparelho.
- PDF escaneado/sem texto (ou erro ao abrir) → mensagem clara + fallback de **colar o texto do edital** numa textarea, usando o mesmo parser.
- Botão **"Testar com edital de exemplo"** com edital fictício realista (estilo FGV) embutido.
- Parser puro `src/lib/edital-parser.ts` — `parseEditalText(text)` → `{ name?, orgao?, cargo?, banca?, ano?, subjects: [{ name, examQuestionCount, topics }] }`:
  - bancas conhecidas (FGV, Cebraspe/CESPE, FCC, Vunesp, IBFC, IADES, Instituto AOCP, Consulplan, Idecan, Quadrix, IBADE, Fundatec, Cesgranrio);
  - seção de conteúdo programático; matérias conhecidas e títulos genéricos em maiúsculas;
  - tópicos separados por `;` ou numeração; nº de questões quando aparece perto da matéria, senão padrão editável de 10;
  - o que não acha fica vazio/padrão — não inventa com confiança.
- **Tela de revisão editável**: nome/órgão/cargo/banca/ano, cada matéria com nome, nº de questões e tópicos (um por linha), remover/adicionar matéria. Aviso claro de que aplicar substitui o edital atual e mantém questões existentes só nas matérias de mesmo nome.
- **Aplicar**: cria novo `Concurso` (status `edital-publicado`, tópicos `studied=false`), remapeia questões por nome normalizado de matéria/tópico (ou primeiro tópico), salva via `saveConcurso`, volta para a aba Edital com notice de sucesso. Answers e simulados não são apagados.

## Arquivos criados/alterados

Criados:
- `src/components/EditalImport.tsx`
- `src/lib/edital-parser.ts`
- `src/lib/edital-exemplo.ts`
- `scripts/test-edital-parser.mjs`
- `.gitignore`
- `ESTADO.md` (este arquivo)

Alterados:
- `src/components/App.tsx` — só a aba nova, o import e o handler `applyImportedEdital` (+ 4 comentários `eslint-disable-next-line` justificados em effects pré-existentes que o lint atual marcava como erro).
- `package.json` — dependência `pdfjs-dist` e script `test:parser`.
- `package-lock.json` — gerado na cópia (pode ir junto).
- `eslint.config.mjs` — ignora `.tmp-parser-test/**` (saída do teste do parser).
- `README.md` — nova funcionalidade e como testar.

## Como testar em 3 passos

1. `npm install && npm run dev` e abrir http://localhost:3000
2. Aba **Jogar edital** → **Testar com edital de exemplo** (ou escolher um PDF real).
3. Revisar/editar e clicar **Aplicar esse edital** → cai na aba Edital com matérias/tópicos novos.

Verificações: `npm run test:parser` (PASS FGV + Cebraspe + texto vazio), `npm run build` verde, `npm run lint` verde (0 erros; 1 warning pré-existente de `exhaustive-deps` no simulado).

## Limitações honestas do parser

- É heurística de texto, não leitura inteligente: edital com layout em colunas, tabelas complexas ou conteúdo programático fora do padrão pode vir com matérias/tópicos faltando, sobrando ou misturados. Por isso a revisão editável é obrigatória no desenho.
- PDF escaneado (imagem) não é lido — sem OCR nesta fatia; o caminho é colar o texto.
- Matérias específicas muito próprias do órgão só são pegas se forem título em maiúsculas na seção de conteúdo; fora disso, entram pela revisão manual.
- Nº de questões só é extraído quando aparece colado ao nome da matéria; nos outros casos vale o padrão 10 editável.
- Órgão/cargo/ano são palpites de padrão textual e podem vir vazios ou imprecisos — conferir na revisão.
- Na época ainda não fazia: descobrir concursos, importar provas antigas, perfil da banca, simulado fiel, backend/login (fases seguintes do roadmap).


## Fatia 2 — Importar prova antiga (22/12/2026)

- Nova aba **"Prova antiga"**, componente `src/components/ProvaImport.tsx`; extração de PDF extraída para `src/lib/pdf-text.ts` (compartilhada com o EditalImport, sem mudar comportamento).
- Entradas: PDF da prova; gabarito opcional em PDF ou texto colado; fallback colar texto da prova; botão **"Testar com prova de exemplo"** (8 questões fictícias estilo FGV + gabarito em `src/lib/prova-exemplo.ts`). Tudo client-side.
- Parser puro `src/lib/prova-parser.ts`:
  - `parseProvaText` → banca/ano/cargo/formato (múltipla escolha, certo/errado ou misto) e questões por "QUESTÃO 01"/"Questão 1"/"01."/"1)"/"01 -", alternativas "(A)"/"A)"/"A -"/"a)" (4 ou 5, inclusive inline) e certo/errado quando há instrução de julgamento sem alternativas A–E;
  - `parseGabaritoText(texto, formato)` → número→índice, aceita "1-A 2-B", "01 C", tabela números/letras, "1. Certo 2. Errado"; anulada = -1. "C"/"E" só são Certo/Errado em prova certo/errado — em múltipla escolha são as alternativas C/E;
  - `classifyQuestion(enunciado, matérias)` → matéria/tópico sugeridos + confiança, por nome da matéria/tópico e dicionário de termos por área. Empate ou match fraco = sem matéria (não chuta).
- **Revisão editável**: resumo (questões, formato, banca/ano, com gabarito, anuladas, classificadas, duplicadas), incluir/excluir por questão, enunciado e alternativas editáveis, gabarito selecionável (incl. "sem gabarito" e "anulada"), matéria/tópico selecionáveis. Sem gabarito/anulada/sem matéria/duplicada não entra.
- **Aplicar** (`applyImportedQuestions` no App): adiciona ao concurso atual com `source` = banca+ano (ou "Prova importada") e ano detectado (ou atual), pula duplicadas contando, salva via `saveConcurso`, vai para a aba Praticar com notice. Nada existente é apagado.
- Arquivos novos: `src/lib/pdf-text.ts`, `src/lib/prova-parser.ts`, `src/lib/prova-exemplo.ts`, `src/components/ProvaImport.tsx`, `scripts/test-prova-parser.mjs`. Alterados: `src/components/App.tsx` (aba + handler), `src/components/EditalImport.tsx` (usa pdf-text), `package.json` (script `test:prova`), `eslint.config.mjs` (ignora `.tmp-prova-test/**`), `README.md`, `ESTADO.md`.
- Verificações: `npm run test:prova` PASS (FGV A–E + gabarito, Cebraspe certo/errado + gabarito C/E, tabela/anulada, classificação óbvia, neutro sem chute, vazio sem inventar), `npm run test:parser` PASS, `npm run build` verde, `npm run lint` verde (0 erros; mesmo warning pré-existente do simulado), smoke `next start` servindo página com "Prova antiga" e "Jogar edital".

### Como testar a fatia 2 em 3 passos

1. `npm run dev` e abrir http://localhost:3000 (sem dependência nova — `npm install` só se ainda não rodou).
2. Aba **Prova antiga** → **Testar com prova de exemplo** (ou PDF real da prova + gabarito).
3. Revisar e clicar **Adicionar … ao banco** → cai na aba Praticar com as questões novas.

### Limitações honestas (fatia 2)

- Prova com texto de apoio longo, figuras, tabelas ou layout em colunas pode quebrar enunciado/alternativas (o texto de apoio pode grudar na questão anterior ou virar enunciado). Revisão editável é o desenho.
- PDF escaneado não é lido — sem OCR; o caminho é colar o texto.
- Classificação de matéria é sugestão por palavras-chave: questão interdisciplinar ou enunciado genérico ("assinale a correta") fica sem matéria para o usuário escolher.
- Gabarito em formato muito fora do padrão (ex.: só a sequência de letras sem números) não é lido; dá para marcar o gabarito questão a questão na revisão.
- Na época ainda não fazia: descobrir concursos, perfil/metodologia da banca, simulado fiel, backend/login (próximas fatias/fases do roadmap).


## Fatia 3 — Simulado fiel à prova (22/12/2026)

- **Config da prova no concurso** (`src/lib/types.ts`): `examDurationMinutes?`, `examFormat?` ("multipla-escolha"|"certo-errado"), `penaltyPerError?` (0|1) — opcionais, dados antigos usam padrões via `getExamConfig` (4h, múltipla escolha, sem penalidade; certo/errado sem penalidade registrada assume 1). Mock ganhou 4h/múltipla escolha/0. `SimuladoRecord` ganhou campos opcionais do modo fiel (mode, wrong/blank, netScore, penalty, format).
- **Parser do edital** (`src/lib/edital-parser.ts`): `parseExamDurationMinutes` extrai duração declarada ("duração de 4 horas", "tempo de prova: 4h30min", "quatro horas de duração"; horário de início não conta; ausente = undefined, sem inventar). Formato certo/errado e penalidade só quando o texto declara ("certo ou errado", "julgue os itens", "um erro anula um acerto"). Edital de exemplo agora declara 4h30.
- **Revisão do Jogar edital**: campos editáveis de duração (horas/minutos, padrão 4h quando não achou), formato e penalidade; sugestão certo/errado + penalidade 1 quando a banca é Cebraspe (texto declarado prevalece). Aplicar grava a config no concurso.
- **Lógica pura** `src/lib/simulado-fiel.ts`: `planSimulado` (exigido/disponível/faltante/excedente por matéria, total, duração, formato, penalidade, `canBuildFaithfully`), `buildSimulado(concurso, answersHistory, rng?)` (cota por matéria preferindo nunca respondidas → menos vezes → há mais tempo; falta completa com excedentes em rodízio entre matérias reportando desvio; nunca repete questão; ordem agrupada por matéria na ordem do edital, embaralhada dentro), `scoreSimulado` (acertos/erros/brancos, nota líquida podendo ser negativa, % bruto e líquido, por matéria; branco não penaliza).
- **UI** `src/components/SimuladoFiel.tsx` na aba Simulado (modo "🎯 Fiel à prova" padrão; simulado rápido antigo virou modo secundário "⚡ Rápido", intacto):
  - Preparação: config editável e salva no concurso, tabela matéria × na prova × no banco × faltam, barra de cobertura, aviso honesto por matéria faltante ("importe uma prova antiga ou o simulado completa com outras matérias"; banco total menor = simulado menor, dito na tela), começar desabilitado sem banco/sem questões no edital.
  - Prova: cronômetro regressivo do tempo total (alerta <15min, crítico <5min), grade numerada (respondida/marcada/atual), marcar p/ revisar, anterior/próxima, clicar de novo desmarca (branco), sem correção durante, finalizar com confirmação (brancos/marcadas), entrega automática ao zerar, desistir com confirmação (descarta sem registrar). Rascunho em localStorage: atualizar a página no meio da prova restaura questões/respostas/marcadas/tempo decorrido.
  - Resultado: nota líquida e %, bruto %, acertos/erros/brancos, tempo usado e média/questão, tabela por matéria (acertos/exigido, com "entraram N" quando desviou), aviso de desvio de distribuição, revisão questão a questão (gabarito, sua resposta, explicação). Tentativa salva no histórico existente: respostas respondidas entram uma vez em `answers` (contam desempenho/insights/streak do dia; branco não entra) + `SimuladoRecord` mode "fiel" com nota líquida.
- Arquivos novos: `src/lib/simulado-fiel.ts`, `src/components/SimuladoFiel.tsx`, `scripts/test-simulado-fiel.mjs`. Alterados: `src/lib/types.ts`, `src/lib/edital-parser.ts`, `src/lib/edital-exemplo.ts`, `src/lib/mock-data.ts`, `src/components/EditalImport.tsx`, `src/components/App.tsx` (modo fiel/rápido + gravação), `package.json` (script `test:simulado`), `eslint.config.mjs` + `.gitignore` (ignoram `.tmp-simulado-test`), `README.md`, `ESTADO.md`.
- Verificações: `npm run test:simulado` PASS (distribuição respeitada; insuficiente completa em rodízio e reporta desvio sem repetir; banco total menor monta menor; preferência inéditas/menos respondidas; score 8−3=5 com penalidade, 8 sem, negativo possível; duração "4 horas"/"4h30min"/ausente/horário não conta; formato/penalidade Cebraspe do texto; padrões de dados antigos), `test:parser` PASS, `test:prova` PASS, `npm run build` verde, `npm run lint` 0 erros (só o warning pré-existente de exhaustive-deps no simulado rápido), smoke `next start` HTTP 200 com "Simulado fiel" no bundle.

### Como testar a fatia 3 em 3 passos

1. `npm run dev` e abrir http://localhost:3000 (sem dependência nova).
2. Aba **Simulado** → modo **Fiel à prova**: conferir a tabela de cobertura; para teste curto, ajustar a duração para poucos minutos.
3. **Começar simulado fiel** → responder pela grade/marcando p/ revisar → **Finalizar prova** → nota líquida, desempenho por matéria e revisão.

### Limitações honestas (fatia 3)

- A fidelidade depende do banco importado: sem questões suficientes por matéria, o simulado completa com outras matérias ou fica menor — a UI diz isso antes e depois, mas não inventa questão da banca.
- Duração/formato/penalidade vêm do edital quando o parser acha; senão são padrão/sugestão editável — conferir no edital real. O formato registrado não converte questões do banco (múltipla escolha continua A–E mesmo com formato certo/errado configurado).
- Tempo por questão no histórico é aproximado pelo tempo passado em cada questão (navegar de volta soma).
- Ainda não faz: perfil/metodologia da banca, conteúdo de estudo/revisão espaçada, backend/login (resta Supabase/auth na Fase 1; descobrir concursos entrou na Fase 2 fatia 1, abaixo).

## Fase 2 fatia 1 — Descobrir concursos (22/12/2026)

Bruno pulou o Supabase e escolheu começar a Fase 2.

- **Catálogo curado** `src/lib/catalogo.ts`: tipo `CatalogoConcurso` (órgão, cargo?, banca?, vagas null = "ver edital", salarioMin?/salarioMax, UF, área, inscrições até, prova, fonte, atualizadoEm, origem) + seed de **20 concursos reais** pesquisados em 22/12/2026 em https://yattaconcursos.com/concursos-abertos (15 abertos + 5 encerrados com prova a caminho). Escolaridade/taxa não constavam na fonte e não foram inventadas; nos encerrados a banca vinha deslocada nos cards, então 4 deles ficam sem banca ("ver na fonte") em vez de chutar — só o Ministério da Saúde tinha banca confirmada (Cebraspe).
- **Lógica pura**: `statusPorData` (ultimo-dia/encerrando ≤7d/aberto/encerrado-prova-futura/encerrado), `diasRestantes`, `diasParaProva`, `catalogoDesatualizado` (>7 dias), `filtrarCatalogo` (busca sem acento, área, UF, status incl. grupo "abertos", salário mínimo pelo teto, favoritos), `ordenarCatalogo` (prazo com abertos primeiro, salário, vagas com null no fim, prova), formatação BRL/data e `parseCatalogoJSON`/`validarItemCatalogo` para importação segura.
- **Aba "Descobrir concursos"** (`src/components/Descobrir.tsx`, logo após o Painel): busca + filtros (área/UF/situação/salário) + ordenação; cards com órgão/cargo, banca, vagas, salário, prazo com contagem regressiva e selo de status (coral só no último dia), data da prova; detalhe expansível; favorito com estrela (localStorage); "Ver na fonte" em nova aba; aviso visível de curadoria datada + conferir edital oficial na banca; selo "catálogo pode estar desatualizado" quando a curadoria passa de 7 dias. Padrão da tela: só inscrições abertas, ordenado por prazo.
- **"Estudar para este"** (`estudarParaCatalogo` no App): confirma antes (um concurso ativo; substitui o edital atual; questões de matérias de mesmo nome são mantidas ao aplicar o PDF; respostas/histórico não são apagados), cria esqueleto sem matérias (nome/órgão/cargo/banca/ano da prova, status conforme prazo, sugestão certo/errado+penalidade se Cebraspe, questões atuais guardadas no esqueleto para o remapeamento) e leva para a aba Jogar edital.
- **Manutenção sem backend**: formulário "Adicionar concurso" (campos do tipo, salvo em localStorage, selo "Adicionado por você", removível com confirmação) + exportar/importar JSON do catálogo local (importação valida item a item e mescla por id; item local sobrescreve o da curadoria com o mesmo id).
- Arquivos novos: `src/lib/catalogo.ts`, `src/components/Descobrir.tsx`, `scripts/test-catalogo.mjs`. Alterados: `src/components/App.tsx` (aba + handler), `package.json` (script `test:catalogo`), `eslint.config.mjs` + `.gitignore` (ignoram `.tmp-catalogo-test`), `README.md`, `ESTADO.md`.
- Verificações: `npm run test:catalogo` PASS (seed íntegro com 20 itens, status por data, desatualizado, filtros combinados, ordenações, formatação/importação), `test:parser`/`test:prova`/`test:simulado` PASS, `npm run build` verde, `npm run lint` 0 erros (só o warning pré-existente de exhaustive-deps no simulado rápido), smoke `next start` HTTP 200 com "Descobrir" na página.

### Como testar a Fase 2 fatia 1 em 3 passos

1. `npm run dev` e abrir http://localhost:3000 (sem dependência nova).
2. Aba **Descobrir concursos**: filtrar por área/UF/salário, favoritar um, abrir **Detalhes**.
3. **Estudar para este** → confirmar → cai no **Jogar edital** para completar com o PDF.

### Como atualizar o catálogo

- Curadoria: editar o seed em `src/lib/catalogo.ts` (novos itens + `CATALOGO_ATUALIZADO_EM` = data da pesquisa) e rodar `npm run test:catalogo`. Só entrar com dado de fonte conferida — banca/vagas desconhecidas ficam ausentes/null, nunca chutadas.
- No aparelho: formulário "Adicionar concurso" + exportar/importar JSON para levar o catálogo local entre aparelhos.

### Limitações honestas (Fase 2 fatia 1)

- É **curadoria manual com data**, não coleta automática: o catálogo envelhece (selo após 7 dias) e prazos/valores podem mudar na banca — por isso o aviso de conferir o edital oficial. Próxima fatia possível: coleta de fontes permitidas (com referência à fonte oficial), e só depois backend para servir o catálogo a todo mundo.
- Sem escolaridade/taxa no seed (não constavam na fonte pesquisada); detalhe manda conferir no edital.
- Favoritos e catálogo local vivem no localStorage do aparelho (sem conta/sincronização até o Supabase).
- "Estudar para este" troca o concurso ativo: o esqueleto guarda as questões atuais para remapear no PDF, mas matérias/tópicos do edital anterior saem (respostas e histórico ficam).

## Fase 3 fatia 1 — Estudo que fixa (22/12/2026)

Bruno aprovou continuar. Sem IA paga e sem backend: o motor é revisão espaçada + erros + resumos do próprio aluno. Nada de conteúdo copiado de cursinho.

- **SRS puro** `src/lib/srs.ts`: `Flashcard` (frente/verso, matéria/tópico opcionais, origem erro/manual/questao, questionId, ease, intervalo, repetições, lapses, dueAt/createdAt/lastReviewedAt em dia local YYYY-MM-DD). `newCard`, `reviewCard` SM-2 simplificado e previsível (again: reps 0, volta hoje, lapse+1, ease −0.2 piso 1.3; hard: ×1.2 mín. 1d, ease −0.15; good: 1d→3d→intervalo×ease; easy: good×1.3 sempre maior que o good, ease +0.15 teto 2.8), `dueCards` (devidos até hoje, mais atrasado primeiro), `cardFromQuestion` (frente = enunciado + alternativas, verso = gabarito + explicação + matéria), `registerQuestionError` (sem duplicar por questionId; errar de novo = lapse e volta pra fila), `retentionRate` (good+easy/revisões). Aritmética de datas em UTC ao meio-dia: sem bug de fuso.
- **Erros viram flashcards**: errar na Praticar, na questão do dia ou no simulado fiel cria/atualiza o card da questão; selo discreto "entrou na revisão" na correção (Praticar/dia só quando o card existe) e na revisão questão a questão do simulado fiel. **Caderno de erros** na aba Revisar: erradas recentes (sem repetir, até 20) com matéria/tópico, **Refazer questão** (leva pra Praticar na questão) e **Virar flashcard** quando ainda não é.
- **Aba "Revisar flashcards"** (`src/components/Revisar.tsx`): estatísticas (devidos hoje, total, retenção + revisões de hoje), fila da sessão (foto dos devidos ao começar; "errei" volta pro fim da fila), card frente→mostrar resposta→4 grades com próximo intervalo no botão ("hoje de novo"/"amanhã"/"em Nd"), progresso, conclusão celebrando sem punir, criar card manual (frente/verso/matéria/tópico), lista com busca, editar e excluir (com confirmação), exportar/importar JSON.
- **Resumo por tópico** na aba Edital (`TopicSummaryEditor` em Revisar.tsx): textarea editável por tópico, modelo-guia opcional ("ideia central / pegadinhas da banca / exemplos") com 1 clique, **Transformar em flashcard** (frente "O que você lembra de X?", verso = resumo). Salvo por matéria+tópico **normalizados** — sobrevive a reimportar o edital com ids novos.
- **Sessão do dia** no Painel: lógica pura `src/lib/sessao.ts` (`buildDailySession`) monta ~15 min com revisões devidas (teto 20 na sessão, dizendo o total), 5 questões da matéria mais fraca (mínimo 5 respostas; empate = mais respostas, depois peso; sem dado = matéria com mais questões no edital entre as que têm banco; banco vazio = item honesto mandando importar prova) e 1 tópico não estudado (da matéria foco se houver). Cada item explica o porquê em 1 linha. Botão Começar/Ir leva pra Revisar/Praticar (já filtrado)/Edital na ordem do primeiro item pendente; concluído marca automático pelo que já fez hoje (fila zerada, questões da matéria respondidas, tópico estudado) ou manual no checkbox, persistido por dia.
- **Persistência** `src/lib/estudo-storage.ts`: chave versionada `facilita-concurso:estudo:v1` (cards, resumos, log de revisão até 2000, sessão do dia), sanitização na leitura, dados antigos intactos. Exportar JSON (cards+resumos+log) e importar mesclando por id/chave. "Restaurar exemplo" também limpa o estudo.
- Arquivos novos: `src/lib/srs.ts`, `src/lib/sessao.ts`, `src/lib/estudo-storage.ts`, `src/components/Revisar.tsx`, `scripts/test-srs.mjs`. Alterados: `src/components/App.tsx` (aba, estado do estudo, erro→card nos 3 lugares, sessão no Painel, resumos no Edital, selos), `src/components/SimuladoFiel.tsx` (selo na revisão), `package.json` (script `test:srs`), `eslint.config.mjs` + `.gitignore` (ignoram `.tmp-srs-test`), `README.md`, `ESTADO.md`.
- Verificações: `npm run test:srs` PASS (datas locais; intervalos card novo 1d→3d→×ease e maduro; again reseta+lapse+piso/teto de ease; dueCards por atraso sem futuros; cardFromQuestion; erro sem duplicar; retenção; sessão fraca com dado/peso sem dado/banco vazio), `test:parser`/`test:prova`/`test:simulado`/`test:catalogo` PASS, `npm run build` verde, `npm run lint` 0 erros (só o warning pré-existente de exhaustive-deps no simulado rápido), smoke `next start` HTTP 200 com "Revisar para fixar"/"Sua sessão de hoje" no bundle.

### Como testar a Fase 3 fatia 1 em 3 passos

1. Erre uma questão na aba **Praticar** (ou na questão do dia) e veja o selo **"entrou na revisão"**.
2. Aba **Revisar flashcards** → **Começar revisão** → tente lembrar, **Mostrar resposta**, escolha a grade (próximo intervalo no botão).
3. **Painel** → confira a **Sua sessão de hoje**; aba **Edital** → abra um tópico, escreva o resumo (modelo-guia se quiser) e **Transformar em flashcard**.

### Limitações honestas (Fase 3 fatia 1)

- O resumo é **do aluno**: não há IA explicando erro nem gerando conteúdo/resumo nesta fatia — isso é fatia futura e envolve custo (modelo pago) ou backend, a aprovar antes.
- SRS é o SM-2 simplificado e previsível, **não FSRS**: não modela dificuldade/estabilidade por card nem otimiza retenção; intervalos são regra fixa explicável.
- Flashcards, resumos, log e sessão vivem no localStorage do aparelho (exportar/importar JSON é a ponte até o Supabase). Card de questão cuja questão sair do banco continua revisável (frente/verso guardados), mas o caderno de erros só lista questões ainda no banco.
- Sessão do dia usa o desempenho registrado (até 500 respostas guardadas); matéria "fraca" exige 5+ respostas para não chutar com amostra pequena.

## Fase 4 fatia 1 — Perfil de aprendizagem por dados reais (22/12/2026)

Bruno aprovou continuar. Regra de ouro: nada de rótulo de "estilo de aprendizagem" por questionário e nada de caixa-preta — só medição do que o aluno fez, com amostra (n) e confiança explícita (n<10 baixa, 10–29 média, 30+ alta). Sem API de IA paga: é a camada de medição que a IA futura vai usar.

- **Motor puro** `src/lib/perfil.ts`: `buildPerfil` (domínio por matéria/tópico com acurácia ponderada por recência, meia-vida 14 dias; formato múltipla escolha vs certo/errado pelo nº de alternativas; ritmo tempo acerto vs erro com sinal pressa/travamento/equilibrado, exigindo 5+ de cada; retenção real por faixa de intervalo até 1d/2–6d/7d+ + lapses por matéria; consistência dias ativos 14/30 e melhor período do dia só com n≥10; tendência últimos 7 vs 7 anteriores), `recomendacoes` priorizadas e explicáveis (cada uma cita os números: fraqueza × peso na prova, retenção longa baixa → revisar mais cedo, pressa/travamento → treino de ritmo, diferença de formato, queda + estudo sem pausa → descansar), `pesosSessaoAdaptativa` (peso na prova × fraqueza × esquecimento, normalizados; sem dado, fraqueza neutra) e `frasesDoPerfil` (template, não IA). Sem amostra, valor null — nada inventado.
- **Registro de tempo/intervalo**: Praticar e questão do dia agora gravam `timeSpentSeconds` (simulados já gravavam); log de revisão guarda `intervalDays` do card revisado. Dados antigos sem tempo/intervalo ficam fora dessas métricas, sem quebrar.
- **UI**: aba "Insights da IA" virou **Como você aprende** (`src/components/PerfilAprendizagem.tsx`): estado vazio honesto com progresso até 30 respostas/10 revisões; "o que os dados dizem"; recomendações clicáveis levando à ação; cards de domínio/formato/ritmo/retenção/consistência/tendência com barras CSS, n e selo de confiança. Sinais antigos e próximo tópico seguem abaixo.
- **Sessão do dia adaptativa**: `buildDailySession` aceita o perfil; com domínio medido (5+ respostas em alguma matéria), a matéria foco sai dos pesos adaptativos e o porquê cita o dado ("domínio de 42% em 18 respostas, vale 15 questões na prova"). Sem perfil, fallback anterior intacto.
- Arquivos novos: `src/lib/perfil.ts`, `src/components/PerfilAprendizagem.tsx`, `scripts/test-perfil.mjs`. Alterados: `src/lib/sessao.ts` (perfil opcional), `src/lib/srs.ts` (`intervalDays?` no log), `src/components/App.tsx` (tempo Praticar/dia, perfil memo, aba renomeada, ações das recomendações), `package.json` (`test:perfil`), `eslint.config.mjs` + `.gitignore` (`.tmp-perfil-test`), `README.md`, `ESTADO.md`.
- Verificações: `npm run test:perfil` PASS (confiança por n; sem dados não inventa; domínio ponderado por recência; formato ME vs CE; pressa; retenção por faixa; recomendação/pesos fraqueza × peso; tendência/consistência/melhor período; sessão adaptativa + fallback), `test:parser`/`test:prova`/`test:simulado`/`test:catalogo`/`test:srs` PASS, `npm run build` verde, `npm run lint` 0 erros (só o warning pré-existente de exhaustive-deps no simulado rápido), smoke `next start` HTTP 200 com "Como você aprende" na página.

### Como testar a Fase 4 fatia 1 em 3 passos

1. Responda questões na **Praticar** e revise cards na **Revisar** (uso real alimenta o perfil).
2. Aba **Como você aprende**: confira métricas com n/confiança e as recomendações com o porquê.
3. **Painel** → **Sua sessão de hoje**: matéria foco escolhida pelo perfil, porquê citando domínio e peso.

### Limitações honestas (Fase 4 fatia 1)

- É **medição**, não IA generativa: explicar erro com modelo, gerar conteúdo/resumo e conversar sobre o estudo são fatia futura, com custo de API a aprovar antes.
- Confiança sobe com uso real: com poucas respostas/revisões, as leituras são fracas ou ausentes — de propósito.
- Tempo de respostas antigas (antes desta fatia, fora de simulado) e intervalo de revisões antigas não existem; essas amostras ficam fora de ritmo/faixas.
- Histórico guardado é limitado (500 respostas, 2000 revisões) e vive no localStorage do aparelho até o Supabase.

## Login inicial local + remoção dos testes (23/12/2026)

Bruno pediu login inicial e retirar os testes. Sem backend ainda (Supabase é fatia futura).

- **`src/lib/auth.ts`**: usuários em `facilita-concurso:users:v1` {id, name, email normalizado, salt, hash, hashAlg, createdAt} — senha nunca em texto puro: SHA-256(salt+senha) via `crypto.subtle`, com fallback documentado (não-criptográfico, só evita texto puro) em contexto sem subtle. Sessão em `facilita-concurso:session:v1` {userId, since}. `register` valida nome (≥2), e-mail válido e único neste aparelho, senha ≥6; `login` com erro genérico "E-mail ou senha incorretos."; `logout`/`currentUser`. Sem "esqueci minha senha" — sem backend não há recuperação, e a UI diz isso.
- **Tela de login** (`src/components/Login.tsx`): identidade do projeto, alternar Entrar/Criar conta, mostrar/ocultar senha, erros em português, labels + autocomplete (name/email/current-password/new-password), responsiva. Linha honesta: "Sua conta e seus dados ficam neste aparelho por enquanto — sem sincronização e sem recuperação de senha ainda."
- **Portão no App**: sem sessão, só a tela de login; com sessão, app normal com nome do usuário e botão **Sair** no cabeçalho (volta ao login sem apagar dados). Recarregar mantém a sessão. Sessão lida após montar (sem hidratação quebrada); `key={user.id}` remonta o app ao trocar de conta, sem resíduo do usuário anterior.
- **Dados por usuário**: concurso, respostas, simulados, estudo (flashcards/resumos/log/sessão), favoritos/catálogo local e rascunho do simulado fiel namespaced com sufixo `:${userId}` via `scopedKey()` (storage.ts, estudo-storage.ts, Descobrir.tsx, SimuladoFiel.tsx, App.tsx). **Migração**: a primeira conta criada no aparelho copia os dados legados sem namespace (legado preservado); contas seguintes começam do seed.
- **Testes removidos a pedido do Bruno**: apagados `scripts/test-*.mjs` (6 arquivos) e a pasta `scripts/`; scripts `test:*` fora do `package.json`; entradas `.tmp-*-test/` fora do `.gitignore` e do `eslint.config.mjs`. Botões "Testar com edital/prova de exemplo" da UI **ficam** (demonstração, não teste automatizado).
- Arquivos novos: `src/lib/auth.ts`, `src/components/Login.tsx`. Alterados: `src/components/App.tsx`, `src/components/Descobrir.tsx`, `src/components/SimuladoFiel.tsx`, `src/lib/storage.ts`, `src/lib/estudo-storage.ts`, `package.json`, `.gitignore`, `eslint.config.mjs`, `README.md`, `ESTADO.md`. Apagados: `scripts/test-catalogo.mjs`, `scripts/test-edital-parser.mjs`, `scripts/test-perfil.mjs`, `scripts/test-prova-parser.mjs`, `scripts/test-simulado-fiel.mjs`, `scripts/test-srs.mjs`.

### Como testar o login em 3 passos

1. Abrir o app: cai na tela de login → **Criar conta** (nome, e-mail, senha ≥6) → entra no app com seu nome no cabeçalho; dados que já existiam neste aparelho aparecem (herança da primeira conta).
2. Recarregar a página: continua logado. **Sair** → volta ao login, dados intactos ao entrar de novo.
3. Criar uma segunda conta (outro e-mail): começa do zero, sem misturar com a primeira; alternar entre elas pelo Sair/Entrar.

### Limitações honestas (login inicial)

- Conta **local neste aparelho**: sem sincronização entre celular/PC, sem recuperação de senha (esqueceu = conta nova), e limpar os dados do navegador apaga contas e estudo. Login/sincronização de verdade vêm com o Supabase.
- Hash local protege contra leitura casual do localStorage, não substitui autenticação de servidor.
- Sem os testes automatizados (removidos a pedido), a verificação passa a ser build + lint + uso real.

## Boas-vindas + Descobrir vivo via PCI (23/12/2026)

Bruno pediu: ao entrar, apresentação objetiva do Facilita já com opção de PDF do edital ou pesquisar concursos; e concursos sempre atualizados de todo o Brasil, por região ou área de atuação/vaga.

- **Fonte viva**: MCP oficial público da PCI Concursos (`POST https://mcp.pciconcursos.com.br/mcp`, JSON-RPC 2.0, sem auth, stateless). Tools usadas: `listar_concursos` (regiao/professores), `pesquisar_concursos` (termo/uf), `buscar_por_cargo` (cargo/uf). Devolve 30 por consulta + `meta.total_encontrado`/`data_atual`/`link_lista`.
- **Rota** `src/app/api/concursos/route.ts`: GET `?regiao=&termo=&cargo=&uf=&professores=1` escolhe a tool (cargo > termo > listagem; UF sozinha lista a região da UF e filtra), timeout 15s, normaliza para `CatalogoConcurso` (id `pci-{id}`; vagas/salário parseados do texto `vagas_salario` sem inventar — sem valor, salário 0 = "ver edital"; banca ausente = "ver na fonte"; área inferida por palavras-chave de título/cargos, sem match = "outras"; `datas.aberto/em_breve` preservados), cache em memória ~6h + `Cache-Control: s-maxage=21600, stale-while-revalidate=86400`, erro → 502 com mensagem. Atribuição PCI + link na UI.
- **Descobrir vivo** (`Descobrir.tsx`): busca na API por padrão (todas as regiões), filtros região (5 + nacional), UF (27 + nacional), área de atuação (client-side; educação pede `professores=1` à API quando não há busca), busca por palavra-chave/cargo (vai à API, debounce), situação (abertas/em breve/…), salário mínimo, ordenação, favoritos (inclusive favoritos do seed fora dos 30 atuais), detalhe com cargos/formação/prazo e **Ver na PCI** (`noticia.link`), **Estudar para este** igual. Mostra total encontrado ("399 — mostrando 30; refine…") e data da fonte, sem prometer "todos os concursos do Brasil". Carregando/erro → **fallback para o catálogo curado local** com aviso e "Tentar de novo". Adicionar/exportar/importar JSON continuam.
- **Tipo** (`catalogo.ts`): campos opcionais `regiao/cargos/cargosTotal/formacao/inscricoesInicio/aberto/emBreve/fonteNome`, origem `"pci"`, status `"em-breve"`, `REGIOES`/`AREAS_ATUACAO`/`UFS`/`regiaoDaUf`, filtro por região, salário 0 = "ver edital".
- **Boas-vindas** (`src/components/BoasVindas.tsx` + App): primeira entrada de cada conta (flag `facilita-concurso:boas-vindas:v1` namespaced por usuário) mostra o que é o Facilita em 3 linhas e dois cartões — **Já tenho o edital** → Jogar edital; **Quero descobrir concursos** → Descobrir, com atalhos de região/área que já abrem filtrado — mais "Explorar por conta própria". Escolher marca como visto; botão **Como funciona** no cabeçalho rever quando quiser.
- Arquivos novos: `src/app/api/concursos/route.ts`, `src/components/BoasVindas.tsx`. Alterados: `src/components/Descobrir.tsx`, `src/components/App.tsx`, `src/lib/catalogo.ts`, `README.md`, `ESTADO.md`. Sem dependência nova.
- Verificações: `npm run build` verde (rota `/api/concursos` dinâmica), `npm run lint` 0 erros (só o warning pré-existente), smoke `next start` HTTP 200 e **integração real provada**: `GET /api/concursos?regiao=sudeste` → 200, total 399, 30 itens normalizados (ex.: Coren-SP 76 vagas até R$ 10.692, área saúde); `?cargo=professor&uf=RJ` → 28; `?professores=1` → total 521, 30 itens.

### Como testar em 3 passos

1. Conta nova (ou apagar a flag) → boas-vindas → tocar numa região (ex.: Sudeste) → Descobrir já filtrado.
2. Na aba **Descobrir**: trocar região/área/UF, buscar um cargo (ex.: "professor"), favoritar e abrir **Detalhes**/**Ver na PCI**.
3. **Estudar para este** → confirmar → Jogar edital. Botão **Como funciona** no cabeçalho rever a apresentação.

### Limitações honestas (boas-vindas + Descobrir vivo)

- É a base da **PCI Concursos** (atualizada diariamente por eles), não "todos os concursos do Brasil" garantidos: 30 por consulta, sem banca na fonte, área inferida por palavras-chave pode errar — conferir o edital oficial sempre.
- Cache de ~6h por consulta no servidor: concurso recém-publicado pode demorar a aparecer aqui.
- Sem rede/fonte fora do ar, o Descobrir mostra o catálogo curado de 22/12/2026 (aviso na tela) — que envelhece.
- Boas-vindas é por conta **neste aparelho** (flag no localStorage); outra conta/aparelho vê de novo.

## Auditoria Impeccable mobile (23/12/2026)
Ver IMPECCABLE-MOBILE.md: barra de navegação inferior no mobile, alvos ≥44px em pointer coarse, inputs 16px sem zoom, filtros do Descobrir em 2 colunas, grade do simulado 44px, contraste do coral corrigido, viewport/theme-color/manifest instalável. Build+lint verdes; sem teste visual emulado — veredito no realme C55 do Bruno.
