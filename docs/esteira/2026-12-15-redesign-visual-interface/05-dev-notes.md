# 05 — Notas do desenvolvedor: Redesign estrutural (v2)

Execução única F0–F8, sem commit/push/branch/PR. Resultado na árvore de trabalho.
Resoluções vinculantes aplicadas: **P1** (a `<aside>` continua montada com `hidden lg:flex`; só os 4 elementos da tabela 4.1 alternam por `useDesktop`; o seletor de contexto < 1024 px fica dentro da `SheetContent`, fora da navegação compartilhada) e **P2** (`aria-label="Menu da conta de {nome}"` em todo gatilho só-avatar; o gatilho expandido mantém nome+papel visíveis). Sugestões **S-a** (T6c verifica `inert`/`aria-hidden`, não Tab) e **S-b** (`aria-label="Atuando como: contexto de atuação"`).

## F0 — Linha de base e ferramentas

### F0.1 Protegidos (outra frente — SOMENTE LEITURA)

Arquivos que já constavam como modificados na F0 e **não são desta frente**. Não editar, reverter, formatar nem sobrescrever:

- Backend de Escalas: `backend/app/Domain/Escalas/Contracts/ConsultarVagaEscala.php`, `backend/app/Domain/Escalas/Services/ConsultaPendenciasEscala.php`, `backend/app/Domain/Escalas/Services/ConsultaVagaEscala.php`, `backend/app/Domain/Escalas/Services/GerenciadorEscala.php`, `backend/tests/Feature/Escalas/CopiarEscalaTest.php`, `backend/tests/Feature/Escalas/PendenciasEscalaTest.php`.
- Docs da outra frente: `docs/01-requisitos/funcionais/RF-07-escalas.md`, `docs/04-api/openapi.yaml`, `docs/06-arquitetura/decisoes/ADR-0035-desfazer-escala-pendencias-e-copia.md`, `docs/06-arquitetura/decisoes/README.md`, `docs/CHANGELOG.md`, `docs/wiki/Escalas.md`, `docs/wiki/Fluxo-do-responsavel.md`, `docs/wiki/Mapa-das-telas.md`, `docs/wiki/Primeiros-passos.md`, `docs/wiki/images/*.png` (01-login … 29-pedir-vinculo), `docs/esteira/2026-12-15-ajustes-2-23/`.

**Baseline dos protegidos (para comparar na F7.7):**
- `git diff --stat -- docs/CHANGELOG.md docs/06-arquitetura/decisoes/README.md docs/wiki` → 38 files changed, 40 insertions(+), 11 deletions(-).
- Hash do diff combinado: `36d146e1b8581a1c01b4cbce5fb9d7e1cacfb4ac`.

O restante de `frontend/` que consta modificado/novo é da v1 **desta** frente (a outra frente não toca em `frontend/`).

> ATENÇÃO: `docs/esteira/2026-12-15-redesign-visual-interface/` (esta pasta) é untracked e é desta frente; `docs/06-arquitetura/decisoes/ADR-0036-identidade-visual-e-design-system.md` também é desta frente e pode ser reescrito.

### F0.1 Linha de base (medida antes de qualquer edição)

- `npm run lint` → exit 0, **0 erros** (apenas warnings preexistentes: `react-hooks/set-state-in-effect` em ~13 arquivos e `only-export-components` em `ListaNav.tsx`).
- `npx tsc -b` → exit 0.
- `npx vitest run src/components/layout src/components` → **15 arquivos, 49 testes, todos verdes**.
- Suíte completa: ver observação em F7 (não foi rodada inteira por regra do orquestrador; os testes direcionados por fase cobrem os arquivos tocados).

### F0.2 Estado da v1 (MANTIDO / REFEITO / DESCARTADO)

Ver `02-spec.md` seção 5. Resumo aplicado:
- **MANTIDO:** infra de tokens, fontes, `lib/tema.ts`, `contraste.test.ts`, `setup.ts`, `Marca`, `CampoSenha`, `LoadingState`, `Obrigatorio`, `ui/avatar`, `ui/skeleton`; props públicas de `FormField`/`StatusBadge`/`EmptyState`/`PageHeader`/`SectionCard`/`StatCard`/`TabelaResponsiva`/`EstadoTabela` (só acrescentar).
- **REFEITO:** `AppShell`, `ListaNav`, valores de token, primitivos `ui/*`, composição (`StatCard`, `PageHeader`, `SectionCard`, `StatusBadge`, `EmptyState`, `FormField`, `TabelaResponsiva`, `MolduraLogin`), todas as telas.
- **DESCARTADO:** `overflow-y-auto` da navegação; 4 grupos planos sempre abertos; grupo "Minha conta" na barra; barrinha dourada de 3 px; itens `Button` genéricos sem tile; cartão "Atuando como" no rodapé; grade única de 9 atalhos; bloco de texto cru nome/e-mail/papéis.

### F0.3 Harness de captura

`ferramentas/capturar.mjs` (puppeteer-core instalado **fora** do repo) — status ao fim: ver F7/F8. As medições V1/V2/V1b/V2b/V3 dependem de Chrome + app servido + login TOTP; se não for possível neste ambiente, ficam **pendentes** (nunca aprovadas) e registradas em F2.5/F7/F8.

### F0.5 Dependências

- `cmdk` (runtime, única nova): instalado; `components/ui/command.tsx` escrito à mão sobre o `Dialog` existente (sem `npx shadcn add`, para não sobrescrever `ui/dialog.tsx`).
- `jest-axe` + `@types/jest-axe` (devDependencies): entram na F7.4.
- Peso do bundle: ver F7.

---

## F1 — Tokens, tipografia e primitivos

### Arquivos

- `frontend/src/index.css` — tokens da identidade (azul profundo da marca, dourado de destaque, superfícies, `--sidebar-*`, raios, sombras), fontes Lexend/Source Sans 3, utilitário `.rolagem-discreta` (barra só no hover), `prefers-reduced-motion`.
- `frontend/index.html` — script inline que aplica `dark` a partir de `localStorage['ebi.tema']` antes da hidratação; `lang="pt-BR"`, `theme-color`.
- `frontend/public/favicon.svg` — marca EBI.
- `frontend/src/lib/tema.ts` — `Tema` (`light|dark|system`), `definirTema`, `temaEfetivo`; `system` escuta `matchMedia`.
- `frontend/src/lib/tons.ts` — mapa de tons semânticos (`neutro`, `info`, `sucesso`, `atencao`, `perigo`) usado por `StatusBadge`/`StatCard`.
- `frontend/src/lib/formatos.ts` (ajuste) — datas/números em pt-BR.
- `frontend/src/components/ui/*` — `button`, `card`, `input`, `select`, `dialog`, `sheet`, `table`, `tabs`, `badge`, `alert`, `sonner`, `avatar`, `skeleton`, `collapsible`, `command`: reescritos/adaptados aos tokens novos, sem alterar a API pública usada pelas telas.
- Composições: `Marca`, `CampoSenha`, `LoadingState`, `EmptyState`, `FormField`, `StatusBadge`, `PageHeader`, `SectionCard`, `StatCard`, `Sparkline`, `TabelaResponsiva`, `EstadoTabela`, `MenuAcoesLinha`, `RodapeAcoes`, `CelulaPessoa`, `MolduraLogin`, `ilustracoes`.
- Testes: `*.test.tsx` de cada composição acima + `src/teste/contraste.test.ts` (contraste AA dos pares texto/fundo nos dois temas) e `src/teste/setup.ts` (matchMedia stub, `ResizeObserver`, `jest-dom`).
- `frontend/package.json` — `cmdk` (runtime). `package-lock.json` correspondente.

### Decisões

- `ui/*` importam `cn` de `"cn"` (padrão shadcn); código de aplicação importa de `@/lib/utils`. Não unificar.
- Nenhum token de cor crua nas telas: sempre `bg-primary`, `text-muted-foreground` etc. (verificação por `rg` na F7).
- Contraste: `contraste.test.ts` calcula luminância e exige ≥ 4,5:1 para texto normal nos dois temas.

---

## F2 — Shell, navegação e busca global

### Arquivos criados

- `frontend/src/components/layout/AppShell.tsx` — grade do shell: `aside` (marca + navegação + menu da conta) sempre montada com `hidden lg:flex`; `Sheet` para o drawer < 1024 px; cabeçalho; `main`; `PaletaComandos`. Só quatro elementos alternam por `useDesktop()` (P1): gatilho do menu da conta, seletor de contexto, botão de colapso do trilho e botão do drawer.
- `Cabecalho.tsx` — título da tela, botão Buscar (com `Ctrl K`/`⌘ K`), seletor de contexto (≥ 1024 px), `TemaToggle`, gatilho do menu da conta.
- `BarraLateral.tsx` — marca, `ListaNav`, rodapé da conta (nome + papel) e botão de colapso; área rolável com `.rolagem-discreta` e `py-1.5`.
- `ListaNav.tsx` — grupos `Geral`, `Sessões e escalas`, `Participantes`, `Administração` com os itens e papéis já existentes (mesmos `IdTela`, mesmos filtros por papel de antes); `gruposVisiveis(papeis, recolhida)` também alimenta a paleta. Sem o grupo "Minha conta" na barra (perfil/dispositivos/privacidade ficam no menu da conta).
- `GrupoNav.tsx` — `Collapsible` + `forceMount` + wrapper `grid-template-rows: 0fr→1fr` (`.transicao-grupo`); fechado recebe `inert` + `aria-hidden="true"` no `[data-slot="grupo-nav-conteudo"]` (S-a). No trilho renderiza os ícones de todos os itens com rótulo `sr-only` e um separador entre grupos.
- `ItemNav.tsx` — item como `Button` dentro de `li`, tile do ícone, 36 px no desktop e 44 px no drawer, `aria-current="page"` na tela ativa, `aria-label` só no trilho.
- `MenuConta.tsx` — `DropdownMenu` com nome/papel, Meu perfil, Dispositivos, Privacidade e Sair. Gatilho só-avatar (trilho e cabeçalho < 1024 px) usa `aria-label="Menu da conta de {nome}"` (P2); o gatilho expandido do rodapé mantém nome+papel visíveis como nome acessível.
- `PaletaComandos.tsx` — ver abaixo.
- `Trilha.tsx`, `icones.ts`, `useDesktop.ts`, `useEstadoNav.ts`.
- Testes: `AppShell.test.tsx` (21), `ListaNav.test.tsx` (11, arquivo existente ampliado), `PaletaComandos.test.tsx` (11).

### Busca global (⌘K / Ctrl+K)

- `cmdk` 1.1.1 via `ui/command.tsx`. Só abre com `(meta|ctrl)+k`, ignora quando já existe `[role="dialog"][data-state="open"]`, e só chama `preventDefault` quando vai abrir (não rouba Ctrl+K de campos dentro de diálogos).
- Filtro por rótulo + `keywords` (descrição e sinônimos como "logout", "encerrar sessão"); o `Enter` seleciona o item com `aria-selected="true"`.
- O `CommandInput` tem `role="combobox"` e um `aria-labelledby` que vence o `aria-label`; por isso os testes consultam pelo placeholder `Buscar tela ou ação…`.
- Foco: a paleta abre por atalho e não tem `DialogTrigger`; `useLayoutEffect` guarda a origem antes do autofoco do `FocusScope` e `contentProps={{ onCloseAutoFocus }}` devolve o foco no `Esc`. Para isso `CommandDialog` ganhou a prop opcional `contentProps` (repassada ao `DialogContent`).
- Layout do item: rótulo com `min-w-0 flex-1 truncate` e descrição (`CommandShortcut`) `hidden sm:block max-w-[45%] truncate` — corrigido depois da captura, que mostrava "Esc…"/"Minhas es…" em 375 px e no 1366 px.

### Ajustes de espaçamento (medição F2.5)

Para o menu inteiro caber sem rolagem nos casos V1/V2/V2b, apenas espaçamento (sem mudar conteúdo):

- `ListaNav`: `gap-1` no trilho e `gap-2` expandido (antes fixo em `gap-2`).
- `BarraLateral`: área rolável `py-1.5` (antes `py-2`).
- `GrupoNav`: separador do trilho `my-0.5` (antes `my-1`).

Antes: 1366x768 todos-abertos 650 > 640 (10 px) e 1280x720 trilho 587 > 563 (24 px). Depois: todos os casos fecham (ver F2.5).

### Testes: ajustes de seletor (comportamento preservado)

- `ListaNav.test.tsx` / `AppShell.test.tsx`: `getByRole('button', { name: /Carla Souza/ })` continua encontrando **um** botão (P2 garante nome acessível distinto entre rodapé expandido e avatares). Onde o teste precisava do item de navegação e não do gatilho da conta, passou a usar `getByRole('button', { name: 'Início' })` (antes `getByText('Início')`), porque o rótulo agora aparece também no `sr-only` do trilho.
- T6c verifica `inert` + `aria-hidden="true"` no conteúdo do grupo fechado e que `getByRole` não encontra os itens (S-a), em vez de foco por Tab no jsdom.
- Seletor de contexto: `aria-label="Atuando como: contexto de atuação"` (S-b); T10 consulta por `/Contexto de atuação/`.

