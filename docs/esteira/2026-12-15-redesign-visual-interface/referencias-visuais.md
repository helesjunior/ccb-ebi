# Referências visuais para o redesign do EBI

**Data:** 15/12/2026
**Insumo para:** replanejamento estrutural do redesign (arquiteto)
**Escopo:** análise visual de três temas administrativos adotados como referência. Nenhum código-fonte do projeto foi alterado.

---

## 1. Método e limites

Os três demos são aplicações pesadas em JavaScript. Para extrair informação confiável, cada página foi baixada em HTML/CSS bruto e inspecionada diretamente (estrutura DOM, classes, custom properties, regras de layout, tipografia, cores e transições). Isso permite descrever com precisão:

- a anatomia do shell (sidebar, topbar, breadcrumb, conteúdo, rodapé);
- o comportamento do menu (agrupamento, submenus, estado ativo, recolhimento, rolagem);
- a composição de cartões, tabelas, formulários, badges, gráficos e estados vazios;
- tokens de tipografia, espaçamento, raios, sombras e paleta.

**O que não foi possível verificar:** comportamentos que só existem em execução (abertura real de dropdowns, dados dos gráficos, validação de formulários, interações de wizard). Quando um componente não aparecia no HTML/CSS estático, isso é dito explicitamente — não foi inventado. Medidas em px são aproximações derivadas das regras CSS.

### Situação dos links

| Tema | URL usada | Situação |
|---|---|---|
| AdminLTE v4 | https://adminlte.io/themes/v4/ | Abriu. HTML/CSS completos inspecionados. Versão 4.10.5. |
| Gentelella v4 | https://preview.colorlib.com/theme/gentelella/production/index.html | Abriu. HTML/CSS completos inspecionados. |
| Apex Dashboard (DashboardPack) | https://dashboardpack.com/live-demo-preview/?livedemo=391333 | A página de vitrine **não** renderizou o demo dentro do wrapper. O demo direto foi acessado com sucesso em https://apex-shadcn.dashboardpack.com/ e inspecionado. |

Todos os três temas foram, portanto, efetivamente analisados. O único desvio foi o wrapper do DashboardPack, contornado pelo endereço direto do demo.

### Sobre licenças

- **AdminLTE:** projeto open source (MIT). Ainda assim, este documento descreve padrões, não copia markup nem CSS.
- **Gentelella:** tema open source do ecossistema Colorlib. Mesma regra: padrões, não código.
- **Apex Dashboard:** template **comercial** (licenças a partir de US$ 69). Serve apenas como referência visual; nenhum trecho deve ser reproduzido.

---

## 2. AdminLTE v4

### 2.1 Identificação e impressão geral

AdminLTE 4.10.5, construído sobre Bootstrap 5.3. É o mais "clássico" dos três: um admin template de longa data, atualizado para Bootstrap moderno. A impressão é de solidez e familiaridade, com informação densa e affordances óbvias. Ao mesmo tempo, carrega escolhas visuais datadas — blocos de KPI em cores saturadas e ícones gigantes como marca d'água — que explicam por que a primeira versão do redesign do EBI foi percebida como "só troca de cores".

### 2.2 Estrutura geral

- Shell em `.app-wrapper` com três regiões: `.app-header` (navbar de largura total), `.app-sidebar` (fixa à esquerda) e `.app-main`.
- **Header** branco, altura enxuta (links de 2,5 rem, ~40 px), com busca à esquerda e, à direita, mensagens (badge vermelho "3"), notificações (badge "15"), seletor de idioma, seletor de tema claro/escuro/automático e menu do usuário com avatar e nome.
- **Sidebar** com `data-bs-theme="dark"`, largura de 250 px, marca "AdminLTE 4" no topo, campo de busca para filtrar o menu, área rolável (`.sidebar-wrapper`) e um CTA de documentação no rodapé, separado por borda superior.
- **Área de conteúdo** com cabeçalho próprio (`.app-content-header`): título H1 em `fs-3` e breadcrumb "Home > Dashboard". Abaixo, `.app-content` com o grid de cartões.
- **Rodapé** discreto, com versão e copyright (2014–2026).
- Layout fixo no desktop; a sidebar expande/recolhe em breakpoints (`sidebar-expand-lg`).

### 2.3 Comportamento do menu

- Navegação em `.nav.sidebar-menu` com itens `.nav-item` / `.nav-link`.
- **Agrupamento por rótulos**: `.nav-header` em maiúsculas (PAGES, EXAMPLES, MULTI LEVEL EXAMPLE, LABELS), com padding de 0,5 rem por 0,75 rem e fonte ~0,9 rem, funcionando como separadores de seção.
- **Submenus** via `data-lte-toggle="treeview"`: seta `bi-chevron-right` que gira ao abrir, lista aninhada `.nav-treeview`, item pai recebendo `.menu-open`.
- **Estado ativo**: classe `.active` no link, com fundo destacado e texto em contraste; o pai permanece aberto.
- **Ícones**: Bootstrap Icons à esquerda de cada item (`.nav-icon bi bi-speedometer` etc.).
- **Recolhimento**: modo `sidebar-collapse` / `sidebar-mini` reduz a sidebar a um trilho de ícones; rótulos e `.nav-header` desaparecem (`display:none`) e reaparecem no hover. As transições de largura duram 0,3 s.
- **Rolagem**: a área de menu rola com barra fina (0,5 rem), polegar na cor de fundo secundária e trilho transparente. É discreta, mas sempre visível quando há overflow.
- O menu aceita múltiplos níveis (o demo exibe "Multi Level Example"), mas a profundidade extra raramente compensa em sistemas operacionais.

### 2.4 Cartões de métricas (KPI)

O componente-assinatura é o `.small-box`:

- Fundo em cor sólida e saturada (`text-bg-primary`, `success`, `warning`, `danger`).
- Número grande (2,2 rem, peso 700) e rótulo de uma linha.
- **Ícone gigante** (70 px) no canto superior direito, em preto a 15% de opacidade, funcionando como marca d'água; no hover escala para 1,1.
- Rodapé "More info" em faixa mais escura (preto a 7%, 10% no hover), ocupando toda a largura.
- Raio de 6 px e sombra dupla muito sutil (`0 0 1px` + `0 1px 3px`).
- No mobile, o texto centraliza e o ícone gigante some.

