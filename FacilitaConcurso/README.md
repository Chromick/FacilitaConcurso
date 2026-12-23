# Facilita Concursos

**Seu concurso, mais perto.**

Plataforma web (MVP) para estudar para concursos públicos com base no edital, prática de questões e acompanhamento de progresso.  
Foco inicial do exemplo: **área policial** (concurso PM-SP modelo).

## O que já tem no MVP

- **Painel**: progresso do edital, desempenho por matéria, histórico recente.
- **Boas-vindas**: na primeira entrada de cada conta, apresentação rápida do que é o Facilita com dois caminhos — **Já tenho o edital** (PDF) ou **Quero descobrir concursos** (com atalhos de região/área) — mais "Explorar por conta própria". Não reaparece nos próximos logins daquela conta; dá para rever pelo botão **Como funciona** no cabeçalho.
- **Descobrir concursos (vivo)**: aba "Descobrir concursos" buscando na base da **PCI Concursos** (MCP oficial público, via rota server-side `/api/concursos` com cache de ~6h; atribuição e data da fonte na tela). Filtros por **região**, **UF**, **área de atuação** (inferida do título/cargos; educação usa a listagem de professores da fonte), busca por palavra-chave ou **cargo**, situação (abertas/em breve) e salário; ordenação por prazo/prova/salário/vagas, favoritos, detalhe expansível (cargos, formação, prazo) e botão **Estudar para este**, que cria o esqueleto do concurso e leva para o "Jogar edital". A fonte devolve 30 por consulta (a tela mostra o total encontrado e pede refinamento) e a banca não vem nela ("ver na fonte") — confira sempre o edital oficial. Se a fonte não responder, cai para o **catálogo curado local** (curadoria de 22/12/2026) com aviso claro. Dá para adicionar concursos ao catálogo local (salvo no aparelho, removível) e exportar/importar em JSON.
- **Questão do dia**: uma questão fixa por dia (sorteada de forma determinística pelo banco atual), com correção imediata.
- **Streak**: sequência de dias estudando (dias com ao menos uma resposta registrada) e recorde pessoal.
- **Meta diária**: acompanhamento de 10 questões por dia.
- **Simulado fiel à prova**: mesma distribuição de questões por matéria do edital, mesmo tempo total (duração/formato/penalidade vêm do edital e são ajustáveis), cronômetro regressivo com alerta nos últimos 15 min, grade de navegação, marcar para revisar, sem correção durante, entrega automática ao zerar, nota líquida (com penalidade estilo Cebraspe quando configurada), desempenho por matéria e revisão questão a questão. Se o banco não cobre o edital, a tela de preparação diz quanto falta por matéria e o resultado mostra o desvio — nunca finge fidelidade. Prova em andamento sobrevive a atualizar a página (rascunho local).
- **Simulado rápido** (modo secundário na aba Simulado): bloco curto com cronômetro configurável (5/10/15/30 min) e registro de tempo por questão.
- **Insights da IA (local/explicável)**: sinais de erro repetido, tempo acima do esperado, tempo esgotado, respostas muito rápidas e evolução entre simulados, com sugestão do próximo tópico. previsão para plugar modelo open source (Ollama/Llama) quando o backend entrar.
- **Edital verticalizado**: matérias e tópicos com marcação de “estudado”.
- **Praticar questões**: filtro por matéria/tópico, correção imediata e explicação.
- **Jogar edital (PDF)**: aba "Jogar edital" — sobe o PDF do edital, o texto é extraído 100% no navegador (pdfjs-dist, sem backend e sem enviar o arquivo para fora), um parser heurístico identifica órgão/cargo/banca/ano, matérias, nº de questões, tópicos do conteúdo programático e a duração/formato/penalidade da prova quando o texto os declara (senão, padrão editável de 4h/múltipla escolha, com sugestão certo/errado + penalidade para Cebraspe), e tudo passa por uma **tela de revisão editável** antes de aplicar. PDF escaneado (sem texto) cai para colar o texto manualmente; há botão "Testar com edital de exemplo". Aplicar substitui o edital atual, mantendo questões existentes só nas matérias de mesmo nome e sem apagar respostas/simulados.
- **Prova antiga**: aba "Prova antiga" — sobe o PDF de uma prova anterior (e o gabarito em PDF ou colado), o texto é extraído 100% no navegador, um parser separa as questões (múltipla escolha A–E ou certo/errado estilo Cebraspe), lê o gabarito ("1-B", tabela, "1. Certo", anulada) e sugere a matéria/tópico de cada questão por palavras-chave. Tudo passa por **revisão editável**: questão sem gabarito, anulada, sem matéria ou duplicada não entra no banco. Há fallback colando os textos e botão "Testar com prova de exemplo" (8 questões + gabarito).
- **Revisar (estudo que fixa)**: aba "Revisar flashcards" com revisão espaçada estilo SM-2 simplificado e previsível (errei = volta hoje, difícil ×1.2, lembrei 1d→3d→×ease, fácil ×1.3). **Errar questão** na Praticar, na questão do dia ou no simulado fiel cria/atualiza o flashcard daquela questão (sem duplicar; selo "entrou na revisão"). Tem caderno de erros (refazer/virar flashcard), card manual, busca/edição/exclusão, estatísticas (devidos hoje, total, retenção) e exportar/importar flashcards+resumos em JSON.
- **Resumo por tópico**: na aba Edital, cada tópico tem resumo editável do próprio aluno (com modelo-guia ideia central/pegadinhas/exemplos), salvo no aparelho por matéria+tópico normalizados — sobrevive a reimportar o edital — e botão para transformar o resumo em flashcard.
- **Sessão do dia**: card no Painel (~15 min) montado do desempenho real: revisões devidas + questões da matéria mais fraca (mínimo de respostas; sem dado, vale o peso na prova) + um tópico não estudado, cada item com o porquê em uma linha e marcação de concluído (automática pelo que já fez hoje, ou manual).
- **Cadastro manual**: adicionar matérias, tópicos e questões.
- **Login inicial (local)**: tela de Entrar/Criar conta na abertura — sem sessão, só o login aparece. Conta e dados ficam **neste aparelho** por enquanto (senha guardada só como hash com salt, nunca em texto puro); cada conta tem seus dados separados no mesmo aparelho, e a primeira conta criada herda os dados que já existiam antes do login. Cabeçalho mostra seu nome e o botão **Sair** (não apaga dados). Sem sincronização nem recuperação de senha até o Supabase entrar.
- **Persistência local**: dados salvos no `localStorage` do navegador, separados por usuário (sem backend neste MVP).
- **Responsivo**: funciona bem no desktop e no celular.

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS
- Dados locais (mock + cadastro manual)
- pdfjs-dist (extração de texto de PDF no navegador)

