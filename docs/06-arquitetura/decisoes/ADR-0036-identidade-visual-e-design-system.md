# ADR-0036 — Redesign estrutural da interface (casca, navegação, composição) sobre shadcn/Tailwind

**Status:** aceito · **Data:** 15/12/2026 · **Aprovado por:** usuário (redesign aprovado em 15/12/2026, após rejeitar a v1 que só trocava tokens) · **Resolve:** dívidas visuais e estruturais da interface (E1 a E11) · **Relaciona:** [ADR-0021](ADR-0021-portal-web-react.md), [ADR-0009](ADR-0009-aplicativo-unico.md), [ADR-0016](ADR-0016-offline-para-presenca.md), [ADR-0023](ADR-0023-linguagem-de-genero.md)

## Contexto

O portal funciona e a base é acessível (Radix/shadcn), mas a interface "parece um template". A primeira tentativa de redesign (v1) foi rejeitada pelo usuário: ela mexeu **só nos tokens** de `index.css` e manteve intactos os componentes e o arranjo das telas. O diagnóstico da v1, conferido no código e nas capturas:

| # | O que a v1 fez | Por que falhou |
|---|---|---|
| E1 | Trocou valores de token (índigo, ouro, fundo) | Mesma estrutura e os mesmos componentes padrão do shadcn |
| E2 | Manteve `overflow-y-auto` em volta da navegação | Barra de rolagem sempre visível; em 1280x800 o menu já aparece cortado |
| E3 | Manteve 4 grupos planos, todos abertos | Não cabe; sem recolher grupo, sem modo ícone (rail), sem busca |
| E4 | Empilhou o cartão "Atuando como" + botão do usuário no rodapé da barra | Consome ~140 px e é a causa direta do corte do menu |
| E5 | Deixou no cabeçalho só o `h1` e o `TemaToggle` | Sem trilha, busca/atalho, contexto nem avatar; parece vazio |
| E6 | Ícones soltos, todos iguais e da mesma cor | Sem hierarquia nem identidade por grupo |
| E7 | Início com bloco de texto cru e 9 cartões iguais | Não parece painel: sem faixa de abertura nem "próximos passos" |
| E8 | Formulários como campos empilhados num cartão | Sem seções, ícone no campo nem rodapé de ações |
| E9 | Tabelas padrão com selo colorido e ações soltas | Sem avatar, ponto de status nem menu de linha |
| E10 | Login como um cartão sobre fundo liso | Sem composição de marca |
| E11 | Vazios como ícone + texto | Sem ilustração própria nem esqueleto com a forma do conteúdo |

Conclusão: a v1 mudou a camada de **tokens** e deixou intactas as camadas de **estrutura** (casca, navegação) e de **composição** (cartões, tabelas, formulários, painel). O redesign v2 muda as três.

O projeto **já adota** shadcn/ui + Tailwind CSS v4 (`@tailwindcss/vite`, `components.json`, `radix-ui`, `class-variance-authority`, `tailwind-merge`, `sonner`); o problema não é o framework. O sistema não está em produção, então não há período de transição nem convivência entre dois temas. Restrições: nenhuma mudança em comportamento, API, regras de negócio ou presença offline ([ADR-0016](ADR-0016-offline-para-presenca.md)); a entrega é de apresentação.

## Opções consideradas

