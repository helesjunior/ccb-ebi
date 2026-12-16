# 03 — Plano de implementação: Redesign estrutural (v2)

Pré-requisitos: ler `01-story.md`, `02-spec.md` (diagnóstico, linguagem visual, tabela MANTIDO/REFEITO/DESCARTADO) e `referencias-visuais.md`. **Ponto de partida: a árvore de trabalho atual**, que já contém a v1 parcial (F0–F5 da v1; ver spec seção 5). Não restaurar nem reiniciar; **refazer por cima**, conforme a tabela.

## Regras gerais

- Só `frontend/` e `docs/`. Frontend roda no Node do host. Não tocar nas mudanças de outras frentes presentes na árvore (backend de Escalas, `docs/esteira/2026-12-15-ajustes-2-23/`, imagens da wiki já modificadas por ela): conferir com `git status` na F0 e a cada fase que nada novo apareça fora de `frontend/` e `docs/`.
- **Arquivos protegidos (outra frente).** Na F0.1 o `git status --short` completo é salvo em `05-dev-notes.md`, seção "Protegidos". Todo arquivo ali listado como modificado/novo que **não** seja desta frente é **somente leitura**: não editar, não sobrescrever, não formatar. Isso inclui `docs/CHANGELOG.md`, `docs/06-arquitetura/decisoes/README.md`, os `.md` de `docs/wiki/` já modificados e os PNG de `docs/wiki/images/` já modificados. Antes de cada gravação em `docs/`, conferir o caminho contra essa lista. Em `frontend/` tudo que consta modificado é da v1 desta frente (a outra frente não toca em `frontend/`); se aparecer ali um arquivo que claramente não seja do redesign, não tocar e registrar. Saídas desta frente que normalmente iriam para esses arquivos: texto proposto em `05-dev-notes.md` (seção "Texto para aplicar depois do commit da outra frente") e capturas da wiki em `docs/esteira/2026-12-15-redesign-visual-interface/wiki-v2/`. Só se criam/editam diretamente arquivos que não constam na lista (ex.: `ADR-0036-identidade-visual-e-design-system.md`, desta frente).
- **Não fazer `git commit`, `git push`, `git checkout -b`, `git stash` nem criar PR.** O resultado fica na árvore; o orquestrador decide o commit depois. (Substitui o plano da v1 de branch `feat/redesign-visual` com commits por fase.) Consequência: a reversão por etapa não existe; por isso `05-dev-notes.md` lista os arquivos tocados por fase e as capturas servem de ponto de comparação.
- **Entrega única, sem gate humano** entre fases, com **critério de saída técnico por fase** (lint, `tsc -b`, vitest da fase, suíte completa ao fim da fase, mais as verificações visuais da fase). Falha não corrigível dentro da fase = parar e relatar (não é gate de aprovação).
- **Verificação visual por fase (obrigatória):** capturas com o harness (F0.3) em `docs/esteira/2026-12-15-redesign-visual-interface/depois-v2-fN/`, em 375x812, 768x1024 e 1440x900 (e 1366x768 para o menu), claro e escuro, dados de demonstração. O desenvolvedor **abre as imagens** (Read) e confere contra os critérios visuais 8–18 da história; o resultado vai em `05-dev-notes.md`. Se algo não bater com o critério, corrige antes de seguir.
- Registrar em `05-dev-notes.md`, fase a fase: arquivos tocados, comandos com resultado, ajustes de consulta de teste, desvios, decisão de trocar ícone, checklist por tela.
- Em cada fase: `npm run lint && npx tsc -b && npx vitest run <arquivos da fase>`; fim da fase: `npm test` e `npm run build`.
- Cada tela, ao ser refeita, segue o **checklist de tela** (usado na F4–F6 e registrado): (1) `PageHeader` com pré-título/descrição/ações; (2) conteúdo em `SectionCard` com tile de ícone; (3) tabela com `CelulaPessoa`/`StatusBadge` ponto/`MenuAcoesLinha` (regra das 3 ações); (4) formulário em seções, `FormField` com ícone, `RodapeAcoes`; (5) `EmptyState` ilustrado + esqueleto com a forma do conteúdo; (6) ícones do mapa central; (7) sem cor bruta; (8) claro, escuro, 375 e 1440 conferidos; (9) testes da tela verdes.
- Mapa critério -> fase: G: todas; V8–V12: F2; V13, V16: F3; V14, V15, V17, V20: F4 a F6; V18, V19, A21–A27: F1 e F7; D28–D31: F0, F7, F8.

