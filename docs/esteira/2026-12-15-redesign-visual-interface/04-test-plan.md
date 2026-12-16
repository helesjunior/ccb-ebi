# 04 — Plano de testes: Redesign estrutural (v2)

Escopo: validar que (1) nada de comportamento mudou, (2) a nova estrutura cumpre os critérios visuais objetivos da história (8–20), (3) acessibilidade e modo escuro seguem corretos. O jsdom não calcula layout nem contraste real: a parte visual é verificada por **medição com o navegador (harness de captura)** e por **conferência das capturas**. Não existe regressão visual automática (observação ao fim).

## Comandos

Todos em `C:\Users\arl0001\Documents\Projetos\ccb-ebi\frontend`:

```
npm run lint
npx tsc -b
npm test
npx vitest run src/components/layout src/components/ui src/teste/contraste.test.ts
npx vitest run src/pages/Inicio.test.tsx src/pages/Login.test.tsx
npm run build
```

Build na base `/` (confere o segundo destino; `frontend/dist` não entra em commit):

```
# bash
VITE_OUT_DIR=dist npm run build
# PowerShell
$env:VITE_OUT_DIR='dist'; npm run build; Remove-Item Env:VITE_OUT_DIR
```

Verificação de cores brutas (deve retornar vazio, salvo `bg-black/50` em `dialog`/`sheet`):

```
rg -n "(bg|text|border|ring|fill|stroke|from|to|via)-(white|black|red|green|blue|amber|yellow|orange|gray|slate|zinc|neutral|stone|emerald|teal|sky|indigo|violet|purple|pink|rose)(-[0-9]+)?(/[0-9]+)?|#[0-9a-fA-F]{3,8}" frontend/src --glob "*.tsx" --glob "!*.test.tsx"
```

Classe nova realmente gerada no CSS do build (exemplos; ajustar à lista final):

```
rg -c "rolagem-discreta|animar-entrada|bg-primary-soft|text-tone-" backend/public/spa/assets --glob "*.css"
```

Escopo de arquivos (sem `main...HEAD`, pois o desenvolvedor não faz commit): comparar `git status --short` com o salvo na F0 (seção "Protegidos" de `05-dev-notes.md`); nada novo fora de `frontend/` e `docs/` desta frente, e nenhum arquivo protegido (modificado na F0 pela outra frente) alterado por esta:

```
git status --short
git diff --stat -- docs/CHANGELOG.md docs/06-arquitetura/decisoes/README.md docs/wiki
ls docs/esteira/2026-12-15-redesign-visual-interface/wiki-v2
```

O `git diff --stat` acima deve ser idêntico ao registrado na F0.

Medição visual (harness da F0.3, fora do `package.json` do app; sem `node_modules` nem `package-lock.json` dentro de `docs/`):

```
node docs/esteira/2026-12-15-redesign-visual-interface/ferramentas/capturar.mjs medir-menu --pior-caso --viewport 1366x768
node docs/esteira/2026-12-15-redesign-visual-interface/ferramentas/capturar.mjs medir-menu --pior-caso --viewport 1280x720 --rail
node docs/esteira/2026-12-15-redesign-visual-interface/ferramentas/capturar.mjs capturar --fase fN --tamanhos 375x812,768x1024,1024x768,1440x900 --temas claro,escuro
```

`--pior-caso` usa o usuário seedado com mais itens ou, se nenhum chegar ao máximo, a união de papéis injetada na resposta de `GET /me` (F0.3).

## A. Não regressão (G)

| ID | Caso | Como | Esperado |
|---|---|---|---|
| G1 | Suíte completa | `npm test` | Mesmo número de testes da F0 ou maior; todos verdes |
| G2 | Nenhum teste enfraquecido | Revisão do diff de `*.test.*` | Só mudaram consultas por mudança de marcação, cada uma registrada em `05-dev-notes.md`; nenhuma asserção removida |
| G3 | Contrato de API e cabeçalhos | `git diff` de `src/lib/api.ts`, `src/lib/*` de dados | Sem mudança em URLs, métodos, corpos, `Idempotency-Key`, `X-Acting-Scope` |
| G4 | `itensVisiveis` inalterado | `ListaNav.test.tsx` (casos por papel existentes) | Mesmas telas por papel que na F0 |
| G5 | Lint/tipos | `npm run lint`, `npx tsc -b` | Sem erros |
| G6 | Build dos dois destinos | comandos acima | Sucesso; `index.html` com `theme-color`; fontes locais |
| G7 | Sem requisições externas | Aba de rede na captura | Nenhuma a CDN/fonte externa |
| G8 | Sem git pelo desenvolvedor | `git log -3` e `git branch` | Sem commit/branch novos desta frente |
| G9 | Chaves de armazenamento | `rg -n "(local|session)Storage" frontend/src`, comparado com a F0 | Comparado com a F0, a única chave nova é `ebi.nav` (só estado de interface, sem dados pessoais); `ebi.tema` e as chaves de sessão existentes não foram alteradas |
| G10 | Backend, docs de API e arquivos da outra frente intactos | `git status` e `git diff --stat` dos protegidos (comandos acima) | Nada de `backend/` nem `docs/04-api/` alterado por esta frente; `docs/CHANGELOG.md`, `decisoes/README.md`, `.md` e PNG de `docs/wiki` que constavam como modificados na F0 seguem idênticos ao registrado; `wiki-v2/` existe e `docs/wiki/images/` não recebeu gravação desta frente |