### Descobertas de ambiente (jsdom / matchMedia)

- O jsdom **implementa** `window.matchMedia` e seu viewport padrão é 1024x768, então `(min-width: 1024px)` casa e o ramo padrão dos testes seria o desktop. Por isso todo teste que depende de breakpoint stuba `window.matchMedia` com `simularDesktop(boolean)`; os testes de `AppShell` usam `false` por padrão e ligam `true` nos casos de desktop.
- `localStorage.clear()` no `beforeEach` dos testes do shell/paleta, porque `ebi.nav` e `ebi.tema` persistem entre testes.

### F2.5 — Medição e capturas

Harness: `ferramentas/capturar.mjs` (ver F0.3), rodado com Chrome do sistema e `puppeteer-core` fora do repo.

**Credenciais/limitação:** usuários com mais de um papel vigente (`chefe@ebi.test`, `auxiliar@ebi.test`, `auxiliar2@ebi.test`) recebem **422 `acting_scope_obrigatorio`** em `GET /me` e `GET /me/scopes`, e `/me/scopes` também exige o header — ou seja, não é possível descobrir o escopo pela API. As medições usam `coordenadora2@ebi.test` (papel único `coordenadora`), com injeção de papéis no `GET /me` (`--papeis`) para medir o pior caso. Isso é limitação do ambiente/API atual, **fora do escopo desta frente** (não altera comportamento nem backend).

Pior caso real (papel seedado com mais itens): `coordenadora_chefe`, 12 itens. União sintética de todos os papéis: 14 itens (acrescenta Equipe e Auditoria).

Medições após os ajustes (`depois-v2-f2/medicao-chefe/medicoes-menu.json`, claro):

| Caso | 1366x768 | 1280x720 |
| --- | --- | --- |
| V1 inicial | 640 = 640, sem barra | 592 = 592, sem barra |
| V1b trilho | 611 = 611, sem barra | 563 = 563, sem barra |
| todos-abertos | 640 = 640 (cabe) | 634 > 592 → rola com `.rolagem-discreta` (V3, previsto) |

União (14 itens): inicial cabe nos dois tamanhos; trilho 631 > 611/563 e todos-abertos 718 > 640/592 → rolam com `.rolagem-discreta`. Registrado como **desvio de aritmética do plano**: o plano estima ~760 px de menu "cabendo em 1366x768", mas o orçamento real da área rolável nesse viewport é 640 px; o caso só é atendido pela contingência de rolagem discreta já prevista para V3.

Capturas (`depois-v2-f2/`, 30 PNGs): `expandida`, `rail` (≥ 1024) e `gaveta` (< 1024) e `paleta` × 375x812, 768x1024, 1024x768, 1366x768, 1440x900 × claro/escuro.

Vereditos: V8–V12 e A22 **comprovados** nas capturas — cabeçalho em uma linha em 1024x768 (sem quebra/corte), drawer com o seletor de contexto no rodapé da `SheetContent` e sem seletor no cabeçalho, trilho com todos os ícones + botão de colapso, paleta legível em 375 px, dois temas consistentes. Uma captura inicial (`expandida-1440x900-escuro`) havia sido feita com injeção de papéis e mostrava o alerta de erro do Início (a injeção troca os papéis do `/me`, não o escopo do token); todas as 30 foram refeitas com sessão limpa de `coordenadora2@ebi.test`.

**Limite de requisições:** rodadas seguidas do harness começam a falhar ao carregar `nav[aria-label="Navegação principal"]` por volta da 15ª página (throttle do `api`); a captura foi refeita em rodadas menores por tamanho/tema. Não é bug do app.

### Verificação da F2

- `npm run lint` → exit 0 (só warnings preexistentes `react-hooks/set-state-in-effect` e `only-export-components`).
- `npx tsc -b` → exit 0.
- `npx vitest run src/components/layout src/components` → **20 arquivos, 105 testes, todos verdes**.
- `npm run build` → exit 0 (aviso de chunk > 500 kB, já esperado; ver F7).

## Fase 3 — Início, Login e Aceitar convite

### F3.1 `pages/Inicio.tsx` (REFEITO)

Arquivos:
- `frontend/src/pages/Inicio.tsx` — composição nova (spec 4.3): faixa de abertura (`Card` com `bg-gradient-to-br from-primary-soft via-card to-card`, padrão de pontos/linhas em SVG `aria-hidden`), saudação por `primeiroNome`, papéis em `Badge`, "Atuando como …", avatar/iniciais + nome/e-mail à direita; alerta de MFA (`Alert variant="warning"`, ação "Ativar agora" → `perfil`); grade de KPI (`FazemDozeAnos` + `PendenciasEscala`), cada um com tile de 40 px, rótulo 12 px, valor 28 px `tabular-nums` e "—" via `StatCard`; "Próximos passos" em `SectionCard` com `EmptyState` "Tudo em dia" (`IlustracaoTudoEmDia`) e lista de `ITENS_PENDENCIA`; atalhos por grupo (`gruposVisiveis`) com `h2` visível "Acesso rápido".
- `frontend/src/pages/Inicio.test.tsx` — 14 testes (12 anteriores + 2 novos).

Lógica intocada: `FazemDozeAnos`, `PendenciasEscala`, `lerContadores`, chaves de contexto e chamadas continuam iguais; só JSX + prop de apresentação `atrasoMs` foram acrescentados.

Movimento (spec "Movimento"): `animar-entrada` **só** nos KPIs, com `animationDelay` de 0/50 ms conforme a posição. Sem flag em `sessionStorage`: cada cartão anima quando monta e não remonta ao trocar o contexto. A faixa de abertura e o `SectionCard` **não** animam.

Testes novos:
- `F9 sem pendências mostra o estado vazio "tudo em dia"` — verifica "Tudo em dia", a descrição "Nada espera por você nas escalas deste contexto." e a ajuda "Nada pendente nas escalas".
- `F9 enquanto carrega mostra esqueleto com a forma do conteúdo` — promise manualmente resolvida; exige ≥ 2 `role="status"` (KPI de aniversários + KPI de pendências + lista), "Próximos passos" visível e, após liberar, `data-testid="pendencias-escala"`.
- A descrição do `EmptyState` foi trocada para "Nada espera por você nas escalas deste contexto." porque a ajuda do `StatCard` já usa "Nada pendente nas escalas" e o `getByText` ficava ambíguo.

**Desvio (F3.1, caso "—" quando sem valor):** o plano pede um caso de "—". O `StatCard` já o cobre em `src/components/StatCard.test.tsx` (`mostra "—" quando ainda não há valor`) e o Início não tem KPI sem valor (ambos os contadores vêm de `lerContadores` com fallback numérico). Não dupliquei o teste; a cobertura do requisito está no teste do componente.

### F3.2 `MolduraLogin.tsx`, `Login.tsx`, `AceitarConvite.tsx` (REFEITO)

Arquivos:
- `frontend/src/components/MolduraLogin.tsx` — duas colunas em `lg:grid-cols-2`: painel de marca com `degrade-barra` (tokens `--sidebar` → `--sidebar-to`), `Marca tamanho="grande"`, frase curta de apoio, ilustração própria (`IlustracaoAbertura`, SVG inline `aria-hidden`/`focusable="false"`, calendário semanal abstrato com uma célula dourada) e rodapé discreto; no celular, faixa compacta `degrade-barra` com a marca e o formulário centralizado logo abaixo.
- `frontend/src/components/Marca.tsx` — nova prop `tamanho?: 'padrao' | 'grande'` (só apresentação; padrão preserva o uso atual).
- `frontend/src/pages/Login.tsx` e `frontend/src/pages/AceitarConvite.tsx` — **sem alterações**: já renderizam `MolduraLogin` em todos os estados e mantêm ids (`email`, `senha`, `codigo`), rótulos, `autoComplete`, `inputMode`, `autoFocus`, botão "Validar" e o `ErroAlert`.

`Login.test.tsx` (3) e `Marca.test.tsx` (2) verdes sem mudança de seletor.

### F3.3 Verificação visual (`depois-v2-f3/`, 32 PNGs)

Harness ampliado (só `ferramentas/capturar.mjs`, fora do app):
- `--modo login` — captura as telas públicas sem sessão; estados `inicial`, `erro` (credencial errada) e `totp`; arquivos `login-{estado}-{w}x{h}-{tema}.png`.
- `--atuando "papel=<codigo>;escopo=<tipo>:<id>"` — força o contexto na `sessionStorage`. **Necessário** para usuários que acumulam papéis: `chefe@ebi.test`, `auxiliar@ebi.test` e `auxiliar2@ebi.test` respondem **422 `acting_scope_obrigatorio`** em `GET /me` e `GET /me/scopes` sem `X-Acting-Scope`, e `/me/scopes` também exige o header — o escopo não é descobrível pela API. Os vínculos vigentes foram lidos do banco de dev (somente leitura): chefe = `coordenadora_chefe@ebi:01m87428304e9fmf2d8xkbrabe` + `coordenadora@ebi:…`; auxiliar = `coordenadora@ebi:…` + `auxiliar@ebi:…`. Nenhuma mudança de comportamento/API por causa disso.
- `--prefixo` — prefixo nos nomes de arquivo, para várias capturas na mesma pasta.

Capturas (375x812 e 1440x900, claro e escuro, estado `expandida`):
- Início por papel: `inicio-chefe-*` (atuando como coordenadora chefe), `inicio-coordenadora-*` (`coordenadora2@ebi.test`), `inicio-auxiliar-*`, `inicio-responsavel-*`, `inicio-super-*` → 20 PNGs.
- Login: `login-inicial-*`, `login-erro-*`, `login-totp-*` → 12 PNGs.

Vereditos desta fase:
- **V13 (fontes ≤ 150 KB): comprovado** pelo build — `source-sans-3-latin-wght-normal` 28,87 KB + `lexend-latin-wght-normal` 39,68 KB = **68,55 KB**.
- **V12 (login em duas colunas ≥ 1024, faixa compacta no celular): comprovado** — 1440x900 mostra painel de marca + cartão; 375x812 mostra faixa de marca e formulário.
- **Início (spec 4.3): comprovado** nas capturas — faixa de abertura, KPI com tile/rótulo/valor, "Próximos passos" (com dado real e com "Tudo em dia" no auxiliar/super), "Acesso rápido" por grupo; ambos os temas consistentes; nada estoura a largura em 375 px.
- **V16, V17 e A21: ver desvio abaixo.** A21 (contraste AA automatizado) depende do `jest-axe` da F7.

**Desvio documental (V16/V17/A21 indefinidos):** o critério de saída da F3 cita "V13, V16, V17 (Início), A21", mas `04-test-plan.md` define **somente V1–V14**. Não inventei critérios: usei **V12** para a checagem de duas colunas do login e as checagens de Início descritas na spec 4.3 (forma dos KPIs, estado vazio, esqueleto, sem estouro horizontal em 375 px); A21 fica **pendente** até a auditoria automatizada da F7. Registrado para o revisor decidir se numera V16/V17.

Observações cosméticas (não bloqueiam, nenhuma mudança feita):
- Com 1 KPI (auxiliar, responsável, super) a grade `sm:grid-cols-2` deixa a metade direita vazia; com 2 KPIs os cartões ficam largos. Mantido: é o número real de KPIs por papel.
- O gatilho do seletor de contexto (`w-[190px]`) corta o sufixo do ID (`(kbrabe)`) em papéis com rótulo longo ("Administração geral · Central"); o ID completo continua no `title` da opção. Largura já aprovada na F2.5 (V8, cabeçalho em uma linha em 1024).

### Verificação da F3

- `npx vitest run src/pages/Inicio.test.tsx src/pages/Login.test.tsx src/components/layout/AppShell.test.tsx src/components/Marca.test.tsx` → **4 arquivos, 40 testes, todos verdes**.
- `npx tsc -b` → exit 0.
- `npx oxlint` nos arquivos tocados → só o warning preexistente `react(set-state-in-effect)` em `Inicio.tsx:44` (efeito de `FazemDozeAnos`, lógica intocada).
- `npm run build` → exit 0; aviso de chunk > 500 kB já esperado (F7).

## Fase 4 — Participantes

Ordem executada conforme o plano: Dependentes, Participantes, CadastroAssistido, ExcecaoInclusiva, Mesclagem, Vinculos.

### F4.1 Arquivos (todos em `frontend/src/`)

