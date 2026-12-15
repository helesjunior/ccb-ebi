# Revisão 1: Dívidas da 2.22 (desfazer escala, pendências, copiar escala, remoção da contingência individual)

Revisor: rodada 1. Documentos revisados: `01-story.md`, `02-spec.md`, `03-plan.md`, `04-test-plan.md`, conferidos contra o código em `backend/` e `frontend/`, ADRs 0027/0032/0033/0034, `CONTRIBUTING.md` e `backend/CLAUDE.md`.

Resumo: o plano é viável e bem ordenado. O desfazer está correto quanto a trava e concorrência, e o bloco E (remoção da rota individual) está bem mapeado. Os problemas estão em três pontos. Dois contadores de pendência contam itens sobre os quais o usuário não consegue agir, porque não seguem as regras que o código já aplica. A resolução de território das pendências sem `X-Acting-Scope` está ambígua e pode vazar dados. E a interface de cópia, do jeito que foi planejada, não acha a origem no caso de uso principal e oferece à coordenadora escalas de outra equipe. Não há bloqueadores, mas há 4 itens `major` que mudam regras da spec e casos de teste.

---

## Achados

### M1 [major] `trocas_a_decidir` conta trocas que não podem ser decididas

- **Local:** `02-spec.md`, seção 4 (contador `trocas_a_decidir`) e CA 12; `03-plan.md`, passo 3; `04-test-plan.md`, B3/B6.
- **Problema:** a spec conta trocas `pendente` em sessões `prevista`/`aberta` do território. Mas `GerenciadorTrocaEscala::decidir` (`backend/app/Modules/Agenda/Services/GerenciadorTrocaEscala.php`, aprox. 114-160) só aceita a decisão quando a escala está **`aprovada`** e a sessão está **`prevista`**. Fora disso, devolve 409. O próprio `listar()` (aprox. 165-217) já mostra como `situacao = 'expirada'` as trocas pendentes cuja sessão não está `prevista`. Com a regra atual, a chefe veria "1 troca para decidir", clicaria e receberia erro. Isso contradiz o CA 12 ("que ela de fato decide").
- **Correção:** definir `trocas_a_decidir` = trocas `pendente` com sessão `prevista`, escala `aprovada` e `QuemAprova::podeDecidirTroca` verdadeiro para o contexto. O jeito mais simples é reaproveitar a lógica de `listar()` e contar só `situacao === 'pendente'` (nunca `expirada`). Ajustar o texto do CA 12/spec e acrescentar ao B6: (a) troca pendente em sessão `aberta` → 0; (b) troca pendente em escala que deixou de estar aprovada (se o estado for alcançável) → 0.

### M2 [major] `confirmacoes_pendentes` conta escalas que o membro não consegue confirmar

- **Local:** `02-spec.md`, seção 4 (contador `confirmacoes_pendentes`) e CA 15; `03-plan.md`, passo 3; `04-test-plan.md`, B9.
- **Problema:** a spec conta os registros do usuário com `status = escalado` em sessões `prevista`/`aberta` da janela. Mas `ParticipacaoEscala::confirmar` (`backend/app/Modules/Agenda/Services/ParticipacaoEscala.php`, aprox. 36-75) exige **escala `aprovada`**. Logo, numa escala ainda `prevista`, a auxiliar veria "N escalas esperam sua confirmação" e levaria 409 ao confirmar.
- **Correção:** filtrar também por `escala_status = 'aprovada'`. O campo já vem em cada linha de `ConsultaEscala::minhas()` (aprox. 225-281), então o filtro custa pouco e não gera consulta nova. Acrescentar ao B9: membro `escalado` em escala `prevista` → 0; em escala `aprovada` → 1.

### M3 [major] Território das pendências de gestão sem `X-Acting-Scope` pode vazar dados de outros EBIs