## B. Novos testes automatizados (vitest)

Cada item inclui o arquivo ao lado do código. Entradas e esperado:

| ID | Arquivo | Caso | Esperado |
|---|---|---|---|
| T1 | `src/teste/contraste.test.ts` | Pares novos, claro e escuro: texto da barra sobre cada extremo do gradiente, `--sidebar-muted`, ícone índigo sobre ouro, `-strong` sobre `-soft`, `--chart-n` sobre `--card` (3:1), `--tone-*` | Todos >= limite (4,5:1 texto; 3:1 não-textual); cada token de `:root` tem versão `.dark` |
| T2 | `ListaNav.test.tsx` | `gruposVisiveis` por papel | Ordem dos grupos conforme spec 4.1; grupo sem item some; cada papel isolado com no máximo 12 itens e a união de papéis com no máximo 14 |
| T3 | `ListaNav.test.tsx` | Meu perfil/Dispositivos/Privacidade | Seguem em `itensVisiveis`; não aparecem na barra, aparecem no menu da conta |
| T4 | `ListaNav.test.tsx` | `caminhoDaTela('presenca')` e de uma tela do menu | `presenca` resolve por `TELAS_FORA_DO_MENU`: `[Sessões e escalas, Sessões, Presença]`; tela do menu: `[grupo, item]`; id desconhecido não quebra |
| T5 | `AppShell.test.tsx` | Estrutura | Um `h1` focado ao trocar de tela; `document.title` com `· EBI`; skip-link; `aria-current="page"` no item ativo, um só |
| T6 | `AppShell.test.tsx` | Grupos | Clicar no rótulo alterna `aria-expanded`; sem `ebi.nav`, só o grupo da tela ativa abre; estado persiste em `ebi.nav` |
| T6b | `AppShell.test.tsx` | Precedência | `ebi.nav` com o grupo "Participantes" fechado e `tela='participantes'` (montagem) abre o grupo, persiste e o item tem `aria-current`; ao trocar `tela` por rerender para outro grupo fechado, ele abre; grupos não ativos seguem o `ebi.nav` |
| T6c | `AppShell.test.tsx` | Grupo recolhido fora da árvore de acessibilidade | Itens de grupo fechado têm `inert`/`aria-hidden` no contêiner: `getByRole('link'/'button', {name})` não os encontra e não recebem foco por Tab; ao abrir ficam acessíveis. Registrar o ajuste das três consultas "Sessões" do arquivo (linhas ~120, ~129, ~175) abrindo o grupo antes ou renderizando com `tela` do grupo |
| T7 | `AppShell.test.tsx` | `localStorage` falhando (spy que lança) | Não quebra; usa valor padrão |
| T8 | `AppShell.test.tsx` (mock `matchMedia` `matches:true`) | Rail | Botão "Recolher menu" esconde rótulos visuais mas o **nome acessível de cada item permanece** (`getByRole(..., {name: 'Sessões'})` encontra o item no rail; texto `sr-only`); foco no item mostra tooltip |
| T9 | `AppShell.test.tsx` (ramo `matches:false`) | Gaveta | Botão de menu abre `dialog`; escolher tela fecha e devolve foco; `Esc` fecha; itens da gaveta com altura 44 px (classe) |
| T10 | `AppShell.test.tsx`, dois ramos | Contexto: instância única | Ramo `matches:true`: um único `combobox` "Contexto de atuação", no cabeçalho, e nenhum na gaveta. Ramo `matches:false`: um único, dentro da gaveta aberta, nenhum no cabeçalho. Só com `escopos.length > 0`; trocar chama `onTrocarEscopo` com a mesma chave; nunca dentro de `menu` |
| T11 | `AppShell.test.tsx`, dois ramos | Menu da conta: gatilho único | Ramo `matches:true`: um único gatilho (nome da pessoa) no rodapé da barra; no rail só o avatar com o mesmo nome acessível; nenhum avatar no cabeçalho. Ramo `matches:false`: um único gatilho no cabeçalho. Abre por clique; contém Editar perfil, Dispositivos, Privacidade e "Sair" destrutivo; Sair chama `onSair`; itens chamam `onSelecionarTela`. Os testes existentes por `/Carla Souza/` (linha ~141) passam sem ambiguidade (`getBy`, não `getAllBy`) |
| T12 | `AppShell.test.tsx` | Trilha | `presenca` mostra três níveis; pai "Sessões" clicável chama `onSelecionarTela('sessoes')`; último com `aria-current="page"` |
| T12b | `AppShell.test.tsx` | Cabeçalho em 1024–1279 | Classes: trilha com truncamento e só o último nível abaixo de `xl`; busca com rótulo visível só em `xl+` e botão com nome acessível "Buscar" abaixo; "Atuando como" `sr-only` abaixo de `xl`. A verificação visual fica na captura 1024x768 |
| T13 | `PaletaComandos.test.tsx` | ⌘K / Ctrl+K | Abre diálogo; o evento tem `defaultPrevented` verdadeiro; lista só `itensVisiveis` do papel e ações locais (tema, Sair); **não lista `presenca`**; digitar filtra; Enter navega; `Esc` fecha e devolve o foco; nenhuma chamada de rede |
| T13b | `PaletaComandos.test.tsx` / `AppShell.test.tsx` | Atalho com modal aberto | Com um `dialog` aberto (gaveta ou `ConfirmarAcao`), ⌘K/Ctrl+K não abre a paleta e não faz `preventDefault`; dica `kbd` mostra "⌘ K" quando a plataforma é macOS e "Ctrl K" nas demais (mock de `navigator.platform`) |
| T14 | `PaletaComandos.test.tsx` | Papel sem Administração | Itens de Administração não aparecem |
| T15 | `StatCard.test.tsx` | Estados | valor, `carregando` (esqueleto), indisponível ("—"), `data-testid` repassado, `Sparkline` só quando há série |
| T16 | `Sparkline.test.tsx` | Série | `role="img"` com `aria-label`; série vazia não renderiza |
| T17 | `PageHeader.test.tsx`, `SectionCard.test.tsx` | Pré-título, descrição, ações, tile de ícone | Renderiza; ícone `aria-hidden` |
| T18 | `StatusBadge.test.tsx` | Variantes | Ponto + texto; estado desconhecido neutro; cor nunca é a única informação |
| T19 | `EmptyState.test.tsx` | `ilustracao` | SVG `aria-hidden`; título e ação visíveis |
| T20 | `FormField.test.tsx` | `icone` | `label` ligado ao campo; erro com `aria-describedby`; ícone `aria-hidden` |
| T21 | `RodapeAcoes.test.tsx` | Ações | Botões primário/secundário; `carregando` desabilita; rodapé fixo não retira os botões do fluxo de tabulação |
| T22 | `CelulaPessoa.test.tsx` | Iniciais | Nome vazio não quebra; iniciais corretas; id secundário |
| T23 | `MenuAcoesLinha.test.tsx` | Regra das 3 ações | 1–2 ações: botões visíveis; 3+: menu com gatilho de nome acessível "Ações de {nome}" |
| T24 | `TabelaResponsiva.test.tsx` | Existentes + avatar/menu | Verdes; cartão no celular mantém todas as ações |
| T25 | `Inicio.test.tsx` | KPIs, testids `usuario-nome`, `aniversarios-12`, `pendencias-escala`; estado "tudo em dia"; aviso MFA | Mantidos e verdes |
| T26 | `Login.test.tsx`, `AceitarConvite.test.tsx` | Fluxos | Verdes; campos/rótulos/botão "Validar" intactos |
| T27 | Testes de telas | Ações movidas a menu | Cada teste reabre o menu quando necessário; registrado |
| T28 | `jest-axe` + `@types/jest-axe` (devDependencies; `expect.extend(toHaveNoViolations)` registrado em `src/teste/setup.ts`) | `AppShell` (ramos `matches:true` e `false`), `PaletaComandos`, `Inicio`, `Login` e 2 telas por módulo | Sem violações sérias/críticas; o matcher está disponível sem importação por teste; sem outra dependência nova além de `cmdk` e `jest-axe` |