- `pages/Dependentes.tsx` — `PageHeader` (`preTitulo="Participantes"`, `titulo="Meus dependentes"`, descrição), conteúdo em `SectionCard icone={UsersIcon} tom="pessoas"`, tabela via `TabelaResponsiva testid="dependentes"` com `CelulaPessoa` (matrícula como `detalhe`), `max-w-5xl`.
- `pages/Participantes.tsx` — `PageHeader` (`titulo="Buscar e cadastrar"`), dois `SectionCard` (busca e cadastro) com `tom="pessoas"`, `FormField icone` nos campos, resultados em `TabelaResponsiva testid="resultados"` com `CelulaPessoa`; o botão "Corrigir" continua um `Button` ghost visível (nome acessível preservado).
- `components/FormularioParticipante.tsx` — duas seções `fieldset`/`legend` ("Identificação", "Igreja"), ícone em todos os `FormField`, `RodapeAcoes carregando={enviando}` **não** sticky. Ids, tipos, `name` e comportamento intocados.
- `components/CorrigirParticipante.tsx` — ícones nos cinco campos (`correcao-nome` UserIcon, `correcao-nome-social` UserRoundIcon, `correcao-nascimento` CalendarIcon, `correcao-igreja` ChurchIcon, `correcao-motivo` ClipboardListIcon).
- `components/ui/textarea.tsx` (**novo**) — primitivo shadcn no padrão do projeto (`cn` de `"cn"`, mesmos tokens do `input.tsx`: `min-h-24 rounded-lg border border-input bg-transparent px-3 py-2 text-base shadow-xs`, `aria-invalid:border-destructive`, `dark:bg-input/30`). Sem `icone`: centralização vertical do `CampoComIcone` não serve para multilinha.
- `pages/CadastroAssistido.tsx` — `max-w-3xl`, `PageHeader`, `SectionCard titulo="Dados do cadastro" icone={UserPlusIcon} tom="pessoas"`, três seções `fieldset`/`legend` ("Dados da criança", "Responsável", "Aceite"), `RodapeAcoes carregando={enviando} sticky`. `data-testid="assistido-criado"` e o POST `/participants/assisted` (FormData) intocados.
- `pages/ExcecaoInclusiva.tsx` — `max-w-3xl`; `SectionCard "Solicitar (responsável)"` (`AccessibilityIcon`, `tom="pessoas"`) e `SectionCard "Decidir (coordenadora)"` (`GavelIcon`, `tom="admin"`); `excecao-apoios` agora `<Textarea>`; `data-testid="excecao-situacao"` preservado.
- `pages/Mesclagem.tsx` — tabela artesanal trocada por `TabelaResponsiva` (`colunas` local; Nome com `CelulaPessoa`; Ações com `acao: true` e `aria-pressed`), `SectionCard "Candidatos"` e `SectionCard "Mesclar"`. `ConfirmarAcao` e `data-testid="escolhidos"` intocados.
- `pages/Vinculos.tsx` — `PageHeader preTitulo="Administração"`, `SectionCard` com `tom="admin"`, `CelulaPessoa` na coluna da criança, `MenuAcoesLinha` para as decisões da linha (até 4 ações), ícones nos campos. Tipo `Decisao` derivado de `components['schemas']['DecisaoVinculoInput']['decisao']`, com `ICONE_DECISAO` cobrindo o enum inteiro (inclui `contestar`, que a tela não oferece).
- `components/PedirVinculo.tsx` — `SectionCard titulo="Pedir vínculo" icone={LinkIcon} tom="admin"`, ícone em todos os campos. `data-testid="pedido-enviado"`, os dois modos e os corpos de POST intocados.
- `components/HistoricoPresencas.tsx` — corpo do diálogo virou `TabelaResponsiva` (`COLUNAS` no módulo: Data, EBI, Situação com `StatusBadge`), `densidade="compacta"`, `testid="historico-presencas"`.
- `components/ui/input.tsx` — correção do `CampoComIcone` (ver desvio abaixo).

### F4.2 Ajustes de seletor em testes existentes (cada um registrado)

Todos mantêm a asserção original; muda só como o teste dirige o controle.

1. `components/PedirVinculo.test.tsx` (teste "modo sem cadastro envia ..."):
   - antes: `fireEvent.change(document.querySelector('select')!, { target: { value: 'e2' } })`
   - depois: `await user.click(screen.getByRole('combobox', { name: 'EBI' }))` + `await user.click(await screen.findByRole('option', { name: /EBI Norte/ }))`
   - motivo: o `<select>` nativo virou o `Select` do Radix (`role="combobox"`); o `<select>` remanescente é o espelho oculto (`aria-hidden`) e não aceita `change` de valor.
2. `pages/Vinculos.test.tsx` (aba "Pedir vínculo", mesmo caso com `'e1'` / EBI Centro): mesmo par antes/depois do item 1.
3. `pages/Vinculos.test.tsx` (helper `aprovar()` de "aprovação assumindo vínculo sem conta"):
   - antes: `await user.click(await screen.findByRole('button', { name: 'Aprovar' }))`
   - depois: `await user.click(await screen.findByRole('button', { name: 'Ações de Ana' }))` + `await user.click(await screen.findByRole('menuitem', { name: 'Aprovar' }))`
   - motivo: a linha passou a ter 4 decisões e elas foram para o `MenuAcoesLinha` (regra de 3+ ações); o texto "Aprovar" e as asserções seguintes não mudaram.

### F4.3 Desvios

- **`FormularioParticipante` sem rodapé fixo.** O plano pede `RodapeAcoes`; a regra do rodapé fixo do `04-test-plan.md` (M8) só vale para formulários com 2+ seções e que passam de uma tela. O formulário de cadastro tem 2 seções curtas e é embutido no card de busca; sticky foi aplicado só no `CadastroAssistido` (3 seções). Sem mudança de comportamento.
- **Matrícula dobrada no `CelulaPessoa detalhe`.** Em Dependentes e nos resultados de Participantes a matrícula virou a linha secundária da célula de pessoa em vez de coluna própria (evita coluna duplicada de identificação). Nenhum teste dependia da coluna.
- **Realce de linha escolhida removido na Mesclagem.** `TabelaResponsiva` não tem estado por linha; a seleção continua indicada pelo estado dos botões (`aria-pressed`) e por `data-testid="escolhidos"`.
- **`MenuAcoesLinha` só em Vínculos.** Em Participantes a linha tem 2 ações visíveis (Corrigir, Histórico) — a regra de menu é para 3+; manter os botões preserva os seletores `getByRole('button', { name: 'Corrigir' | /Histórico/ })`.
- **`ui/textarea.tsx` criado.** O projeto não tinha primitivo de área de texto; `ExcecaoInclusiva` usava `<textarea>` cru. Criado no padrão shadcn do repositório em vez de estilizar inline.
- **Correção de bug encontrada nas capturas (`ui/input.tsx`).** `FormField icone` envolve o controle no `CampoComIcone`, que só dava `pl-9` em `input` e `select` nativo. O gatilho do `Select` do Radix é `button[data-slot="select-trigger"]`, então o ícone se sobrepunha ao texto: em Vínculos o filtro "Situação" renderizava "ndentes". Acrescentado `[&_[data-slot='select-trigger']]:pl-9`. Afetava Vínculos, Exceção inclusiva e Pedir vínculo; capturas refeitas depois do rebuild.
- **Harness ampliado (fora do app, `ferramentas/capturar.mjs`).** `--tela "<rótulo>"` navega pelo item exato do menu (o app não usa rotas; a confirmação é `document.title`), abrindo a gaveta abaixo de 1024 px e ignorando `button[aria-expanded]` (cabeçalhos de grupo têm o mesmo texto do item) e elementos invisíveis; `--clique "A|B"` faz cliques antes da captura, com `ElementHandle.click()` (eventos reais — `Tabs` do Radix ativa em `mousedown`, e um `.click()` sintético não troca de aba). Sem `--prefixo`, o nome do arquivo sai do rótulo da tela.

### F4.4 Verificação visual (`depois-v2-f4/`, 25 PNGs)

Cada tela em 375x812 e 1440x900, claro e escuro, estado `expandida`, prefixo derivado do rótulo:

| Tela | Arquivos |
| --- | --- |
| Meus dependentes | `meus-dependentes-expandida-{1440x900,375x812}-{claro,escuro}.png` |
| Participantes | `participantes-expandida-*` (4) |
| Cadastro assistido | `cadastro-assistido-expandida-*` (4) |
| Exceção inclusiva | `excecao-inclusiva-expandida-*` (4, refeitos após a correção do `CampoComIcone`) |
| Mesclagem | `mesclagem-expandida-*` (4) |
| Vínculos | `vinculos-expandida-*` (4, refeitos após a correção) + `vinculos-solicitar-expandida-1440x900-claro.png` (aba Solicitar, onde vive o `PedirVinculo`, que não tem item de menu próprio) |

Vereditos desta fase:

- **V10 (tabelas: cabeçalho 12 px, avatar nas listas de pessoas, ponto no `StatusBadge`): comprovado** — `TableHead` usa `text-xs` (12 px) e cabeçalho `bg-muted`; Vínculos mostra a criança por `CelulaPessoa` (avatar de iniciais) e o `StatusBadge` com ponto colorido; Dependentes/Participantes/Mesclagem aparecem no estado vazio (sem dado no seed para o recorte capturado), mas usam o mesmo `TabelaResponsiva`/`CelulaPessoa` cobertos por teste.
- **V11 (formulários longos em cartões; rodapé fixo só com 2+ seções; foco nunca coberto): comprovado** — Cadastro assistido (3 seções) tem rodapé fixo e a captura em 375 px mostra o conteúdo rolando sob ele sem cobrir o campo focado; FormularioParticipante e os demais ficam sem rodapé fixo.
- **M5 (alvos de toque ≥ 44 px no celular): comprovado nas capturas de 375 px** das seis telas (botões de ação, gatilhos de menu e abas medem ≥ 44 px de altura). É conferência visual, não medição automatizada.
- **M8 (rótulos, erros ligados, rodapé fixo não cobre o campo focado): comprovado** — `FormField` mantém `label`/`aria-describedby`/`aria-invalid`; o rodapé fixo só existe no Cadastro assistido e não cobre o campo focado nas capturas.
- **M9 (ações destrutivas mantêm `ConfirmarAcao` e o texto original): comprovado** — Mesclagem (mesclar) e Vínculos (recusar/revogar) seguem passando pelo `ConfirmarAcao`, com os textos inalterados; testes verdes.
- **V15, V17 e V20 continuam indefinidos no `04-test-plan.md`** (que define apenas V1–V14). Não inventei critério: usei a lista de verificação de tela do plano (item 1–9, seção "Checklist de tela") como critério observável nesta fase. Registrado para o revisor decidir a numeração.

### Verificação da F4

- `npm run lint` → exit 0; só warnings preexistentes (`react(set-state-in-effect)` também nas telas tocadas, `only-export-components` em `ListaNav.tsx`).
- `npx tsc -b` → exit 0 (após completar `ICONE_DECISAO` com `contestar`, exigido pelo enum do contrato).
- `npx vitest run src/pages/Dependentes.test.tsx src/pages/Participantes.test.tsx src/pages/Vinculos.test.tsx src/components/PedirVinculo.test.tsx src/components/HistoricoPresencas.test.tsx src/components/layout/AppShell.test.tsx` → **6 arquivos, 45 testes, todos verdes** (rodado de novo depois da correção do `CampoComIcone`).
- `npm run build` → exit 0; aviso de chunk > 500 kB já esperado (F7).

## Fase 5 — Sessões, presença e escalas

Ordem executada conforme o plano: `Sessoes` (+`agenda/PainelAgenda`), `Presenca`, `Escalas` (+ subcomponentes), `MinhasEscalas`, `EquipesEscala`. A fase foi retomada de onde o desenvolvedor anterior parou; o estado encontrado já tinha a estrutura v2 aplicada, faltando conferência visual e o fecho da fase.

### F5.1 Arquivos (todos em `frontend/src/`)

