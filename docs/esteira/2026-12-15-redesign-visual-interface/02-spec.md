# 02 — Especificação: Redesign estrutural da interface do EBI (v2)

Substitui integralmente a v1 (tokens e cores). Referência principal: `referencias-visuais.md` (AdminLTE v4, Gentelella v4, DashboardPack/Apex). Os temas servem **só de inspiração de padrões**; nenhum markup, CSS ou código é copiado (Apex é licença comercial).

## 1. Diagnóstico honesto da v1

O usuário rejeitou a v1 ("mudou apenas cores, o design system continua o mesmo, menu com barra de rolagem horroroso"). Conferido no código e nas capturas (`depois-f5/escuro-inicio.png`):

| # | O que a v1 fez | Por que falhou |
|---|---|---|
| E1 | Só trocou valores de token em `index.css` (índigo, ouro, fundo quente) | Mesma estrutura, mesmos componentes shadcn padrão: cartão, botão e tabela com outra cor |
| E2 | `AppShell.tsx`: `<div className="flex-1 overflow-y-auto ...">` envolve a navegação | Barra de rolagem sempre visível; no 1280x800 o item "Vínculos" já aparece cortado e Auditoria/Relatórios/Conta ficam fora da tela |
| E3 | 4 grupos planos com todos os itens abertos (Participantes tem 9) | Não cabe; sem recolher grupo, sem modo ícone (rail), sem busca |
| E4 | Rodapé da barra empilha cartão "Atuando como" + botão do usuário | Come ~140 px de altura e é a causa direta do corte do menu |
| E5 | Cabeçalho tem só `h1` + `TemaToggle` | Sem trilha (breadcrumb), sem busca/atalho, sem contexto, sem avatar; parece vazio |
| E6 | Ícones `size-4` soltos, todos da mesma cor | Sem hierarquia nem identidade por grupo; menu monótono |
| E7 | `Inicio.tsx`: bloco de texto com nome/e-mail/papéis, 1 cartão de KPI largo e 9 cartões iguais de atalho | Não parece painel; sem faixa de abertura, sem "próximos passos" |
| E8 | Formulários = campos empilhados dentro de `Card`; sem seções com título/ícone, sem ícone no campo, sem rodapé de ações | Continuam parecendo formulário cru |
| E9 | Tabelas = `Table` shadcn com selo colorido; ações como botões soltos | Sem avatar, sem ponto de status, sem menu de linha |
| E10 | Login = `MolduraLogin` com cartão sobre fundo liso | Sem composição de marca |
| E11 | Estados vazios = ícone + texto; esqueleto só em alguns pontos | Sem ilustração; sem microinterações |

Conclusão: a v1 mexeu na camada de **tokens** e deixou intactas as camadas de **estrutura** (casca, navegação) e **composição** (cartões, tabelas, formulários, painel). A v2 muda as três.

## 2. Linguagem visual nova

Síntese dos três temas com a identidade do EBI:

- **Estrutura (Gentelella):** barra lateral escura com seções rotuladas, modo ícone (rail) de 64 px com tooltip, barra superior translúcida com trilha e busca, cabeçalho de página com pré-título/título/ações, rodapé de ações separado nos formulários, estados vazios desenhados.
- **Tokens e movimento (Apex):** tokens semânticos (`--sidebar*`, `--chart-*`), grupos recolhíveis com animação de 200 ms, barra de rolagem que só aparece ao passar o mouse, cartões de KPI com tile de ícone tingido, hover com sombra, esqueleto `animate-pulse`.
- **Clareza da casca (AdminLTE):** cabeçalho com busca, atalho de tema e usuário; título de página e trilha bem separados.
- **O que não entra (anti-padrões):** blocos saturados com ícone gigante de marca d'água (`small-box`), rótulo de 10 px como padrão (mínimo 12 px), barra de rolagem sempre visível, rail que só expande por hover, 3+ níveis de menu, dois indicadores de item ativo, sombras grandes, glassmorphism gratuito, selos sólidos saturados, spinner de página inteira, animação de entrada em toda página, raios misturados sem sistema, cores padrão do shadcn/recharts.

Princípios: (1) conteúdo cabe sem rolagem na navegação; (2) cada item tem identidade (ícone em tile, tom por grupo); (3) hierarquia tipográfica clara; (4) profundidade sutil (sombras em duas camadas, gradientes leves); (5) cor nunca é o único sinal; (6) movimento discreto e desligável.

## 3. Design tokens (camada de cor e forma)