## Fase 0 — Linha de base, ferramentas e limpeza

**0.1 Linha de base.** `cd frontend && npm ci` só se faltar `node_modules`; `npm run lint`, `npm test`, `npm run build`. Anotar arquivos e testes passando (referência do critério G2). `git status --short` salvo em `05-dev-notes.md`, seção "Protegidos" (para separar o que é da outra frente; ver regra geral). Falha preexistente: registrar e seguir.

**0.2 Registrar o estado da v1.** Em `05-dev-notes.md`, listar o que existe (novos componentes, testes) e marcar cada item MANTIDO/REFEITO/DESCARTADO conforme spec seção 5.

**0.3 Ferramentas de verificação visual (fora do app).** Recriar o harness (não está no repositório): `docs/esteira/2026-12-15-redesign-visual-interface/ferramentas/capturar.mjs` com `puppeteer-core` instalado **fora** do `package.json` do app (ex.: `npm i puppeteer-core --prefix <pasta temporária fora do repo>`) apontando o Chrome/Edge local. Login com os usuários do seeder de teste (senha e TOTP compartilhados; usuários com dois papéis exigem o seletor "Atuando como"/`X-Acting-Scope`; o botão do TOTP é "Validar"; campo de senha com o nome correto no formulário). Dois modos: (a) `capturar`: telas x tamanhos x temas -> PNG; (b) `medir-menu`: devolve `{scrollHeight, clientHeight, barraVisivel}` da navegação e salva captura. App servido em `/spa/` (reconstruir com `npm run build` a cada captura) ou `npm run dev`.
**Pior caso do menu (definição):** pelas listas de `ListaNav.tsx` cada papel isolado mostra até 12 itens na barra (`super_admin`, `coordenadora_chefe`); 14 só com união de papéis. Então o harness (1) loga com cada usuário do seeder e registra a contagem de itens da barra (confirmando se `usuario.papeis` do `/me` é a união ou só o papel em atuação) e escolhe o de maior contagem; (2) se nenhum chegar a 14, aceita `--papeis a,b,...` e **intercepta a resposta de `GET /me`** (interceptação de requisição do puppeteer; sem tocar no backend) injetando a união de papéis para medir o pior caso de 14. `medir-menu` roda em estado inicial, rail e todos-abertos, e imprime o papel/união usado e a contagem. Se o ambiente impedir a medição, V1/V2 ficam **pendentes** em `05-dev-notes.md` (nunca "aprovados").
**Higiene:** nenhum `node_modules` nem `package-lock.json` pode surgir dentro de `docs/` (instalar o `puppeteer-core` com `--prefix` numa pasta fora do repositório); o TOTP vem do segredo do seeder de teste, sem dado real.
Stack de desenvolvimento: se `docker compose ps` mostrar serviços parados, subir só o necessário; parar apenas o que foi iniciado por você.

**0.4 Capturas "antes-v2"** (estado da v1) das telas da F2/F3 em `antes-v2/` (somente referência do que foi rejeitado).

**0.5 Dependência.** `cd frontend && npm i cmdk` e criar `components/ui/command.tsx` à mão sobre o `Dialog` existente (estilo shadcn, `cn` do mesmo caminho dos demais `ui/*`). **Não** usar `npx shadcn add command` (a CLI pode sobrescrever `ui/dialog.tsx`); se for usada mesmo assim, recusar sobrescritas e conferir que `ui/dialog.tsx` não mudou por causa dela. Registrar peso do bundle (antes/depois) em `05-dev-notes.md`. A devDependency `jest-axe` entra na F7.4.

Critério de saída F0: linha de base anotada, harness funcionando (uma captura e uma medição de menu de teste, com o pior caso definido), `cmdk` instalado, `git status` e lista de protegidos registrados.

## Fase 1 — Fundação visual (tokens, utilitários, primitivos, ícones, ilustrações)

Dependência: F0. **Refaz** o que a v1 só recolorira.

**1.1 Tokens** (`src/index.css`): aplicar spec seção 3: fundo frio, `--card`, `--sidebar` + `--sidebar-to`, `--sidebar-muted/active`, `--accent-gold`, `--tone-*` (+ `-soft/-strong`), `--chart-1..5`, `-strong` dos semânticos; mapear **todos** em `@theme inline` (`--color-*`); sombras de duas camadas nas chaves `shadow-sm/md/lg` (e `.dark`); raios 6/8/12; movimento (`--ease-out`, `--dur*`). Proibido nome custom de sombra/fonte. Utilitários: `rolagem-discreta`, `animar-entrada`, `degrade-barra` (se preferir classe), transição de `grid-template-rows` para colapsos. Estender `contraste.test.ts` com os pares novos (texto da barra sobre os dois extremos do gradiente, `--sidebar-muted`, ícone índigo sobre ouro, `-strong` sobre `-soft`, `--chart-n` sobre `--card` 3:1, `--tone-*`), claro e escuro; ajustar valores até passar.