- `pages/Sessoes.tsx` — `PageHeader` (`preTitulo="Sessões e escalas"`, descrição; sem `titulo`, conforme o contrato do `PageHeader`: o `h1` único é do `AppShell`). Conteúdo em `SectionCard` "Sessões" com filtro de EBI (`Select` em `CampoComIcone`), `FormField icone={CalendarIcon}` para "De"/"Até", `TabelaResponsiva` e `PainelAgenda` no fim quando `podeGerenciar`. Correção de layout móvel (ver F5.3).
- `pages/Presenca.tsx` — `PageHeader` com o título da sessão, pré-título "Sessões e escalas" e `StatusBadge` da situação; a contingência (duas cores brutas da v1) virou `Alert variant="warning"` com `role="status"` e ícone `TriangleAlertIcon`, mantendo texto e semântica; "Elegível" virou `StatusBadge estado="elegivel" icone`. Células de pessoa (participante e membro da equipe) usam `CelulaPessoa`, com a matrícula como `detalhe` e `line-through` na presença estornada. Nada da fila offline/API foi tocado.
- `pages/Escalas.tsx` — `PageHeader` (`preTitulo="Sessões e escalas"`), `SectionCard` "Escalas" com filtro de EBI e período, `TabelaResponsiva` de sessões (`StatusBadge` de situação, equipe com contagem de confirmados, ação "Detalhe"/"Montar"), e as seções "Escala da sessão" e "Vagas do EBI". Subcomponentes de apresentação extraídos para `pages/escalas/`.
- `pages/escalas/CartaoDaEscala.tsx` (**novo**) — estado da escala (Previsão/Aprovação, equipe mínima, aviso "Abaixo do mínimo"), estimativa em `FormField`, ações Aprovar/Desfazer (esta com `ConfirmarAcao`), tabela de membros com `CelulaPessoa`/`StatusBadge` e inclusão de pessoa do EBI.
- `pages/escalas/CopiaDeOutraSessao.tsx` (**novo**) — seletor de sessão de origem e "Copiar escala"/"Cancelar" (textos preservados).
- `pages/escalas/VagasDaEscala.tsx` (**novo**) — vagas da escala com "Abrir vaga" e `EmptyState` ilustrado.
- `pages/escalas/VagasDoEbi.tsx` (**novo**) — vagas abertas do EBI (contagem, sem identificar quem se ofereceu).
- `pages/escalas/TrocasPendentes.tsx` (**novo**) — trocas pendentes da sessão.
- `pages/escalas/situacoes.ts` (**novo**) — mapa de situação da escala para rótulo/selo.
- `pages/MinhasEscalas.tsx` — `PageHeader` + `SectionCard` "Minhas escalas" com período (`FormField icone`), itens com função, horário e `StatusBadge` (ex.: "Aguardando aprovação"/"Escalado").
- `pages/EquipesEscala.tsx` — `PageHeader`, `SectionCard` das equipes do EBI e da equipe da coordenadora; colunas de coordenadora e membros com `CelulaPessoa`; `StatusBadge` de vigência; ações "Retirar"/"Incluir" preservadas. A tabela continua em `tr` (o teste usa `.closest('tr')`).
- `components/agenda/PainelAgenda.tsx` — `SectionCard` "Agenda" com `Tabs` "Faixas"/"Exceções", `TabelaResponsiva`, `StatusBadge` "Vigente", `ConfirmarAcao` em Encerrar/Remover e `FormField`/`CampoComIcone` na "Nova faixa". Lógica de faixas/exceções intocada.
- `ferramentas/capturar.mjs` (fora do app) — duas opções novas no harness, ver F5.3.

### F5.2 Ajustes de seletor em testes existentes

Nenhum nesta fase. `Presenca.test.tsx`, `Escalas.test.tsx`, `MinhasEscalas.test.tsx`, `EquipesEscala.test.tsx` e `PainelAgenda.test.tsx` passaram sem alteração (textos e `data-testid` preservados).

### F5.3 Desvios

- **Correção de layout em 375 px (Sessões e Escalas).** As capturas mostraram o cartão e os campos de data saindo da tela: o texto longo do gatilho do `Select` de EBI (`white-space: nowrap` + `line-clamp`) inflava a faixa implícita do grid, porque itens de grid têm `min-width: auto`. Corrigido com `min-w-0` no contêiner do filtro e nos dois `FormField` de data, nas duas telas. Só apresentação; nenhum comportamento ou teste mudou. Capturas refeitas depois do rebuild.
- **`PageHeader` sem `titulo` em Sessões e Escalas.** O contrato do `PageHeader` diz que ele não renderiza `h1` (o `h1` focável é do `AppShell`) e que `titulo` é um `h2` de seção opcional, "sem repetir o nome da tela". Passar só pré-título + descrição é o uso correto; não é omissão.
- **`CelulaPessoa` em Presença e Equipes de escala.** A matrícula deixou de ser coluna própria na lista de presença e virou a linha secundária da célula de pessoa; em Equipes, coordenadora e membros passaram a usar a mesma célula. Não havia teste dependente das colunas antigas.
- **Harness ampliado (fora do app).** `--rolar fim|<px>` (rola a janela antes da captura; a página rola na janela e o `PainelAgenda` fica no fim de Sessões) e `--de AAAA-MM-DD` / `--ate AAAA-MM-DD` (preenchem `#sessoes-de`/`#sessoes-ate` pelo setter nativo do `HTMLInputElement` + eventos `input`/`change`, para o React enxergar). Motivo: no seed só existe **uma** sessão `encerrada` (27/11/2026) e o botão "Presença" só aparece para sessão aberta/encerrada; o período padrão da tela (hoje..+4 semanas) não a alcança.
- **Presença com a rede desligada (M11): não aplicável a este frontend, pendente de decisão do revisor.** O `04-test-plan.md` pede o teste manual offline, mas a presença offline é do aplicativo da fase 3 (ADR-0016); no portal web a contingência é a lista em papel (RNF-03). Não há service worker, IndexedDB nem fila de sincronização em `frontend/src` (busca feita). A tela apenas informa a contingência no `Alert` de aviso. Registrado como não aplicável/pendente, nunca como aprovado.
- **V15, V17 e V20 continuam indefinidos no `04-test-plan.md`** (que define só V1–V14). Usei o checklist de tela do plano (itens 1–9) como critério observável. Registrado para o revisor numerar.

### F5.4 Verificação visual (`depois-v2-f5/`, 34 PNGs)

Estado `expandida`, claro e escuro; 375x812, 768x1024 e 1440x900 por tela:

| Tela | Arquivos |
| --- | --- |
| Sessões | `sessoes-expandida-{375x812,768x1024,1440x900}-{claro,escuro}.png` |
| Agenda (fim de Sessões) | `agenda-expandida-1440x900-{claro,escuro}.png` (`--rolar fim`) |
| Presença | `presenca-expandida-{375x812,768x1024,1440x900}-{claro,escuro}.png` (`--de 2026-11-01 --ate 2026-11-30 --clique "Presença"`) |
| Escalas | `escalas-expandida-{375x812,768x1024,1440x900}-{claro,escuro}.png` |
| Escala da sessão (detalhe) | `escalas-detalhe-expandida-1440x900-claro.png` e `escalas-detalhe-rolado-expandida-{1440x900,375x812}-claro.png` |
| Minhas escalas | `minhas-escalas-expandida-{375x812,768x1024,1440x900}-{claro,escuro}.png` (auxiliar) |
| Equipes de escala | `equipes-de-escala-expandida-{375x812,768x1024,1440x900}-{claro,escuro}.png` (coordenadora) |

Vereditos desta fase (checklist de tela 1–9):

- **Item 1 (`PageHeader`):** comprovado nas seis telas (pré-título, descrição e ações onde há).
- **Item 2 (`SectionCard` com tile):** comprovado — Sessões, Agenda, Escalas, Escala da sessão, Vagas, Minhas escalas e Equipes.
- **Item 3 (tabela com `CelulaPessoa`/`StatusBadge`/menu):** comprovado — presença e membros da escala com avatar de iniciais e selo com ponto; listas com 1–2 ações mantêm botões visíveis, sem menu.
- **Item 4 (formulário com `FormField`/ícone):** comprovado — período de Sessões/Escalas/Minhas escalas, estimativa da escala e "Nova faixa" da agenda.
- **Item 5 (`EmptyState` ilustrado):** comprovado — "Vagas desta escala" e "Vagas do EBI" no detalhe da escala.
- **Item 7 (sem cor bruta):** comprovado nas telas da fase — contingência da presença virou `Alert warning` e "Elegível" virou `StatusBadge` (o `rg` transversal fica na F7.1).
- **Item 8 (claro, escuro, 375 e 1440):** conferido nas 34 capturas; o único defeito encontrado (overflow em 375) foi corrigido e reconferido.
- **M5 (alvos ≥ 44 px no celular):** comprovado visualmente nas capturas de 375 px (botões "Detalhe"/"Montar", "Presença", "Retirar", abas da agenda).
- **M9 (ações destrutivas com `ConfirmarAcao`):** comprovado — "Desfazer escala", "Encerrar"/"Remover" faixa seguem com confirmação e textos originais.

### Verificação da F5

- `npx oxlint` nos arquivos da fase (`Sessoes`, `Escalas`, `Presenca`, `MinhasEscalas`, `EquipesEscala`, `pages/escalas`, `components/agenda`) → exit 0; só os warnings preexistentes `react(set-state-in-effect)` (PainelAgenda:102, Sessoes:127, Presenca:114 e :137).
- `npx tsc -b` → exit 0 (rodado antes e depois da correção de layout).
- `npx vitest run src/pages/Escalas.test.tsx src/pages/MinhasEscalas.test.tsx src/pages/Presenca.test.tsx src/pages/EquipesEscala.test.tsx` → **4 arquivos, 55 testes, verdes**; `npx vitest run src/components/agenda/PainelAgenda.test.tsx` → **1 arquivo, 1 teste, verde**. (Não existe `Sessoes.test.tsx`.)
- `npm run build` → exit 0; aviso de chunk > 500 kB já esperado (F7).
- **`npm test` (suíte completa) não foi rodado nesta fase** por regra do orquestrador (só testes direcionados). Fica para a F7/F8, se o orquestrador autorizar.

## Fase 6 — Administração e conta

### F6.1 Arquivos (todos em `frontend/src/`)

- `pages/Relatorios.tsx` — `PageHeader` (`preTitulo="Administração"`, ação "Exportar CSV"); `SectionCard` "Período" (`icone={CalendarRangeIcon} tom="admin"`) com os dois `FormField icone={CalendarIcon}` de data em grade de 2 colunas e o "Aplicar período" em `RodapeAcoes`; `SectionCard` do relatório (`icone={ChartColumnIcon} tom="admin"`) com os três grupos de indicadores em `StatCard` (título de grupo em `h3`, grade `gap-3 sm:grid-cols-2 lg:grid-cols-4`, `carregando` durante a busca) e a tabela crua `Table` + `EstadoTabela` preservada como fonte de verdade (rolagem horizontal pela `table-container` acessível do `ui/table`); trilha de unidades e rodapé "Fuso considerado…"/"Relatório gerado…" mantidos.
- `pages/relatorios/indicadores.ts` — `icone?: LucideIcon` em `ItemIndicador` (só apresentação; nenhum valor mudou).
- `pages/Equipe.tsx` — `PageHeader` (`preTitulo="Administração"`), três `SectionCard` `tom="admin"`, `CelulaPessoa` nas listas de pessoas, `StatusBadge` de situação, ícones nos campos do convite e envio em `RodapeAcoes className="sm:col-span-2" carregando={enviando}`; `ConfirmarAcao` de revogar preservado.
- `pages/Auditoria.tsx` — `PageHeader` com `preTitulo="Administração"` nos dois ramos (403 e principal), `SectionCard` "Eventos" (`icone={ScrollTextIcon} tom="admin"`), `FormField` com ícone nos filtros; tabela/`TabelaResponsiva` e paginação intactas.
- `pages/MeuPerfil.tsx` — `PageHeader` (`preTitulo="Minha conta"`) com `data-testid="perfil-nome"` e os `Badge` de papel; conteúdo em duas colunas (`DadosForm` + `SenhaForm`) e `SegurancaMfa` em largura total (`md:col-span-2`), na ordem Dados, Senha, Segurança.
- `pages/perfil/DadosForm.tsx` — `SectionCard tom="conta"`, `FormField` com `MailIcon`/`UserIcon`, `role="status"`/`role="alert"` no retorno e `RodapeAcoes carregando={enviando}`.
- `pages/perfil/SenhaForm.tsx` — `SectionCard tom="conta"`, ícones `KeyRoundIcon`/`LockIcon`, `role="alert"` no erro, `RodapeAcoes`.
- `pages/perfil/SegurancaMfa.tsx` — `SectionCard tom="conta"` (`icone={ShieldCheckIcon}`) com `StatusBadge` "Ativo"/"Inativo" no título; `FormField icone={KeyRoundIcon}` do código; inscrição/validação em `RodapeAcoes carregando`; renovação por `ConfirmarAcao` e `reiniciar()` + `inscrever()` (mesma chamada de antes).
- `pages/Dispositivos.tsx` — `PageHeader` (`preTitulo="Minha conta"`), `SectionCard` (`icone={MonitorSmartphoneIcon} tom="conta"`), `TabelaResponsiva` com "Revogar" em `ConfirmarAcao`.
- `pages/Privacidade.tsx` — `PageHeader` (`preTitulo="Minha conta"`), três `SectionCard` `tom="conta"`, termo em texto, consentimento com `ConfirmarAcao` na revogação, solicitação com `Select` em `CampoComIcone`, `Textarea` e `RodapeAcoes carregando`; `role="alert"` preservado.
- `pages/Relatorios.test.tsx` — um ajuste de seletor (F6.2).
- `ferramentas/capturar.mjs` (fora do app) — navegação pelo menu da conta, ver F6.3.

### F6.2 Ajustes de seletor em testes existentes (cada um registrado)

1. `pages/Relatorios.test.tsx` (teste "mostra os tres indicadores da cobertura da escala (M-06)"):
   - antes: `within(bloco).getAllByRole('term').map((t) => t.textContent)` comparado com os três rótulos.
   - depois: três `getByText` dos mesmos rótulos dentro de `bloco` ("Escalas confirmadas", "Coberturas abaixo do mínimo", "Trocas pendentes"), mantendo as asserções seguintes (`heading`/`parentElement`, "66,7" e "—").
   - motivo: o `StatCard` não renderiza `<dl>/<dt>` (a `<dl>` da v1 foi substituída pela grade de cartões); os rótulos continuam presentes com o mesmo texto.