Mantém a infraestrutura da v1 (hex em `index.css`, `@theme inline` mapeando **todo** `--color-*`, sombras/tamanhos de fonte sobrescrevendo as chaves padrão `shadow-sm/md/lg` e `text-xs…3xl`; nomes como `shadow-1`/`text-lead` continuam **proibidos**, pois o tailwind-merge os trata como cor).

**Paleta (decisão: manter índigo + ouro, reequilibrar):** o índigo `#3f3a9e` e o ouro `#e8b84a` ficam como identidade; muda o equilíbrio e o uso:

| Token | Claro | Escuro | Uso / mudança vs v1 |
|---|---|---|---|
| `--background` | `#f4f5fb` | `#12111c` | Fundo levemente frio (v1: `#faf9f7` quente) para o cartão branco "flutuar" |
| `--card` | `#ffffff` | `#1b1a2a` | |
| `--primary` | `#3f3a9e` | `#a9a4f7` | Mantido; botão primário com gradiente vertical sutil (ver 5.9) |
| `--primary-soft` | `#ecebfa` | `#2a2850` | Tile de ícone, item ativo claro, selo |
| `--accent-gold` (novo) | `#e8b84a` | `#e8b84a` | Só detalhe: tile do item ativo, ponto de aviso, destaque de KPI; **nunca** botão primário |
| `--sidebar` / `--sidebar-to` (novo) | `#2b2878` / `#1b1950` | `#17152f` / `#0d0c1c` | Gradiente vertical da barra lateral |
| `--sidebar-foreground` | `#e9e8fb` | `#e9e8fb` | Texto de item (opacidade 80% em repouso, 100% ativo) |
| `--sidebar-muted` | `#aeabdc` | `#9d9ac8` | Rótulo de grupo (12 px, maiúsculas) e secundário; conferir 4,5:1 sobre o ponto mais claro do gradiente |
| `--sidebar-active` | `rgba` 12% branco | idem | Fundo do item ativo/hover |
| `--success/warning/info/destructive` | como v1 (`#166534`, `#7a4100`, `#1e4e9c`, `#b3261e`) com `-soft` e `-strong` | claros equivalentes | Selos: fundo `-soft` + texto `-strong` + ponto de 6 px |
| `--chart-1..5` (novo) | `#3f3a9e`, `#e8b84a`, `#0f766e`, `#2563eb`, `#7c3aed` | versões claras | Só para sparkline/barras com dado real; conferir 3:1 contra o cartão |
| `--tone-*` (novo, 4) | `sessoes` índigo, `pessoas` teal, `admin` âmbar-ouro, `conta` cinza-azulado | idem claros | Tom do tile por grupo do menu e dos atalhos (par `-soft`/`-strong`) |

Os valores exatos acima são proposta; o `contraste.test.ts` decide: ajustar até passar (texto 4,5:1; borda de campo, anel, indicador e gráfico 3:1), claro e escuro. Decisão de design fechada: **a paleta só se troca em `index.css`**; as telas nunca usam cor bruta.

**Forma e profundidade:** raios em sistema: 6 px (campo, selo), 8 px (botão, item de menu), 12 px (cartão, modal), `full` (avatar, pílula, ponto). Sombras em duas camadas sobrescrevendo `shadow-sm` (cartão em repouso), `shadow-md` (hover, dropdown), `shadow-lg` (modal): `0 1px 2px rgba(27,25,80,.06), 0 1px 1px rgba(27,25,80,.04)` etc.; escuro usa borda + sombra mais discreta. Espaçamento 4/8/12/16/24/32/48. Container do conteúdo `max-w-[1440px]`, preenchimento 16 (celular) / 24 / 32 px.

**Tipografia:** mantém Lexend (títulos) + Source Sans 3 (corpo), já empacotadas (~40 KB). Escala: 12 (rótulo/meta), 14 (UI), 16 (corpo), 18/20 (título de seção), 24–32 (título de página/KPI), `tabular-nums` em números; títulos com `tracking-tight`; mínimo de 12 px.

**Movimento:** `--ease-out: cubic-bezier(.2,0,0,1)`, `--dur-fast: 150ms`, `--dur: 200ms`. Utilitários: `animar-entrada` (translateY 8 px + fade, **só** nos KPIs do Início no primeiro carregamento, escalonado 50 ms), colapso por `grid-template-rows 0fr→1fr`. Tudo desligado por `prefers-reduced-motion` (regra global da v1 mantida).

