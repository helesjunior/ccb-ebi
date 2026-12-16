# Revisão do plano v2 (redesign estrutural): rodada 2 (final)

Escopo desta rodada:
1. Conferir se cada ponto da `review-v2-1.md` (B1, M1–M6, S1–S8) foi corrigido nos quatro documentos.
2. Conferir se as correções criaram bloqueadores novos ou contradições.

Não reabri pontos que já estavam corretos. Arquivos conferidos no código:
- `frontend/src/components/layout/AppShell.tsx`, `AppShell.test.tsx` (linhas 112–178) e `ListaNav.tsx`;
- `frontend/src/components/ConfirmarAcao.tsx`, `TabelaResponsiva.tsx` e `TabelaResponsiva.test.tsx`;
- `frontend/src/teste/setup.ts` e `frontend/package.json` (React 19, `radix-ui` unificado, user-event 14);
- `frontend/src/App.tsx` (`GET /me`);
- a lista de modificados no `git status` inicial.

## 1. Verificação dos pontos da rodada 1

| Ponto | Situação | Evidência |
|---|---|---|
| **B1** (arquivos da outra frente) | **Corrigido** | A regra de "Protegidos" está em 5 lugares: história, crit. 1, 28, 29 e 30; spec seção 8; plano (regras gerais, F0.1, F7.6, F7.7, F8, R10); G10; e a saída da F8. Os arquivos citados batem com o `git status` (`docs/CHANGELOG.md`, `decisoes/README.md`, wiki `Escalas`, `Fluxo-do-responsavel`, `Mapa-das-telas`, `Primeiros-passos` e os PNG). As capturas vão para `wiki-v2/` e os textos para `05-dev-notes.md`. A conferência final usa `git diff --stat` dos protegidos, que deve ser igual ao da F0. `ADR-0036-identidade-visual-e-design-system.md` existe e é desta frente. A opção (a) evita um gate novo. |
| **M1** (técnica de recolhimento) | **Corrigido** (ver o reparo menor S-a) | A técnica é única: `forceMount` + `grid-template-rows` + `inert`/`aria-hidden`. Com `forceMount`, o `CollapsibleContent` do Radix mantém os filhos montados e não aplica `hidden`, então a técnica funciona. React 19 aceita `inert` como booleano. Os três ajustes (linhas 120, 129, 175) estão previstos com o número de linha correto. T6c foi incluído. |
| **M2** (precedência) | **Corrigido** | A regra está explícita na história (crit. 9), na spec 4.1 e no plano 2.2: o grupo ativo é forçado a abrir ao montar e a cada troca de `tela`, e isso é persistido. Os grupos são independentes. T6b e V5 foram incluídos. |
| **M3** (posição única) | **Corrigido em parte** (ver P1 e P2) | A tabela por breakpoint, o `useDesktop` (mesmo padrão de `useTelaMedia`) e os ramos `matches:false/true` em T10/T11 resolvem a duplicação. O seletor não fica aninhado em `DropdownMenu`. Ficaram duas lacunas, descritas em P1 e P2. A parte do nome acessível do seletor está em S-b. |
| **M4** (36 x 40/44 px) | **Corrigido** | O crit. 22 foi reescrito: o mínimo de 44/40 px vale para controles; o item da barra no desktop tem 36 px (WCAG 2.5.8) e o da gaveta tem 44 px. V5b foi incluído. |
| **M5** (pior caso e rail) | **Corrigido** | Conferi na `ListaNav.tsx`: `super_admin` e `coordenadora_chefe` têm 12 itens cada; a união dos dois dá 14. A F0.3 escolhe o usuário seedado com mais itens ou intercepta `GET /me`, que existe em `App.tsx:83`. V1b/V2b (rail) e V3 em 1280x720 foram incluídos. Refiz as contas: todos os grupos abertos dão 640 px de navegação contra 648 px disponíveis em 768 (cabe) e 600 px em 720 (não cabe, contingência declarada); o rail dá 568 de 600 (cabe); o estado inicial dá cerca de 352 px. Os números totais da spec (≈ 760, 690, 470) estão coerentes. A regra "pendente, nunca aprovado" está presente. |
| **M6** (dependências) | **Corrigido** | `cmdk` (runtime) e `jest-axe` + `@types/jest-axe` (dev) estão coerentes entre crit. 26/27, spec 6, F0.5, F7.4 e T28. O `command.tsx` é escrito à mão, sem a CLI. O plano prevê a declaração de tipos do matcher. |
| S1 | Corrigido | `TELAS_FORA_DO_MENU` em `ListaNav.tsx`; T4. |
| S2 | Corrigido | G9 passa a comparar com a F0. |
| S3 | Corrigido | Os caminhos agora são `src/teste/...`. |
| S4 | Corrigido | `preventDefault` em T13/T13b. O seletor `[role="dialog"][data-state="open"]` cobre a gaveta e o `ConfirmarAcao`, que usa `Dialog` e não `AlertDialog`. `presenca` fica fora da paleta. |
| S5 | Corrigido | A trilha trunca, a busca fica só com ícone abaixo de `xl`, e foram incluídos 1024x768, T12b e V8. |
| S6 | Corrigido | No rail o rótulo fica `sr-only` e o tooltip é só descritivo; T8 testa isso. |
| S7 | **Pendente para o orquestrador** | O marcador `APPROVED` da v1 **ainda está** na pasta (`docs/esteira/2026-12-15-redesign-visual-interface/APPROVED`). Se esta rodada aprovar, recriá-lo (ou substituí-lo) deixando claro que vale para a v2. |
| S8 | Corrigido | A higiene do harness está na F0.3. A regra de "pendente" está em R13 e nas observações do plano de testes. |

