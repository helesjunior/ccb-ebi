# Revisão do plano v2 (redesign estrutural) — rodada 1

Documentos revisados: `01-story.md`, `02-spec.md`, `03-plan.md`, `04-test-plan.md` (com `referencias-visuais.md` como contexto). Conferidos contra o código atual em `frontend/` (implementação parcial da v1): `components/layout/AppShell.tsx`, `ListaNav.tsx`, `AppShell.test.tsx`, `ListaNav.test.tsx`, `App.tsx`, `teste/setup.ts`, `package.json`, `index.css`, lista de `components/` e `components/ui/`.

## Visão geral

O plano v2 responde de fato à reclamação do usuário: troca a estrutura (barra lateral com grupos recolhíveis, rail, cabeçalho com trilha/⌘K/contexto, menu da conta, composição nova de Início, tabelas e formulários) em vez de só recolorir, e traz um critério objetivo para o menu (`scrollHeight <= clientHeight` medido em 1366x768 e 1280x720). A tabela MANTIDO/REFEITO/DESCARTADO (spec seção 5) bate com o que existe na árvore: os componentes MANTIDOS existem (`Marca`, `CampoSenha`, `LoadingState`, `Obrigatorio`, `ui/avatar`, `ui/skeleton`, `teste/setup.ts` com os polyfills, `teste/contraste.test.ts`, `lib/tema.ts`, `public/favicon.svg`, fontes `@fontsource-variable/*` locais). Os DESCARTADOS também se confirmam no código: `overflow-y-auto` em volta da `ListaNav`, barrinha dourada de 3 px, itens `Button` de 44 px, cartão "Atuando como" no `RodapeNav` e `UsersRoundIcon` repetido. `cmdk` é viável: o `setup.ts` já tem `ResizeObserver` e `scrollIntoView`, e o Radix `Collapsible` já vem no pacote unificado `radix-ui`.

Encontrei, porém, um bloqueador ligado à regra do orquestrador (não tocar nas alterações não commitadas da outra frente) e várias ambiguidades na casca. Essas ambiguidades obrigariam o desenvolvedor a adivinhar e quebrariam testes existentes, o que vai contra o G2 ("nenhuma asserção removida").

---

## Bloqueadores

### B1 — F7.6 e F8 sobrescrevem arquivos com alterações não commitadas da outra frente (risco de perda de trabalho)
- **Severidade:** blocker
- **Local:** `03-plan.md` F7.6, F8 e R10; `04-test-plan.md` G10.
- **Problema:** o `git status` atual mostra como modificados pela outra frente (2.23, escalas) os arquivos `docs/CHANGELOG.md`, `docs/06-arquitetura/decisoes/README.md`, `docs/wiki/Mapa-das-telas.md`, `docs/wiki/Primeiros-passos.md`, `docs/wiki/Escalas.md`, `docs/wiki/Fluxo-do-responsavel.md` e praticamente todas as `docs/wiki/images/*.png`, recapturadas por aquela frente. A F7.6 manda editar `CHANGELOG.md`, o `README` das ADRs, `Mapa-das-telas.md`, `Primeiros-passos.md` "e as que descrevem o menu". A F8 manda substituir as imagens e diz que "substituí-las pelas novas é esperado". Como nada é commitado, sobrescrever um PNG apaga sem volta a versão da outra frente. Editar os `.md` mistura trechos das duas frentes no mesmo arquivo, e o orquestrador não consegue separá-los no commit. Isso viola a regra "há alterações não commitadas de outra frente na árvore que não podem ser tocadas". O R10 ("nenhum arquivo fora de `frontend/` e `docs/` desta frente") não protege nada aqui, porque esses arquivos estão em `docs/` e são compartilhados.
- **Correção sugerida:** antes de cada edição, o desenvolvedor compara a lista de arquivos com o `git status` salvo na F0.1. Para todo arquivo que já constava como modificado nessa lista, adotar uma de duas saídas, deixando escrita qual:
  - (a) não editar: gravar as capturas novas da wiki em `docs/esteira/2026-12-15-redesign-visual-interface/wiki-v2/` (mesmos nomes) e o texto proposto para `CHANGELOG`/wiki/README em `05-dev-notes.md`, para o orquestrador aplicar depois do commit da outra frente;
  - (b) a F7.6/F8 só começa depois que o orquestrador confirmar que a outra frente foi commitada. Isso cria um ponto de espera, então a opção (a) combina melhor com a "execução única sem gate".
  
  Só é seguro editar direto arquivos que não constam no `git status` da F0 (por exemplo `ADR-0036-identidade-visual-e-design-system.md`, desta frente). Ajustar o G10 para conferir também esses arquivos.