> Próximo passo natural: persistência com banco (Supabase) com autenticação de verdade — o login atual é local, neste aparelho. Fases 1–4 (primeiras fatias), login inicial, boas-vindas e Descobrir vivo (PCI) já entraram — ver `ESTADO.md`. IA explicando/gerando conteúdo é fatia futura, com custo a aprovar.

## Como rodar

```bash
npm install
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

### Testar o "Descobrir concursos"

1. Abra a aba **Descobrir concursos** (busca viva na PCI) e filtre por região/área de atuação/UF/salário, ou busque por palavra-chave/cargo.
2. Favorite um concurso (estrela) e abra **Detalhes** para ver cargos, formação e prazo; **Ver na PCI** abre a notícia na fonte.
3. Clique **Estudar para este**, confirme e jogue o PDF do edital na aba que abre.

### Testar o "Jogar edital"

1. Abra a aba **Jogar edital**.
2. Clique em **Testar com edital de exemplo** (ou escolha um PDF de edital real).
3. Revise/edite matérias e tópicos e clique em **Aplicar esse edital** — você cai na aba Edital com o novo conteúdo.

### Testar o "Simulado fiel"

1. Abra a aba **Simulado** (modo **Fiel à prova** já vem selecionado) e confira a tabela matéria × na prova × no banco × faltam.
2. Ajuste duração/formato/penalidade se precisar e clique em **Começar simulado fiel** (para um teste curto, ponha a duração em poucos minutos).
3. Responda navegando pela grade, marque questões para revisar e clique em **Finalizar prova** — o resultado traz nota líquida, desempenho por matéria e revisão com gabarito.

### Testar a "Prova antiga"

1. Abra a aba **Prova antiga**.
2. Clique em **Testar com prova de exemplo** (ou escolha o PDF da prova e o do gabarito).
3. Revise questões, gabarito e matéria sugerida e clique em **Adicionar … ao banco** — você cai na aba Praticar com as questões novas.

## Scripts

- `npm run dev` — ambiente de desenvolvimento
- `npm run build` — build de produção
- `npm run start` — roda o build
- `npm run lint` — lint

## Estrutura principal

- `src/app/` — layout e página principal
- `src/components/App.tsx` — interface do MVP (portão de login + app)
- `src/components/Login.tsx` — tela de Entrar/Criar conta
- `src/lib/auth.ts` — usuários/sessão locais, hash de senha, namespace de dados por usuário
- `src/components/EditalImport.tsx` — aba "Jogar edital" (upload, revisão)
- `src/components/ProvaImport.tsx` — aba "Prova antiga" (upload prova+gabarito, revisão)
- `src/components/SimuladoFiel.tsx` — simulado fiel (preparação, prova, resultado)
- `src/components/Descobrir.tsx` — aba "Descobrir concursos" (filtros, cards, favoritos, catálogo local)
- `src/lib/catalogo.ts` — seed curado + status/filtros/ordenação puros do catálogo
- `src/lib/simulado-fiel.ts` — plano/montagem/correção puros do simulado fiel
- `src/lib/pdf-text.ts` — extração de texto de PDF no navegador (compartilhada)
- `src/lib/edital-parser.ts` — parser heurístico puro/testável do texto do edital
- `src/lib/prova-parser.ts` — parser de prova/gabarito + classificação por palavras-chave
- `src/lib/edital-exemplo.ts` / `src/lib/prova-exemplo.ts` — exemplos fictícios para testar sem PDF
- `src/lib/types.ts` — tipos de dados
- `src/lib/mock-data.ts` — dados de exemplo (área policial)
- `src/lib/storage.ts` — persistência local (localStorage)
- `src/lib/stats.ts` — cálculos de progresso/desempenho

## Identidade (resumo)

- Verde Teal `#0E7C66` (principal)
- Azul Marinho `#14213D` (texto/base)
- Amarelo `#FFC53D` (destaque)
- Menta `#E6F4F1` (fundo)
- Coral `#FF6B57` (alerta gentil)
- Tom: encorajador, direto e brasileiro. Promessa de caminho claro e constância.

