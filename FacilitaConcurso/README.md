# Facilita Concursos

**Seu concurso, mais perto.**

Plataforma web (MVP) para estudar para concursos públicos com base no edital, prática de questões e acompanhamento de progresso.  
Foco inicial do exemplo: **área policial** (concurso PM-SP modelo).

## O que já tem no MVP

- **Painel**: progresso do edital, desempenho por matéria, histórico recente.
- **Questão do dia**: uma questão fixa por dia (sorteada de forma determinística pelo banco atual), com correção imediata.
- **Streak**: sequência de dias estudando (dias com ao menos uma resposta registrada) e recorde pessoal.
- **Meta diária**: acompanhamento de 10 questões por dia.
- **Simulado com tempo de prova**: cronômetro configurável (5/10/15/30 min) com registro de tempo por questão e tempo esgotado.
- **Insights da IA (local/explicável)**: sinais de erro repetido, tempo acima do esperado, tempo esgotado, respostas muito rápidas e evolução entre simulados, com sugestão do próximo tópico. previsão para plugar modelo open source (Ollama/Llama) quando o backend entrar.
- **Edital verticalizado**: matérias e tópicos com marcação de “estudado”.
- **Praticar questões**: filtro por matéria/tópico, correção imediata e explicação.
- **Simulado rápido**: bloco curto de questões (5/10/15/20) com distribuição proporcional às matérias e à quantidade de questões informada no edital.
- **Cadastro manual**: adicionar matérias, tópicos e questões.
- **Persistência local**: dados salvos no `localStorage` do navegador (sem backend neste MVP).
- **Responsivo**: funciona bem no desktop e no celular.

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS
- Dados locais (mock + cadastro manual)

> Próximo passo natural: adicionar persistência com banco (SQLite/Prisma ou Supabase), autenticação e importação de edital/provas em PDF.

## Como rodar

```bash
npm install
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

## Scripts

- `npm run dev` — ambiente de desenvolvimento
- `npm run build` — build de produção
- `npm run start` — roda o build
- `npm run lint` — lint

## Estrutura principal

- `src/app/` — layout e página principal
- `src/components/App.tsx` — interface do MVP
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