**1.2 Primitivos `ui/*`:** `button` (gradiente sutil no primário, `active:scale`, `carregando` mantido), `input`/`select` (40/44 px, raio 8, anel 3 px, **slot de ícone à esquerda** por wrapper `CampoComIcone`), `card` (variantes `flat`/`interactive`, hover com `primary/20` + `shadow-md`), `table` (cabeçalho 12 px maiúsculas, linhas de 52 px, hover), `badge` (tint 10–15%, nunca sólido), `tabs`, `dropdown-menu`, `tooltip`, `dialog`/`sheet` (raio 12, sombra lg), `sonner`. Apenas **acrescentar** props/variantes. Conferir `npm run build` e que as classes novas existem no CSS gerado.

**1.3 Ícones e tons:** criar `components/layout/icones.ts` (mapa por `IdTela`, spec 4.7; verificar cada nome em `lucide-react`) e `lib/tons.ts` (grupo -> classes `tone`). Fonte única usada por menu, atalhos, ⌘K, KPI.

**1.4 Ilustrações:** `components/ilustracoes.tsx` com 5 SVGs inline (lista vazia, sem resultados, tudo em dia, erro, escala/calendário vazio), `aria-hidden`, cores por token, sem imagens de pessoas.

**1.5 Composição (refazer sobre os componentes da v1, mantendo as props existentes):** `PageHeader` (pré-título), `SectionCard` (tile de ícone), `StatCard` (tile tingido, variação opcional, `Sparkline` opcional, esqueleto da mesma forma; manter `data-testid` repassado), `StatusBadge` (ponto de 6 px + texto + ícone opcional; estado desconhecido neutro), `EmptyState` (prop `ilustracao`), `EstadoTabela` (delega, mantém props), `FormField` (prop `icone`), `RodapeAcoes` (novo), `CelulaPessoa` (novo, usa `Avatar`), `MenuAcoesLinha` (novo), `Sparkline` (novo, SVG próprio, `role="img"`), `TabelaResponsiva` (avatar/menu/densidade). Testes ao lado: acrescentar casos dos novos comportamentos; os existentes seguem verdes.

Critério de saída F1: lint/`tsc`/`npm test`/`npm run build` verdes; `contraste.test.ts` verde com os pares novos; capturas de uma página-modelo (qualquer tela existente com tabela e formulário) em `depois-v2-f1/` conferidas.

## Fase 2 — Casca: barra lateral, rail, cabeçalho, ⌘K, gaveta

Dependência: F1. É o coração do pedido (menu sem barra de rolagem). **Refaz** `ListaNav.tsx` e `AppShell.tsx`.

**2.1 `ListaNav.tsx`:** reorganizar `grupo` conforme spec 4.1 (Início sem rótulo; Sessões e escalas; Participantes; Administração; manter "Minha conta" **na estrutura de dados** para o menu do usuário). **Não alterar** `itensVisiveis`, `IdTela`, assinaturas, listas de papéis (G4/G5). Exportar helper `gruposVisiveis(papeis)` e `caminhoDaTela(id)` (grupo + rótulo, para a trilha) sem exportar `ITENS`. Declarar em `ListaNav.tsx` o mapa mínimo `TELAS_FORA_DO_MENU = { presenca: { pai: 'sessoes', rotulo: 'Presença' } }` (não importar `ROTULOS` de `App.tsx`: evita ciclo). Atualizar `ListaNav.test.tsx` só nas consultas necessárias e acrescentar testes de `gruposVisiveis`/`caminhoDaTela` e de que Meu perfil/Dispositivos/Privacidade continuam em `itensVisiveis`.

