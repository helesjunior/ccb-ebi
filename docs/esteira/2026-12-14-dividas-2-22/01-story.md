# 01 — História: Dívidas da 2.22 (recorte "Escalas no dia a dia")

Data: 14/12/2026. Base: `main` na v2.22 (Pest 866, vitest 88). Entrega: **2.23**. Decisões do usuário de 14/12/2026 estão no `02-spec.md`, seção 2.

## Estado das dívidas (verificado no código em 14/12/2026)

| Dívida (origem) | Estado | Destino nesta entrega |
|---|---|---|
| Responsável sem tela para ligar conta a criança | **Fechada** (PR #52, esteira `2026-11-27-vinculo-responsavel`). Falta só registrar no CHANGELOG (`routes/api.php` 200-203; `PedirVinculo.tsx`) | Bloco C (CHANGELOG) |
| Cancelamento de escala (2.19) | **Aberta**. Não há rota; `escala.status` só tem `prevista`/`aprovada` | **Bloco A** |
| Cópia de escala (2.19) | **Aberta**. Não há rota | **Bloco D** (incluído por decisão do usuário) |
| Notificação da equipe e da chefia (2.19) | **Aberta**; o canal externo depende do E12 | **Bloco B** (só dentro do sistema) |
| Remover a rota individual de contingência | **Aberta**. `routes/api.php:320` ainda existe; o front só usa o lote | **Bloco E** (passo isolado; quebra de contrato autorizada) |
| Conflito sem bloqueio opcional (2.19) | Aberta; decisão de regra | Fora |
| Restringir ao território a presença devolvida pela contingência | Aberta; contraria o ADR-0027 | Fora |
| Seletor de igreja na correção de cadastro (2.22) | Aberta; precisa de endpoint escopado | Fora |
| Mesclar presenças | Aberta; regra ambígua | Fora |
| Backlog 2.20: coordenadora falta com sessão aberta; reforço após encerramento; transferir dona; indicador "nova atividade" | Abertos; dependem de decisão de produto | Fora |

## Recorte

Cinco blocos sobre o fluxo das escalas (o que a coordenação faz toda semana), sem E12, sem decisão jurídica e sem regra nova de produto. Os blocos A, B, D e E são independentes entre si; C fecha a entrega.

- **Bloco A — Desfazer escala.** Hoje uma escala montada com a equipe errada não tem saída: `equipe_id` é imutável e a sessão só admite uma escala (`unique sessao_id`). Desfazer destrava esse caso e dá caminho manual ao "transferir dona" (desfaz e monta de novo pela outra equipe).
- **Bloco B — Pendências das escalas no Início.** Contadores calculados na hora, sem estado por leitor, que avisam dentro do sistema o que espera ação da pessoa.
- **Bloco D — Copiar escala.** Repetir numa sessão nova a escala de uma sessão anterior.
- **Bloco E — Remover a rota individual de contingência.** Limpeza de contrato; só o lote permanece. Passo isolado.
- **Bloco C — Documentação.** CHANGELOG 2.23 (inclui o vínculo do responsável e as quebras de contrato), OpenAPI e catálogo, wiki, ADR-0035, rastreabilidade.

## Histórias

1. Como **coordenadora dona da escala** (ou coordenadora chefe / administradora da igreja), quero **desfazer a escala de uma sessão** que ainda não aconteceu, para refazê-la (outra equipe, outra composição) quando montei errado.
2. Como **chefe, administradora da igreja, coordenadora ou auxiliar**, quero ver **no Início o que espera ação minha nas escalas**, para não depender de procurar sessão por sessão.
3. Como **coordenadora dona da escala** (ou chefe / administradora), quero **copiar a escala de uma sessão anterior para uma sessão nova**, para não remontar a mesma equipe toda semana.
4. Como **mantenedor da API**, quero **uma só forma de lançar presença de lista em papel (o lote)**, para não manter duas rotas com a mesma regra.

## Critérios de aceite

### Bloco A — Desfazer escala

1. `DELETE /schedules/{id}` por quem pode gerir a escala (dona, `coordenadora_chefe` ou `adm_igreja` do território) responde **204** e remove a escala, seus membros, trocas, vagas e ofertas.
2. Depois de desfeita, `GET /ebis/{id}/schedules` mostra a sessão com `situacao = sem_escala` e `escala_id = null`, e `POST /sessions/{id}/schedules` cria uma nova escala (inclusive por outra equipe) sem `409 escala_existente`.
3. Vale para escala `prevista` **e `aprovada`**, com sessão `prevista` ou `aberta`. Sessão `encerrada` ou `cancelada` responde **409 `sessao_em_estado_invalido`** e nada é apagado.
4. Coordenadora que não é dona recebe **403 `nao_e_dona_da_escala`**; papel sem `escala.gerenciar` (auxiliar, ministério local) recebe **403 `sem_permissao`**; EBI fora do território ou escala inexistente responde **404**; sem autenticação, **401**.
5. Grava um evento de auditoria `escala.desfeita` com escopo `ebi:<id>`, ids (escala, sessão, equipe), status anterior e contagens (membros, trocas pendentes, vagas abertas, ofertas pendentes). **Sem nomes** de pessoas.
6. A mesma `Idempotency-Key` repetida devolve a resposta guardada (204) sem erro e sem segundo evento de auditoria.
7. Quem estava escalado deixa de ver a sessão em `GET /me/schedules`, e `GET /schedules/{id}` responde 404 para ele.
8. Tela **Escalas**: na escala de uma sessão `prevista`/`aberta`, quem pode gerir vê **"Desfazer escala"**; a confirmação diz quantas pessoas, trocas e vagas serão descartadas; ao confirmar, a linha da sessão volta a **Montar**.
9. Desfazer e criar ao mesmo tempo, ou desfazer e escolher oferta ao mesmo tempo, terminam consistentes: sem escala órfã, sem membro sem escala, sem deadlock (ordem de trava escala -> vaga preservada).

### Bloco B — Pendências no Início

10. `GET /me/schedule-pendencies` devolve contadores para a janela **hoje até hoje+30 dias** (data local, `America/Sao_Paulo`), considerando só sessões `prevista`/`aberta`, no formato `{ data: { inicio, fim, escalas_a_aprovar, trocas_a_decidir, ofertas_a_escolher, sessoes_sem_escala, confirmacoes_pendentes, vagas_abertas_para_mim } }`; sem autenticação, 401.
11. `escalas_a_aprovar`: escalas `prevista` que a aprovação **aceitaria**: equipe mínima atingida **e** nenhum membro sem vínculo vigente na data da sessão (as mesmas guardas de `GerenciadorEscala::aprovar`: `AvaliadorEquipe::semVinculo` vazio e `equipeMinima['atingida']`). Contadas só para quem **de fato aprova** (`QuemAprova::podeAprovarEscala`: chefe vigente do EBI, ou `adm_igreja` quando não há chefe). Para os demais papéis é `0`.
12. `trocas_a_decidir`: trocas `pendente` que o ator **consegue decidir agora**: sessão `prevista`, escala `aprovada` (as guardas de `GerenciadorTrocaEscala::decidir`; equivale a `situacao = pendente` de `listar()`, nunca `expirada`) e `QuemAprova::podeDecidirTroca` verdadeiro (exclui o próprio solicitante). Troca pendente em sessão `aberta` não conta. Para quem não decide é `0`.
13. `ofertas_a_escolher`: vagas abertas com ao menos uma oferta pendente em escalas das quais o ator é **dona** (`DonaDaEscala::podeEscolherOferta`). A chefia não conta (só é avisada).
14. `sessoes_sem_escala`: sessões `prevista` da janela sem escala, no EBI do contexto, quando o ator tem `escala.gerenciar` (`AutorizadorOperacao`). Para a `coordenadora` só conta se ela é coordenadora vigente hoje de uma equipe daquele EBI (a mesma condição que `equipeValida` exige para criar); chefe e `adm_igreja` contam todas.
15. `confirmacoes_pendentes`: vagas do próprio usuário com status `escalado` (ainda não confirmou) em sessões `prevista`/`aberta` da janela **cuja escala está `aprovada`** (`ParticipacaoEscala::confirmar` recusa escala não aprovada; escala `prevista` conta 0). `vagas_abertas_para_mim`: vagas abertas do `GET /me/schedule-vacancies` na janela. Os dois contadores pessoais não dependem do contexto de atuação.
16. **Território e contexto**: nenhuma contagem inclui EBI fora do alcance do ator. Os contadores de gestão (11-14) só são calculados com `X-Acting-Scope` de escopo `ebi` ou `igreja`, e apenas para os EBIs desse escopo. **Sem contexto**, ou com escopo `pais`/`global`/`super_admin`, vêm `0` (nunca a união dos vínculos do usuário, nem todos os EBIs do `responsavel`). Os pessoais (15) são sempre calculados.
17. **Sem estado**: nada é gravado, não há migration, e "nova atividade não vista" não faz parte.
18. Tela **Início**: cartão "Pendências das escalas" lista só os itens com valor maior que zero, cada um com botão para a tela certa (`escalas` ou `minhas-escalas`); sem pendências mostra "Nada pendente nas escalas"; falha da chamada ou formato inesperado não quebra o Início (o cartão some).

### Bloco D — Copiar escala

19. `POST /schedules/{id}/copy` com `{ sessao_id }` (`{id}` = escala de origem), por quem pode gerir a origem, responde **201** `{ escala, ignorados }`: nova escala `prevista` na sessão de destino, com a mesma `equipe_id` e `estimativa_participantes` e os **membros ativos** da origem (sem os `substituido`), todos `escalado` (inclusive quem estava `confirmado` ou `troca_solicitada`). A origem não muda.
20. Não são copiados confirmações, trocas, vagas, ofertas nem a aprovação.
21. Cada membro é revalidado na **data da sessão de destino** com a regra de `criar`; quem já não é elegível é **ignorado** e listado em `ignorados` (`usuario_id`, `motivo`), sem derrubar a cópia. Se todos forem ignorados, a escala nasce vazia.
22. Destino: mesmo EBI da origem (senão **422 `sessao_fora_do_ebi`**), sessão `prevista`/`aberta` (senão **409 `sessao_em_estado_invalido`**), sem escala (senão **409 `escala_existente`**, inclusive destino = sessão da própria origem); sessão inexistente, **404**; corpo inválido (sem `sessao_id` ou fora do formato ULID), **422**. Se a coordenação vigente da equipe da origem já não vale hoje, **422 `equipe_invalida`** (vem de `criar`) e nada é criado. A origem pode estar em sessão de qualquer status.
23. Autorização: coordenadora que não é dona da origem, **403 `nao_e_dona_da_escala`**; auxiliar e ministério local, **403 `sem_permissao`**; origem inexistente ou de outro território, **404**; sem autenticação, **401**. Chefe e `adm_igreja` do território podem copiar.
24. Grava `escala.criada` (como toda criação) e `escala.copiada` com ids (escala nova, origem, sessões) e contagens (copiados, ignorados). **Sem nomes**.
25. A mesma `Idempotency-Key` repetida devolve a resposta guardada sem criar segunda escala nem segundo `escala.copiada`.
26. Duas cópias para a mesma sessão ao mesmo tempo: uma 201 e a outra 409 `escala_existente`. Copiar e desfazer a origem ao mesmo tempo: resultado aceito é 201 (com o que foi lido) ou 404/403, nunca 500 e sem membro sem escala.
27. `GET /ebis/{id}/schedules` passa a devolver `equipe_id` em cada linha (`null` sem escala; mudança aditiva no schema `EscalaResumo`). Tela **Escalas**: ao montar uma sessão sem escala, quem pode gerir vê **"Copiar de outra sessão"** (só quando há candidata), escolhe a origem e confirma. As candidatas vêm de **chamada própria**, independente do filtro de período da tela (janela de hoje-56 dias a hoje+30), e **incluem sessões passadas ou encerradas**; a sessão de destino é excluída; para a `coordenadora` só aparecem escalas da equipe dela (chefe e `adm_igreja` veem todas); a escala nova aparece, e se houve `ignorados` a tela avisa quantas pessoas não foram copiadas; erro (403/409/422) mostra a mensagem.

### Bloco E — Remover a rota individual de contingência

28. `POST /sessions/{id}/contingency-attendance` deixa de existir (resposta **404**); `php artisan route:list --path=contingency` mostra só `.../batch`; sai do OpenAPI e do catálogo `endpoints.md`.
29. `registrarContingencia` sai do contrato `RegistrarPresenca` e passa a privado em `RegistradorPresenca`; `ContingenciaPresencaRequest` é apagada; nenhum outro código a chama.
30. Os casos de `ContingenciaTest.php` seguem cobertos por `ContingenciaLoteTest.php` (mapa no `04-test-plan.md`) e `ContingenciaTest.php` é removido (autorizado pelo usuário).
31. O frontend segue usando só o lote; `schema.d.ts` regenerado sem a rota individual.
32. Docs coerentes: descrição do lote no OpenAPI sem referência à "contingência individual"; `matriz-de-autorizacao.md` sem a rota individual; wiki confere.

### Bloco C — Documentação

33. `docs/CHANGELOG.md` ganha a versão 2.23 com A, B, D, o **vínculo do responsável pela tela** (que ficou sem registro), a remoção da rota individual em **Quebras de contrato** e a lista "Fora desta versão" atualizada (sem copiar escala nem remover a rota). `VERSION` continua `0.1.0`.
34. `docs/04-api/openapi.yaml` e `docs/04-api/endpoints.md` trazem as três rotas novas (`DELETE /schedules/{id}`, `GET /me/schedule-pendencies`, `POST /schedules/{id}/copy`, esta com o erro `equipe_invalida`), trazem `equipe_id` em `EscalaResumo` e não trazem a individual; `scripts/check-endpoints.py` e o spectral passam; `npm run gen:api` não deixa diferença.
35. Wiki (`Escalas.md`, `Fluxo-da-coordenacao.md`, `Fluxo-do-auxiliar.md`, `Home.md`/`Mapa-das-telas.md` se citarem o Início) descreve "Desfazer escala", "Copiar de outra sessão" e o cartão de pendências.
36. ADR-0035 registra: remoção física com auditoria, contadores sem estado, copiar reusando `criar`, remoção da rota individual; índice de ADRs atualizado.
37. `RF-07-escalas.md`, `rastreabilidade.md` e `matriz-de-autorizacao.md` (rotas `DELETE /schedules/{id}` e `POST /schedules/{id}/copy` em `escala.gerenciar`) atualizados.

## Fora de escopo (e por quê)

- **Notificação externa (e-mail/push/preferências)**: depende do E12 (RF-15, fase 3).
- **Indicador "nova atividade" para a chefe**: exige estado por leitor ("visto até quando"); outra modelagem.
- **Mesclar presenças**: regra ambígua (duas presenças do mesmo participante na mesma sessão) e risco jurídico; decisão de produto antes.
- **Restringir ao território a presença devolvida pela contingência**: contradiz o ADR-0027 (a busca da sessão já cobre o país). Só muda com decisão nova.
- **Seletor de igreja**: precisa de endpoint escopado e pesquisável por nome; só o `super_admin` sofre hoje. Candidato à próxima entrega.
- **Conflito sem bloqueio opcional**: decisão de regra (RF-07 item 2 diz informativo).
- **Coordenadora falta com sessão aberta, reforço após o encerramento, transferir dona**: exigem regra de produto sobre vagas/ofertas e presença da equipe (ADR-0034 backlog a-c). O Bloco A cobre o "transferir" manualmente enquanto a sessão não ocorreu.
- **Copiar entre EBIs, copiar várias sessões de uma vez, copiar trocas/vagas/confirmações**: a cópia é de uma escala para uma sessão do mesmo EBI.
- **Mojibake preexistente** em mensagens de `GerenciadorEscala` ("SÃ³ Ã© possÃ­vel..."): não é corrigido aqui, salvo se o passo tocar a mesma linha; textos novos saem com acentos corretos.