**Leitura crítica:** o bloco colorido dá energia e escaneabilidade imediata, mas quatro ou cinco blocos saturados competindo entre si criam ruído; o ícone-marca-d'água é um recurso visual de outra época. O padrão que envelheceu bem é a hierarquia número > rótulo > contexto, não a cor de fundo.

### 2.5 Tabelas

- Tabelas Bootstrap padrão (`.table`), com variantes `striped`, `hover` e `bordered`.
- Densidade média, cabeçalhos convencionais, sem avatar ou células compostas no dashboard.
- A home do demo não usa tabela: prioriza cartões de gráfico, "Direct Chat" e lista de contatos. Ou seja, a tabela não é o ponto forte da referência.

### 2.6 Formulários

- Controles Bootstrap: `.form-control`, `.form-select`, `.input-group` com ícone ou botão acoplado, estados `is-invalid` / `invalid-feedback`.
- Labels acima do campo, ajuda em texto pequeno, validação em vermelho abaixo.
- Não há wizard/stepper na home; o formulário é convencional e funcional, sem sofisticação visual.

### 2.7 Selos e badges

- Badges Bootstrap (`.badge`) para contagens e estados.
- Na navbar, `.navbar-badge` em formato pílula, vermelho, posicionado sobre o ícone de mensagens/notificações.
- Sem sistema semântico elaborado de status (ponto colorido + texto), como se vê no Gentelella.

### 2.8 Gráficos

- Cartões com `<canvas>` (Chart.js) de 300 px de altura, por exemplo "Sales Value".
- Cabeçalho de cartão com título e ações; legenda e eixos padrão da biblioteca.
- Sem tratamento visual próprio: o gráfico herda o default, o que reforça a sensação de "template" em vez de produto.

### 2.9 Estados vazios

- Não foi observado um componente dedicado de empty state no dashboard. As listas simplesmente ficam vazias. É uma lacuna da referência, não um padrão a copiar.

### 2.10 Microinterações

- Hover do `.small-box` escala o ícone (0,3 s linear).
- Hover no rodapé do KPI escurece a faixa.
- Transição de largura da sidebar em 0,3 s.
- Dropdowns e treeview do Bootstrap com animações padrão.
- Respeito a `prefers-reduced-motion` no ícone do KPI.
- Conjunto correto, porém básico: não há elevação sutil de cartão, foco com anel colorido consistente nem transições de entrada.

### 2.11 Tipografia, espaçamento, raios, sombras e paleta

| Token | Valor observado |
|---|---|
| Fonte | "Source Sans 3 Variable", "Source Sans 3", system-ui |
| Base | 1 rem; H1 do conteúdo em `fs-3` (~1,75 rem) |
| Sidebar | 250 px |
| Altura do header | links de 2,5 rem (~40 px) |
| Raio | 6 px padrão; 4 px pequeno; 8 px grande |
| Sombra | `0 0 1px rgba(cor, .125), 0 1px 3px rgba(cor, .2)` |
| Sidebar escura | `#343a40` |
| Fundo escuro | `#212529` |
| Cores de tema | azul `#0d6efd`, verde `#198754`, vermelho `#dc3545`, amarelo `#ffc107`, ciano `#0dcaf0` |
| Espaçamento | escala Bootstrap (0,25 / 0,5 / 1 / 1,5 / 3 rem) |

### 2.12 O que funciona e o que envelheceu

**Funciona:**
- Agrupamento explícito do menu com rótulos de seção.
- Header com busca, notificações, tema e usuário no mesmo lugar.
- Breadcrumb + título de página bem separados do conteúdo.
- Menu filtrável por busca.
- Affordances claras e curva de aprendizado baixa.

**Envelheceu:**
- KPI em blocos saturados com ícone-marca-d'água.
- Excesso de dropdowns e informação no header.
- Gráficos sem identidade visual.
- Ausência de empty states e de skeletons.
- Tipografia grande e pouco refinada para telas de trabalho.

---

## 3. Gentelella v4

### 3.1 Identificação e impressão geral

Reescrita moderna do clássico Gentelella, com CSS próprio (sem framework de UI) e fonte Inter. É o tema com **melhor equilíbrio entre densidade e elegância**: compacto, silencioso, com hierarquia tipográfica cuidadosa e um verde-azulado (teal) como único acento. A sensação é de produto, não de template.

### 3.2 Estrutura geral

- **Sidebar fixa de 252 px**, fundo azul-marinho profundo (`#1a2332`), `overflow: hidden`, com bloco de marca de 56 px: ícone de 28 px em teal arredondado + nome "Gentelella v4".
- **Topbar fixa de 56 px**, deslocada 252 px à direita, com fundo branco translúcido (`#ffffffd9`), `backdrop-filter: blur(12px)` e borda inferior. Contém breadcrumb "Home › Dashboard", busca, botões de ícone, pill de documentação e avatar.
- **Cabeçalho de página** dentro do conteúdo: pré-título em 11 px maiúsculo e apagado (`page-pretitle`), título em 18 px peso 600 (`page-title`) e ações à direita ("New view" outline, "Create report" primário), ambas com 32 px de altura e raio de 4 px.
- **Conteúdo** em grid de cartões: linha de KPIs, gráficos, tabela, atividade e storage.
- **Rodapé da sidebar**: bloco de usuário com avatar de 32 px em gradiente teal, ponto verde de online (8 px), nome, papel e botão "mais" que aparece no hover.

### 3.3 Comportamento do menu

É a referência mais rica nesse aspecto.

- **Grupos com rótulo**: `.nav-label` em maiúsculas, 10 px, `letter-spacing: .5px`, cor `#7b8fa380` (texto apagado), padding `16px 12px 4px`. Seções: General, Apps, E-commerce, Projects, UI library, Admin, Layouts.
- **Itens**: `.nav-link` com altura mínima de 32 px, fonte de 13 px, `gap` de 10 px, padding `6px 12px`, raio de 4 px. Ícone de 18 px com opacidade 0,5 (0,85 no hover/ativo).
- **Estado ativo**: texto branco, fundo `#1abb9c14` (teal a ~8%), peso 500. O acento é um tint, não um bloco saturado.
- **Submenus**: `.nav-toggle` com chevron que gira 90° ao abrir; `.nav-sub` anima de `grid-template-rows: 0fr` para `1fr` em 0,22 s com `cubic-bezier(.2,0,0,1)`. O conteúdo interno tem padding esquerdo de 28 px e uma **linha-guia vertical** com conector horizontal até o subitem — recurso simples que dá sofisticação à hierarquia.
- **Subitens**: 12,5 px; o item ativo recebe o conector teal à esquerda.
- **Badges no menu**: 10 px, raio de 3 px, variantes vermelho, teal e azul com fundos Tingidos (ex.: `#d6393926`).
- **Rolagem**: `.sidebar-nav` com `overflow-y: auto` e `scrollbar-width: 3px`; polegar `#ffffff14`. Praticamente invisível em repouso — exatamente o oposto da barra sempre visível do EBI atual.
- **Modo trilho**: `body.sidebar-rail` reduz a largura para 64 px e esconde rótulos de grupo, textos, badges, chevrons e submenus; ícones ficam centralizados. O rótulo aparece como tooltip via `data-rail-label` no hover. Transições de 0,22 s.
- O menu tem no máximo dois níveis visíveis, o que mantém a leitura previsível.