**2.2 Componentes novos** em `components/layout/`: `BarraLateral.tsx` (marca + navegação + rodapé), `GrupoNav.tsx` (`Collapsible`, `aria-expanded`, animação `grid-template-rows`), `ItemNav.tsx` (tile, hover, ativo único, `Tooltip` no rail com `delayDuration` baixo e abertura por foco), `Cabecalho.tsx` (menu, trilha, busca, contexto, tema, avatar), `Trilha.tsx` (usa `<nav aria-label="Trilha">` + `<ol>`; último item `aria-current="page"`; pai clicável), `MenuConta.tsx` (avatar + nome + papel; itens Editar perfil, Dispositivos, Privacidade, separador, Sair destrutivo), `PaletaComandos.tsx` (⌘K/Ctrl+K), `useEstadoNav.ts` (estado de grupos e rail, `localStorage` `ebi.nav` com try/catch e valor padrão), `useDesktop.ts` (`matchMedia('(min-width: 1024px)')`, mesmo padrão de `useTelaMedia` em `TabelaResponsiva.tsx`, sem alterá-lo).
- **Posição única (spec 4.1):** com `useDesktop()` verdadeiro: menu da conta só no rodapé da barra (rail: só avatar com `aria-label="Menu da conta"` e tooltip), seletor de contexto no cabeçalho, botão de recolher; falso: avatar do menu da conta no cabeçalho, seletor dentro da gaveta (nunca dentro do menu da conta), botão de menu. Nunca dois gatilhos/`combobox` ao mesmo tempo.
- **Recolhimento (spec 4.1):** `CollapsibleContent forceMount` + invólucro `grid-template-rows 0fr/1fr` + `inert` e `aria-hidden` quando fechado. **Precedência:** `useEstadoNav` força a abertura (e persiste) do grupo da tela ativa ao montar e a cada mudança de `tela`; os demais seguem o `ebi.nav`; sem `ebi.nav`, só o grupo ativo abre.
- **Atalho ⌘K:** `preventDefault()`, ignorar se já houver diálogo modal aberto (`document.querySelector('[role="dialog"][data-state="open"]')`), `kbd` "⌘ K" no macOS e "Ctrl K" nos demais.
- **Cabeçalho 1024–1279 px:** trilha com `min-w-0 truncate` e só o último nível abaixo de `xl`; busca só ícone abaixo de `xl`.
- Rail: botão `aria-expanded`/`aria-label` "Recolher/Expandir menu"; só ≥ `lg`; sem expansão por hover; no rail o texto do item vira `sr-only` (ou `aria-label`), o `Tooltip` é só visual/descritivo.
- Navegação sem `overflow-y-auto` direto: contêiner `min-h-0 flex-1` com `rolagem-discreta` apenas como contingência.
- `SeletorEscopo` sai do rodapé e vai para `Cabecalho` em formato compacto (mesmo `aria-label`, mesma chave `papel@tipo:id`, mesmo "todos" = `''`, mesma regra `escopos.length > 0`); no celular aparece dentro da gaveta.

**2.3 `AppShell.tsx`:** compor as peças; manter props, `h1` focado com `ref`/`tabIndex={-1}` (agora no cabeçalho de página abaixo da barra), `window.scrollTo`, `document.title = '{titulo} · EBI'`, skip-link para `#conteudo`, `Toaster`, `TooltipProvider`; breakpoint `lg:`; `main#conteudo` com `max-w-[1440px]` e preenchimento 16/24/32.

**2.4 Testes (`AppShell.test.tsx` da v1, ampliar):** mantém os existentes (foco no `h1`, skip-link, título, `aria-current`; "Sair" só no menu do usuário aberto); acrescentar: grupos recolhem/abrem (`aria-expanded`) e persistem; item de grupo recolhido não é acessível nem focável (`inert`/`aria-hidden`); precedência (`ebi.nav` com o grupo ativo fechado + navegar para ele abre o grupo e o item fica com `aria-current`); rail recolhe e some o texto visível (nome acessível permanece), tooltip por foco; ⌘K abre a paleta (e `preventDefault`), lista só `itensVisiveis` do papel, ignora o atalho com diálogo aberto, Enter chama `onSelecionarTela`, `Esc` devolve o foco; trilha de `presenca` com pai clicável; seletor de contexto presente só com escopos; gaveta devolve o foco ao botão; um único gatilho do menu da conta e um único `combobox` "Contexto de atuação" em cada ramo.
**Ajustes de consulta obrigatórios e previstos (registrar cada um em `05-dev-notes.md`, antes/depois, asserção intacta):** (a) as três consultas `getByRole('button', { name: 'Sessões' })` (linhas ~120 e ~129 em `within(nav)`; ~175 em `within(reaberta)`) passam a abrir antes o grupo "Sessões e escalas" (clique no botão do rótulo) ou a renderizar com `tela` do grupo, porque o grupo começa fechado com `tela='inicio'` e o conteúdo fechado fica `aria-hidden`; (b) `getByRole('button', { name: /Carla Souza/ })` (linha ~141) precisa exercitar o ramo certo: no ramo padrão do jsdom (`matches:false`, < 1024 px) o gatilho do menu da conta é o avatar do cabeçalho; os testes do rodapé usam `window.matchMedia` mockado com `matches:true`; (c) "Meu perfil/Dispositivos/Privacidade" passam a ser buscados no menu da conta aberto. jsdom não aplica CSS: usar `within(navLateral)`/`within(dialogGaveta)`.