## C. Verificações visuais objetivas (harness com navegador real)

Executar após a F2 e repetir na F7. **Pior caso** (igual à F0.3): o usuário seedado com mais itens (contar `itensVisiveis(papeis).length` por usuário e anotar qual); se nenhum seedado chegar ao máximo, o harness injeta a união de papéis na resposta de `GET /me`. Cada papel isolado tem até 12 itens; 14 só com união. Se o harness não conseguir medir, V1, V2, V1b, V2b e V3 ficam **pendentes** e nunca são marcados como aprovados.

| ID | Medição | Esperado |
|---|---|---|
| V1 | Navegação da barra expandida, estado inicial (só o grupo ativo aberto), 1366x768, pior caso | `scrollHeight <= clientHeight`; barra de rolagem não visível (≈ 470 px previstos) |
| V2 | Idem em 1280x720 | Idem |
| V1b | Rail (68 px), 1366x768, pior caso | Sem rolagem (`scrollHeight <= clientHeight`; ≈ 690 px previstos) |
| V2b | Rail, 1280x720, pior caso | Sem rolagem |
| V3 | Todos os grupos abertos manualmente, pior caso | 1366x768: sem rolagem (≈ 760 px, margem pequena; registrar o valor medido). 1280x720: pode aparecer a barra fina `rolagem-discreta`, só com o mouse sobre a navegação; nada cortado sem rolagem possível |
| V4 | Rail | Largura entre 64 e 72 px; tooltip por hover e por foco; clique expande; estado persiste ao recarregar |
| V5 | Item ativo | Exatamente um elemento com `aria-current="page"` na barra; indicador único (tile ouro + fundo); o grupo do item ativo está aberto mesmo com `ebi.nav` dizendo o contrário |
| V5b | Alturas de alvo | Itens da barra no desktop com 36 px; itens da gaveta com 44 px; botões/controles do cabeçalho e do conteúdo com 44 px no celular e 40 px no desktop (medir por `getBoundingClientRect`) |
| V6 | 375x812 | Sem rolagem horizontal (`documentElement.scrollWidth <= innerWidth`) em todas as telas capturadas; gaveta abre e fecha |
| V7 | 768 e 1023 | Gaveta (sem barra fixa); 1024 e mais: barra fixa |
| V8 | Cabeçalho (1440x900, 1280x720 e 1024x768) | ≥ 1024: trilha, busca (com atalho visível a partir de `xl`; só ícone em 1024–1279), contexto (quando houver), tema; sem avatar no cabeçalho (conta no rodapé da barra); trilha truncada sem quebrar linha nem sobrepor a busca em 1024x768; `h1` presente. < 1024: botão de menu, trilha curta, tema, avatar da conta; seletor de contexto dentro da gaveta |
| V9 | Início por papel | KPIs, "Próximos passos" e atalhos agrupados; nenhum bloco de 9 cartões iguais |
| V10 | Tabelas | Linha de cabeçalho 12 px, avatar nas listas de pessoas, ponto no `StatusBadge` |
| V11 | Formulários longos | Seções em cartões; rodapé de ações fixo apenas com 2+ seções; foco nunca coberto (Tab até o último campo e conferir) |
| V12 | Login/convite | Duas colunas em >= 1024; faixa compacta no celular |
| V13 | Fontes | Peso total dos arquivos de fonte carregados <= 150 KB; sem requisição externa |
| V14 | Cores brutas | Comando `rg` vazio |