### 3.4 Cartões de métricas (KPI)

- `.stat` em flex, `gap` de 14 px, padding de 16 px.
- **Ícone em tile suave**: 40 px, raio de 6 px, fundo tingido (teal/azul/verde/amarelo/vermelho/roxo a ~6–10%), ícone de 20 px. O ícone não é marca d'água: é um marcador funcional.
- **Rótulo** em 11,5 px maiúsculo e apagado; **valor** em 22 px peso 600 com `letter-spacing: -.5px`; **variação** em 11 px peso 600, verde/vermelho, com seta minúscula; **subtexto** em 11 px.
- **Sparkline de barras**: 10 barrinhas de 4 px de largura com opacidades variadas — riqueza de informação sem custo visual.
- É o melhor modelo dos três para o EBI: cor como sinal, não como fundo.

### 3.5 Tabelas

- Fonte de 13 px; `th` em 11 px maiúsculo e apagado, fundo `#f9fafb`, padding `8px 16px`; `td` com o mesmo padding; hover de linha sutil.
- **Célula com avatar**: `.cell-avatar` de 24 px, círculo com iniciais.
- Célula monoespaçada (`.cell-mono`) para códigos/identificadores.
- **Status com ponto**: `.status` em 11,5 px com ponto colorido de 6 px (verde/azul/amarelo/vermelho) — mais legível e menos barulhento que um badge sólido.
- Ação de rodapé "View All →" em botão outline pequeno.
- A tabela é compacta sem parecer apertada: 8 px verticais + 16 px horizontais é uma boa referência de densidade.

### 3.6 Formulários

- `.form-group` com `margin-bottom: 16px`; `.form-label` em 12 px peso 500; `.form-control` com 36 px de altura, raio de 4 px, fonte de 13 px.
- **Foco com anel teal** (`box-shadow: 0 0 0 3px var(--primary-lt)`), não apenas mudança de borda.
- **Ícone dentro do campo**: `.input-group .form-control { padding-inline-start: 36px }`, com ícone posicionado à esquerda.
- **Layout em duas colunas**: `.form-row` em grid.
- **Rodapé de ações** separado por borda superior (`.form-actions`).
- Erro em vermelho, 11,5 px, abaixo do campo.
- Não foi observado wizard/stepper no HTML do dashboard. O formulário é bem resolvido no nível de campo, seção e ação — não no nível de fluxo multi-etapas.

### 3.7 Selos e badges

- `.badge` de 10 px, raio de 3 px, variantes com fundo tingido e texto forte: vermelho (`#f87171` sobre `#d6393926`), teal, azul.
- O padrão é **tint + texto**, não fundo sólido. Discreto e legível.
- Para status em tabela, prefere ponto colorido + rótulo a uma pílula.

### 3.8 Gráficos

- Cards com abas segmentadas no topo: controle com 2 px de padding, pílula ativa branca com sombra — um segmented control limpo.
- Área de gráfico de ~200 px, linhas de grade tracejadas, legenda com traços finos de 3 px.
- Donut de 110 px com rótulo central.
- Barras de progresso finas (5 px) e barra de storage segmentada (8 px).
- O tratamento é contido: o gráfico não domina a página.

### 3.9 Estados vazios

- Componente dedicado (`.empty-state`): centralizado, padding de 48 px, ícone circular de 48 px com fundo suave e ícone de 22 px, título de 14 px, texto de 12,5 px limitado a 320 px e ações.
- É o único dos três com empty state claramente desenhado — e um bom modelo para o EBI.

### 3.10 Microinterações

- Submenu com grid-rows + cubic-bezier (0,22 s).
- Chevron rotaciona 90°.
- Tooltips do trilho no hover.
- Avatar e ícones com transições de opacidade/cor.
- Foco com anel teal.
- Hover de linha de tabela e de cartão.
- Nada gratuito: tudo tem função e dura menos de 0,25 s.

### 3.11 Tipografia, espaçamento, raios, sombras e paleta

| Token | Valor observado |
|---|---|
| Fonte | Inter, base 14 px, line-height 1.4286, pesos 400/500/600 |
| Sidebar | 252 px; trilho 64 px; topbar 56 px |
| Escala de espaçamento | 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 px |
| Raios | 4 px (sm), 6 px (padrão), 8 px (lg) |
| Sombra de cartão | `0 2px 4px rgba(30, 38, 51, .04)` |
| Primária | `#1abb9c`; claro `#1abb9c0f`; escuro `#169f85` |
| Fundo | `#f5f7fb`; superfície `#fff`; secundária `#f9fafb` |
| Bordas | `#e6e7eb`; clara `#eff0f3` |
| Texto | `#1e2633`; secundário `#626d7d`; apagado `#7e8896` |
| Semânticas | sucesso `#2fb344`, vermelho `#d63939`, amarelo `#f59f00`, azul `#066fd1`, azure `#4299e1`, roxo `#ae3ec9`, ciano `#17a2b8` |
| Sidebar | `#1a2332` |
| Dark mode | tokens próprios fornecidos |

### 3.12 O que funciona e o que evitar

**Funciona:**
- Menu agrupado, com rótulos de seção, guia vertical nos submenus e trilho com tooltip.
- Barra de rolagem quase invisível (3 px, baixa opacidade).
- KPI com ícone em tile tingido, variação com seta e sparkline.
- Tabela com avatar, ponto de status e identidade visual coerente.
- Empty state desenhado.
- Topbar com busca + atalho ⌘K, breadcrumb e avatar.
- Paleta contida: um acento, neutros frios, semânticas só quando necessário.