**2.5 Verificação visual:** `medir-menu` no pior caso definido na F0.3 (papel/união registrado) em 1366x768 e 1280x720: estado inicial (`scrollHeight <= clientHeight`, `barraVisivel=false`); **rail** idem (V1b/V2b); todos os grupos abertos em 1366x768 sem rolagem e em 1280x720 (viewport fixo da checagem V3) com barra só no hover. Capturas: expandida, rail, gaveta (375), ⌘K aberto, claro e escuro, em 375x812, 768x1024, 1024x768 (conferir cabeçalho sem quebra/corte), 1366x768 e 1440x900, em `depois-v2-f2/`.

Critério de saída F2: V8 a V12 e A22 comprovados; testes de `AppShell`/`ListaNav` verdes; lint/`tsc`/build verdes.

## Fase 3 — Início, Login e Aceitar convite

Dependência: F2.

**3.1 `pages/Inicio.tsx`:** refazer a composição (spec 4.3): faixa de abertura, alerta MFA, grade de KPI (`pendencias-escala`, `aniversarios-12`), "Próximos passos" (mesmos `ITENS_PENDENCIA` e telas de destino), atalhos por grupo com `gruposVisiveis`. Lógica (`FazemDozeAnos`, `PendenciasEscala`, `lerContadores`, chaves de contexto, chamadas) **intocada**; só o JSX muda. Animação de entrada escalonada só no primeiro carregamento (flag em `useRef`/`sessionStorage` não é necessária: usar `useState` inicial). `Inicio.test.tsx` verde; acrescentar casos: vazio "tudo em dia", esqueleto, "—" quando sem valor.

**3.2 `MolduraLogin.tsx`, `Login.tsx`, `AceitarConvite.tsx`:** composição de duas colunas com painel de marca; faixa compacta no celular; ids/rótulos/`autoComplete`/`inputMode`/`autoFocus`/"Validar" e o `ErroAlert` intactos; `Login.test.tsx` verde.

**3.3 Verificação visual:** Início por papel (coordenadora chefe, coordenadora, auxiliar, responsável, super) e Login (3 estados), claro/escuro, 375/1440 em `depois-v2-f3/`.

Critério de saída F3: V13, V16, V17 (Início), A21 nas telas; testes `Inicio`, `Login`, `AppShell` verdes.

## Fase 4 — Participantes

Dependência: F3. Telas: `Dependentes`, `Participantes`, `CadastroAssistido`, `ExcecaoInclusiva`, `Mesclagem`, `Vinculos`; subcomponentes `FormularioParticipante`, `CorrigirParticipante`, `Sugestoes`, `PedirVinculo`, `HistoricoPresencas`. Aplicar o **checklist de tela** a cada uma, nesta ordem (menor risco primeiro): Dependentes, Participantes, CadastroAssistido, ExcecaoInclusiva, Mesclagem, Vinculos.
- Formulários longos (`FormularioParticipante`, `CadastroAssistido`): seções ("Dados da criança", "Responsável", "Aceite"...) conforme os campos que já existem; rodapé fixo.
- Atenção a testes: `PedirVinculo.test`/`Vinculos.test` (`querySelector('select')` -> `getByRole('combobox', {name})`), `Dependentes.test`, `Participantes.test`, `HistoricoPresencas.test`. Ações movidas a menu: reabrir o menu no teste (`userEvent.click` no gatilho) e registrar.
Critério de saída: V14, V15, V17, V20 para as telas; testes verdes; capturas conferidas em `depois-v2-f4/`.

## Fase 5 — Sessões, presença e escalas