### F6.3 Desvios

- **Sem `Sparkline` em Relatórios.** O plano condiciona o uso a "série real"; a API do relatório devolve um retrato por período (sem série), então nenhum gráfico foi acrescentado. A tabela continua fonte de verdade.
- **KPIs em `StatCard`, não em `<dl>`.** O agrupamento por período/data/cobertura foi mantido com `h3` de grupo + grade responsiva; é o mesmo dado, com a forma do `StatCard` (tile de ícone no topo à direita, valor `tabular-nums`, "—" quando suprimido).
- **"Aplicar período" saiu da grade de campos.** Na primeira captura o botão ocupava a terceira coluna de um `sm:grid-cols-3` e parecia um campo largo; passou para `RodapeAcoes` sob uma grade de 2 colunas com as datas. Só apresentação (o `onSubmit` é o mesmo).
- **Renovação de MFA por `ConfirmarAcao`.** A v1 usava um `Dialog` inline; agora é o `ConfirmarAcao` padrão, com "Renovar MFA?" / "Renovar" e o cancelar do componente ("Voltar"). A chamada (`reiniciar()` + `inscrever()`) e os textos de estado são os mesmos.
- **Harness ampliado (fora do app).** `capturar.mjs` ganhou `navegarConta`: Meu perfil, Dispositivos e Privacidade vivem no menu da conta, não em `nav[aria-label="Navegação principal"]`. Quando o rótulo não está na navegação, o harness abre o gatilho visível `button[aria-haspopup="menu"]` com clique real (`ElementHandle.click()` — o Radix abre no `pointerdown`; `.click()` sintético falha), espera `[role="menu"] [role="menuitem"]` e clica no item de texto exato. Como "Editar perfil" não é o título da tela ("Meu perfil"), a confirmação por `document.title` é pulada nesse caminho.
- **V15, V17 e V20 continuam indefinidos no `04-test-plan.md`** (define apenas V1–V14). Uso o checklist de tela do plano (itens 1–9) como critério observável, como nas fases anteriores; V14 (`rg` de cores brutas) fica para a F7.1.

### F6.4 Verificação visual (`depois-v2-f6/`, 43 PNGs)

Estado `expandida`, claro e escuro; 375x812, 768x1024 e 1440x900 por tela (6 arquivos cada), mais recortes rolados onde a tela passa de uma dobra:

| Tela | Persona | Arquivos |
| --- | --- | --- |
| Equipe | `igreja@ebi.test` (adm_igreja) | `equipe-expandida-{375x812,768x1024,1440x900}-{claro,escuro}.png` + `equipe-rolado-expandida-{1440x900,375x812}-claro.png` |
| Relatórios | `chefe@ebi.test` com `--atuando papel=coordenadora_chefe;escopo=ebi:01m87428304e9fmf2d8xkbrabe` | `relatorios-expandida-*` (6) + `relatorios-rolado-expandida-{1440x900-claro,1440x900-escuro,375x812-claro}.png` |
| Auditoria | `setor@ebi.test` (adm_setor) | `auditoria-expandida-*` (6) |
| Meu perfil | `chefe@ebi.test` (`--tela "Editar perfil" --prefixo "meu-perfil"`) | `meu-perfil-expandida-*` (6) |
| Dispositivos | `chefe@ebi.test` | `dispositivos-expandida-*` (6) |
| Privacidade | `chefe@ebi.test` | `privacidade-expandida-*` (6) + `privacidade-rolado-expandida-{1440x900,375x812}-claro.png` |

Vereditos desta fase (checklist de tela 1–9):

- **Item 1 (`PageHeader`):** comprovado nas seis telas (pré-título "Administração" ou "Minha conta", descrição e ação onde há — "Exportar CSV" em Relatórios, papéis em Meu perfil).
- **Item 2 (`SectionCard` com tile):** comprovado — Período e Relatório (Relatórios), três seções da Equipe, Eventos (Auditoria), Dados/Senha/Segurança, Dispositivos e as três seções de Privacidade.
- **Item 3 (tabela/pessoas/selos):** comprovado — Equipe com `CelulaPessoa` e selos; Auditoria e Dispositivos com `TabelaResponsiva` (cartões em 375 px); o relatório mantém a tabela crua por ser fonte de verdade e rola dentro da região acessível, sem estourar a página.
- **Item 4 (formulário com `FormField`/ícone e `RodapeAcoes`):** comprovado — período do relatório, filtros da Auditoria, convite da Equipe, Dados/Senha/MFA e solicitação de Privacidade.
- **Item 5 (`EmptyState` ilustrado):** comprovado no vazio "Convites pendentes" da Equipe (ilustrado em 375 px; no desktop, cabeçalho + `EstadoTabela`, padrão já usado nas fases anteriores). O esqueleto com a forma do conteúdo é o `carregando` dos KPIs do relatório.
- **Item 6 (ícones do mapa central):** comprovado — todos os ícones das telas vêm de `lucide-react`/`layout/icones.ts`, sem SVG solto.
- **Item 7 (sem cor bruta):** conferido nas telas da fase; o `rg` transversal é a F7.1.
- **Item 8 (claro, escuro, 375 e 1440):** conferido nas 43 capturas; nenhum estouro horizontal em 375 px e os dois temas consistentes.
- **Item 9 (testes da tela verdes):** comprovado — ver verificação abaixo.

Observações das capturas (sem mudança de código):
- O KPI do relatório segue a mesma forma do Início (tile 40 px no topo à direita, rótulo em cima à esquerda, valor embaixo à esquerda), o que mantém a leitura entre as duas telas.
- No celular a última coluna do relatório ("Igrejas com EBI a…") fica cortada na borda do cartão de propósito: a tabela rola horizontalmente dentro do contêiner com `role="region"`, e o aviso "Deslize a tabela para o lado…" aparece acima dela.
- O relatório de exemplo tem dado real do seed (3 unidades, 66,7% de cobertura); "—" aparece nos indicadores suprimidos pela regra de mínimo, como esperado.

### Verificação da F6

- `npx tsc -b` → exit 0 (rodado depois de cada bloco de edição e no fecho).
- `npx oxlint` nos arquivos da fase → exit 0; só os warnings preexistentes `react(set-state-in-effect)` (Auditoria:79, Dispositivos:43, Equipe:76, Privacidade:74), nenhum novo.
- `npx vitest run src/pages/Relatorios.test.tsx src/pages/RelatoriosFluxos.test.tsx` → **2 arquivos, 10 testes, verdes** (rodado de novo depois do ajuste do formulário); rodada da fase com os testes das telas de conta → **4 arquivos, 42 testes, verdes**.
- `npm run build` → exit 0; chunk principal 720,62 kB (aviso > 500 kB já esperado; ver F7.5).
- Capturas refeitas depois de cada correção de layout (Relatórios e as demais telas têm os 6 arquivos finais na tabela acima).

## Fase 7 — Transversal

### F7.1 V14 — nenhuma cor bruta nas telas

Busca do `04-test-plan.md` (linha 30), sobre `frontend/src`, incluindo a forma com opacidade:

```
rg -n "(bg|text|border|ring|fill|stroke|from|to|via)-(white|black|red|green|blue|amber|yellow|orange|gray|slate|zinc|neutral|stone|emerald|teal|sky|indigo|violet|purple|pink|rose)(-[0-9]+)?(/[0-9]+)?|#[0-9a-fA-F]{3,8}" frontend/src --glob "*.tsx" --glob "!*.test.tsx"
```

Resultado: **duas ocorrências**, as duas previstas no plano e ambas véu de sobreposição de primitivo:

- `components/ui/dialog.tsx:42` — `bg-black/50` no `DialogOverlay`;
- `components/ui/sheet.tsx:38` — `bg-black/50` no overlay da gaveta.

Nenhum hexadecimal, `rgb(`/`hsl(` ou classe de paleta do Tailwind nas telas. A primeira busca que rodei (sem o sufixo `(/[0-9]+)?`) voltou vazia e escondia justamente os dois `bg-black/50`; a forma com `/opacidade` é a que vale. Fora de token só o preto translúcido dos dois scrims, que é o próprio desenho do componente.

### F7.2 Tema escuro (M4) e C4 medido

Conferi as **27 capturas 1440x900 em tema escuro** (26 telas distintas; `relatorios-rolado` é o recorte rolado de Relatórios):

| Fase | Telas |
| --- | --- |
| f3 (8) | `login-inicial`, `login-totp`, `login-erro`, `inicio-chefe`, `inicio-coordenadora`, `inicio-auxiliar`, `inicio-responsavel`, `inicio-super` |
| f4 (6) | `participantes`, `meus-dependentes`, `cadastro-assistido`, `excecao-inclusiva`, `mesclagem`, `vinculos` |
| f5 (6) | `sessoes`, `presenca`, `escalas`, `minhas-escalas`, `equipes-de-escala`, `agenda` |
| f6 (7) | `equipe`, `relatorios`, `relatorios-rolado`, `auditoria`, `meu-perfil`, `dispositivos`, `privacidade` |

**Veredito M4: aprovado.** Barra índigo-escura com texto claro, cartões `#1b1a2a`, primário lavanda, ouro com texto escuro, bordas e sombras visíveis, nenhum texto ilegível e nenhum controle "claro" sobrando. O que parecia defeito — o botão primário do escuro amostrado em `#8f8bd2`/`#837fc1` — é o **degradê** de `.dark .degrade-primario` (extremos `#a9a4f7` → `#8b86cb`): a caixa amostrada pegava a metade de baixo do botão, não um controle fora do tema.

**C4 — contraste de composições, medido nos PNGs** (amostragem de pixels, não só os tokens do teste):

| Composição | Claro | Escuro |
| --- | --- | --- |
| Rótulo de grupo da barra | `#aeabdc` em `#292672` = **5,98:1** | `#9d9ac8` em `#15132c` = **6,79:1** |
| Item ativo da barra | `#e9e8fb` em `#3a3880` = **8,46:1** | `#e9e8fb` em `#2a2848` = **11,63:1** |
| Rodapé da barra | `#e9e8fb` em `#1c1a52` = **13,19:1** | `#e9e8fb` em `#0d0c1d` = **16,00:1** |
| Texto do hero (topo do gradiente) | `#1c1b2e` em `#fefeff` = **16,73:1** | `#ecebf5` em `#1c1b2d` = **14,28:1** |
| KPI ouro | `#6a3900` em `#fef3c7` = **8,58:1** | `#f7d488` em `#33280c` = **10,16:1** |
| Ícone do item ativo sobre tile ouro | `#2a2777` em `#e8b84a` = **6,88:1** | `#16142e` em `#e8b84a` = **9,70:1** |
| Texto secundário | `#5b586b` em `#ffffff` = **6,88:1** | `#a8a5bc` em `#1b1a2a` = **7,15:1** |
| Botão outline "Detalhe" | `#1c1b2e` em `#f4f5fb` = **15,66:1** | `#ecebf5` em `#343345` = **10,42:1** |
| Selo `outline` ("Abaixo do mínimo", "Sem escala") | **16,86:1** | **14,47:1** |
| Botão primário (texto sobre o gradiente) | `#4847a5` + branco ≈ **7,7:1** | pior caso `#12111c` em `#8b86cb` = **5,14:1** |
| Selo `success` | `#296340` em `#e7f5ec` ≈ **6,3:1** | `#97d4ab` em `#12281c` ≈ **9,2:1** |
| Selo `warning` | `#6b3a00` em `#fef3c7` = **8,46:1** | `#f7d488` em `#33280c` = **10,16:1** |

Todos ≥ 4,5:1 para texto (e ≥ 3:1 para não textual). O par mais apertado é o texto escuro sobre a base do degradê primário no escuro (5,14:1), e ainda passa. Isso cobre a ressalva do `04-test-plan.md:163` (o teste automatizado lê tokens, não composições); a conferência independente continua com o super-testador (C4).

### F7.3 Acessibilidade (estrutura, M1–M3 e M12)

