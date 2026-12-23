# Auditoria Impeccable mobile — Facilita Concursos (23/12/2026)

Protocolo: adapt (IMPECCABLE-ADAPT.md). Contexto-alvo: aluno no celular
(referência realme C55), uma mão, uso rápido, rede nem sempre boa.
Desktop não pode regredir. Método: auditoria sistemática de código/CSS
tela a tela + build/lint + smoke HTTP. **Sem teste visual emulado**
(sem navegador headless nesta máquina) — o veredito final é o aparelho real.

## Achados e correções

### Global (globals.css)
- Alvos de toque pequenos (33 usos de py-1, 31 de py-2): em
  `@media (pointer: coarse)` todo botão/summary tem min-height 44px.
- Inputs/selects/textarea em text-sm causavam zoom automático no foco:
  fonte 16px + min-height 48px em pointer coarse.
- Checkbox/radio de 16px: agora 22px com accent teal.
- Sem feedback de toque: `:active` com opacidade; tap-highlight removido.
- Foco de teclado invisível em vários pontos: `:focus-visible` com
  contorno amarelo 3px.
- Scroll horizontal da página: `overflow-x: clip` no body; mídia com
  max-width 100%. Tabelas rolam no próprio contêiner (já rolavam) e
  ganharam largura mínima legível (540px) em vez de espremer colunas.
- `100dvh` no lugar de `100vh` (barra do navegador mobile não corta).
- Corpo em 16px; `-webkit-text-size-adjust` travado.

### Navegação e cabeçalho (App.tsx)
- 10 abas numa faixa no topo, longe do polegar: no mobile viram
  **barra inferior fixa** rolável com snap, safe-area-inset-bottom,
  aba ativa visível, conteúdo com respiro inferior. Desktop igual.
- Cabeçalho ocupava meia tela: descrição some no mobile, botões
  "Como funciona"/"Sair" maiores (py-2/text-sm + regra coarse).
- Checkbox da sessão do dia maior.

### Descobrir (Descobrir.tsx)
- 7 filtros empilhados ocupavam a tela toda: grade de 2 colunas no
  mobile (busca em largura total), metade da altura.
- Estrela de favorito ~32px: agora 44×44px (aria-label já existia).
- Estado "Carregando concursos…" já existia; imagens da PCI não são
  renderizadas (só link), nada a otimizar.

### Simulado fiel (SimuladoFiel.tsx)
- Grade numerada 36×36px: agora 44×44px, espaçamento maior, área
  rolável mais alta. Alternativas já eram blocos grandes tocáveis.
- Tabelas de cobertura/resultado com largura mínima + rolagem interna.

### Contraste
- Coral #FF6B57 com texto branco (~2.9:1, reprova): botões destrutivos
  e selo de erro usam #c93a26 com branco. Coral segue só motivação.

### Instalável / viewport (layout.tsx, manifest.ts, icon.svg)
- Meta viewport com viewport-fit=cover, theme-color teal #0E7C66.
- Manifest + ícone SVG: "Adicionar à tela inicial" funciona, abre em
  standalone. Sem service worker (offline fica pra fatia futura).

### Telas conferidas sem correção necessária
- Login: autocomplete/inputMode corretos, campos grandes, uma coluna.
- BoasVindas: dois cartões grandes, uma coluna no mobile.
- Jogar edital / Prova antiga: formulários empilham, inputMode numeric
  nos campos de ano/duração/questões; revisão editável em uma coluna.
- Edital, Praticar, Revisar, Como você aprende: grades já colapsam
  (grid-cols-2/3 → 1 coluna ou 2 no mobile), grades de avaliação da
  revisão em 2×2 com alvos grandes pela regra coarse.
- Nada essencial dependia só de hover (hover só muda cor de fundo).

## Pendências honestas
- Sem teste visual emulado nem em aparelho real nesta auditoria:
  conferir no realme C55 (barra inferior, filtros, grade do simulado).
- Barra inferior é rolável (10 abas não cabem): se incomodar, evoluir
  pra 4 principais + "Mais".
- Sem service worker/offline; rede ruim = Descobrir cai pro catálogo
  curado local (já implementado), resto é local por natureza.
- Textos text-xs de apoio continuam pequenos por hierarquia (não são
  conteúdo principal); revisar se o Bruno achar apertado no aparelho.