Cada fase salva capturas em `depois-v2-fN/` (as da wiki, na F8, vão para `wiki-v2/`) e o desenvolvedor abre as imagens para conferir; revisor/tester repetem por amostragem.

## D. Checklist manual por fase (M)

| ID | Item |
|---|---|
| M1 | Teclado: Tab percorre barra, cabeçalho, conteúdo; foco sempre visível (anel 3 px); Enter/Espaço ativam; `Esc` fecha menus, gaveta e ⌘K devolvendo o foco |
| M2 | Gaveta: foco preso dentro enquanto aberta; fechar volta ao botão |
| M3 | `prefers-reduced-motion`: sem animação de entrada, colapso e hover sem movimento |
| M4 | Escuro: as telas da fase sem texto ilegível, bordas e sombras visíveis, gráficos/ícones com contraste |
| M5 | Alvos de toque >= 44 px no celular (itens da gaveta, botões de linha, presença) |
| M6 | Zoom de 200% e fonte maior: sem sobreposição, sem perda de conteúdo |
| M7 | Estados: carregando (esqueleto da mesma forma), vazio (ilustrado), sem resultados, erro (com ação de tentar de novo) |
| M8 | Formulários: rótulos, erros ligados, rodapé fixo sem cobrir campo focado |
| M9 | Ações destrutivas seguem com `ConfirmarAcao` e texto original |
| M10 | Breakpoints 768 e 1023 (gaveta) e 1024 (barra) |
| M11 | Presença com a rede desligada: marcar, ver o contador de pendentes, religar e sincronizar (inalterado) |
| M12 | `theme-color` no navegador móvel acompanha claro/escuro |