**Rolagem discreta (utilitário `rolagem-discreta`):** `scrollbar-width: thin; scrollbar-color: transparent transparent`, e em `:hover`/`:focus-within` o polegar usa `color-mix` de `--sidebar-foreground` a 30%; `::-webkit-scrollbar` 6 px com mesma regra; transição de cor 300 ms. Em repouso **invisível**; é só rede de segurança (ver 4.1).

## 4. Estrutura nova

### 4.1 Casca (`AppShell`) e barra lateral

Largura 264 px expandida / 68 px recolhida (rail); breakpoint `lg:` (1024 px) como na v1; abaixo disso, gaveta (`Sheet`) com a mesma lista. Altura total da tela (`h-dvh`, `sticky top-0`), três faixas:

1. **Marca** (56 px): símbolo (`Marca.tsx`) + "EBI" + botão de recolher (ícone `PanelLeftClose`, `aria-expanded`, `aria-label`).
2. **Navegação** (`flex-1 min-h-0`): sem `overflow-y-auto` visível; usa `rolagem-discreta` só como contingência.
3. **Rodapé** (64 px), só em ≥ `lg`: gatilho do menu da conta (avatar + nome + papel; no rail, só o avatar com `aria-label="Menu da conta"` e tooltip). **O cartão "Atuando como" sai daqui** (vai para o cabeçalho, 4.2).

**Posição única por breakpoint (no máximo um gatilho do menu da conta e um `combobox` "Contexto de atuação" montados ao mesmo tempo):**

| Elemento | ≥ 1024 px (`lg`) | < 1024 px (inclui 768–1023) |
|---|---|---|
| Menu da conta | Só no rodapé da barra (rail: só avatar). **Não há avatar no cabeçalho.** | Avatar no cabeçalho. **Não há na gaveta.** |
| Seletor "Atuando como" | No cabeçalho (compacto) | Dentro da gaveta, no topo da navegação; **nunca** dentro do menu da conta |
| Botão de menu (gaveta) | Ausente | Presente no cabeçalho |
| Botão de recolher (rail) | Presente na faixa da marca | Ausente |

Implementação: renderização condicional por `matchMedia('(min-width: 1024px)')` num hook `useDesktop` em `components/layout/` (mesmo padrão do `useTelaMedia` de `TabelaResponsiva.tsx`, sem alterá-lo), e não por classes `hidden lg:flex`; assim só existe uma instância na árvore. Em `setup.ts` o `matchMedia` devolve `matches:false`: os testes exercitam por padrão o ramo **< 1024 px**; os testes do ramo desktop substituem `window.matchMedia` por um mock com `matches:true` (padrão já usado em `TabelaResponsiva.test.tsx`). Dentro do gatilho do seletor fica o texto "Atuando como" (visível em ≥ `xl`, `sr-only` abaixo) para o nome acessível acompanhar o texto visível; o `aria-label="Contexto de atuação"` do `select` é mantido. O seletor nunca é aninhado em `DropdownMenu`.

**Grupos rotulados e recolhíveis** (nova organização de `ListaNav`, só apresentação; `itensVisiveis`, `IdTela`, listas de papéis e props não mudam):

| Grupo (rótulo) | Itens | Tom |
|---|---|---|
| (sem rótulo) | Início | índigo |
| Sessões e escalas | Sessões, Escalas, Minhas escalas, Equipes de escala | `sessoes` |
| Participantes | Meus dependentes, Participantes, Cadastro assistido, Exceção inclusiva, Mesclagem | `pessoas` |
| Administração | Equipe, Vínculos, Relatórios, Auditoria | `admin` |

**"Minha conta" sai da lista**: Meu perfil, Dispositivos e Privacidade passam a itens do menu da conta (rodapé), junto de "Sair" (separador + destrutivo; decisão B1 mantida). Continuam em `itensVisiveis` e no ⌘K. O item ativo da conta recebe `aria-current="page"` dentro do menu.

Máximo 17 itens somando todos os papéis (1 + 9 + 4 + 3); na barra ficam **no máximo 14** (sem os 3 de conta). Pelas listas de `ListaNav.tsx`, cada papel isolado hoje mostra até 12 (`super_admin`, `coordenadora_chefe`); 14 só aparece na união de papéis (usuários do seeder com dois papéis). O harness mede o pior caso real (ver `03-plan.md` F0.3).