- **Um `h1` por tela:** `AppShell.tsx:116` renderiza `<h1 ref={tituloRef} tabIndex={-1} className="sr-only">`, focado a cada troca de tela; as telas usam o `h2` do `PageHeader`.
- **"Pular para o conteúdo"** → `#conteudo` (o `main`), primeiro item da tabulação (`AppShell.test.tsx:122-126`).
- **Diálogos nomeados:** os oito arquivos que usam `DialogContent` também têm `DialogTitle` (`Presenca`, `Sessoes`, `Vinculos`, `HistoricoPresencas`, `CorrigirParticipante`, `ui/command`, `ui/dialog`, `ConfirmarAcao`); a gaveta tem `SheetTitle` "Menu de navegação" e `SheetDescription` (`Cabecalho.tsx:177-180`), além do `SheetTitle` sr-only do `AppShell.tsx:83`.
- **Regiões de tabela com nome único:** `TabelaResponsiva.rotulo` vira o `aria-label` da `table-container`; onde há duas tabelas na mesma tela os nomes diferem — Equipe ("Usuários do escopo", "Convites pendentes"), Equipes de escala ("Equipes do EBI", "Membros da equipe"), Presença ("Presentes na sessão", "Presença da equipe"). O padrão é "Tabela com rolagem horizontal".
- **Foco não escondido pelo rodapé fixo:** `scroll-padding-bottom: 5.5rem` em `index.css:396`, ao lado do `scroll-padding-top: var(--header-height)` (linha 393) — WCAG 2.4.11 para o `RodapeAcoes` fixo.
- **Movimento reduzido (M3):** bloco `@media (prefers-reduced-motion: reduce)` em `index.css:487-499` desliga `.animar-entrada`, `.transicao-grupo` e as transições.
- **`theme-color` (M12):** duas metas em `index.html:8-17` (claro e escuro) e o script que troca a meta junto do tema (`data-tema`).
- **Gatilhos só de ícone com nome acessível:** "Abrir menu de navegação", "Buscar", "Atuando como: contexto de atuação" e "Menu da conta de {nome}" (`MenuConta.tsx:79`).
- **Alvos:** 36 px nos itens da barra (≥ 24 px da WCAG 2.5.8) e 44 px na gaveta e no celular.

**Pendentes (exigem navegador real, não jsdom):** M1 (Tab e anel de foco por toda a casca, `Esc` devolvendo o foco), M2 (foco preso na gaveta), M6 (zoom 200%) e M11 (presença offline ponta a ponta). Nada no diff toca `lib/offline` nem as chamadas de presença (G3), então M11 é não regressão por construção — mas a verificação fica para o testador.

### F7.4 T28 — axe

`jest-axe` e `@types/jest-axe` em devDependencies; `expect.extend(toHaveNoViolations)` em `src/teste/setup.ts`, então o matcher vale sem importação por teste. Rodada direcionada: `npx vitest run` em 11 arquivos (`AppShell`, `PaletaComandos`, `Inicio`, `Login`, `Dependentes`, `Participantes`, `MinhasEscalas`, `EquipesEscala`, `Relatorios`, `MeuPerfil` e `teste/contraste`) → **192 testes verdes**, sem violação séria ou crítica. Nenhuma dependência nova além de `cmdk` e `jest-axe`.

### F7.5 Limpeza e peso

- Classes CSS próprias, todas em uso, nenhuma órfã: `.rolagem-discreta` (2), `.degrade-barra` (2), `.degrade-primario` (1), `.animar-entrada` (1), `.transicao-grupo` (1).
- Componentes: todo `components/ui/*` é importado, exceto `ui/separator.tsx`, que veio do commit anterior da biblioteca (`42ae8e0`), não desta frente; fica como peça de biblioteca.
- Fontes: Lexend 39.680 B + Source Sans 3 28.872 B = **68.552 B**, ambas locais. G7: `rg "https?://(fonts|cdn|unpkg|jsdelivr)"` em `*.html`/`*.css` → zero; nenhuma requisição externa.
- Peso contra a v1 (`gzip -9` dos arquivos emitidos):

| | v2 | v1 | Δ |
| --- | --- | --- | --- |
| JS | 721,10 kB / **208.593 B** | 647,14 kB / 185.654 B | +73,96 kB / +22.939 B |
| CSS | 77,82 kB / **13.707 B** | 51,58 kB / 9.406 B | +26,24 kB / +4.301 B |
| Fontes | 68.552 B | — (fonte do sistema) | +68.552 B |

O relatório do Vite imprime outro arredondamento de gzip (211,35 kB e 13,89 kB) porque comprime em memória; os números acima são `gzip -9` dos arquivos emitidos e são os que a ADR-0036 usa. O aviso "chunk > 500 kB" continua e está no backlog da ADR (code splitting).

### F7.6 ADR-0036 e textos propostos

- `docs/06-arquitetura/decisoes/ADR-0036-identidade-visual-e-design-system.md` reescrita como "ADR-0036 — Redesign estrutural da interface (casca, navegação, composição) sobre shadcn/Tailwind": contexto E1–E11, alternativas A–D (D escolhida), decisões 1–8, consequências e backlog a–g. O nome do arquivo foi mantido para não quebrar o link do índice.
- `docs/CHANGELOG.md`, `docs/06-arquitetura/decisoes/README.md` e as páginas do wiki **não foram editados** (protegidos). Os textos prontos estão na seção "Texto para aplicar depois do commit da outra frente", no fim deste arquivo. O plano (F7.6) permitia editar as páginas não protegidas do wiki; a regra vinculante do orquestrador mandou estacionar todo texto de wiki, então nenhuma foi tocada.

### F7.7 Builds e linha de base

- `npm run build` → exit 0. `backend/public/spa/index.html` referencia `/spa/assets/index-CDXyd7FA.js` e `/spa/assets/index-DBbPhU-5.css` (base `/spa/`).
- `VITE_OUT_DIR=dist npm run build` → exit 0. `frontend/dist/index.html` referencia `/assets/...` (base `/`). Os dois diretórios são ignorados pelo git (`/backend/public/spa/` e `frontend/dist`).
- `npx oxlint` → exit 0, só warnings preexistentes: `react(only-export-components)` em `ListaNav.tsx` (linhas 260, 265, 281 e 305) e `react(set-state-in-effect)` em `Inicio.tsx:44`, `Sessoes.tsx:127`, `Presenca.tsx:114` e `:137`. `npx tsc -b` → exit 0.
- **Protegidos intactos:** `git diff --stat -- docs/CHANGELOG.md docs/06-arquitetura/decisoes/README.md docs/wiki` continua **38 arquivos, 40 inserções, 11 remoções**, com os mesmos 38 caminhos da F0. Conferência complementar: **nenhum** dos 38 arquivos tem data de modificação posterior a 15/12/2026 16:23 (a mais recente é `29-pedir-vinculo.png`, 16:23:58) — ou seja, nenhuma gravação desta frente (que começou em 16/12) nesses caminhos. O hash do diff combinado registrado na F0 (`36d146e1…`) não se reproduz hoje com o mesmo comando (`git diff | git hash-object --stdin` dá `59585dcb…`, `sha1sum` dá `e66a608b…`); como os arquivos não mudaram (mtime e stat iguais), a diferença está no pipeline de hash usado na F0 (encoding/line ending da captura), não no conteúdo. A verificação válida é stat + ausência de escrita.
- G8: nenhum commit, branch ou push desta frente. G9: as chaves de armazenamento são `ebi.token` e `ebi.escopo` (session, existentes), `ebi.tema` (existente) e `ebi.nav` (nova, só estado de interface).
- **G2 (auditoria do diff de testes):** 9 arquivos `*.test.*` alterados, **31 linhas de `expect(` acrescentadas e 2 removidas**, ambas por mudança de marcação, nenhuma asserção de regra de negócio perdida:
  - `Relatorios.test.tsx` — o bloco "Cobertura da escala" deixou de ser `<dl>` com `<dt role="term">` e virou grade de `StatCard`; a asserção `getAllByRole('term')…toEqual([...])` foi trocada por três `getByText` com os mesmos rótulos ("Sessões previstas", "Sessões com equipe mínima", "Cobertura da escala (%)"), e o `getByText('66,7')` continua. Única perda real: a ordem dos rótulos não é mais verificada — não há semântica de ordem em cartões.
  - `MinhasEscalas.test.tsx` — a checagem do conflito ficou **mais forte**, não mais fraca: antes procurava o texto solto na tela, agora localiza o `li` que contém o botão "Confirmar" e exige o conflito dentro dele (`within(li)`), amarrando o aviso à escala certa.
  - As demais alterações são só aditivas: testes de `jest-axe`, abertura de grupos na `ListaNav`, tabela→cartões e rótulos de tabela; cada ajuste de seletor das fases F2–F6 está registrado na seção da respectiva fase.
- G3 (contrato de API): `frontend/src/lib/api.ts` e `frontend/src/lib/offline*` sem diff; nenhuma chamada, payload ou rota mudou.
- G4 (`itensVisiveis`): os testes da `ListaNav` foram ampliados (113 linhas) e passam, cobrindo papel, escopo e união de papéis.
- **G1 (suíte completa) fica pendente:** o orquestrador proibiu `npm test`; roda no testador.

### Observações da F7 (sem mudança de código)

- A trilha mostra "Participantes > Participantes" quando a tela é a lista de participantes (grupo e item têm o mesmo nome). É legível; renomear o item mudaria texto de navegação, fora do escopo desta frente.
- No login, o anel de foco aparece no primeiro campo já na abertura (autofocus) — comportamento esperado de teclado.
- Relatórios com `chefe@` mostra zeros (o período padrão daquela persona não tem sessões no seed) e Dispositivos lista as sessões do harness com o nome do cliente ("node"). São dados de demonstração, não defeito.
- Em 1440 px a última coluna das tabelas largas é cortada pela borda da região rolável de propósito; no celular o aviso "Deslize a tabela para o lado…" aparece acima dela.

## Fase 8 — Imagens do wiki (`wiki-v2/`)

### F8.1 Formato e desvio

**Desvio registrado:** o plano pedia "mesma resolução das atuais". As imagens atuais não têm resolução única (1231x870, 1280x800, 1216x870). Padronizei as 30 em **1440x900, tema claro, menu expandido** — a maior resolução em uso e a que mostra a casca completa sem cortes. Os nomes são exatamente os que as páginas do wiki referenciam, então a aplicação é cópia com o mesmo nome.

### F8.2 Origem de cada arquivo

21 reaproveitadas das capturas das fases (mesmo SHA-256, conferido arquivo a arquivo) e 9 novas em `wiki-v2-bruto/` (pasta intermediária, não é entrega):

| Arquivo em `wiki-v2/` | Origem | Tela / persona |
| --- | --- | --- |
| `01-login.png` | f3 `login-inicial-1440x900-claro` | Login |
| `01b-mfa.png` | f3 `login-totp-1440x900-claro` | Verificação em duas etapas |
| `02-inicio-chefe.png` | f3 `inicio-chefe-expandida` | Início, `chefe@` |
| `03-sessoes-chefe.png` | f5 `sessoes-expandida` | Sessões, `chefe@` |
| `04-escalas-chefe.png` | f5 `escalas-expandida` | Escalas, `chefe@` |
| `04b-escalas-chefe-detalhe.png` | f5 `escalas-detalhe-rolado-expandida` | Escala da sessão (rolada) |
| `05-equipes-chefe.png` | f5 `equipes-de-escala-expandida` | Equipes de escala, coordenação |
| `07-participantes-chefe.png` | f4 `participantes-expandida` | Participantes, `chefe@` |
| `08-perfil-chefe.png` | f6 `meu-perfil-expandida` | Meu perfil, `chefe@` |
| `09-inicio-coordenadora.png` | f3 `inicio-coordenadora-expandida` | Início, `coordenadora2@` |
| `10-inicio-auxiliar.png` | f3 `inicio-auxiliar-expandida` | Início, `auxiliar@` |
| `11-inicio-responsavel.png` | f3 `inicio-responsavel-expandida` | Início, `responsavel@` |
| `12-minhas-escalas-auxiliar.png` | f5 `minhas-escalas-expandida` | Minhas escalas, `auxiliar@` |
| `13-dependentes-responsavel.png` | **nova** | Meus dependentes, `responsavel@` |
| `14-inicio-igreja.png` | **nova** | Início, `igreja@` |
| `15-relatorios-igreja.png` | **nova** | Relatórios, `igreja@` |
| `16-equipe-igreja.png` | f6 `equipe-expandida` | Equipe, `igreja@` |
| `17-inicio-super.png` | f3 `inicio-super-expandida` | Início, `super@` |
| `18-auditoria-super.png` | **nova** | Auditoria, `super@` |
| `19-inicio-setor.png` | **nova** | Início, `setor@` |
| `20-inicio-regional.png` | **nova** | Início, `regional@` |
| `21-cadastro-assistido.png` | f4 `cadastro-assistido-expandida` | Cadastro assistido |
| `22-excecao.png` | f4 `excecao-inclusiva-expandida` | Exceção inclusiva |
| `23-vinculos.png` | f4 `vinculos-expandida` | Vínculos |
| `24-mesclagem.png` | f4 `mesclagem-expandida` | Mesclagem |
| `25-relatorios-chefe.png` | f6 `relatorios-expandida` | Relatórios, `chefe@` |
| `26-privacidade.png` | **nova** | Privacidade, `responsavel@` |
| `27-dispositivos.png` | f6 `dispositivos-expandida` | Dispositivos, `chefe@` |
| `28-contingencia-lote.png` | **nova** | Presença, contingência em lote |
| `29-pedir-vinculo.png` | **nova** | Vínculos, aba "Pedir vínculo", `responsavel@` |

Não há `06-…` nem `11-…auxiliar2` na pasta nova porque nenhuma página referencia esses dois arquivos antigos (ver F8.5).

### F8.3 Receita das 9 capturas novas