## 2. Bloqueadores

Nenhum.

## 3. Problemas maiores (não bloqueiam; o desenvolvedor deve seguir a resolução indicada)

### P1: Não está definido se a barra lateral fica montada no ramo < 1024 px, e isso decide se os testes existentes passam
- **Severidade:** major
- **Local:** `02-spec.md` 4.1 (frase "renderização condicional por `matchMedia` ... e não por classes `hidden lg:flex`"); `03-plan.md` 2.2 e 2.4(a)/(b); `04-test-plan.md` T10.
- **Problema:**
  - **Situação hoje:** a `<aside>` fica sempre montada com `hidden lg:flex` (`AppShell.tsx:247`). Os testes das linhas 115, 127 e 137 fazem `screen.getByRole('navigation', { name: 'Navegação principal' })` no ramo padrão do jsdom (`matches:false`) e encontram essa barra, sem abrir a gaveta.
  - **Ambiguidade:** a spec manda renderizar de forma condicional (e não por `hidden lg:flex`) logo depois da tabela de posições. O texto não deixa claro se a condição vale para a barra inteira ou só para os quatro elementos da tabela: menu da conta, seletor, botão de recolher e botão da gaveta.
  - **Se o desenvolvedor desmontar a `<aside>` inteira abaixo de 1024 px:**
    - três testes quebram além dos três ajustes previstos em 2.4(a);
    - a premissa de 2.4(b) deixa de valer, porque o teste da linha 141 também consulta a `nav` na linha 137.
  - **Se a `<aside>` continuar montada e o seletor ficar dentro do componente de navegação compartilhado:** no ramo `matches:false` aparecem dois `combobox` (um na barra oculta por CSS, outro na gaveta), o que viola T10.
- **Resolução (vinculante para o desenvolvedor):**
  - A marca e a navegação da `<aside>` continuam montadas nos dois ramos, com `hidden lg:flex`, como hoje. Num navegador real, `display:none` já tira a barra da árvore de acessibilidade.
  - Só os quatro elementos da tabela da spec 4.1 dependem de `useDesktop`: o rodapé com o menu da conta, o seletor de contexto, o botão de recolher (rail) e o botão da gaveta.
  - O seletor, quando < 1024 px, é renderizado no `SheetContent` da gaveta, fora da `ListaNav`/`GrupoNav` compartilhada.
  - Assim, os testes das linhas 112–154 continuam encontrando a `nav` no ramo padrão.
  - Se o desenvolvedor optar por outro caminho, deve registrar no `05-dev-notes.md` cada consulta adicional ajustada (antes/depois, asserção intacta).