**Regra de caber (critério visual objetivo):** cada grupo é um `Collapsible`; grupos independentes (não é acordeão); clique no rótulo abre/fecha (animação 200 ms); estado em `localStorage` (`ebi.nav`, try/catch) com `{recolhida:boolean, grupos:Record<string,boolean>}`.

**Precedência (estado persistido x grupo ativo):** sem `ebi.nav`, só o grupo da tela ativa abre. Ao montar **e a cada mudança de `tela`** (menu, atalho do Início, trilha, ⌘K), o grupo que contém a tela ativa é **forçado a abrir** e o novo estado é persistido; os demais grupos seguem o `ebi.nav`. Assim o item ativo (tile ouro + `aria-current`) nunca fica escondido. Teste: `ebi.nav` com "Participantes" fechado e navegar para `participantes` abre o grupo e o item fica com `aria-current`.

**Técnica de recolhimento (única):** `CollapsibleContent` com `forceMount` e `data-state`; a animação usa `grid-template-rows: 0fr → 1fr` num invólucro com `overflow:hidden`; quando fechado, o conteúdo recebe `inert` e `aria-hidden="true"` (não alcançável por Tab nem pela árvore de acessibilidade; evita foco em elemento invisível, WCAG 2.4.7/2.4.11). Consequência nos testes existentes (`AppShell.test.tsx`, consultas `within(nav).getByRole('button', { name: 'Sessões' })` nas linhas ~120, ~129 e ~175 da versão atual): o grupo "Sessões e escalas" começa fechado quando `tela='inicio'`; o teste deve **abrir o grupo antes** (clicar no botão do rótulo "Sessões e escalas") ou renderizar com uma `tela` do grupo; a asserção permanece igual e o ajuste é registrado.

**Medidas e conta (item 36 px; 44 px na gaveta):** marca 56, rodapé 64, preenchimento vertical da navegação 16, rótulo de grupo 32 (×3), espaço entre grupos 8 (×3), itens 36. Pior caso **todos abertos** = 14×36 (504) + 96 + 24 + 16 + 56 + 64 = **≈ 760 px**: cabe em 1366x768 (por pouco) e **não** cabe em 1280x720 (nesse caso vale a contingência `rolagem-discreta`, barra só com mouse/foco). **Estado inicial** (Início + um grupo de até 5 itens + rótulos) ≈ 470 px: cabe em 1280x720 e 1366x768 **sem rolagem**. **Rail** (todos os itens, sem rótulos de grupo, separador de 16 px ×3): 504 + 48 + 16 + 56 + 64 ≈ 690 px, cabe em 720. Item de 36 px é só para navegação da barra no desktop; atende o mínimo de 24 px do WCAG 2.5.8.

**Item:** tile de 28 px (radius 8) com ícone `size-4` traço 1,75 em `bg-white/8`; texto 14 px, 80% de opacidade. **Hover:** fundo `--sidebar-active`, texto 100%. **Ativo (um único indicador):** o tile vira ouro (`--accent-gold`, ícone índigo escuro) + fundo `--sidebar-active` + peso 600 + `aria-current="page"`. Sem barrinha lateral (descartada da v1). Distintivo opcional à direita (`Badge` pílula) **só** se já existir dado na tela (não inventar contadores; fica fora desta entrega).

**Modo ícone (rail, só ≥ `lg`):** botão de recolher; 68 px; só tiles; rótulo de grupo vira linha fina; cada item com `Tooltip` (Radix, já presente) aberto por **hover e foco de teclado**; expansão só por clique/teclado (nunca por hover). O rail mostra todos os itens (sem acordeão). **Nome acessível:** no rail o texto do item vira `sr-only` (o item mantém nome pelo conteúdo, ou recebe `aria-label` com o rótulo); o `Tooltip` é apenas visual e descritivo (`aria-describedby`), nunca a fonte do nome. Persistência no mesmo `ebi.nav`.

**Busca no menu:** não há campo na barra; a busca é a paleta ⌘K (4.2).

### 4.2 Barra superior (`Cabecalho`)

Sticky, 56–64 px, `bg-background/80 backdrop-blur` leve com borda inferior. Da esquerda para a direita: botão "Menu" (`lg:hidden`) → **trilha** (breadcrumb: `Grupo › Tela`; sem roteador) → espaço → **botão de busca** (mostra `kbd` "⌘ K" no macOS e "Ctrl K" nos demais) → **seletor de contexto "Atuando como"** (só em ≥ `lg`; o `SeletorEscopo` atual em formato compacto, mesma regra `escopos.length > 0`, mesmo `aria-label="Contexto de atuação"`, mesma chave; abaixo de `lg` ele fica dentro da gaveta) → `TemaToggle` → avatar do menu da conta **só abaixo de `lg`** (em ≥ `lg` o menu da conta está no rodapé da barra). Ver a tabela de posições em 4.1.