- **Local:** `03-plan.md`, passo 3 (resolver os EBIs "como `MeController::ebis`, apenas para escopo ebi/igreja"); `02-spec.md` CA 16; `04-test-plan.md` B11/B12.
- **Problema:** `MeController::ebis` (`backend/app/Http/Controllers/Api/V1/MeController.php`, 73-99) tem três ramos: (1) com contexto, usa só aquele escopo; (2) **sem contexto, junta todos os vínculos vigentes** do usuário; (3) para `responsavel`, lista todos os EBIs ativos. Do jeito que o plano está escrito, quem implementar pode copiar o ramo (2) e somar a gestão de todos os vínculos. Por exemplo, uma coordenadora em um EBI e auxiliar em outro teria pendências de gestão misturadas sem ter escolhido o escopo. Pode também copiar o ramo (3), e aí a varredura alcança EBIs fora do papel atual. Isso fere o CA 16 e o modelo de contexto da ADR-0027/0032 (a autorização vale para o papel e escopo em atuação, não para a união dos papéis).
- **Correção:** no passo 3, escrever explicitamente:
  - os contadores de gestão (`escalas_a_aprovar`, `trocas_a_decidir`, `ofertas_a_escolher`, `sessoes_sem_escala`) **só** são calculados quando há `ContextoAtuacao` com `tipoEscopo` `ebi` ou `igreja`. Sem contexto, ou com escopo `pais`/`global`, ficam em 0;
  - nunca reproduzir os ramos "sem contexto → todos os vínculos" e `responsavel` do `MeController::ebis`;
  - `sessoes_sem_escala` exige `AutorizadorOperacao->permite(ctx, ESCALA_GERENCIAR, 'ebi', $ebiId)` por EBI. `escalas_a_aprovar` e `trocas_a_decidir` usam `QuemAprova` com o contexto (que já valida território por `escopoId`). Para a coordenadora, `sessoes_sem_escala` vale só para sessões que ela pode criar, ou seja, a própria equipe com coordenação vigente hoje (mesma regra de `equipeValida`). Se a decisão for contar a sessão inteira, deixar isso documentado;
  - os contadores pessoais (`confirmacoes_pendentes`, `vagas_abertas_para_mim`) seguem as regras de `/me/schedules` e `/me/schedule-vacancies`, sem depender do contexto.
  - Novo caso de teste (B18): usuário com vínculos de gestão em dois EBIs, chamada **sem** `X-Acting-Scope` → contadores de gestão = 0. Com o header de um EBI → só aquele EBI.

### M4 [major] A interface de cópia não acha a origem no caso principal e oferece escalas de outra equipe à coordenadora

- **Local:** `03-plan.md`, passo 8 (candidatas a origem tiradas de `resumos`, "filtrar pela equipe se o resumo expuser `equipe_id`"); `02-spec.md` CA 27; `04-test-plan.md` F13/F14.
- **Problema:**
  1. Em `frontend/src/pages/Escalas.tsx` (aprox. 103-104), a lista `resumos` vem de `listarEscalas(ebiId, inicio, fim)` com período padrão **hoje..hoje+30**. O caso de uso principal ("repetir a escala do domingo passado") usa uma sessão passada ou encerrada como origem, que não aparece nessa lista. O botão "Copiar de outra sessão" ficaria ausente (F14) ou sem a candidata certa.
  2. O resumo de `listarDoEbi` não traz `equipe_id` (nem `pode_gerir`). Como o plano deixa o filtro condicionado a "se o resumo expuser", na prática a coordenadora veria as escalas de outras equipes e receberia 403 `nao_e_dona_da_escala` ao copiar.
- **Correção:**
  - Acrescentar `equipe_id` ao resumo de `listarDoEbi` (mudança aditiva; atualizar o schema `EscalaResumo` no OpenAPI e regenerar `schema.d.ts`). No front, para a coordenadora, filtrar as candidatas pela equipe dela. Chefe e `adm_igreja` veem todas.
  - Carregar as candidatas com uma chamada própria, independente do filtro visível. Por exemplo, `listarEscalas(ebiId, hoje-56d, hoje+30d)` ao abrir o seletor, excluindo a sessão de destino. Documentar a janela escolhida na spec.
  - Ajustar F13/F14: candidata em sessão **passada/encerrada** aparece. Para a coordenadora, escala de outra equipe não aparece. Novo caso de backend: `GET /ebis/{id}/schedules` devolve `equipe_id`.

### m1 [minor] `escalas_a_aprovar` inclui escalas que a aprovação rejeita