## E. Casos complexos para o `super-testador`

| ID | Caso | Por que é complexo |
|---|---|---|
| C1 | Presença offline (ADR-0016) em celular real/emulado | Marcação, fila, reconexão e sincronização; a marcação foi retocada visualmente, mas o fluxo não pode mudar |
| C2 | `Escalas` ponta a ponta (montar, copiar, desfazer, pendências) | Tela de 946 linhas refeita por seções, vários estados e diálogos |
| C3 | Foco e teclado da casca: gaveta, rail com tooltip, ⌘K, menu da conta, diálogos aninhados | Interações de foco que o jsdom reproduz mal; exige navegador |
| C4 | Contraste real de combinações compostas (gradiente da barra, `-soft`, ouro, escuro) em capturas | O teste lê tokens, não as composições |
| C5 | `Vinculos` e `Mesclagem` com ações movidas a menu e confirmações | Fluxos sensíveis (LGPD), muitos estados |
| C6 | Escopo e permissão por papel no novo menu e na paleta ⌘K (`X-Acting-Scope`) | Cada papel deve ver só o permitido; papel com dois papéis exige trocar o contexto |
| C7 | Ajuste da barra por papel e resolução (V1, V2, V1b, V2b, V3 no pior caso e em todos os papéis seedados, 1366x768, 1280x720, 1440x900) | Matriz papel x resolução, expandida e em rail; o pior caso pode exigir interceptar `GET /me`; critério central do pedido |
| C8 | Build dos dois destinos e fontes | Base `/spa/` e `/` com fontes locais e sem requisições externas |
| C9 | Auditoria de privacidade das imagens da wiki (as de `wiki-v2/`) | Nenhum dado real de criança, e-mail ou nome real nas capturas; e nenhum arquivo de `docs/wiki/images/` gravado por esta frente |
| C10 | Comparação visual final com `referencias-visuais.md` (estrutura, ícones, formulários, menus) | Julgamento visual, para evitar nova rejeição |

## F. Critérios de saída por fase

| Fase | Passa quando |
|---|---|
| F0 | Linha de base registrada (inclui a lista "Protegidos" do `git status`); harness captura e mede o pior caso; `cmdk` instalado (sem alterar `ui/dialog.tsx`) |
| F1 | G1, G5, G6; T1, T15 a T24; capturas da página-modelo conferidas |
| F2 | T2 a T14 (incluindo T6b, T6c, T12b, T13b); V1, V1b, V2, V2b, V3, V4 a V8, V5b; M1 a M3 |
| F3 | T25, T26; V9, V12; M4, M7 |
| F4 | Testes de Participantes verdes (T27); V10, V11; M5, M8, M9 |
| F5 | Testes de Sessões/Presença/Escalas verdes; M11 aprovado; V10, V11 |
| F6 | Testes de Administração/conta verdes; V10, V11 |
| F7 | V14, T28, G1 a G10, C4, M1 a M12; ADR-0036 reescrito; texto de CHANGELOG, índice de ADR e wiki pronto em `05-dev-notes.md` (nenhum arquivo protegido editado) |
| F8 | Todas as imagens referenciadas pela wiki existem em `wiki-v2/`, abertas e conferidas; C9; `docs/wiki/images/` sem gravação desta frente |

## Observações

- Não há teste de regressão visual automática (ferramenta pesada fora de escopo); a proteção é a conferência por captura em cada fase e a medição objetiva do menu.
- jsdom não aplica CSS nem layout: `scrollHeight`, largura de barra e contraste real só pelo navegador (seção C).
- Polyfills de `matchMedia` (`matches:false`), `ResizeObserver` e `scrollIntoView` estão em `src/teste/setup.ts`, onde também entra o registro do `jest-axe`; `cmdk` e Radix Tooltip podem exigir outros (registrar ao acrescentar). O ramo desktop da casca é testado com mock local de `window.matchMedia` (`matches:true`), como em `TabelaResponsiva.test.tsx`.
- Se o ambiente de captura (Docker/Chrome) falhar, registrar no `05-dev-notes.md`, manter a verificação por teste e inspeção de CSS, e marcar V1, V2, V1b, V2b, V3 (e demais medições) como **pendentes**, nunca aprovados; sinalizar ao orquestrador.