Dependência: F3. Telas: `Sessoes`, `Presenca`, `Escalas`, `MinhasEscalas`, `EquipesEscala`, `agenda/PainelAgenda`.
- **`Presenca` com mais cuidado** (celular, offline, ADR-0016): só apresentação; alvos de 44 px; estado presente/ausente com ícone + texto; as duas cores brutas viram `Alert warning` (aviso de contingência, mantendo texto e `role`) e `StatusBadge` `success` "Elegível" (com ícone); rodapé fixo só se não cobrir foco. Nada na fila offline, sincronização ou API. Teste manual com rede desligada.
- **`Escalas.tsx` (946 linhas):** por seções (lista de sessões, cartão de estado, editor, copiar, desfazer); extrair subcomponentes só de apresentação; rodar `Escalas.test.tsx` a cada seção; manter `data-testid`s e textos ("Montar", "Copiar de outra sessão", "Copiar escala", "Cancelar").
- `EquipesEscala.test` usa `.closest('tr')`: manter `tr` na versão tabela.
Critério de saída: V14, V15, V17, V20; testes das telas verdes; presença validada offline; capturas em `depois-v2-f5/`.

## Fase 6 — Administração e conta

Dependência: F3. Telas: `Equipe`, `Auditoria`, `Relatorios` (+ `relatorios/*`), `Privacidade`, `Dispositivos`, `MeuPerfil` com `perfil/DadosForm`, `perfil/SegurancaMfa`, `perfil/SenhaForm`. KPIs do `Relatorios` em `StatCard`; `Sparkline` só se houver série real (senão não usar); tabela segue fonte de verdade. `MeuPerfil` em seções (Dados, Segurança, Senha). Ações sensíveis com `ConfirmarAcao`. Testes: `Relatorios.test`, `RelatoriosFluxos.test`.
Critério de saída: V14, V15, V17, V20; capturas em `depois-v2-f6/`.

## Fase 7 — Revisão transversal, escuro, acessibilidade e documentação

Dependência: F4 a F6.
7.1 Cores brutas (CA19): `rg` do plano de testes; vazio salvo `bg-black/50` em `dialog`/`sheet`.
7.2 Escuro tela a tela (as 20) e contraste manual de combinações compostas.
7.3 Auditoria: `DialogTitle`/`DialogDescription`, títulos sem salto, `aria-label` de botões só de ícone, ordem de tabulação, foco não coberto, `prefers-reduced-motion`.
7.4 axe: `npm i -D jest-axe @types/jest-axe`; registrar `expect.extend(toHaveNoViolations)` em `src/teste/setup.ts` (e a declaração de tipos do matcher, se faltar); rodar nas telas da casca e em 2 por módulo; corrigir sérias/críticas.
7.5 Limpeza de CSS morto e componentes da v1 sem uso (os DESCARTADOS); peso de fontes e bundle (comparar com a F0).
7.6 **Documentação respeitando os protegidos (B1).** Antes de gravar qualquer arquivo em `docs/`, conferir o caminho contra a lista "Protegidos" da F0.1.
- **Pode editar direto** (arquivo desta frente e fora da lista): `docs/06-arquitetura/decisoes/ADR-0036-identidade-visual-e-design-system.md` (reescrever conforme spec seção 8).
- **Não editar** (constam como modificados pela outra frente): `docs/CHANGELOG.md`, `docs/06-arquitetura/decisoes/README.md`, `docs/wiki/Mapa-das-telas.md`, `docs/wiki/Primeiros-passos.md`, `docs/wiki/Escalas.md`, `docs/wiki/Fluxo-do-responsavel.md` e qualquer outro `.md` da wiki que conste na lista. Escrever em `05-dev-notes.md`, seção "Texto para aplicar depois do commit da outra frente": (1) entrada pronta de CHANGELOG; (2) linha pronta do índice de ADRs para o README; (3) por página da wiki, trechos "onde / texto antigo / texto novo" sobre menu, grupos, menu da conta, trilha, ⌘K, contexto. Páginas da wiki que **não** constarem na lista podem ser editadas direto, registrando o arquivo.
7.7 Build nos dois destinos (`/spa/` e base `/`, `frontend/dist` fora de qualquer commit); `git status` final comparado com a F0: nenhum arquivo protegido alterado por esta frente (comparar também o conteúdo/hash dos arquivos protegidos antes e depois, ex. `git diff --stat` igual ao da F0).
Critério de saída: todos os critérios G, V, A, D28/D31 comprovados, D29 como texto pronto em `05-dev-notes.md`; resumo final em `05-dev-notes.md`.

## Fase 8 — Wiki: capturas novas (em `wiki-v2/`)