---

## Problemas maiores

### M1 — Testes existentes do `AppShell` quebram com grupos recolhidos por padrão; falta definir como o conteúdo recolhido sai da árvore de acessibilidade
- **Severidade:** major
- **Local:** `02-spec.md` 4.1 ("estado inicial = grupo da tela ativa aberto, os demais recolhidos"); `03-plan.md` 2.2 (`GrupoNav` com `Collapsible` + animação `grid-template-rows`) e 2.4 ("mantém os existentes"); `04-test-plan.md` T5/T6.
- **Problema:** `AppShell.test.tsx` renderiza com `tela='inicio'` e consulta `within(nav).getByRole('button', { name: 'Sessões' })` (linhas 120 e 129) e, na gaveta, `within(reaberta).getByRole('button', { name: 'Sessões' })` (linha 175). Com a regra nova, "Sessões e escalas" começa recolhido. O resultado depende de como o recolhimento for implementado, e o plano não diz qual usar:
  - Radix `CollapsibleContent` sem `forceMount` desmonta o conteúdo: o teste falha.
  - Com `forceMount` + `grid-template-rows: 0fr`, que é o necessário para a animação descrita, os itens continuam no DOM e o jsdom ainda os acha. No navegador, porém, ficam alcançáveis por Tab mesmo invisíveis (foco em elemento oculto, contra WCAG 2.4.7 e 2.4.11), a menos que recebam `inert` ou `hidden` ao fechar.
- **Correção sugerida:** fixar na spec e no plano uma técnica única. Por exemplo: `CollapsibleContent forceMount` + `data-state` + `inert` (e `aria-hidden`) quando fechado, com a animação em `grid-template-rows`; ou, sem `forceMount`, animar com `--radix-collapsible-content-height`. Registrar no plano 2.4 o ajuste exato dos três testes: abrir o grupo "Sessões e escalas" antes de consultar o item, ou renderizar com uma `tela` do grupo. A asserção continua igual e o ajuste vai para o log. Acrescentar ao T6 um caso de que item de grupo recolhido não é focável/acessível.

### M2 — Ativo dentro de grupo recolhido: regra de precedência entre estado persistido (`ebi.nav`) e "grupo ativo aberto"
- **Severidade:** major
- **Local:** `02-spec.md` 4.1; `03-plan.md` 2.2 (`useEstadoNav`); `04-test-plan.md` T6.
- **Problema:** a spec define um "estado inicial" (grupo ativo aberto) e, ao mesmo tempo, persistência de `grupos` em `ebi.nav`. O plano não diz o que acontece quando:
  - o estado persistido marca o grupo da tela ativa como fechado;
  - o usuário navega por ⌘K, por um atalho do Início ou pela trilha para uma tela de um grupo recolhido.
  
  Nesses casos o único indicador de item ativo (tile ouro + `aria-current`) fica escondido. O T6 ("grupo da tela ativa abre por padrão; estado persiste") é contraditório sem essa regra.
- **Correção sugerida:** regra explícita, por exemplo: "ao montar e a cada mudança de `tela`, o grupo que contém a tela ativa é forçado a abrir (e persistido); os demais seguem o `ebi.nav`; sem `ebi.nav`, só o grupo ativo abre". Se a preferência for limitar o pior caso de altura, decidir se abrir um grupo fecha os outros (acordeão) ou não. Teste: navegar para `participantes` com `ebi.nav` marcando "Participantes" fechado deve abrir o grupo, e o item fica com `aria-current`.