- **Local:** spec seção 4 / CA 11; plano passo 3; B4.
- **Problema:** `GerenciadorEscala::aprovar` também rejeita escalas com membro sem vínculo vigente (`membro_sem_vinculo`, aprox. linha 212), não só as que estão abaixo da equipe mínima. Essas escalas entram no contador, mas não podem ser aprovadas.
- **Correção:** excluir esses casos reaproveitando o avaliador já usado pelo `aprovar` (`AvaliadorEquipe`, verificação de sem vínculo), ou documentar na spec que o contador inclui escalas que precisam de ajuste antes de aprovar. Um caso a mais no B4.

### m2 [minor] Copiar pode devolver 422 `equipe_invalida`, que não está no contrato

- **Local:** CA 22; spec seção 5 (erros da cópia); OpenAPI do `POST /schedules/{id}/copy`; plano passo 4.
- **Problema:** a cópia passa por `GerenciadorEscala::criar`, que chama `equipeValida(...)`. Se a coordenadora da equipe de origem não estiver mais vigente **hoje**, a resposta é 422 `equipe_invalida`. Esse erro não aparece no CA 22, no OpenAPI nem nos testes.
- **Correção:** acrescentar `equipe_invalida` (422) ao CA 22 e ao OpenAPI, e um caso CP19 (equipe da origem sem coordenação vigente → 422, nada criado). Os erros `membro_invalido` e `membro_ja_escalado` não ocorrem vindo de uma origem válida, então não precisam entrar.

### m3 [minor] Texto da spec sobre "desfazer x criar" está impreciso

- **Local:** `02-spec.md` 3.5 ("se a criação ganhar a corrida, o desfazer apaga a nova escala"); `04-test-plan.md` C2.
- **Problema:** o desfazer age sobre um `escala_id` específico e não apaga uma escala nova. A criação também não consegue "ganhar" enquanto a escala antiga existe: o `INSERT` fica bloqueado no índice único `sessao_id` até o desfazer confirmar e depois passa, ou recebe 409 `escala_existente` se o desfazer não ocorrer. O resultado é seguro, mas a descrição errada pode levar quem implementar ou testar a esperar o comportamento errado.
- **Correção:** reescrever 3.5: "a criação concorrente espera o desfazer. Se ele confirmar, a criação termina com 201. Senão, 409 `escala_existente`". Em C2, esperar exatamente um destes pares: (204, 201) ou (204/404, 409), nunca 500.

### m4 [minor] Corrida copiar x desfazer a origem: o resultado varia por papel

- **Local:** spec 5.x / CA 26; C6.
- **Problema:** se o desfazer apagar a origem logo depois de a cópia lê-la sem trava, os resultados divergem. Para a coordenadora, `garantirGerir` sobre a escala sumida pode dar 403 em vez de 404. Para a chefe, a cópia pode terminar com 201 e uma escala vazia ou parcial, já que os membros lidos antes continuam válidos. Nada disso gera 500 nem registros órfãos, então o CA 26 é atendido.
- **Correção:** no plano, carregar a origem com `findOrFail` (404) **antes** de autorizar e ler os membros numa única leitura. Documentar em C6 que os resultados aceitos são 201 (com o que foi lido) ou 404/403, nunca 500.

### m5 [minor] IDs são ULID, não UUID

- **Local:** `04-test-plan.md` CP9/CP18 ("UUID inexistente", "não UUID"); A11; spec onde fala em UUID.
- **Problema:** os IDs do projeto são ULID (ver a regra de `CriarEscalaRequest`). Se `CopiarEscalaRequest` validar `uuid`, ele rejeita IDs válidos.
- **Correção:** `CopiarEscalaRequest` deve usar a mesma regra de `sessao_id` de `CriarEscalaRequest` (`ulid`). Trocar "UUID" por "ULID" nos casos de teste.

### m6 [minor] Elegibilidade na cópia: consultas repetidas e mensagens com mojibake

- **Local:** plano passo 4 (pré-filtro de elegibilidade + revalidação no `criar`).
- **Problema:** `garantirElegivel` (privado em `GerenciadorEscala`) consulta `equipe->equipe(ebi, igreja)` a cada membro. Com o pré-filtro, a cópia faz isso duas vezes por membro. Para escalas pequenas o custo é aceitável, mas o B15/N+1 do plano não cobre esse caminho. Além disso, as mensagens existentes nas linhas aprox. 470-471 têm acentuação corrompida.
- **Correção:** ao extrair `elegivelOuMotivo()`, carregar a equipe uma vez por chamada e passá-la adiante. Não copiar as mensagens com mojibake para o `motivo` de `ignorados`; corrigi-las se forem reaproveitadas.