Dependência: F7. Recapturar as telas da wiki **mantendo nomes e numeração** (`grep -rn "images/" docs/wiki`), usando o harness e dados de demonstração, mesma resolução; sem e-mails ou nomes reais; sem barra de rolagem cortando conteúdo. **Gravar em `docs/esteira/2026-12-15-redesign-visual-interface/wiki-v2/NN-nome.png`.** **Nenhum arquivo de `docs/wiki/images/` é gravado ou sobrescrito** (quase todos já constam como modificados pela outra frente). Registrar em `05-dev-notes.md` a instrução para o usuário: depois do commit da outra frente, copiar `wiki-v2/*.png` sobre `docs/wiki/images/` (e aplicar o texto da F7.6). Capturas de telas novas sem imagem correspondente podem ser acrescentadas em `wiki-v2/` com número livre.
Critério de saída: todas as imagens referenciadas pela wiki existem em `wiki-v2/`, foram abertas e conferidas (privacidade, S8 do plano de testes), e `git status` mostra `docs/wiki/images/` inalterado em relação à F0.

## Dependências entre passos

F0 -> F1 -> F2 -> F3 -> (F4, F5, F6 em série) -> F7 -> F8. A F2 só começa com os tokens e componentes da F1 prontos; as telas das F4–F6 dependem do mapa de ícones, `CelulaPessoa`, `MenuAcoesLinha` e `RodapeAcoes`.

## Riscos e mitigações

| # | Risco | Mitigação |
|---|---|---|
| R1 | Repetir a v1 (só cor) | Checklist de tela por tela, critérios V8–V20 verificáveis, capturas conferidas pelo desenvolvedor por fase; revisor compara com `referencias-visuais.md` seção 9 |
| R2 | Menu volta a ter barra de rolagem | Medição automática `medir-menu` (F2.5) no pior caso definido (inclui rail), estado inicial só com o grupo ativo aberto (≈ 470 px), conta de pior caso aberto ≈ 760 px documentada; contingência `rolagem-discreta` |
| R3 | Quebra de testes por menu de linha/"Minha conta" no menu do usuário | Regra das 3 ações; ajustar consultas com registro; nunca remover asserção |
| R4 | Sem commit: sem ponto de reversão | `05-dev-notes.md` lista arquivos por fase; capturas por fase; suíte verde a cada fase; orquestrador faz o commit |
| R5 | Presença/offline afetada por markup | Só apresentação; teste manual offline; sem tocar API/fila |
| R6 | `Escalas.tsx` e `Vinculos.tsx` grandes | Seções pequenas, testes a cada seção, sem reescrever lógica |
| R7 | Contraste do gradiente da barra e do ouro | Pares no `contraste.test.ts` (extremos do gradiente), conferência manual |
| R8 | Peso do bundle/`cmdk`, fontes | Medir antes/depois; fontes ≤ 150 KB |
| R9 | Rail/tooltip/⌘K inacessíveis | Testes de teclado, `aria-expanded`, tooltip no foco, teste manual (M-casos) |
| R10 | Sobrescrever alterações não commitadas da outra frente (CHANGELOG, README de ADRs, wiki `.md` e PNG) | Lista "Protegidos" da F0.1; conferência do caminho antes de gravar em `docs/`; texto proposto em `05-dev-notes.md`; capturas em `wiki-v2/`; `git diff --stat` dos protegidos igual ao da F0 no fim |
| R14 | Item ativo escondido em grupo recolhido; foco em item invisível | Regra de precedência (grupo ativo sempre aberto), `inert`+`aria-hidden` ao fechar, testes T6/T6b/T6c |
| R15 | Dois gatilhos de menu da conta ou dois seletores de contexto | `useDesktop` com renderização condicional, testes por ramo (T10/T11) |
| R11 | Dois `cn` (pacote `cn` e `lib/utils`) | Não unificar; seguir o padrão do arquivo |
| R12 | Escopo infinito ("inovador") | Fases com critério de saída; sem funcionalidades novas; sino, stepper e gráficos pesados fora |
| R13 | Capturas dependem de ambiente (Docker, Chrome) | Harness fora do app; se o ambiente falhar, registrar e prosseguir com teste e inspeção, marcando V1/V2 (menu sem barra) como **pendentes**, nunca aprovados, em `05-dev-notes.md`; F8 só depende do ambiente de captura |

## Decisões do usuário e do orquestrador (resolvidas)