**Evitar:**
- Tipografia muito pequena (13 px de base, 11 px em rótulos, 10 px em badges) — abaixo do confortável para acessibilidade e para o público do EBI.
- Alvos de 32 px em botões e itens de menu no desktop; no mobile precisam de 44 px.
- Texto apagado sobre fundo tingido pode cair abaixo de 4,5:1; é preciso medir contraste.
- Tooltip apenas no hover não atende teclado nem toque.
- 252 px de sidebar com 7 grupos pode ficar apertado para o vocabulário do EBI.

---

## 4. Apex Dashboard (DashboardPack)

### 4.1 Identificação e impressão geral

"Apex Dashboard — Shadcn Next.js 16 Admin Template", construído com shadcn/ui, Tailwind CSS v4.3.5, Next.js 16, lucide-react e recharts. É o mais moderno dos três e o mais próximo do stack do EBI (React + Tailwind v4 + shadcn/ui + lucide). A impressão é de acabamento alto: tokens semânticos, motion consistente, dark mode nativo, sidebar escura com primária esmeralda. O risco é o visual "shadcn genérico" — bonito, mas visto em muitos lugares se não for customizado com a identidade do EBI.

### 4.2 Estrutura geral

- **Sidebar fixa** (`data-slot="app-sidebar"`) com `border-e`, fundo `bg-sidebar`, transição de largura de 300 ms. Marca em bloco de 64 px: logo de 32 px com `rounded-lg` na cor primária, nome "Apex" e micro-rótulo "Dashboard" em maiúsculas.
- **Navegação** em `scrollbar-fade flex-1 space-y-3 overflow-y-auto px-3 py-4`.
- **Header** com botão hambúrguer, marca inline, botão de busca de 288 px e 36 px de altura, botão primário "New Order", alternador de tema (sol/lua) e avatar com iniciais "AS" + nome.
- **Conteúdo** em grid de cartões com cantos de 10 px (token `--radius: .625rem`), borda de 1 px e sombra sm.
- **Breadcrumb** não aparece no header: a orientação vem de uma linha de rótulos de seção acima do conteúdo. Para o EBI, breadcrumb continua sendo melhor.
- **Dark mode** completo, com tokens próprios.

### 4.3 Comportamento do menu

- **Grupos colapsáveis**: botão `data-slot="nav-group-label"` em 10 px, maiúsculo, `tracking-widest`, cor do foreground da sidebar a 60%, com chevron de 12 px que gira. Grupos: Overview, Commerce, Apps, Finance, System.
- **Animação do grupo**: grid de `0fr` para `1fr` + opacidade, 200 ms.
- **Itens**: `rounded-lg px-3 py-2 text-sm font-medium`, ícones de 18 px, texto a 70% de opacidade, hover `bg-sidebar-accent/50`, ativo `bg-sidebar-accent text-sidebar-primary`.
- **Badges**: pílula de 20 px `rounded-full` com `bg-sidebar-primary/15`; variante de ponto de 8 px.
- **Trilho**: modos narrow/compact/full via `--app-sidebar-rail-w`; rótulos e badges somem, ficam só os ícones. No hover, a sidebar **expande** e ganha sombra grande. No modo flutuante, ganha raio + 4 px e sombra.
- **Rolagem**: classe `.scrollbar-fade` — trilho e polegar transparentes até hover/focus, com transição de 2 s. É o tratamento mais elegante dos três: a barra só existe quando o usuário precisa dela.
- Agrupamentos e itens usam os mesmos tokens de cor da sidebar (`--sidebar`, `--sidebar-foreground`, `--sidebar-accent`, `--sidebar-primary`, `--sidebar-border`), o que garante consistência em light/dark.

### 4.4 Cartões de métricas (KPI)

- Quatro cartões `rounded-xl border bg-card shadow-sm`, com hover `border-primary/20` e `shadow-md`, `transition-all duration-300`.
- **Entrada escalonada**: `slide-in-up 0.4s ease-out backwards`, com atrasos diferentes por cartão.
- Conteúdo em `p-5`: rótulo de 12 px apagado, valor de 24 px peso bold com `tracking-tight`, variação de 12 px peso semibold na cor de sucesso com ícone `trending-up`.
- **Ícone em tile**: 40 px, `rounded-xl`, fundo `bg-chart-1/10`, ícone que escala para 1.1 no hover do cartão.
- **Sparkline** de 48 px (recharts) no rodapé do cartão.
- **Skeleton** de carregamento: `bg-accent animate-pulse`, preservando a silhueta do cartão.

### 4.5 Tabelas

- Tabela shadcn: cabeçalho apagado, linhas com borda inferior, hover, células com avatar/iniciais e badges de status, ações em menu de contexto.
- A inspeção estática confirmou o padrão visual (tipografia pequena, badges tingidos, avatar), mas não o conteúdo completo de todas as tabelas do demo.
- Para o EBI, o padrão importante é: avatar + identificador + status + ação, com densidade controlada.

### 4.6 Formulários

- Inputs shadcn: altura confortável, borda de 1 px, raio de 8–10 px, foco com anel na cor primária, label acima, descrição de apoio e mensagem de erro abaixo.
- O HTML estático não permitiu inspecionar em profundidade fluxos de formulário, wizard ou validação em tempo real. **Não foi observado wizard/stepper** no material analisado.
- O que se pode afirmar como padrão: campos com bom espaçamento vertical, agrupamento em cards e ações alinhadas à direita.

### 4.7 Selos e badges

- Badges shadcn com fundo tingido, texto pequeno e raio total ou de 6 px.
- No menu, pílulas com a primária a 15% e ponto de 8 px.
- O padrão é consistente com o resto do sistema: nenhum badge sólido saturado.

### 4.8 Gráficos

- Recharts, com cores de gráfico em tokens (`--chart-1` a `--chart-5`) nos matizes 160 (esmeralda), 195 (azul), 250 (indigo), 75 (amarelo) e 320 (rosa).
- Sparklines de 48 px nos KPIs.
- Grid e eixos discretos; tooltip com aparência de cartão.
- A paleta de charts é um dos poucos lugares em que o template se permite mais de um acento — e ainda assim de forma controlada.

### 4.9 Estados vazios