Todas com `--modo capturar --temas claro --tamanhos 1440x900`, saída em `wiki-v2-bruto/` e prefixo indicado; o resto do comando é o padrão do harness.

| Prefixo | `--email` | `--tela` / `--clique` |
| --- | --- | --- |
| `dependentes-responsavel` | `responsavel@ebi.test` | `Meus dependentes` |
| `inicio-igreja` | `igreja@ebi.test` | `Início` |
| `relatorios-igreja` | `igreja@ebi.test` | `Relatórios` |
| `super-auditoria` | `super@ebi.test` | `Auditoria` |
| `inicio-setor` | `setor@ebi.test` | `Início` |
| `inicio-regional` | `regional@ebi.test` | `Início` |
| `privacidade-responsavel` | `responsavel@ebi.test` | `Privacidade` (pelo menu da conta) |
| `contingencia` | `chefe@ebi.test` com `--atuando papel=coordenadora_chefe;escopo=ebi:01m87428304e9fmf2d8xkbrabe` | `Presença`, clique que abre a lista em papel |
| `vinculos-solicitar` | `responsavel@ebi.test` | `Vínculos`, clique na aba "Pedir vínculo" |

Ajuste no harness (`ferramentas/capturar.mjs`, fora do app): depois de aplicar os cliques, o elemento ativo recebe `blur()` antes da captura. Sem isso, a imagem `29-pedir-vinculo` saía com o anel de foco no botão que o harness tinha acabado de apertar — marca de interação do robô, não do produto.

### F8.4 Conferência e limitações de conteúdo

As 30 imagens foram abertas e conferidas: casca completa (barra, cabeçalho, conteúdo), tema claro, sem corte, sem sobreposição e sem estado de carregamento.

**C9 (privacidade):** só dados de demonstração do seed — e-mails `@ebi.test`, nomes fictícios de crianças do seeder, nenhum dado real. `docs/wiki/images/` **não recebeu gravação desta frente** (verificado por `git status`).

Limitações de conteúdo, herdadas do seed e do harness:

- `25-relatorios-chefe`: indicadores zerados (o período padrão daquela persona não tem sessões no seed).
- `27-dispositivos`: oito sessões com o cliente "node", criadas pelo próprio harness.
- `28-contingencia-lote`: formulário aberto com motivo vazio e nenhuma linha selecionada — o harness não digita nem marca caixas.
- `07-participantes-chefe`: busca vazia com o formulário de cadastro aberto, como na imagem antiga.
- `02`, `03`, `04`, `04b`, `05`, `25`: usam a persona de coordenadora chefe, que é o que a numeração "chefe" das imagens antigas já representava.

### F8.5 Aplicação (passo manual, depois do commit da outra frente)

1. Copiar `docs/esteira/2026-12-15-redesign-visual-interface/wiki-v2/*.png` sobre `docs/wiki/images/`, mantendo os nomes (sobrescreve as 30 imagens referenciadas).
2. Apagar, individualmente, as duas sobras que nenhuma página referencia: `docs/wiki/images/06-minhas-escalas-chefe.png` e `docs/wiki/images/11-minhas-escalas-auxiliar2.png`.
3. `docs/wiki/images/arquivo.png` **não** é imagem de tela: é o exemplo de sintaxe citado em `Manutencao-do-wiki.md:57` e fica.
4. `wiki-v2-bruto/` pode ser apagada depois da cópia; é saída intermediária do harness.

## Texto para aplicar depois do commit da outra frente

Nada abaixo foi gravado: `docs/CHANGELOG.md`, `docs/06-arquitetura/decisoes/README.md` e `docs/wiki/**` estão protegidos pela outra frente. Aplicar depois que ela commitar.

### 1. `docs/CHANGELOG.md` — substituir a seção 2.24 (linhas 5 a 17)

O texto atual descreve a v1 (só cores). Substituir o bloco inteiro por:

```markdown
## 2.24 — em desenvolvimento (15/12/2026)

Redesign estrutural da interface, sem mudança de comportamento, API ou regra de negócio (ADR-0036).

- **Identidade e design system (ADR-0036):** paleta índigo profundo com ouro discreto, Lexend (títulos) e Source Sans 3 (corpo) empacotadas localmente, tokens de cor, tipografia e medida em `index.css` para claro e escuro, e o símbolo do EBI em `Marca.tsx`. Nenhuma tela usa cor bruta: trocar a paleta é editar os tokens.
- **Casca e navegação:** barra lateral índigo fixa no desktop (com grupos recolhíveis, modo rail e persistência em `ebi.nav`) e gaveta no celular e no tablet; cabeçalho com o título da tela, a busca e o seletor de contexto de atuação; paleta de comandos em Ctrl K / ⌘ K; menu da conta no rodapé da barra (no celular, no cabeçalho) com Meu perfil, Dispositivos, Privacidade e "Sair" destrutivo. Link "Pular para o conteúdo", foco visível e alvos de 44 px no toque.
- **Composição das telas:** um conjunto único de peças — cabeçalho de página, cartão de seção com ícone, cartão de número, selo de situação, campo com rótulo e ajuda, rodapé de ações fixo, confirmação de ação, célula de pessoa, estado vazio ilustrado e tabela que vira cartões no celular — aplicado em Início, Sessões, Presença, Escalas, Minhas escalas, Equipes de escala, Agenda, Participantes, Meus dependentes, Cadastro assistido, Exceção inclusiva, Mesclagem, Vínculos, Equipe, Relatórios, Auditoria, Meu perfil, Dispositivos e Privacidade.
- **Login e aceite de convite:** layout de marca em duas colunas, campos com rótulo e ajuda, botão mostrar/ocultar senha e botões com estado de carregamento; ids, textos e o fluxo de verificação em duas etapas continuam os mesmos.
- **Início:** saudação com os papéis, aniversários e pendências de escala em cartões de número (mesmos `data-testid`), atalhos como cartões interativos e alerta de segurança destacado.
- **Acessibilidade conferida:** varredura com axe nas telas cobertas pelos testes (casca nos dois modos, paleta de comandos, login, Início e duas telas por módulo), sem violação séria ou crítica; contraste das composições medido nas capturas em claro e escuro (28 pares, todos ≥ 4,5:1 para texto) e ordem de tabulação iniciando no link "Pular para o conteúdo". O aceite de convite não é alcançável sem token válido e fica para a conferência manual.
- **Wiki:** as imagens das páginas foram recapturadas com os dados de demonstração, em 1440x900 e mantendo nomes e numeração.
```

### 2. `docs/06-arquitetura/decisoes/README.md` — linha 71

De:

```markdown
| [ADR-0036](ADR-0036-identidade-visual-e-design-system.md) | Identidade visual e design system do portal | aceito |
```

Para:

```markdown
| [ADR-0036](ADR-0036-identidade-visual-e-design-system.md) | Redesign estrutural da interface (casca, navegação, composição) sobre shadcn/Tailwind | aceito |
```

### 3. `docs/wiki/` — páginas com texto desatualizado

| Arquivo:linha | Texto atual | Texto novo |
| --- | --- | --- |
| `Mapa-das-telas.md:3` | "O menu tem quatro grupos." | "O menu tem quatro grupos na barra lateral — **Geral**, **Sessões e escalas**, **Participantes** e **Administração** — e a conta fica no menu do usuário." |
| `Mapa-das-telas.md:6-7` | "No computador, o menu fica sempre visível na barra lateral; no celular e no tablet, ele abre pelo botão de menu no topo. O rodapé da barra lateral mostra a conta e o contexto de atuação." | "No computador, o menu fica sempre visível na barra lateral, com os grupos que abrem e fecham; no celular e no tablet, ele abre pelo botão de menu no topo. O cabeçalho mostra o título da tela, a busca (atalho Ctrl K ou ⌘ K) e o seletor de contexto de atuação; a conta fica no rodapé da barra lateral no computador e no cabeçalho no celular." |
| `Mapa-das-telas.md:13-16` | grupo "Participantes" em **Sessões**, **Escalas**, **Minhas escalas** e **Equipes de escala** | grupo "Sessões e escalas" nas quatro linhas |
| `Mapa-das-telas.md:25-27` | grupo "Minha conta" em **Meu perfil**, **Dispositivos** e **Privacidade** | grupo "Menu da conta" nas três linhas |
| `Mapa-das-telas.md:37-38` | "O rodapé da lateral mostra a conta e o contexto de atuação." | "O cabeçalho mostra o contexto de atuação e o rodapé da lateral mostra a conta." |
| `Minha-conta.md:3` | "Três telas, no grupo **Minha conta**: …" | "Três telas, no **menu da conta** — o nome no rodapé da barra lateral no computador, ou o avatar no cabeçalho no celular: …" |
| `Minha-conta.md:8` | "Menu **Minha conta → Meu perfil**." | "Menu da conta → **Meu perfil**." |
| `Minha-conta.md:33` | "Menu **Minha conta → Dispositivos**." | "Menu da conta → **Dispositivos**." |
| `Minha-conta.md:45` | "Menu **Minha conta → Privacidade**." | "Menu da conta → **Privacidade**." |
| `Primeiros-passos.md:32-33` | "Depois de entrar, a barra lateral mostra no rodapé o seu nome e o e-mail logado, e a unidade em que você está atuando. No celular e no tablet, toque no botão de menu no topo para abrir a barra." | "Depois de entrar, a barra lateral mostra o seu nome no rodapé (é por ali que se abre o menu da conta), e o cabeçalho mostra a unidade em que você está atuando. No celular e no tablet, toque no botão de menu no topo para abrir a barra." |
| `Primeiros-passos.md:35` | legenda "Rodapé da barra lateral com nome, e-mail e contexto" | legenda "Início do auxiliar; a conta fica no rodapé da barra lateral" (ou usar `images/11-minhas-escalas-auxiliar2.png`, que mostra o rodapé; a imagem atual é a tela inteira) |
| `Primeiros-passos.md:39-40` | "vê o seletor **Atuando como** no rodapé da barra lateral" | "vê o seletor **Atuando como** no cabeçalho (no celular, dentro do menu que abre pelo botão no topo)" |
| `Primeiros-passos.md:55-56` | "As telas que não fazem parte da sua função **não aparecem** no menu." | acrescentar, se quiser: "os grupos do menu abrem e fecham, e o grupo da tela em que você está já vem aberto." |
| `Primeiros-passos.md:60` | "use o menu da sua conta no rodapé da barra lateral" | "use o menu da sua conta: o nome no rodapé da barra lateral, ou o avatar no cabeçalho no celular" |
| `Escalas.md:17` | "Menu **Participantes → Equipes de escala**." | "Menu **Sessões e escalas → Equipes de escala**." |
| `Escalas.md:30` | "Menu **Participantes → Escalas**." | "Menu **Sessões e escalas → Escalas**." |
| `Sessoes-e-agenda.md:8` | "Menu **Participantes → Sessões**." | "Menu **Sessões e escalas → Sessões**." |
| `Fluxo-do-ministerio-local.md:13` | "Menu **Participantes → Sessões**." | "Menu **Sessões e escalas → Sessões**." |
| `Fluxo-do-ministerio-local.md:22` | "Menu **Participantes → Escalas**." | "Menu **Sessões e escalas → Escalas**." |
| `Fluxo-do-responsavel.md:49` | "Menu **Minha conta → Privacidade**." | "Menu da conta → **Privacidade**." |
| `Fluxo-do-auxiliar.md:14` (opcional) | "Menu **Minhas escalas**." | "Menu **Sessões e escalas → Minhas escalas**." |

Conferidas e **sem mudança**: `Home.md`, `Relatorios.md` (a "trilha navega" continua verdadeira), `Participantes.md`, `Excecao-inclusiva.md` (grupo Participantes não mudou), `Fluxo-do-responsavel.md:33` (Participantes → Meus dependentes), `Fluxo-da-coordenacao.md` e `Fluxo-do-administrador-da-igreja.md` (listam itens, não grupos), `Fluxo-da-administracao-superior.md`, `Manutencao-do-wiki.md`.

### 4. Imagens da wiki

Passo manual da F8.5 (copiar `wiki-v2/*.png` sobre `docs/wiki/images/`, apagar os dois PNGs órfãos). Enquanto a cópia não for feita, as páginas do wiki continuam mostrando as imagens antigas; nada no repositório aponta para `wiki-v2/`.

### 5. Passos manuais e pendências

- **`npm test` (G1)** — não rodado por regra do orquestrador; é o primeiro item do testador.
- **M1, M2, M6, M11 e C1, C3, C5, C6, C7, C8, C9** — verificações de navegador/independentes, com o testador e o super-testador.
- **Nenhum serviço precisa ser reiniciado:** o build já gravou o SPA em `backend/public/spa` (arquivos estáticos); basta recarregar o navegador. Se o backend servir com cache de longa duração, um refresh forçado resolve.

## Correções menores (S1, S3, S5, B1, B2)