**Trilha, fonte dos rótulos:** `ListaNav.tsx` exporta `caminhoDaTela(id)` a partir dos itens do menu e de um mapa mínimo para telas fora do menu, declarado no próprio arquivo: `TELAS_FORA_DO_MENU = { presenca: { pai: 'sessoes', rotulo: 'Presença' } }` (sem importar `ROTULOS` de `App.tsx`, para não criar ciclo). `presenca` mostra `Sessões e escalas › Sessões › Presença`, com "Sessões" clicável chamando `onSelecionarTela('sessoes')`. O último nível pode usar a prop `titulo` do `AppShell` como reserva.

**Largura 1024–1279 px (barra de 264 px, sobram ~760 px):** a trilha usa `min-w-0 truncate` e abaixo de `xl` mostra só o último nível (os pais ficam no `title`/`aria-label`); o botão de busca vira só ícone abaixo de `xl`; o seletor compacto trunca o nome do escopo. 1024x768 entra nas capturas da F2.

O `h1` com foco ao trocar de tela **permanece no `AppShell`** (decisão do usuário), agora logo abaixo da barra, no cabeçalho de página (4.3), com `ref`, `tabIndex={-1}`, `scroll-margin-top`; link "Pular para o conteúdo", `document.title`, `Toaster` e `aria-current` preservados. **Notificações (sino): não entram** (não há fonte de dados no backend; um sino vazio seria enfeite funcional falso). As pendências já têm lugar no Início.

**Paleta de comandos ⌘K / Ctrl+K:** `Command` (shadcn sobre `cmdk`, única dependência nova de interface, ~12 KB gz, justificada pela acessibilidade de combobox/listbox já resolvida). Lista **só** os `itensVisiveis(papeis)` (agrupados como o menu) mais ações locais "Tema claro/escuro/sistema" e "Sair"; sem busca de dados e sem API. Abre por atalho global e pelo botão; `Esc` fecha e devolve o foco. Não substitui o menu; só aceleração. **Atalho:** o handler chama `preventDefault()` (Ctrl+K é atalho de busca em alguns navegadores) e é **ignorado quando já existe diálogo modal aberto** (gaveta, confirmação, etc.), para não empilhar armadilhas de foco. `presenca` não aparece (depende de `sessaoAtiva`; `itensVisiveis` já a exclui).

### 4.3 Cabeçalho de página, contêineres e Início

`PageHeader` (existe) vira: pré-título (rótulo do grupo, 12 px maiúsculas) + `h1` (24–28 px Lexend, fornecido pelo shell) + descrição + ações à direita (quebra em coluna no celular). `SectionCard`: cartão com cabeçalho (tile de ícone 36 px + título 16–18 px + descrição + ações), corpo e rodapé opcional.

**Início (painel):**
1. **Faixa de abertura** (cartão com gradiente índigo suave e padrão geométrico em SVG): "Olá, {primeiro nome}!", chips de papéis (`Badge`), contexto atual, e o nome/e-mail no avatar (mantém `data-testid="usuario-nome"`).
2. **Alerta MFA** (quando `mfa_ativo === false`) como faixa `warning` com ação.
3. **Grade de KPI** 1/2/4 colunas: "Pendências de escalas" (total, `data-testid="pendencias-escala"`), "Fazem 12 anos" (`aniversarios-12`, só coordenadoras no EBI) e, se couber, "Acessos" **não** (sem dado novo). Cada KPI: tile tingido 40 px, rótulo 12 px, valor 28 px `tabular-nums`, texto de apoio; variação/tendência e sparkline **somente quando houver série real**: no Início não há (os contadores são pontuais), então **não aparecem**; "—" quando indisponível; esqueleto com a mesma forma.
4. **Próximos passos**: lista de ações (as pendências > 0 que já existem, mesmas telas de destino) com tile de ícone e seta; vazio = ilustração "tudo em dia". Lista de aniversariantes dentro do cartão do KPI (mesmos dados).
5. **Atalhos por grupo**: seções com os mesmos rótulos do menu; cartão compacto (tile por tom do grupo, título, descrição) usando `itensVisiveis`.

### 4.4 Tabelas e listas