- Não foi possível confirmar um componente de empty state no HTML estático do dashboard. Skeletons de carregamento, sim, foram observados.
- Não trate esse ponto como referência: para empty states, o Gentelella é o modelo mais claro.

### 4.10 Microinterações

- Entrada `slide-in-up` escalonada nos KPIs; keyframes também para `fade-in`, `scale-in` e `page-enter`.
- Hover de cartão com borda e sombra.
- Ícone do KPI escala 1.1.
- Chevron de grupo gira 90°.
- Sidebar expande no hover com sombra.
- Scrollbar que aparece e some com transição longa.
- Skeletons pulsantes.
- **Cuidado:** animação de entrada em todas as páginas pode cansar em uso repetido; o EBI deve reservar motion para feedback e hierarquia, não para espetáculo.

### 4.11 Tipografia, espaçamento, raios, sombras e paleta

| Token | Valor observado |
|---|---|
| Fontes | Geist Sans (UI) e Geist Mono (código) |
| Base | `text-sm` (14 px) na maior parte da UI; 12 px em rótulos; 10 px em rótulos de grupo |
| Sidebar | 64 px de marca; item `px-3 py-2`; ícones de 18 px |
| Busca | 288 px × 36 px (`h-9`) |
| Raio | `--radius: .625rem` (10 px) |
| Fundo claro | `oklch(98.5% .002 230)` |
| Fundo escuro | `oklch(7.5% 0 0)` |
| Cartão escuro | ~19% de luminosidade |
| Primária clara | `oklch(46% .175 160)` (esmeralda) |
| Primária escura | `oklch(65% .19 160)` |
| Sidebar | escura (~11–14% de luminosidade) com texto claro |
| Charts | matizes 160 / 195 / 250 / 75 / 320 |
| Sombras | `shadow-sm` e `shadow-md` do Tailwind |

### 4.12 O que funciona e o que evitar

**Funciona:**
- Stack idêntico ao do EBI: shadcn/ui + Tailwind v4 + lucide + recharts.
- Tokens semânticos de sidebar e de gráfico, com dark mode coerente.
- Grupos colapsáveis com animação curta e estado persistente.
- Scrollbar que só aparece no hover/focus.
- KPI com tile de ícone, variação e sparkline.
- Skeletons no lugar de spinners.
- Sidebar escura + conteúdo claro: âncora visual forte.

**Evitar:**
- Rótulos de 10 px a 60% de opacidade e textos de 12 px: legibilidade insuficiente.
- Trilho que expande no hover pode "pular" sob o cursor; se usado, exigir intenção (clique) ou área de descanso.
- Entrada animada em toda página, repetida a cada navegação.
- Visual shadcn sem customização: o EBI precisa da própria identidade (indigo + ouro), não do default esmeralda.
- Dependência de licença comercial: usar apenas como referência, jamais como código.

---

## 5. Comparativo rápido

| Dimensão | AdminLTE v4 | Gentelella v4 | Apex Dashboard |
|---|---|---|---|
| Época visual | Clássica, Bootstrap | Contemporânea contida | Moderna, shadcn |
| Sidebar | 250 px, escura, agrupada, colapsa em ícones | 252 px, azul-marinho, agrupada, trilho 64 px com tooltip | Escura, grupos colapsáveis, trilho com hover |
| Rolagem do menu | Barra fina sempre visível | Barra de 3 px quase invisível | Só aparece no hover/focus |
| Acento | Cores de tema saturadas | Teal `#1abb9c`, tints | Esmeralda oklch, tints |
| KPI | Bloco saturado + ícone-marca-d'água | Tile tingido + variação + sparkline | Tile tingido + variação + sparkline + skeleton |
| Tabela | Bootstrap simples | Avatar + status com ponto | Avatar + badges + ações |
| Formulário | Bootstrap convencional | Campo com ícone, foco com anel, seções | shadcn, bom espaçamento |
| Empty state | Ausente | Desenhado | Não confirmado |
| Motion | Básico | Contido e funcional | Rico, com stagger |
| Dark mode | Sim | Sim | Sim, nativo |
| Base tipográfica | 16 px | 14 px (rótulos 10–11 px) | 14 px (rótulos 10–12 px) |
| Raio | 6 px | 4/6/8 px | 10 px |
| Sensação | Template sólido | Produto compacto | Produto premium |
| Licença | MIT | Open source | Comercial |

**Síntese:** o Gentelella é a melhor referência de **organização e contenção**; o Apex, a melhor referência de **stack, tokens e motion**; o AdminLTE, a melhor referência de **clareza de shell e header**, apesar do visual datado. O redesign do EBI deve combinar a estrutura do Gentelella, os tokens/motion do Apex e a clareza funcional do AdminLTE — com a identidade indigo + ouro já existente.

---

## 6. O que torna esses temas bonitos e o que o EBI não tem hoje

### 6.1 Os oito elementos que produzem a sensação de qualidade

1. **Hierarquia por contenção, não por cor.** Os três usam superfícies neutras e um único acento. Cor forte aparece só em ação primária, estado ativo e semântica. O EBI ainda usa cor como decoração em excesso.
2. **Ritmo de navegação.** Rótulos de grupo em maiúsculas pequenas, itens com altura consistente, ícones a 50–70% de opacidade, ativo como tint suave. Isso faz o menu parecer um índice, não uma lista.
3. **Profundidade discreta.** Borda de 1 px + sombra de 2–4 px de blur. Nada de sombras grandes ou vidro fosco. O cartão "flutua" o suficiente para separar, não para chamar atenção.
4. **KPI como pequena narrativa.** Rótulo → número → variação com seta → contexto → ícone → sparkline. O número é o protagonista; o ícone é coadjuvante.
5. **Densidade calibrada.** 13–14 px de base, 32–36 px de controle, 8 px verticais em tabela. Cabe informação sem sufocar. O EBI hoje oscila entre espaçamento grande demais e elementos apertados.
6. **Movimento com propósito.** 150–250 ms, ease-out, apenas para orientar (abrir grupo, focar campo, elevar cartão). Nada de entrada animada em todas as telas.
7. **Âncora escura.** Sidebar escura contra conteúdo claro cria contraste imediato e sensação de produto. O EBI já tem sidebar escura, mas sem o refinamento de opacidades e estados.
8. **Estados tratados como primeira classe.** Empty state, skeleton, erro, foco, hover, ativo. É o que separa "template" de "sistema".

### 6.2 O que o EBI já tem