### M3 — Menu da conta e seletor "Atuando como": posição por breakpoint ambígua e risco de instâncias duplicadas
- **Severidade:** major
- **Local:** `02-spec.md` 4.1 item 3 (rodapé com menu da conta) e 4.2 (avatar no cabeçalho "o mesmo do rodapé em ≥ `lg`; no celular só o avatar aqui"; seletor "no celular, vai para dentro da gaveta/menu da conta"); `03-plan.md` 2.2 ("no celular aparece dentro da gaveta"); `04-test-plan.md` T10/T11.
- **Problema:**
  1. Não fica claro se, em ≥ `lg`, o menu da conta aparece **duas vezes** (rodapé e avatar do cabeçalho). Se aparecer, há dois gatilhos com o nome do usuário. O teste atual `screen.getByRole('button', { name: /Carla Souza/ })` (linha 141) falha por múltiplas correspondências, porque o jsdom não aplica `hidden lg:flex`. Também contraria a regra de não repetir no cabeçalho o que já está na barra.
  2. O seletor de contexto tem dois destinos diferentes para "celular" (gaveta **ou** menu da conta), e a faixa 768–1023 px, que usa gaveta (spec seção 8), não é definida. Pôr um `Select` do Radix dentro de um `DropdownMenu` é um antipadrão de foco e teclado: dois componentes com foco preso e `Esc` concorrente.
  3. O modo rail (68 px) não comporta "avatar + nome + papel" no rodapé, e o plano não diz como fica o gatilho do menu da conta no rail.
  4. Na forma compacta, o rótulo visível "Atuando como" some. O nome acessível fica só no `aria-label="Contexto de atuação"`, sem relação com o texto visível do gatilho (papel + escopo).
- **Correção sugerida:** uma tabela de posições na spec:
  - ≥ `lg`: menu da conta **só** no rodapé da barra (no rail, só avatar com `aria-label="Menu da conta"` e tooltip) e nenhum avatar no cabeçalho; ou o inverso, mas um só;
  - < `lg`: avatar no cabeçalho, seletor de contexto **dentro da gaveta**, nunca no menu da conta.
  
  Exigir que exista no máximo um gatilho do menu da conta e um `combobox` "Contexto de atuação" montados ao mesmo tempo. Usar renderização condicional por `matchMedia`, ou aceitar duas instâncias e documentar o ajuste de consulta. O `setup.ts` simula `matchMedia` com `matches:false`; definir qual ramo os testes exercitam. Manter um texto "Atuando como" visível ou `sr-only` dentro do gatilho para o nome acessível.

### M4 — Altura do item da barra (36 px) contradiz o critério A22 (≥ 40 px no desktop), e a conta de caber depende disso
- **Severidade:** major
- **Local:** `01-story.md` critério 22 ("alvos ≥ 44 px no celular (≥ 40 px desktop)"); `02-spec.md` 4.1 ("item 36 px … Pior caso aberto ≈ 720 px").
- **Problema:** com 36 px o A22 não passa. Com 40 px o pior caso aberto vai a cerca de 776 px (14×40 + 3×32 + 56 + 64), acima de 768 e de 720, e os paddings e o espaçamento entre grupos nem entraram na conta. A F2 tem o A22 como critério de saída, então o desenvolvedor vai ter de escolher sozinho entre violar o critério e mudar a medida.
- **Correção sugerida:** declarar na história que o A22 vale para **controles** e que os itens de navegação da barra no desktop usam 36 px, acima do mínimo de 24 px da WCAG 2.2 (2.5.8). Também refazer a conta do pior caso com os paddings reais e registrar o número esperado.

### M5 — Medição do "papel com mais itens" e do rail não está bem definida
- **Severidade:** major
- **Local:** `03-plan.md` 0.3 e 2.5; `04-test-plan.md` V1–V3.
- **Problema:**
  - Pelas listas de `ListaNav.tsx`, os papéis isolados com mais itens na barra (sem "Minha conta") são `super_admin` e `coordenadora_chefe`, com 12 cada. Os 14 da spec só aparecem com união de papéis, e os usuários do seeder com dois papéis (chefe, auxiliar) exigem `X-Acting-Scope`. O plano manda "descobrir por `itensVisiveis`", mas não diz qual usuário do seeder dá o máximo, nem se `usuario.papeis` vindo de `/me` é a união ou só o papel em atuação. Sem isso, o V1/V2 pode passar medindo um caso que não é o pior.
  - O rail mostra **todos** os itens de todos os grupos ("sem acordeão"), cerca de 14×36 + marca + rodapé + separadores, e não é medido em 1280x720.
  - O V3 (todos abertos) aceita barra fina no hover, mas não diz que viewport usar.