`TabelaResponsiva` (existe) ganha:
- Cabeçalho 12 px maiúsculas, linhas de 52 px com `hover`, divisores suaves, primeira coluna "pessoa" via `CelulaPessoa` (novo: `Avatar` com iniciais de 28–32 px, nome em peso 500 e identificador secundário, ex. matrícula).
- `StatusBadge` com **ponto de 6 px** + texto (cor nunca é o único sinal), fundo `-soft`.
- **Ações em menu de linha** (`MenuAcoesLinha`: `DropdownMenu` com `MoreHorizontal`, `aria-label="Ações de {nome}"`) **quando a linha tem 3 ou mais ações**; com 1–2 ações elas ficam visíveis como botões `ghost`/`outline` pequenos com ícone e texto (evita esconder ação principal e preserva os testes). Ação destrutiva no menu = variante destrutiva, ainda passando por `ConfirmarAcao`.
- Rodapé de contagem "1–20 de N" **só** onde a tela já pagina/conta; senão não mostra.
- Celular: cartões empilhados (já existe `useTelaMedia`); toolbar de filtros recolhível.
- Vazio "sem dados" × "sem resultados" com ilustração distinta (4.6).

### 4.5 Formulários

- Organizados em **`SectionCard`** por tema (ex.: "Dados pessoais", "Contato", "Responsável"), grade de 2 colunas em ≥ `md`.
- `FormField` ganha slot `icone`: o ícone fica **dentro** do campo (padding-left 36 px; `aria-hidden`; só onde ajuda: e-mail, senha, busca, data, telefone).
- Altura 44 px no celular / 40 px no desktop, raio 8 px, anel de foco 3 px com `--ring`, ajuda sempre abaixo do rótulo, erro ao lado do campo ligado por `aria-describedby`, obrigatório marcado.
- **`RodapeAcoes`** (novo): barra de ações separada por borda, botão primário à direita; `sticky bottom-0` **somente** em formulário com 2+ seções, com `scroll-padding-bottom` para não cobrir o campo focado (WCAG 2.4.11).
- Sem assistente em etapas (`stepper`): mudaria o fluxo; fica como agrupamento visual. Registrado como oportunidade futura.
- Campos, ids, `autoComplete`, `inputMode`, `autoFocus`, mensagens e textos de regra: intactos.

### 4.6 Login, convite, vazios e carregamento

- **Login e Aceitar convite:** composição de duas colunas em ≥ `lg`: painel de marca à esquerda (gradiente `--sidebar`→`--sidebar-to`, símbolo grande, frase de apoio curta, ilustração SVG própria, rodapé discreto) e formulário à direita em cartão; no celular, faixa de marca compacta no topo. Mostrar/ocultar senha (`CampoSenha` mantido). Ids, rótulos, "Validar" do TOTP, `autoFocus` e textos de erro intactos.
- **Estados vazios ilustrados:** `ilustracoes.tsx` com 5 SVGs inline (lista vazia, sem resultados, tudo em dia, erro, calendário/escala vazia), `aria-hidden`, cores por token (`currentColor` + `--primary-soft` + ouro), ≤ 2 KB cada; `EmptyState` aceita `ilustracao`. Sem fotos nem crianças.
- **Esqueletos** com a forma do conteúdo (KPI, linha de tabela, cartão); nunca spinner de página inteira.
- **Microinterações:** hover de cartão (borda `primary/20` + `shadow-md`), tecla pressionada (`active:scale-[.98]` no botão), colapso suave, tile do item ativo; tudo ≤ 200 ms e sob `prefers-reduced-motion`.

### 4.7 Ícones

Mapa central `components/layout/icones.ts`: um ícone **distinto** por tela (sem repetir `UsersIcon`), todos lucide, traço 1,75: Início `LayoutDashboard`, Sessões `CalendarDays`, Escalas `ClipboardList`, Minhas escalas `CalendarCheck`, Equipes de escala `UsersRound`, Meus dependentes `Baby`, Participantes `Users`, Cadastro assistido `UserPlus`, Exceção inclusiva `Accessibility`, Mesclagem `Merge`, Equipe `ShieldUser`/`UserCog`, Vínculos `Link2`, Relatórios `ChartColumn`, Auditoria `ScrollText`, Perfil `CircleUser`, Dispositivos `Smartphone`, Privacidade `LockKeyhole`. (Conferir existência no `lucide-react` instalado; trocar por equivalente, registrar.) Todo ícone decorativo `aria-hidden`; botões só de ícone com `aria-label`. O ícone sempre dentro de tile tingido quando for estrutural (menu, KPI, atalho, seção).