### Testar o "Estudo que fixa" (Fase 3)

1. Erre uma questão na aba **Praticar** (ou na questão do dia) e veja o selo **"entrou na revisão"**.
2. Abra a aba **Revisar flashcards** → **Começar revisão** → tente lembrar, **Mostrar resposta** e escolha Errei/Difícil/Lembrei/Fácil (o próximo intervalo aparece no botão).
3. No **Painel**, confira a **Sua sessão de hoje**; na aba **Edital**, abra um tópico, escreva seu resumo e transforme em flashcard.

### Testar o perfil de aprendizagem (Fase 4)

1. Responda questões na aba **Praticar** e revise flashcards na aba **Revisar** (o perfil precisa de uso real: primeira leitura confiável com ~30 respostas e 10 revisões).
2. Abra a aba **Como você aprende**: cada métrica mostra amostra (n) e confiança; sem dado, ela admite em vez de inventar.
3. Siga uma recomendação clicável e confira a **Sua sessão de hoje** no Painel — a matéria foco agora vem dos pesos do perfil (fraqueza × peso na prova × esquecimento), com o porquê citando o dado.

## Mobile
Auditoria Impeccable registrada em IMPECCABLE-MOBILE.md (navegação inferior no celular, alvos de toque ≥44px, instalável na tela inicial).