O redesign em curso já entregou uma base importante:

- tokens de tema claro/escuro/automático com persistência e sincronização de `theme-color`;
- `PageHeader`, `SectionCard`, `StatCard`, `StatusBadge`, `EmptyState`, `LoadingState`, `FormField`, `TabelaResponsiva`, `Marca`, `MolduraLogin`, `CampoSenha`;
- primitivos shadcn (button, input, dialog etc.) e `Avatar`/`Skeleton`;
- fontes Source Sans 3 + Lexend;
- identidade indigo `#3f3a9e` + ouro `#e8b84a`;
- testes de contraste e testes de shell/login.

Ou seja: **os ingredientes existem; a composição ainda não mudou**. A primeira versão trocou cores e tokens, mas manteve a mesma estrutura de menu, a mesma linguagem de formulário e a mesma organização de página. É exatamente aí que os três temas apontam o caminho.

### 6.3 Onde a interface atual perde para as referências

| Ponto | Hoje no EBI | Referência que resolve |
|---|---|---|
| Menu | Lista longa, sem grupos visíveis, com barra de rolagem indesejada | Gentelella (grupos + rolagem 3 px) e Apex (scrollbar no hover) |
| Recolhimento | Não há trilho de ícones com tooltip | Gentelella (64 px + tooltip) |
| Header | Sem busca global, sem breadcrumb e sem atalho de teclado | Gentelella (busca 240 px + ⌘K + breadcrumb) |
| KPIs | Cartões genéricos, sem ícone em tile, variação ou sparkline | Gentelella/Apex |
| Formulários | Campos sem ícone, sem seções, sem rodapé de ações | Gentelella (campo com ícone, foco com anel) |
| Tabelas | Sem avatar, sem status com ponto, sem ação contextual | Gentelella/Apex |
| Estados vazios | Existe primitivo, mas pouco usado e pouco expressivo | Gentelella |
| Carregamento | Spinner genérico em vez de skeleton com a silhueta da tela | Apex |
| Motion | Quase ausente ou aplicado sem sistema | Gentelella (contido) + Apex (tokens) |
| Tipografia | Títulos e corpo sem escala clara; números sem tabular | Gentelella (escala) + Apex (tracking) |
| Profundidade | Sombras inconsistentes ou pesadas | Gentelella (sombra de 4 px) |
| Ícones | Mistura de tamanhos e pesos | Todos: 18 px, stroke consistente |

---

## 7. Recomendações aplicáveis ao EBI (React + Tailwind v4 + shadcn/ui + lucide-react)

As recomendações abaixo são padrões visuais e de interação, não código copiado. Foram escolhidas para serem implementáveis com o stack atual, sem adicionar dependências pesadas.

### 7.1 Shell e layout

- Sidebar fixa de **256–264 px** no desktop; header de **56–64 px**; conteúdo com largura máxima de ~1440 px e padding de 24–32 px.
- Estrutura de três camadas: sidebar → header + breadcrumb → conteúdo. Rodapé discreto, apenas com versão e links institucionais.
- Sidebar escura (indigo profundo da identidade, não preto puro) + conteúdo em neutro quente claro. No dark mode, inverter com tokens, sem recompilar classes.
- No mobile, sidebar vira `Sheet` (shadcn) acionado por hambúrguer; header compacto com busca em ícone.

### 7.2 Sidebar

- **Agrupar por seções com rótulo**: 10–11 px, maiúsculo, `tracking-wide`, 60–70% de opacidade, padding superior de 16 px e inferior de 4 px. Exemplos para o EBI: "Visão geral", "Escalas", "Equipes", "Pessoas", "Relatórios", "Administração".
- **Itens de 36–40 px** no desktop (44 px no mobile), `rounded-md`, `gap` de 10–12 px, ícone lucide de 18 px com `stroke-width` 1.75–2 e opacidade 65–75%.
- **Ativo**: fundo tint da primária (8–12%), texto em contraste total, peso 500. Opcional: barra de 2 px à esquerda ou um ponto de 6 px — escolher **um** indicador, não os dois.
- **Submenus** com `Collapsible` (shadcn): animação de grid-rows de 180–220 ms, chevron que gira 90°, indentação de 24–28 px e linha-guia vertical com conector horizontal. Máximo de dois níveis.
- **Estado do menu persistido** em `localStorage` (grupos abertos e modo trilho), com fallback seguro em `try/catch`.
- **Trilho de 72 px**: ícones centralizados, tooltip em hover **e** em foco de teclado (`Tooltip` + `aria-label`), labels/badges ocultos. A expansão deve ser por clique, não por hover, para evitar saltos.
- **Rolagem discreta**: `scrollbar-width: thin` (6 px), trilho transparente, polegar em `foreground/15`, visível apenas no hover/focus da sidebar. Nunca uma barra cinza permanente.
- **Rodapé da sidebar**: avatar + nome + papel + menu de conta, separado por borda. É o lugar natural para "Editar perfil" e "Sair".
- **Busca no menu** (opcional): um campo de filtro no topo, como no AdminLTE, ajuda quando o menu crescer. Melhor ainda: um `Command` global (⌘K) que busca páginas e ações.

### 7.3 Header

- Esquerda: hambúrguer (mobile), breadcrumb curto (`Início › Escalas › Detalhe`), sem poluição.
- Centro/direita: **busca global** de 240–320 px com ícone `Search` à esquerda e `⌘K` em `kbd` à direita; foco com anel primário.
- Direita: notificações com ponto de 6 px (não número gigante), alternador de tema (sol/lua), avatar com menu.
- Header sticky com `backdrop-blur` leve e borda inferior de 1 px; fundo translúcido apenas se o conteúdo passar por baixo.
- **Não** repetir no header o que já está na sidebar. Menos dropdowns, mais clareza.

### 7.4 KPIs

- Grid de 1/2/4 colunas conforme breakpoint, `gap` de 16–24 px.
- Cartão: `rounded-xl`, borda de 1 px, `shadow-sm`, padding de 20 px, hover com elevação de 1 px e sombra md (transição de 200 ms).
- Anatomia: ícone em tile de 40 px `rounded-lg` com fundo `primary/10`; rótulo de 12 px apagado; valor de 28–32 px peso 600 com `tabular-nums` e `tracking-tight`; variação de 12 px com `ArrowUpRight`/`ArrowDownRight` e cor semântica; subtexto de 12 px; sparkline opcional de 40–48 px.
- **Um acento por cartão**, no máximo. Não usar fundo saturado.
- Se houver dado indisponível, mostrar "—" com texto de apoio, não zero.
- Skeleton com a mesma silhueta durante o carregamento.