### m7 [minor] Bloco E: `grep` vai achar o bundle compilado do SPA

- **Local:** `03-plan.md` passo 10.1; `04-test-plan.md` R4/R5.
- **Problema:** `grep -rn "registrarContingencia" backend` também acha `backend/public/spa/assets/index-*.js` (artefato de build). Quem implementar pode tentar editar o bundle ou achar que a remoção ficou incompleta.
- **Correção:** restringir o grep a `backend/app backend/routes backend/tests` (ou excluir `backend/public/spa`) e registrar que o bundle é regenerado no build do front. Opcional: no caso migrado de auditoria do motivo, manter um motivo com caractere não ASCII (o teste original usava travessão) para não perder essa cobertura de codificação.

---

## Verificado e OK

- **Desfazer sob trava:** `TravaEscala::executar` trava a escala (404 se ela não existir). Todos os escritores concorrentes (`GerenciadorEscala`, `GerenciadorTrocaEscala`, `GerenciadorVaga`, incluindo `oferecer`/`escolher` via `executarPelaVaga`, e `ParticipacaoEscala::confirmar`) travam a escala primeiro, na ordem escala → vaga. Depois que o desfazer confirma, recebem 404. Não há risco de deadlock com a ordem descrita.
- **Ordem de exclusão e FKs:** `escala_membro`, `troca`, `vaga_escala` e `oferta` caem em cascata a partir da escala, e as referências cruzadas (`substitui_membro_id`, `substituto_membro_id`, `membro_criado_id`) são `nullOnDelete`. Nenhuma outra tabela referencia esses registros. A exclusão explícita da spec é segura e não deixa órfãos.
- **Idempotência do `DELETE` 204:** a reexecução devolve o status e o corpo gravados. Funciona para 204.
- **Transação aninhada na cópia:** o `DB::transaction` de `criar` dentro da transação externa vira um savepoint. A violação de unicidade de `sessao_id` vira 409 `escala_existente` e a transação externa desfaz tudo. No PostgreSQL funciona (C5 cobre).
- **Autorização:** `QuemAprova` aplica território pelo contexto (`escopoId` igual ao EBI ou à igreja). `garantirGerir` restringe a coordenadora à própria escala. A matriz CP11-CP14 está correta.
- **Bloco E:** os únicos chamadores de `registrarContingencia` são `PresencaController` (rota individual) e o fluxo interno do lote. Nenhum dublê de teste implementa `RegistrarPresenca`. O mapa de migração dos 5 casos de `ContingenciaTest.php` para CT-24..CT-28 está correto, e os dois casos novos (auditoria com motivo de 255 caracteres e mesmo lote duas vezes) cobrem as lacunas reais (o CT-27 atual não verifica o motivo de 255 caracteres na auditoria porque todos os IDs são inexistentes). A remoção do arquivo está autorizada pela decisão Q4.
- **Comandos:** os comandos dos documentos (`docker compose run --rm app ...`, `pint --dirty --format agent`, `TESTE_PGSQL=1` para `tests/Concorrencia`, `npm run gen:api`, `scripts/check-endpoints.py`) existem e seguem o `CONTRIBUTING.md` e o `backend/CLAUDE.md`.

## O que precisa mudar para aprovar

1. M1 e M2: corrigir as regras de `trocas_a_decidir` e `confirmacoes_pendentes` na spec, nos CAs 12/15, no passo 3 e em B6/B9.
2. M3: deixar explícita no passo 3 a regra "gestão só com contexto ebi/igreja; nunca a união de vínculos nem o ramo `responsavel`", com o caso B18.
3. M4: `equipe_id` no resumo, carregamento próprio das candidatas com janela que inclua o passado, filtro por equipe para a coordenadora; ajustar F13/F14.
4. Os itens minor podem ser resolvidos na mesma revisão ou documentados.

VERDICT: CHANGES_REQUESTED