### 4.8 Gráficos

Nenhuma biblioteca de gráficos (sem `recharts`). Componente próprio `Sparkline` (SVG, 48 px, `role="img"` + `aria-label` com resumo textual) e barra de proporção simples, **só** onde a tela já possui série numérica real (verificar `Relatorios.tsx`; se não houver, o componente existe testado mas sem uso). Nada de dado inventado; a tabela continua a fonte de verdade.

## 5. Estado do código da v1: MANTIDO, REFEITO, DESCARTADO

A árvore de trabalho já contém a v1 parcial (F0–F5; F6 não concluída). O desenvolvedor **não recomeça do zero**.

**MANTIDO (reaproveitar como está ou com ajuste pequeno):**
- Infra de tokens de `index.css` (mapeamento `@theme inline` completo, `--focus-ring`, regra `prefers-reduced-motion`, `scroll-padding-top`, camada base), fontes empacotadas e `package.json` (Lexend, Source Sans 3), `index.html` (`theme-color` duplo), `lib/tema.ts`, `public/favicon.svg`.
- `teste/contraste.test.ts` (estendido), `teste/setup.ts` (polyfills), regras de `alert.tsx` (`role`), `Marca.tsx` (ponto de troca da marca), `CampoSenha`, `LoadingState`, `Obrigatorio`, `ui/avatar`, `ui/skeleton`.
- APIs e testes de `FormField`, `StatusBadge`, `EmptyState`, `PageHeader`, `SectionCard`, `StatCard`, `TabelaResponsiva`, `EstadoTabela` (só **acrescentar** props; os testes verdes continuam).
- Testes novos da v1 (`AppShell.test`, `Login.test`, etc.) e o uso de `FormField`/`StatusBadge` nas telas.
- Ajustes de consulta de teste já feitos e registrados.

**REFEITO (visual e estrutura novos; é aqui que está o trabalho):**
- `AppShell.tsx` e `ListaNav.tsx` (grupos novos, `Collapsible`, rail, tooltips, rodapé, menu da conta com Meu perfil/Dispositivos/Privacidade/Sair, gaveta, `Cabecalho` com trilha, busca, contexto, tema, avatar), `Command` ⌘K.
- Valores de tokens: fundo frio, gradiente da barra, `--accent-gold`, `--chart-*`, `--tone-*`, sombras de duas camadas, utilitário `rolagem-discreta`, movimento.
- Primitivos `ui/*`: `button` (gradiente sutil, `active`), `input`/`select` (altura, raio, anel 3 px, slot de ícone), `card` (variantes `flat`/`interactive`, sombra nova), `table` (cabeçalho/linhas), `badge`, `tabs` (estilo pílula/sublinhado), `dialog`/`sheet`, `dropdown-menu`, `tooltip`, `sonner`.
- `StatCard` (tile, tendência opcional, esqueleto), `PageHeader` (pré-título), `SectionCard` (cabeçalho com tile), `StatusBadge` (ponto), `EmptyState` (ilustração), `FormField` (ícone), `TabelaResponsiva` (avatar, menu de linha), `MolduraLogin` (painel de marca).
- **Todas as 20 telas** (Início do zero; Login/Convite; demais em passes por módulo): composição nova (seções, KPI, tabelas, formulários), não só classes.

**DESCARTADO (não manter):**
- O `overflow-y-auto` da navegação e a lista plana de 4 grupos sempre abertos; o grupo "Minha conta" na barra.
- A barrinha dourada de 3 px como identidade do item ativo; itens `Button` genéricos de 44 px sem tile.
- O cartão "Atuando como" empilhado no rodapé da barra (o seletor vai para o cabeçalho).
- Passes "só recolorir" nas telas; atalhos do Início como grade única de 9 cartões idênticos; bloco de texto cru de nome/e-mail/papéis.
- Plano de branch `feat/redesign-visual`, commits lógicos e PR único (o desenvolvedor **não** faz commit, push nem cria branch).
- Rascunho da ADR-0036 baseado em "evoluir tokens" (reescrever: decisão passa a ser redesign estrutural).

## 6. Dependências