1. Paleta: livre; adotado **manter índigo + ouro reequilibrado** (fundo frio, gradiente na barra, ouro só em detalhe, `--chart-*`). Troca só em `index.css`.
2. Marca: símbolo próprio em `Marca.tsx` (sem logotipo da CCB); ponto de troca.
3. Fontes: Lexend + Source Sans 3 (já empacotadas); fallback Inter se > 150 KB.
4. Entrega única sem gate humano; critério técnico por fase; **sem commit/push/branch pelo desenvolvedor**.
5. Escuro mantido; gaveta lateral no celular, sem barra inferior; `h1` no shell; textos de apoio e vazios permitidos; ajuste de consulta de teste permitido com registro; CSP fora; wiki como fase final isolada.
6. Novas, decididas aqui (com recomendação, sem bloquear): "Minha conta" no menu do usuário; `cmdk` única dependência nova de runtime (mais `jest-axe` como devDependency); sem sino; sem `recharts`; sem stepper; ações em menu só com 3+.

## Perguntas em aberto

Nenhuma bloqueia a F0. Se o usuário quiser (a) sino com as pendências, (b) gráficos reais em Relatórios com biblioteca, ou (c) stepper no cadastro, são itens de uma entrega seguinte (recomendação: adiar).

## Review response (review-v2-1)

Todos os pontos foram atendidos; não há discordância.

- **B1 (arquivos da outra frente).** Regra de protegidos nas regras gerais, F0.1 (lista salva em `05-dev-notes.md`), F7.6, F7.7, F8 e R10. `docs/CHANGELOG.md`, `decisoes/README.md`, `.md` e PNG da wiki já modificados não são editados nem sobrescritos. Capturas vão para `wiki-v2/`; texto proposto de CHANGELOG, índice de ADR e wiki vai para `05-dev-notes.md` (seção "Texto para aplicar depois do commit da outra frente"). Só o ADR-0036 (arquivo novo desta frente) é editado direto. Sem gate humano novo. Critérios 1, 28, 29 e 30 da história e seção 8 da spec ajustados.
- **M1 (recolhimento x testes).** Técnica única na spec 4.1 e no passo 2.2 (`forceMount` + `grid-template-rows` + `inert` + `aria-hidden`); três consultas de `AppShell.test` a ajustar com registro (2.4); risco R14.
- **M2 (precedência).** Grupo ativo sempre forçado aberto (montagem e a cada `tela`); demais seguem `ebi.nav`; grupos independentes (critério 9, spec 4.1).
- **M3 (posição única).** Tabela por breakpoint na spec 4.1/4.2; `useDesktop` com renderização condicional; seletor dentro da gaveta abaixo de 1024 px; rail com só o avatar; nome acessível mantido; risco R15 (critério 12).
- **M4 (36 x 44 px).** Critério 22 reescrito: a regra 44/40 vale para controles; itens da barra no desktop com 36 px (mínimo WCAG 2.5.8 de 24 px), gaveta com 44 px.
- **M5 (medição).** Pior caso definido na F0.3 (usuário seedado com mais itens ou união de papéis via interceptação de `GET /me`); rail medido (V1b/V2b); aritmética refeita: todos abertos ≈ 760 px (cabe em 1366x768, não em 1280x720, onde vale `rolagem-discreta`), estado inicial ≈ 470 px, rail ≈ 690 px; sem medição, V1/V2 ficam pendentes (R13).
- **M6 (dependências).** `cmdk` (runtime, `npm i`, `command.tsx` escrito à mão, sem CLI do shadcn que sobrescreveria `ui/dialog.tsx`) e `jest-axe` + `@types/jest-axe` (devDependencies, registrados em `src/teste/setup.ts`); critérios 26/27, spec seção 6, F0.5 e F7.4.
- **S1.** `TELAS_FORA_DO_MENU` em `ListaNav.tsx` como fonte do rótulo de `presenca` (sem importar `ROTULOS`).
- **S2.** G9 corrigido no plano de testes (única chave nova: `ebi.nav`).
- **S3.** Caminhos reais: `src/teste/contraste.test.ts` e `src/teste/setup.ts`.
- **S4.** ⌘K com `preventDefault`, ignorado com diálogo aberto, `kbd` por plataforma, `presenca` fora da lista.
- **S5.** Cabeçalho em 1024–1279 px (trilha truncada, busca só com ícone abaixo de `xl`); captura 1024x768 adicionada.
- **S6.** Nome acessível dos itens do rail por texto `sr-only`; tooltip só visual.
- **S7.** Nota ao orquestrador: o marcador `APPROVED` da v1 nesta pasta deve ser removido ou renomeado antes de liberar o desenvolvedor, para não valer como aprovação da v2.
- **S8.** Higiene do harness (sem `node_modules` nem `package-lock` em `docs/`; TOTP lido do seeder) e regra "pendente, nunca aprovado" na F0.3 e em R13.