- **Correção sugerida:**
  - Na F0.3, o harness registra para cada usuário do seeder a contagem de itens da barra e escolhe o de maior contagem. Se nenhum chegar a 14, o modo `medir-menu` injeta o pior caso aceitando `--papeis a,b,...` (renderização de teste da casca servida pelo `npm run dev`) ou o desenvolvedor documenta que o pior caso real é 12.
  - Acrescentar V1b/V2b: rail em 1366x768 e 1280x720 sem rolagem.
  - No V3, fixar 1280x720.

### M6 — Dependências: "apenas `cmdk`" contradiz `jest-axe`, e o caminho via CLI do shadcn pode sobrescrever primitivos
- **Severidade:** major
- **Local:** `01-story.md` A26 e A27; `02-spec.md` seção 6 ("Sem outra"); `03-plan.md` 0.5 e 7.4; `04-test-plan.md` T28.
- **Problema:**
  - O A27 e o T28 exigem `jest-axe` como devDependency, mas a spec diz "Nova: `cmdk` … Sem outra". O desenvolvedor vai bater nessa contradição na F7. `jest-axe` também pede `@types/jest-axe` (ou uma declaração local) e a extensão do `expect` do Vitest.
  - `npx shadcn@latest add command` busca o registro na rede e pode pedir para sobrescrever `components/ui/dialog.tsx`, que a v1 já alterou e a F1.2 vai refazer. O componente gerado também pode importar `cn` de outro caminho (R11). Numa execução sem gate, uma pergunta interativa ou uma sobrescrita silenciosa é um risco real.
- **Correção sugerida:**
  - Na spec seção 6, listar as duas: `cmdk` (dependência de runtime) e `jest-axe` (+ tipos; devDependency). Plano 7.4: registrar a configuração no `teste/setup.ts`.
  - Plano 0.5: usar direto `npm i cmdk` e escrever `components/ui/command.tsx` à mão sobre o `Dialog` existente. Se usar a CLI, rodar com recusa de sobrescrita e conferir o diff de `ui/dialog.tsx`, que não pode mudar por causa dela.

---

## Sugestões (minor)

### S1 — `caminhoDaTela('presenca')` depende de rótulo que não está na `ListaNav`
- **Local:** `03-plan.md` 2.1; `04-test-plan.md` T4; `02-spec.md` 4.2 ("derivada do grupo em `ListaNav` + `ROTULOS`").
- **Problema:** `ROTULOS` é local de `App.tsx` e não é exportado, e `presenca` não está em `ITENS`. Assim `caminhoDaTela` não tem de onde tirar "Presença" sem importar de `App.tsx`, o que criaria um ciclo.
- **Correção:** declarar em `ListaNav.tsx` um mapa mínimo para telas fora do menu (`presenca: { pai: 'sessoes', rotulo: 'Presença' }`), ou montar o último nível da trilha com a prop `titulo` que o `AppShell` já recebe.

### S2 — G9 com resultado esperado errado
- **Local:** `04-test-plan.md` G9.
- **Problema:** `rg "localStorage|sessionStorage" frontend/src` encontra hoje `App.tsx` (`sessionStorage.getItem('ebi.token')`), `api/sessao.ts`, `lib/tema.ts`, `TemaToggle.tsx` e `pages/Vinculos.test.tsx`. Por isso o esperado "só `ebi.tema` e `ebi.nav`" nunca passa.
- **Correção:** "comparado com a F0, a única chave nova é `ebi.nav`; nenhuma chave de sessão alterada".

### S3 — Caminhos errados no plano de testes
- **Local:** `04-test-plan.md` T1 (`lib/contraste.test.ts`) e a nota final (`src/test/setup.ts`).
- **Correção:** os arquivos reais são `src/teste/contraste.test.ts` e `src/teste/setup.ts`.

### S4 — Atalho global ⌘K/Ctrl+K
- **Local:** `02-spec.md` 4.2; `03-plan.md` 2.2.
- **Problema:** Ctrl+K é atalho do navegador (busca na barra de endereço no Firefox e no Edge). Sem `preventDefault`, a paleta e o navegador disputam a tecla. Com um `Dialog`/`Sheet` já aberto, abrir a paleta empilha armadilhas de foco.
- **Correção:** `preventDefault` no handler; ignorar o atalho quando já houver um diálogo modal aberto; `kbd` mostrando "Ctrl K" fora do macOS. A paleta não deve listar `presenca`, que depende de `sessaoAtiva`; o `itensVisiveis` já a exclui, basta registrar isso no teste.