- **Runtime:** `cmdk`, justificada em 4.2. Instalar com `npm i cmdk` e escrever `components/ui/command.tsx` à mão sobre o `Dialog` existente (a CLI `shadcn add command` pode pedir para sobrescrever `ui/dialog.tsx` e importar `cn` de outro caminho; se for usada mesmo assim, recusar toda sobrescrita e conferir que o diff de `ui/dialog.tsx` não mudou por causa dela). Sem `recharts` (4.8).
- **Desenvolvimento:** `jest-axe` + `@types/jest-axe` (devDependencies; sem efeito no bundle), com `expect.extend(toHaveNoViolations)` registrado em `src/teste/setup.ts`. São as duas únicas dependências novas.
- Peso: manter fontes ≤ 150 KB; medir o bundle antes/depois e registrar; `cmdk` carregado no pacote principal (pequeno).
- Licença: `cmdk` é MIT. Nenhum código de AdminLTE/Gentelella/Apex é copiado.

## 7. Segurança, autorização e LGPD

- Filtragem do menu por papel continua **só apresentação** (o servidor recusa); `itensVisiveis` e as listas de papéis não mudam; a paleta ⌘K usa a **mesma** função, então não expõe item que o menu não mostra.
- `X-Acting-Scope`, `Idempotency-Key`, `ebi.tema` e a lógica de sessão intactos; nova chave de `localStorage` `ebi.nav` guarda **só** estado de interface (sem dado pessoal).
- Capturas e ilustrações sem dados reais de crianças; paleta de comandos sem busca de pessoas.
- Sem requisição externa; sem CSP (fora de escopo).

## 8. Compatibilidade e impacto

- Nenhuma mudança em `backend/`, API, rotas, banco, regras, offline/presença (ADR-0016). Navegação continua por estado do `App.tsx`; breadcrumb é derivado.
- Testes: a suíte atual deve ficar verde. Riscos de consulta: botões de ação que migram para menu de linha (≥ 3 ações), `Minha conta` movida para o menu do usuário (`ListaNav.test`, `AppShell.test`), `querySelector('select')` (`PedirVinculo.test`, `Vinculos.test`), `.closest('tr')` (`EquipesEscala.test`). Ajustar consulta, nunca a asserção; registrar em `05-dev-notes.md`.
- Breakpoint da casca `lg:` (1024 px) mantido; 768–1023 px usa gaveta.
- **Arquivos compartilhados com outra frente (protegidos):** a árvore tem alterações não commitadas de outra frente em `docs/CHANGELOG.md`, `docs/06-arquitetura/decisoes/README.md`, `docs/wiki/*.md` (Escalas, Fluxo-do-responsavel, Mapa-das-telas, Primeiros-passos) e quase todos os `docs/wiki/images/*.png`. Esta frente **não edita nem sobrescreve** nada que conste como modificado no `git status` da F0. Efeito: (a) texto proposto de CHANGELOG, linha de índice da ADR-0036 e ajustes de wiki (`Mapa-das-telas`, `Primeiros-passos` e demais páginas que descrevem o menu) ficam em `05-dev-notes.md`, para aplicar após o commit da outra frente; (b) imagens novas da wiki vão para `docs/esteira/2026-12-15-redesign-visual-interface/wiki-v2/` com os mesmos nomes; (c) só se editam diretamente arquivos novos desta frente (ex.: `ADR-0036-identidade-visual-e-design-system.md`).
- ADR-0036 reescrita: "Redesign estrutural da interface (casca, navegação, composição) sobre shadcn/Tailwind", alternativas: (A) só tokens (v1, rejeitada), (B) trocar de biblioteca de UI (rejeitada: custo e risco), (C) portar um tema pronto (rejeitada: licença e acoplamento), (D) estrutural própria inspirada nos temas (escolhida).

## 9. Escolhas de projeto com alternativas

| Tema | Opções | Recomendação |
|---|---|---|
| Rodapé "Minha conta" | (a) manter grupo na barra; (b) mover para menu do usuário | (b): economiza 4 linhas e segue Gentelella/Apex |
| Paleta | (a) manter v1; (b) manter identidade e reequilibrar fundo/gradiente/gráficos; (c) outra | (b) |
| Paleta de comandos | (a) `cmdk`; (b) própria com Dialog | (a) |
| Sino de notificações | (a) omitir; (b) alimentar com `minhasPendenciasEscala` | (a): evita nova chamada e duplicação de testes; reavaliar depois |
| Gráficos | (a) `recharts`; (b) SVG próprio só com dado real | (b) |
| Stepper em fluxos longos | (a) implementar; (b) agrupar em seções | (b): não altera fluxo |
| Ações de linha | (a) tudo em menu; (b) menu só com ≥ 3 ações | (b) |