### 7.5 Tabelas

- Cabeçalho em 11–12 px maiúsculo, apagado, fundo `muted/40`, sticky quando a lista rolar.
- Linhas de 48–56 px, hover `muted/50`, borda inferior de 1 px.
- Primeira coluna com **avatar de 28–32 px** + nome + identificador secundário (matrícula/e-mail).
- Status com `StatusBadge`: ponto de 6 px + rótulo de 11–12 px, fundo tingido; evitar pílulas sólidas.
- Ações em `DropdownMenu` no fim da linha, com ícone `MoreHorizontal`; ação destrutiva em vermelho e com confirmação.
- Paginação no rodapé do cartão, com contagem ("1–20 de 143") e botões de 32–36 px.
- No mobile, converter linhas em cartões empilhados (ou permitir scroll horizontal com indicador), nunca espremer colunas.
- Ordenação visível no cabeçalho (seta dupla/ativa) e estado vazio específico para "sem resultados" vs. "sem dados".

### 7.6 Formulários

- `FormField` com label de 12–13 px peso 500, descrição de apoio de 12 px e mensagem de erro de 12 px com `CircleAlert`.
- Inputs de **40 px** no desktop e **44 px** no mobile, raio de 6–8 px, borda de 1 px; foco com anel de 2–3 px na primária (não apenas borda).
- **Ícone à esquerda** em campos de busca, e-mail, telefone, data e seleção; padding-left de 36–40 px. Não usar ícone em todo campo — só onde ele ajuda a reconhecer o tipo.
- **Seções**: agrupar campos em `SectionCard` com título, descrição e separador; uma seção = uma decisão.
- **Grid de duas colunas** no desktop para pares naturais (nome/e-mail, data/início, cidade/UF), uma coluna no mobile.
- **Rodapé de ações** sticky ou separado por borda, com primária à direita e cancelar à esquerda; desabilitar/`aria-busy` durante o envio (o botão do EBI já tem `carregando` com `Loader2`).
- **Wizard/stepper** para fluxos longos (ex.: montar escala, cadastro assistido): etapas numeradas de 28–32 px, conector de 2 px, etapa atual em primária, concluída com `Check`, futura apagada; navegação "Voltar/Continuar" e resumo final. Nenhum dos três temas exibiu um stepper no material analisado — é uma oportunidade do EBI, não uma cópia.
- Validação no blur e no submit; erro junto ao campo, com `aria-describedby`.

### 7.7 Badges e status

- Badge de 11–12 px, raio de 6 px ou pílula, fundo tingido a 10–15%, texto na cor forte, ícone opcional de 12 px.
- Status operacionais do EBI (confirmado, pendente, recusado, substituído, cancelado) com **ponto + rótulo**; contagens com pílula.
- Nunca usar vermelho saturado como fundo de linha inteira; reservar para erro/ação destrutiva.
- Garantir que a cor não seja o único sinal: sempre texto ou ícone.

### 7.8 Gráficos

- Recharts, altura de 200–260 px, grid tracejado horizontal, sem linhas de eixo verticais, tooltip em formato de cartão.
- Cores dos gráficos em tokens (`--chart-1..5`) derivados da identidade: indigo, ouro, teal, azul, roxo. Não usar as cores default do shadcn.
- Legenda com traços finos e texto de 11–12 px; evitar legenda quando houver só uma série.
- Donut com rótulo central para proporções; barras finas para tendência; sparkline para microtendência.
- Estados: loading com skeleton, vazio com mensagem e ação, erro com botão "Tentar novamente".

### 7.9 Empty states e carregamento

- Empty state: ícone lucide de 22–24 px em círculo de 48 px com fundo `primary/10`, título de 14–15 px peso 600, descrição de 12–13 px limitada a 320–360 px, ação primária e secundária.
- Distinguir "nada cadastrado" (ação de criar) de "nenhum resultado" (ação de limpar filtros).
- Skeleton com a silhueta real da tela (título, linhas, cartões), `animate-pulse`, sem spinner de página inteira.
- Em mutações, usar estado local no botão (`Loader2` + `aria-busy`) em vez de bloquear a tela.

### 7.10 Microinterações e movimento

- Duração de 150–200 ms, `ease-out`; 220 ms no máximo para submenus.
- Hover de cartão: borda `primary/20` + sombra md; ícone do KPI escala 1.05–1.1.
- Chevron de grupo gira 90°; tooltip com delay de 300–500 ms.
- Foco sempre visível: anel de 2 px com offset de 2 px.
- Stagger de 40–60 ms apenas na primeira carga de KPIs; não animar a página inteira a cada navegação.
- Respeitar `prefers-reduced-motion` (o EBI já usa `motion-reduce` no botão).

### 7.11 Tipografia, espaçamento, raios e sombras

- Manter **Lexend** para títulos e **Source Sans 3** para UI/corpo — a identidade já está construída. Adicionar `tabular-nums` em valores, datas e tabelas.
- Escala sugerida: 12 px (metadados), 13–14 px (UI), 16 px (corpo de leitura), 18–20 px (título de página), 24–32 px (número de KPI), 600 como peso máximo em títulos.
- Escala de espaçamento 4/8/12/16/24/32/48; evitar valores arbitrários.
- Raios: 6 px (input, badge), 8 px (botão, item de menu), 10–12 px (cartão, modal), `full` (avatar, pílula).
- Sombras: `sm` para cartão em repouso, `md` para hover/dropdown, `lg` apenas para modal. Uma sombra nunca deve ser visível como "borrão cinza".
- Sidebar com 256–264 px; header com 56–64 px; conteúdo com 24–32 px de padding.

### 7.12 Paleta e tokens

- Preservar indigo `#3f3a9e` e ouro `#e8b84a`; converter para tokens semânticos (`--primary`, `--primary-foreground`, `--accent`, `--ring`).
- Neutros quentes para superfícies; um único acento de interface. O ouro entra em detalhes (destaque, ícone institucional), não em botões primários.
- Semânticas: sucesso, atenção, erro, informação — cada uma com `-soft` (fundo) e `-strong` (texto), testadas em claro e escuro.
- Sidebar: fundo indigo profundo, foreground claro, `accent` com tint da primária, borda sutil. No dark mode, manter a mesma lógica com luminosidades invertidas.
- Tokens de gráfico separados dos tokens de UI.
- Medir contraste: 4,5:1 para texto, 3:1 para ícones e bordas de controle. O EBI já tem teste de contraste — estender aos novos pares.