### P2: O nome acessível dos gatilhos do menu da conta que mostram só o avatar é contraditório
- **Severidade:** major
- **Local:** `02-spec.md` 4.1 item 3 e plano 2.2 (rail: `aria-label="Menu da conta"`); `04-test-plan.md` T11 ("no rail só o avatar com o **mesmo nome acessível**", isto é, o nome da pessoa); `03-plan.md` 2.4(b).
- **Problema:**
  - A spec e o plano dão ao avatar do rail o nome fixo "Menu da conta". O T11 pede o mesmo nome do gatilho expandido, que contém o nome da pessoa.
  - O nome do avatar do cabeçalho (< 1024 px) não está definido. Ele também mostra só o avatar, e o teste existente na linha 141 (`getByRole('button', { name: /Carla Souza/ })`) roda justamente nesse ramo.
  - Se o desenvolvedor repetir no cabeçalho o padrão do rail (`aria-label="Menu da conta"`), esse teste quebra. Ele só poderia ser "consertado" trocando a consulta, o que enfraquece o que está sendo verificado.
- **Resolução (vinculante):** todo gatilho do menu da conta que mostra só o avatar (rail e cabeçalho < 1024 px) usa `aria-label="Menu da conta de {nome}"`. Esse nome satisfaz `/Carla Souza/`, o T11 e a intenção da spec. O gatilho expandido do rodapé mantém o nome visível (nome + papel) como nome acessível. Considerar o texto da spec ("`aria-label="Menu da conta"`") como prefixo desse rótulo.

## 4. Sugestões (minor, apenas reparos às correções desta rodada)

### S-a: T6c, foco por Tab no jsdom
- **Local:** `04-test-plan.md` T6c ("não recebem foco por Tab").
- **Problema:** o jsdom e o `userEvent.tab()` não respeitam `inert` de forma confiável. Os botões continuam no DOM por causa do `forceMount`, então essa parte do T6c pode falhar mesmo com a implementação correta.
- **Correção:**
  - No vitest, verificar que o contêiner fechado tem o atributo `inert` e `aria-hidden="true"`, e que `getByRole` não encontra os itens (esta parte funciona no jsdom).
  - A verificação real de Tab fica no M1/C3, no navegador.
  - Opcional como reforço: `tabIndex={-1}` nos itens de grupo fechado.

### S-b: "Atuando como" dentro do gatilho com `aria-label` mantido
- **Local:** `02-spec.md` 4.1 (último parágrafo da implementação).
- **Problema:** `aria-label` tem precedência sobre o conteúdo. Mantendo `aria-label="Contexto de atuação"`, o texto "Atuando como" dentro do gatilho não entra no nome acessível, e o objetivo declarado ("o nome acessível acompanhar o texto visível", WCAG 2.5.3) não é atingido. Nenhum teste consulta esse nome, então não há quebra.
- **Correção:** usar `aria-label="Atuando como: contexto de atuação"`, ou `aria-labelledby` apontando para o texto "Atuando como" e para o valor. Assim o nome contém o rótulo visível e ainda casa com `/Contexto de atuação/`. T10 deve consultar por regex.

## 5. Contradições entre documentos introduzidas pelas correções

- Só as de P1 (montagem da barra x T10 x 2.4) e P2 (nome do avatar: spec x T11). Fora isso, história, spec, plano e plano de testes estão alinhados:
  - medidas (36/44 px; ≈ 470, 690 e 760 px);
  - protegidos;
  - dependências;
  - pior caso;
  - critérios de saída por fase.

## Conclusão

- B1 e M1, M2, M4, M5 e M6 foram corrigidos de fato e conferem com o código.
- M3 foi resolvido na essência (instância única por `useDesktop`). Ficaram duas lacunas de definição (P1, P2), com resolução vinculante escrita acima. Nenhuma das duas causa perda de dados, problema de segurança ou mudança de comportamento; no pior caso geram ajuste de consulta de teste registrado.
- Não há bloqueador.
- **Ao orquestrador:**
  - entregar este arquivo ao desenvolvedor junto com o plano, para que P1 e P2 sejam seguidos;
  - tratar o marcador `APPROVED` da v1 (S7).

VERDICT: APPROVED