### S5 — Cabeçalho entre 1024 e 1279 px
- **Local:** `02-spec.md` 4.2.
- **Problema:** com a barra de 264 px, sobram cerca de 760 px para trilha + busca de 240 px + seletor compacto + tema + avatar. Pode quebrar linha ou cortar a trilha.
- **Correção:** a trilha trunca (`min-w-0 truncate`, só o último nível abaixo de `xl`); a busca vira só ícone abaixo de `xl`; incluir 1024x768 nas capturas da F2.

### S6 — Nome acessível dos itens no rail
- **Local:** `02-spec.md` 4.1 (rail).
- **Problema:** o T8 já exige que o `aria-label` permaneça, mas a spec não diz como. O `Tooltip` do Radix fornece só descrição (`aria-describedby`), não nome.
- **Correção:** registrar na spec que o texto vira `sr-only` (ou o item recebe `aria-label`) no rail, e que o tooltip é apenas visual e descritivo.

### S7 — Marcador `APPROVED` da v1 na pasta
- **Local:** `docs/esteira/2026-12-15-redesign-visual-interface/APPROVED`.
- **Problema:** o arquivo vem da aprovação do plano v1. Se o fluxo da esteira usa esse arquivo como gate, a v2 pode parecer aprovada antes da revisão.
- **Correção (para o orquestrador):** remover ou renomear o marcador da v1 antes de liberar o desenvolvedor, e recriá-lo só quando a v2 for aprovada.

### S8 — Harness e ambiente
- **Local:** `03-plan.md` 0.3, R13.
- **Observação:** a abordagem é viável: o `puppeteer-core` fica fora do repositório com `--prefix` numa pasta temporária, e o script fica em `docs/esteira/...`. Registrar que nenhum `node_modules` ou `package-lock.json` pode surgir dentro de `docs/`. Registrar também que o TOTP vem do segredo do seeder, sem depender de dado real. Se o ambiente Docker ou o navegador falhar, o R13 faz a F2.5 virar "não verificado", e o critério central do pedido (menu sem barra) deixa de ser comprovado. Nesse caso, marcar o V1/V2 explicitamente como pendente no `05-dev-notes.md`, nunca como aprovado.

---

## Respostas aos pontos pedidos pelo orquestrador

- **Tabela MANTIDO/REFEITO/DESCARTADO x código:** confere (ver visão geral). Nada marcado como MANTIDO está ausente, e tudo marcado como DESCARTADO existe de fato na v1.
- **Resolve a reclamação de forma mensurável:** sim, na estrutura. A medição do menu existe, mas precisa do caso pior bem definido e do rail (M5) e da medida de item coerente com o A22 (M4).
- **Critérios visuais testáveis:** sim, em sua maioria (V1–V3 automáticos, V e M com capturas por fase). G9 e os caminhos precisam de correção (S2, S3).
- **`cmdk` e harness:** viáveis. O `cmdk` deve entrar sem a CLI sobrescrever primitivos, e o `jest-axe` precisa ser declarado (M6). Harness em S8.
- **Mover "Minha conta" e o seletor:** viável, mas a spec precisa definir uma posição única por breakpoint e o comportamento no rail (M3), além da técnica de recolhimento e do ajuste dos testes (M1, M2).
- **Offline/presença:** risco baixo. A mudança é só de apresentação, o fluxo de `Presenca` não muda (o "Voltar" continua desabilitado durante o envio) e há M11/C1 com a rede desligada. A trilha e o ⌘K só acrescentam saídas que a barra lateral já oferecia.
- **F0–F8 numa execução sem commit/branch:** executável depois do B1 (opção (a) recomendada, que não cria gate). As outras dependências de ambiente estão cobertas pelo R13 com o cuidado de S8.

## Conclusão

Um bloqueador (B1: não sobrescrever as alterações não commitadas da outra frente em `docs/wiki` e `docs/CHANGELOG.md`/README) e seis problemas maiores concentrados na casca: técnica de recolhimento e testes existentes, precedência do estado dos grupos, posição única do menu da conta e do seletor, altura do item contra o A22, definição do pior caso e do rail na medição, e dependências. Todos têm correção pontual nos documentos, sem mudar as decisões do usuário.

VERDICT: CHANGES_REQUESTED