1. **Opção A — manter a v1 (só tokens).** Menor custo, mas foi exatamente o que o usuário rejeitou: resolve cor e tipografia e deixa a casca com rolagem, os grupos planos e as telas como pilhas de cartões (E1 a E11). Rejeitada.
2. **Opção B — trocar de biblioteca de UI (MUI, Chakra, Mantine).** Reescreveria as 20 telas e todos os testes, com regressão de comportamento e acessibilidade, dois sistemas convivendo durante a migração e bundle maior. Rejeitada: custo e risco desproporcionais ao ganho visual.
3. **Opção C — portar um tema pronto (AdminLTE v4, Gentelella, DashboardPack/Apex).** O Apex tem licença comercial; AdminLTE e Gentelella são HTML/jQuery, não React, e portar significaria reescrever o markup e acoplar o projeto ao ciclo de vida de um tema de terceiro. Os temas também trazem anti-padrões que o EBI não quer (blocos saturados com marca d'água, rótulos de 10 px, barra de rolagem sempre visível). Rejeitada: licença e acoplamento.
4. **Opção D — redesign estrutural próprio, inspirado nos padrões dos três temas, sobre shadcn/Tailwind.** Mantém a fundação já paga (Radix acessível, Tailwind, testes), muda as três camadas e não copia código de terceiro. **Escolhida.**

## Decisão

### 1. Três camadas, sem trocar o stack
- **Tokens** (`src/index.css`), **estrutura** (`AppShell`, `ListaNav`, `Cabecalho`, barra lateral, gaveta, paleta de comandos) e **composição** (componentes de página e as 20 telas) são refeitos na mesma entrega.
- Nenhum framework novo de UI: continuam Radix/shadcn, Tailwind v4, Lucide e os primitivos existentes. Nenhum markup, CSS ou código de AdminLTE, Gentelella ou Apex é copiado; os temas servem só de referência de padrões.

### 2. Casca e navegação
- **Barra lateral** de 264 px expandida e 68 px recolhida (rail), em `h-dvh`: marca (56 px), navegação (`flex-1 min-h-0`) e rodapé (64 px, só em `lg`). Breakpoint `lg:` (1024 px); abaixo disso, gaveta (`Sheet`) com a mesma lista. A faixa de 768 a 1023 px passa a usar a gaveta.
- **Navegação sem barra de rolagem visível:** grupos rotulados e recolhíveis ("Sessões e escalas", "Participantes", "Administração"; Início sem rótulo), animação por `grid-template-rows 0fr→1fr`, `inert` + `aria-hidden` quando fechado. O grupo da tela ativa é forçado a abrir ao montar e a cada troca de tela; os demais seguem o estado persistido em `localStorage['ebi.nav']` (só estado de interface). `rolagem-discreta` (barra invisível em repouso) fica só como contingência. Medidas: todos os grupos abertos ≈ 760 px (cabe em 1366x768; em 1280x720 vale a contingência), estado inicial ≈ 470 px, rail ≈ 690 px.
- **"Minha conta" sai da lista** e vira menu do usuário (Meu perfil, Dispositivos, Privacidade, separador e "Sair" destrutivo). Os itens continuam em `itensVisiveis` e na paleta ⌘K.
- **Posição única por breakpoint:** em `lg` o menu da conta fica no rodapé da barra e o seletor "Atuando como" no cabeçalho; abaixo de `lg` o avatar do menu fica no cabeçalho e o seletor dentro da gaveta. Renderização condicional por `useDesktop` (`matchMedia`), nunca duas instâncias na árvore.
- **Cabeçalho** sticky com trilha (`Grupo › Tela`, derivada de `ListaNav`), botão de busca (⌘K/Ctrl+K), seletor de contexto, alternador de tema e avatar (abaixo de `lg`). O `h1` continua no `AppShell`, focado a cada troca de tela, com link "Pular para o conteúdo", `document.title` e `aria-current` preservados.
- **Paleta de comandos** sobre `cmdk`: lista só `itensVisiveis` (mesma função do menu, sem expor item que o menu não mostra), mais ações de tema e "Sair"; sem busca de dados ou de pessoas; ignora o atalho quando já há diálogo modal aberto.

### 3. Tokens
- Mantida a infraestrutura da v1: hex em `index.css` (lido pelo teste de contraste sem conversão), `@theme inline` mapeando **todos** os `--color-*`, sombras e tamanhos de fonte **sobrescrevendo** as chaves padrão (`shadow-sm/md/lg`, `text-xs…3xl`). Nomes customizados como `shadow-cartao`/`text-lead` continuam proibidos: o `tailwind-merge` os trataria como cor e poderia apagar uma classe legítima.
- **Paleta:** mantida a identidade índigo + ouro, reequilibrada: fundo frio, `--card` branco, gradiente na barra (`--sidebar`/`--sidebar-to`), ouro só em detalhe (`--accent-gold`, nunca no botão primário), tons por grupo (`--tone-*`), séries de gráfico (`--chart-1..5`) e semânticos com `-soft`/`-strong`.
- Contraste (WCAG 2.2 AA) é **requisito testado**: `src/teste/contraste.test.ts` lê os tokens e confere os pares obrigatórios em claro e escuro, inclusive combinações compostas (texto sobre os extremos do gradiente, `-strong` sobre `-soft`, gráfico sobre cartão). Par que reprova é corrigido em tom. Cor bruta nas telas é proibida; a única exceção são os véus `bg-black/50` de `dialog`/`sheet`.

### 4. Composição
- **Componentes de composição** sobre os primitivos: `PageHeader` (pré-título, título, descrição, ações), `SectionCard` (cabeçalho com tile de ícone), `StatCard` (tile tingido, esqueleto da mesma forma; tendência/sparkline só com série real), `StatusBadge` (ponto de 6 px + texto; cor nunca é o único sinal), `EmptyState` com 5 ilustrações SVG próprias, `FormField` com slot de ícone, `RodapeAcoes` (rodapé fixo em formulário longo), `CelulaPessoa` (avatar + nome), `MenuAcoesLinha` (menu só com 3+ ações; 1–2 continuam visíveis) e `TabelaResponsiva` (cartões no celular).
- **Tabelas:** cabeçalho de 12 px em maiúsculas, linhas de 52 px, região de rolagem horizontal com `aria-label` próprio por tabela (landmarks únicos), contagem "1–20 de N" só onde a tela já pagina.
- **Formulários:** seções em `SectionCard`, campos de 44 px no celular e 40 px no desktop, anel de foco de 3 px, ajuda e erro ligados por `aria-describedby`. Campos, ids, `autoComplete`, `inputMode`, `autoFocus`, mensagens e textos de regra intactos.
- **Login e convite:** composição de duas colunas com painel de marca em `lg` e faixa compacta no celular; "Validar" do TOTP, ids, rótulos e erros intactos.
- **Início como painel:** faixa de abertura, alerta de MFA, grade de KPI (pendências de escalas, "fazem 12 anos"), "próximos passos" com as pendências que já existem e atalhos por grupo. Sem dado novo e sem gráfico inventado; os contadores continuam os mesmos.
- **Movimento discreto** (≤ 200 ms) e desligado por `prefers-reduced-motion`.

### 5. Dependências e peso
- **Runtime:** só `cmdk` (MIT, ~12 kB gz), justificado pela acessibilidade de combobox/listbox já resolvida; `ui/command.tsx` escrito à mão sobre o `Dialog` existente, sem a CLI do shadcn que poderia sobrescrever `ui/dialog.tsx`. Sem `recharts`.
- **Desenvolvimento:** `jest-axe` + `@types/jest-axe`, registrados em `src/teste/setup.ts`; não entram no bundle.
- **Fontes** empacotadas localmente (Lexend + Source Sans 3, `@fontsource-variable`, só `latin`/`wght`): **68,55 kB** de `.woff2`, menos da metade do orçamento de 150 kB. Nenhuma requisição externa.
- **Peso medido** (build de produção, base `/spa/`): JS **721,10 kB** (gzip 208.593 B) contra 647,14 kB (185.654 B) da v1; CSS **77,82 kB** (gzip 13.707 B) contra 51,58 kB (9.406 B). O aviso de chunk > 500 kB já existia na v1 e continua (backlog).

### 6. Acessibilidade como critério de aceite
- WCAG 2.2 AA: contraste 4,5:1 em texto e 3:1 em borda/anel/indicador; alvos de 44 px em controles (itens da barra no desktop com 36 px, acima do mínimo de 24 px do critério 2.5.8; gaveta com 44 px); foco visível; hierarquia de títulos sem saltos; `aria-current`; cor nunca é o único sinal; `prefers-reduced-motion`; sem rolagem horizontal a 375 px.
- O item ativo nunca fica escondido em grupo recolhido (precedência + `inert`); a gaveta tem título/descrição acessíveis; cada tabela larga é uma região rotulada e única; `scroll-padding-top` cobre o cabeçalho fixo e `scroll-padding-bottom` cobre o rodapé fixo de ações (WCAG 2.4.11).
- Guarda automatizada: `jest-axe` na casca (gaveta, barra lateral e gaveta aberta), na paleta de comandos, no Login, no Início e em duas telas por módulo, além do teste de contraste.

### 7. O que não muda
- `backend/`, API, rotas, banco, regras de negócio e presença offline ([ADR-0016](ADR-0016-offline-para-presenca.md)). Navegação continua por estado do `App.tsx`; a trilha é derivada.
- `itensVisiveis`, `IdTela`, listas de papéis, assinaturas e textos de regra. O filtro do menu e da paleta continua **só apresentação** (o servidor recusa); `X-Acting-Scope`, `Idempotency-Key`, `ebi.tema` e a sessão ficam intactos. A única chave nova de `localStorage` é `ebi.nav`, com estado de interface (sem dado pessoal).
- Ajustes em testes existentes são só de **consulta** (menu de linha, "Minha conta" no menu do usuário, grupo recolhido, `querySelector('select')`, `.closest('tr')`), nunca de asserção, e ficam registrados em `05-dev-notes.md`.

### 8. Documentação e arquivos compartilhados
- Este ADR é arquivo novo desta frente e é gravado direto. `docs/CHANGELOG.md`, o índice de ADRs e as páginas `.md` da wiki têm alterações não commitadas de outra frente e **não são editados**: o texto proposto fica em `05-dev-notes.md` para aplicar depois do commit da outra frente.
- As capturas novas da wiki vão para `docs/esteira/2026-12-15-redesign-visual-interface/wiki-v2/`, com os mesmos nomes e numeração; nenhum arquivo de `docs/wiki/images/` é gravado ou sobrescrito nesta frente.

## Alternativas descartadas
- **Manter a v1 (só tokens).** Foi a rejeição do usuário; não resolve casca, navegação nem composição (E1 a E11).
- **Migrar para MUI, Chakra ou Mantine.** Custo e risco de reescrever 20 telas e todos os testes, com regressão de comportamento e acessibilidade. Descartada.
- **Portar AdminLTE, Gentelella ou Apex.** Licença comercial no Apex; HTML/jQuery nos outros; acoplamento ao ciclo de vida de um tema de terceiro e importação de anti-padrões. Descartada.
- **OKLCH nos tokens.** Mais moderno, mas impediria o teste de contraste de ler o `index.css` sem conversão. Descartado o formato; a paleta é a mesma.
- **Nomes novos para sombra e tamanho de fonte (`shadow-cartao`, `text-lead`).** O `tailwind-merge` os trataria como cor e poderia apagar uma classe legítima; exigiria `extendTailwindMerge` e dois `cn`. Descartada a nomenclatura nova.
- **"Sair" no rodapé da barra lateral.** Some no celular, onde a gaveta é o único acesso, e tira a ação do lugar onde a pessoa procura a própria conta. Descartada a mudança de lugar.
- **Fonte por CDN (Google Fonts).** Requisição externa desnecessária e dependência de terceiro para a interface carregar. Descartada.
- **`recharts` para os gráficos.** Biblioteca pesada para séries que ainda não existem; o `Sparkline` próprio só aparece com dado real. Descartada.
- **Sino de notificações.** Não há fonte de dados no backend; um sino vazio seria enfeite funcional falso. As pendências já têm lugar no Início. Adiado.
- **Assistente em etapas (`stepper`) nos fluxos longos.** Mudaria o fluxo; o agrupamento em seções resolve a leitura sem alterar comportamento. Adiado.
- **Esconder todas as ações de linha em menu.** Esconderia a ação principal e quebraria testes sem ganho; o menu entra só com 3+ ações.

## Consequências
- **Nenhum framework novo e nenhuma mudança de comportamento.** O custo é a revisão visual das 20 telas numa entrega única, com capturas por fase em claro e escuro.
- **O teste de contraste vira contrato:** mudar um token sem revisar os pares quebra a suíte. O `jest-axe` cobre a casca e uma amostra de telas; a regressão visual continua sendo revisão humana (não há teste visual automatizado no repositório).
- **A faixa de 768 a 1023 px usa a gaveta.** Tablets perdem a barra lateral fixa; é o preço de dar à barra espaço para grupos e rótulos sem apertar o conteúdo.
- **Peso:** +73,96 kB de JS e +26,24 kB de CSS (gzip +22.939 B e +4.301 B) sobre a v1, coerente com os componentes novos; o aviso de chunk > 500 kB permanece e o code splitting fica no backlog. As fontes somam 68,55 kB e o build precisa ser conferido nas duas bases (`/spa/` e `/`).
- **Documentação:** a wiki e o `CHANGELOG.md` são atualizados depois do commit da outra frente, com o texto e as imagens preparados nesta entrega (`wiki-v2/`). Até lá, a wiki descreve o menu antigo.
- **Fora de escopo, registrado:** CSP/`font-src` em infraestrutura (não há política hoje), teste visual automatizado e migração para OKLCH.

## Backlog
- **(a) Regressão visual automatizada:** comparar capturas no CI exige harness, browser e baseline versionada; hoje a conferência é manual.
- **(b) Code splitting:** o pacote principal passa de 500 kB; separar as telas por import dinâmico quando o ganho justificar.
- **(c) OKLCH:** migrar os tokens quando o teste de contraste souber converter (ou houver ferramenta que leia OKLCH).
- **(d) CSP com `font-src 'self'`:** se a infraestrutura ganhar política de conteúdo, as fontes empacotadas já estão prontas para ela.
- **(e) Unificar os dois `cn`:** 13 primitivos usam `"cn"` e três arquivos usam `@/lib/utils`; dívida de baixo risco, fora desta entrega.
- **(f) Sino de notificações:** reavaliar quando houver fonte de dados barata (as pendências de escala já existem no Início).
- **(g) Gráficos com série real:** `Sparkline` já existe; uma biblioteca só se houver dado histórico que justifique.