Feitas na branch `fix/redesign-bugs-menores`, depois do merge do PR #59, seguindo `07-correcoes-menores.md`. Nenhum commit, push ou reinício de serviço; backend, `docs/wiki`, `docs/CHANGELOG.md`, `docs/04-api/openapi.yaml`, `ADR-0035` e `docs/esteira/2026-12-15-ajustes-2-23/` não foram tocados.

### Arquivos alterados (todos em `frontend/src/`)

| Arquivo | Mudança |
| --- | --- |
| `components/layout/PaletaComandos.tsx` | **S1** — não devolve o foco ao botão de busca quando a paleta fechou por escolha de tela. |
| `components/layout/ItemNav.tsx` | **B1** — altura do item: 36 px na barra lateral (`h-9 md:h-9`) e 44 px na gaveta (`h-11 md:h-11`). |
| `components/layout/Cabecalho.tsx` | **B2** — botão de menu, busca e avatar com 44 px abaixo de 1024 px; busca e seletor "Atuando como" com 40 px no desktop; **S3** no anel do seletor da gaveta. |
| `components/ui/button.tsx` | **S3** — anel de foco sólido (`focus-visible:ring-ring`, sem `/50`); a variante `destructive` mantém o anel destrutivo. |
| `components/ui/badge.tsx` | **S3** — anel de foco sólido. |
| `components/ui/input.tsx` | **S3** — anel de foco sólido (o `ring-destructive/20` e `/40` de `aria-invalid` continua: não é anel de foco). |
| `components/ui/textarea.tsx` | **S3** — anel de foco sólido. |
| `components/ui/select.tsx` | **S3** — anel de foco sólido no `SelectTrigger`. |
| `components/ui/tabs.tsx` | **S3** — anel de foco sólido no `TabsTrigger`. |
| `pages/Inicio.tsx` | **S3** — cartão-atalho de acessibilidade com anel sólido. |
| `pages/Presenca.tsx` | **S3** — linha de candidato (botão) com anel sólido. |
| `components/StatusBadge.tsx` | **S5** — mapeia `sem_escala` (outline), `abaixo_do_minimo` (warning) e `aguardando_aprovacao` (info). |
| `components/StatusBadge.test.tsx` | **S5** — três estados no `ESTADOS` e teste de variante por estado. |
| `components/layout/AppShell.test.tsx` | **S1** — teste de integração do foco no `h1` após escolher tela na paleta; **B1** — asserção das classes da gaveta (`h-11`, `md:h-11`). |
| `teste/contraste.test.ts` | **S3** — par `ring` sobre `card` e varredura que barra `focus-visible:ring-ring/`. |

### O que foi feito, por item

- **S1.** `PaletaComandos` ganhou um `useRef` `navegou`, zerado a cada abertura e marcado em `irPara()`. No `onCloseAutoFocus` do `DialogContent`, quando `navegou` é verdadeiro o evento recebe `preventDefault()` e o foco não volta para o gatilho; o `useEffect([tela])` do `AppShell` então deixa o foco no `h1` `sr-only` do título. Fechar com Esc (sem escolher) continua devolvendo o foco ao botão de busca, como antes.
- **S3.** Todos os anéis de foco com alfa (`ring-ring/50`, `ring-sidebar-indicator/50`) passaram a usar o token sólido. Com `--ring` sólido o contraste medido é ≈ 8,36:1 sobre `--background` no claro e ≈ 8,31:1 no escuro, bem acima dos 3:1 de indicador de foco; o novo par `ring sobre card` cobre o caso do cartão. A varredura em `contraste.test.ts` lê os fontes e falha se qualquer `focus-visible:ring-ring/` voltar a aparecer.
- **S5.** Os três estados entraram em `SELOS` com tons distintos e ícones já importados: "Sem escala" (outline), "Abaixo do mínimo" (warning) e "Aguardando aprovação" (info). O texto exibido continua vindo de `SITUACOES` quando a tela passa `children`, então a lista de escalas não mudou de rótulo; o teste confere a variante de cada estado (e de `aprovada`, como âncora).
- **B1.** O `Button` traz `md:h-10` na base e o `twMerge` não o derruba com `h-9` (variantes diferentes), por isso o item repete a altura com `md:`. Resultado: 36 px na barra lateral no desktop e 44 px na gaveta entre 768 e 1023 px, sem mexer em `ListaNav` (funções de dados) nem no `AppShell`. As alturas não aumentaram em relação ao plano, então o menu continua sem barra de rolagem no estado inicial.
- **B2.** No cabeçalho: gatilho da gaveta, botão de busca e avatar com 44 px abaixo de 1024 px (`size-11` / `h-11`); botão de busca com 40 px a partir de 1024 px (`h-11 lg:h-10`); seletor de contexto do topo (`size="default"`) com 40 px (só é renderizado a partir de 1024 px). Ver a "Rodada 2" abaixo: o breakpoint da busca passou de `md:h-10` para `lg:h-10`.

### Desvios e decisões

- **Anéis `/60` da barra lateral não foram tocados** (`ItemNav`, `GrupoNav`, `BarraLateral`, `MenuConta`): o pedido citava os `/50`, e os `/60` já passam de 3:1 (medidos 3,31:1 e 4,17:1 pelo super-testador). O único `/50` da barra lateral (seletor da gaveta) virou sólido.
- **Botões `size="sm"` das linhas de tabela não foram alterados:** não houve medição que os apontasse como defeito e mexer neles arriscaria comprimir as linhas densas; o mínimo de 24 px da WCAG 2.5.8 já é atendido.
- **`SelectTrigger` da gaveta continua com 40 px entre 768 e 1023 px:** o `md:h-11` simples não vence o `md:data-[size=default]:h-10` do componente (especificidade de seletor de atributo) sem gambiarra. O defeito medido do B2 era o seletor do topo no desktop, que agora tem 40 px.
- Nenhuma variável de ambiente, migração ou passo manual novo. A seção de resultado em `06-test-report.md` citada no plano fica a cargo do testador/orquestrador — não editei o arquivo do testador.

### Comandos e resultados (rodados em `frontend/`)

| Comando | Resultado |
| --- | --- |
| `npx tsc -b` | exit 0. |
| `npx oxlint` | exit 0; 18 avisos `react(set-state-in-effect)` / `only-export-components` pré-existentes, nenhum nos arquivos alterados. |
| `npx vitest run src/components/layout src/components/StatusBadge.test.tsx src/teste/contraste.test.ts` | 5 arquivos, 166 testes, todos verdes — inclui o teste de foco do S1, o de variante do S5 e o par/varredura do S3. |
| `npx vitest run src/pages/Escalas.test.tsx src/pages/Inicio.test.tsx src/pages/Presenca.test.tsx src/pages/Sessoes.test.tsx` | 4 arquivos, 65 testes, todos verdes (`MinhasEscalas.test.tsx` não existe). |

Não rodados, por regra: suíte completa (`npm test`), `vite build` e verificação em navegador (as capturas e medições de contraste em tela continuam com o testador/super-testador).

### Rodada 2

Correções dos dois pontos levantados pelo testador na validação de 2026-12-16 (seção "Correções menores - validação" de `06-test-report.md`). Mesma branch `fix/redesign-bugs-menores`, sem commit, push ou reinício de serviço; backend e a frente 2.24 de Escalas não foram tocados.

#### B-nova-1 (S1 residual): escolher na paleta a tela já ativa deixava o foco no `BODY`

- **Causa.** `irPara()` marcava `navegou` sempre, então o `onCloseAutoFocus` cancelava o retorno de foco. Quando a tela escolhida era a atual, `tela` não mudava, o `useEffect([tela])` do `AppShell` não refocava o `h1` e o foco caía no `BODY`.
- **Correção (opção de menor escopo).** `PaletaComandos` recebeu a prop `telaAtual: IdTela` e `irPara()` passou a marcar `navegou` só quando `tela !== telaAtual`. Escolher a tela atual mantém o retorno de foco padrão à origem (o botão "Buscar"); escolher outra tela continua entregando o foco ao título, como no S1.
- **Arquivos.** `components/layout/PaletaComandos.tsx` (prop nova e condição em `irPara`), `components/layout/AppShell.tsx` (passa `telaAtual={tela}`), `components/layout/PaletaComandos.test.tsx` (helper passa `telaAtual`, com `'inicio'` como padrão).
- **Teste novo.** `components/layout/AppShell.test.tsx`: "escolher na paleta a tela que já está ativa não deixa o foco no body (S1 residual)" — abre pelo botão "Buscar", digita "Início", Enter, e confere que o diálogo fecha, que `document.activeElement` não é o `body` e que o foco volta ao botão "Buscar". Os testes existentes de S1 (foco no `h1` ao trocar de tela) e de `Esc` (foco de volta ao gatilho) seguem passando.

#### Desvio B2: botão "Buscar" com 40 px entre 768 e 1023 px

- **Causa.** O botão usava `h-11 md:h-10`: 44 px até 767 px e 40 px a partir de 768 px, abaixo do alvo de 44 px abaixo de 1024 px.
- **Correção.** Breakpoint trocado para `h-11 lg:h-10`: 44 px abaixo de 1024 px e 40 px a partir de 1024 px. Era a única classe de altura `md:` do cabeçalho; o restante (`size-11` do menu/avatar, `hidden md:flex` e `size="default"` do seletor do topo, que só renderiza em `desktop`) não precisou mudar. Arquivo: `components/layout/Cabecalho.tsx`.
- **Nota ajustada.** O item B2 acima foi corrigido para citar `h-11 lg:h-10`.

#### Comandos e resultados (Rodada 2, em `frontend/`)

| Comando | Resultado |
| --- | --- |
| `npx tsc -b` | exit 0. |
| `npx oxlint` | exit 0; só os avisos `react(set-state-in-effect)` / `only-export-components` pré-existentes, nenhum nos arquivos alterados. |
| `npx vitest run src/components/layout src/components/StatusBadge.test.tsx src/teste/contraste.test.ts` | 5 arquivos, 167 testes, todos verdes (era 166; +1 do teste novo do S1 residual). |

Nada pendente. Não rodei suíte completa nem `vite build`, por regra.

### Rodada 3

Correção do resíduo B-nova-2 apontado na "Rodada 2 - validação" de `06-test-report.md`. Mesma branch `fix/redesign-bugs-menores`, sem commit, push ou reinício de serviço; backend e os arquivos da frente 2.24 (wiki, CHANGELOG, OpenAPI, `ADR-0035`, `docs/esteira/2026-12-15-ajustes-2-23`) não foram tocados.

#### B-nova-2: Ctrl+K sem elemento focado, escolher a tela ativa, deixava o foco no `BODY`

- **Causa.** Com a página recém-carregada o `activeElement` é o `body`; na abertura da paleta `origemFoco` fica `null` (o `body` é ignorado de propósito). Ao escolher a tela já ativa, `navegou` é falso, então o `onCloseAutoFocus` não cancela o fechamento, mas também não tem origem para onde devolver o foco — e, sem navegação, o `useEffect([tela])` do `AppShell` não refoca o `h1`. Resultado: foco no `body` (WCAG 2.4.3).
- **Correção (menor escopo).** `PaletaComandos` ganhou a prop opcional `focoReserva?: RefObject<HTMLElement | null>`; no `onCloseAutoFocus`, quando a origem está ausente ou fora do documento (`isConnected` falso), o foco vai para esse destino reserva. O `AppShell` passa o `tituloRef` que já existia (o `h1` `sr-only` da tela, mesmo destino do foco ao trocar de tela). Com origem válida (botão "Buscar", `h1` após navegar) nada muda; com navegação para outra tela o `preventDefault` do caminho existente continua valendo. Esc, tela ativa a partir do Buscar, ação de tema e navegação real seguem com o comportamento validado.
- **Segurança/estado.** Sem mudança de dados, API, regra ou acessibilidade estrutural; apenas destino de foco.
- **Arquivos.** `components/layout/PaletaComandos.tsx` (prop `focoReserva` e fallback no `onCloseAutoFocus`), `components/layout/AppShell.tsx` (passa `focoReserva={tituloRef}`), `components/layout/AppShell.test.tsx` (teste novo).
- **Teste novo.** `components/layout/AppShell.test.tsx`: "Ctrl+K sem foco anterior e a tela ativa não deixa o foco no body (B-nova-2)" — confere que o `activeElement` é o `body` antes de abrir, abre a paleta pelo atalho (sem clique), digita "Início", Enter, e verifica que o diálogo fecha, que o foco não é o `body` e que está no `h1`.

#### Comandos e resultados (Rodada 3, em `frontend/`)

| Comando | Resultado |
| --- | --- |
| `npx tsc -b` | exit 0. |
| `npx oxlint` | exit 0; só os avisos `react(set-state-in-effect)` / `only-export-components` pré-existentes, nenhum nos arquivos alterados. |
| `npx vitest run src/components/layout src/components/StatusBadge.test.tsx src/teste/contraste.test.ts` | 5 arquivos, 168 testes, todos verdes (era 167; +1 do teste novo do B-nova-2). |

Nada pendente. Não rodei suíte completa nem `vite build`, por regra; a verificação em Chrome real fica com o testador.