### 7.13 Acessibilidade

- Alvos de 40 px no desktop e 44 px no mobile.
- `aria-current="page"` no item ativo; `aria-expanded` nos grupos; `aria-label` nos botões de ícone.
- Navegação completa por teclado no menu, incluindo submenus e tooltips do trilho.
- Foco visível em todos os elementos interativos; não remover outline sem substituto.
- Texto de status nunca só por cor.
- Respeitar `prefers-reduced-motion`.
- Testar zoom de 200% e largura de 320 px.

### 7.14 Mapa de componentes do stack

| Necessidade | Componente shadcn | Ícones lucide |
|---|---|---|
| Shell | `SidebarProvider` + `Sidebar` + `SidebarInset` | `Menu`, `PanelLeft` |
| Grupos do menu | `Collapsible` | `ChevronRight` |
| Item ativo | `SidebarMenuButton` com `isActive` | — |
| Tooltip do trilho | `Tooltip` | — |
| Busca global | `Command` (cmdk) + `Dialog` | `Search` |
| Notificações | `Popover` + `Badge` | `Bell` |
| Menu de conta | `DropdownMenu` + `Avatar` | `ChevronDown`, `LogOut` |
| Tema | `DropdownMenu` ou toggle | `Sun`, `Moon`, `Monitor` |
| Breadcrumb | `Breadcrumb` | `ChevronRight` |
| KPI | `Card` + `Badge` + `Skeleton` | `TrendingUp`, `TrendingDown` |
| Tabela | `Table` + `DropdownMenu` + `Avatar` + `Badge` | `MoreHorizontal` |
| Formulário | `Form` + `Input` + `Select` + `Textarea` | ícone por tipo de campo |
| Stepper | `Tabs` ou composição própria | `Check` |
| Empty state | composição (`EmptyState`) | `Inbox`, `SearchX` |
| Loading | `Skeleton` | `Loader2` |
| Gráficos | Recharts + tokens | — |

### 7.15 Sequência de menor risco (sugestão ao arquiteto)

1. Tokens e tipografia (já iniciados) — consolidar escala, raios e sombras.
2. Shell: sidebar agrupada, colapsável, com rolagem discreta e rodapé de usuário.
3. Header: breadcrumb, busca global e menu de conta.
4. KPIs e cartões de seção.
5. Tabelas e status.
6. Formulários por seção, com ícones e rodapé de ações.
7. Empty states, skeletons e motion.
8. Passagem de acessibilidade e contraste em claro/escuro.

---

## 8. Anti-padrões a evitar

- Copiar o `.small-box` do AdminLTE: bloco saturado + ícone-marca-d'água.
- Rótulos de 10 px e textos de 11 px como padrão (Gentelella/Apex exageram na miniaturização).
- Barra de rolagem sempre visível na sidebar.
- Trilho de ícones que expande só no hover, sem tooltip de teclado.
- Menu com três ou mais níveis.
- Múltiplos indicadores de item ativo (fundo + barra + ponto + negrito).
- Sombras grandes, gradientes chamativos e glassmorphism gratuito.
- Badges sólidos saturados para status.
- Spinner de página inteira em vez de skeleton.
- Animação de entrada em todas as páginas.
- Misturar raios (4, 6, 8, 10, 12) sem sistema.
- Usar as cores default do shadcn/recharts sem adaptar à identidade do EBI.
- Reproduzir markup ou CSS dos temas, especialmente do Apex (licença comercial).

---

## 9. Critérios de aceite visual

- [ ] Sidebar com grupos rotulados, itens de altura consistente e ativo com um único indicador.
- [ ] Sidebar recolhível em trilho, com tooltip acessível por hover e foco.
- [ ] Nenhuma barra de rolagem visível em repouso na sidebar.
- [ ] Header com breadcrumb, busca global (com ⌘K) e menu de conta.
- [ ] KPIs com ícone em tile tingido, valor tabular, variação semântica e, quando fizer sentido, sparkline.
- [ ] Tabelas com avatar/iniciais, status com ponto e ações contextuais.
- [ ] Formulários com label, descrição, erro junto ao campo, ícone quando útil e rodapé de ações.
- [ ] Empty state e skeleton desenhados para as telas principais.
- [ ] Paleta com um acento de interface + ouro em detalhe; semânticas com variantes soft/strong.
- [ ] Escala tipográfica e de espaçamento documentada e aplicada.
- [ ] Contraste AA em claro e escuro; navegação por teclado; `prefers-reduced-motion`.
- [ ] Nenhuma dependência nova pesada; tudo com React + Tailwind v4 + shadcn/ui + lucide-react + recharts.
- [ ] Nenhum trecho de código copiado dos três temas.

---

## 10. Evidências e limitações

**Evidências coletadas (fora do repositório, em diretório temporário):**

- AdminLTE: HTML da home (≈83 KB) e CSS completo (≈380 KB), com custom properties `--lte-*`, `.small-box`, `.app-sidebar`, `.sidebar-menu`, `.nav-header`, `.sidebar-wrapper`.
- Gentelella: HTML (≈54 KB) e CSS (≈157 KB), com `--primary`, `.nav-group`, `.nav-label`, `.nav-sub`, `.sidebar-rail`, `.stat`, `.empty-state`, `.form-control`.
- Apex: HTML (≈131 KB) e CSS do tema (≈149 KB), com `data-slot="app-sidebar"`, `data-slot="nav-group-label"`, `scrollbar-fade`, tokens oklch de `--sidebar`, `--chart-*` e `--radius`.

**Limitações:**

- Comportamentos dinâmicos foram inferidos de markup, classes e regras CSS; não houve interação automatizada com os demos.
- Apex: formulários, wizard e empty states não puderam ser confirmados no HTML estático; o documento não os descreve como observados.
- AdminLTE: não há empty state dedicado nem wizard na home.
- Gentelella: não foi observado wizard/stepper no dashboard.
- Medidas em px são aproximações a partir do CSS, não medições de tela renderizada.
- Nenhum arquivo de código do projeto foi alterado; este documento é o único artefato produzido.
