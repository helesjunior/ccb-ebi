# 03 — Plano de implementação: continuidade da escala

Convenções do projeto (backend/CLAUDE.md): Pest, Pint (`vendor/bin/pint --dirty --format agent`), `php artisan make:`, comentários em PHPDoc, domínios em `app/Domain/Escalas`, contrato em `docs/04-api/openapi.yaml`.

## Ordem

### Passo 1 — Banco e modelo (base de tudo)
- `backend/database/migrations/2026_11_20_100002_create_escala_tables.php`: em `escala` adicionar `$table->ulid('dona_id')->index();` após `equipe_id`.
- `backend/app/Domain/Escalas/Models/Escala.php`: `dona_id` em `$fillable`.
- `backend/app/Domain/Escalas/Database/Factories/EscalaFactory.php` (l.~64): `dona_id` = coordenadora da equipe usada.
- `EscalaFactory`: `dona_id` como closure sobre o `equipe_id` resolvido: `fn (array $a) => Equipe::whereKey($a['equipe_id'])->value('coordenadora_id')` (a factory pode escolher/criar a equipe, l.30-32 e 51-66; valor fixo erra).
- `GerenciadorEscala::criar` (e o caminho de cópia `copiar`, que herda por envolver `criar` em transação): **dentro da transação, reler a equipe com `lockForUpdate()`**, gravar `dona_id` a partir dessa leitura e revalidar vigência da dona e, para `coordenadora`, `coordenadora_id === contexto.usuarioId` (senão `422 equipe_invalida`); `equipeValida` (l.612-631) deixa de ser a fonte do `dona_id`. PHPDoc: `criar` também trava a equipe (ordem equipe → escala).
- Teste de schema: `tests/Feature/Escalas/EscalaSchemaTest.php` cobre a coluna.
- **Testes existentes a ajustar** (a afirmação anterior de que nada quebra estava errada): `tests/Feature/Escalas/DonaDaEscalaTest.php` (~l.194, chefe "monta a própria escala"), cenários de `PendenciasEscalaTest.php` que trocam/reaproveitam a equipe, `EquipeSchemaTest.php` (~l.39, `DB::table('escala')->insert`). Passam a gravar `escala.dona_id` ou criar a escala depois de trocar a equipe. Busca: `rg "table\('escala'\)" backend/tests` e `rg "coordenadora_id' =>|forceFill\(\['coordenadora_id" backend/tests`.
- Depende de: nada. Risco: todo teste que insere `escala` na mão falha por NOT NULL.

### Passo 2 — Leitura da dona pela escala
- `DonaDaEscala::donaId`: `Escala::query()->whereKey($id)->value('dona_id')`; remover o `import Equipe` se sobrar sem uso.
- `ConsultaEscala::detalheDaEscala`: adicionar `dona_id`, `dona_nome` (nomes por `$this->equipe->nomes`, já usado em `equipeDaEscala`), `pode_transferir_conducao` e `pode_assumir_conducao` (usando o mesmo método de `garantirPodeTransferir` em modo booleano, spec §3); manter `equipe` como está. `listarDoEbi`: `dona_id` e `dona_nome` no resumo.
- `ConsultaEquipe`: `pode_transferir` e `pode_assumir` (detalhe e listagem, mesmo método booleano de `PoliticaEquipe`); l.52 `coordenadora_sem_vinculo` passa a aceitar `coordenadora_chefe` além de `coordenadora`.
- `GerenciadorEquipe::incluirMembro`/`retirarMembro`: reler a equipe com `lockForUpdate` dentro da transação e revalidar `garantirDona` (spec §3.2.B).
- `GerenciadorEscala::copiar`: autorização pela equipe da origem (dona da equipe ou supervisão), cópia com a dona da equipe como coordenadora (spec §6).
- `ConsultaVagaEscala` (l.119, 216, 288): carregar `escala.dona_id` em vez de `escala.equipe.coordenadora_id`.
- Depende de: 1. Rodar `DonaDaEscalaTest`, `VagaEscala*` (devem passar sem mudança).

### Passo 3 — Serviço `TransferenciaDeDona`
- Contrato `app/Domain/Escalas/Contracts/GerirDonaEscala.php` (padrão `GerirVagaEscala`) e `Services/TransferenciaDeDona.php`, registrar o binding onde estão os demais (ver `rg "GerirVagaEscala" backend/app/Providers`).
- `transferirEscala` e `transferirEquipe` conforme 02-spec §3. Reaproveitar: `TravaEscala::executar`, `CancelamentoTroca::cancelarPendentes`, `AvaliadorEquipe::vigenteEm`, `ConsultarEquipeEbi::papeisVigentesHoje`, `RegistrarEvento`.
- Extrair `sessaoEditavel`/`garantirSessaoAberta` do `GerenciadorVaga` para helper compartilhado, ou duplicar mínimo (decidir na revisão; preferir extrair para evitar duas listas de status).
- `PoliticaEquipe::garantirPodeTransferir(ContextoDecisao, EquipeRef, novaDonaId, bool $alcanca)` e `DonaDaEscala::garantirPodeTransferir(..., bool $alcanca)`, com um irmão booleano para as flags da UI: `$alcanca` **sem valor padrão** (vem do controller). Condições (spec §5): dona = papel de atuação de coordenação + vínculo vigente; supervisão = `SUPERVISAO` com alcance; coordenadora = papel de atuação de coordenação **e** papel vigente hoje do `usuarioId` no EBI da escala/equipe (não no escopo de atuação); esta só com destino = ela mesma. Erros novos `nao_e_coordenadora_do_ebi` e `so_pode_assumir_para_si` (403, classes de exceção no padrão das existentes). Verificar em `ConsultarEquipeEbi::papeisVigentesHoje` que cobre `coordenadora` e `coordenadora_chefe`.
- Auditoria: `executada_por_id`, `papel_executor`, `autoatribuicao`, `dona_antiga_funcao` nos metadados (spec §3.1 passo 7).
- Tratamento de membro conforme spec §3.1 passo 4 (destino já coordenadora; dona antiga sem membro; dona antiga auxiliar) e retorno a `prevista` via `salvarAlteracao` (passo 5).
- Lote da equipe (spec §3.2): travar equipe, depois selecionar e travar escalas por id ascendente, reler `dona_id` após a trava (pular as que já não são da antiga); `coordenadora_invalida` na data da sessão e `membro_ja_escalado` vão para `escalas_ignoradas` com motivo; traduzir `UniqueConstraintViolationException` só para `equipe_ebi_id_coordenadora_id_unique` / `equipe.ebi_id, equipe.coordenadora_id` e relançar o resto.
- Verificar que `AvaliadorEquipe`/`ConsultaCoberturaEscala` ignoram `substituido` (já usa `ativos()` no l.116) e que `ConsultaEscala` `presenca_equipe_pendente` também ignora.
- Depende de: 1, 2. Risco: lote da equipe com escalas "ignoradas" (ver pergunta 4); deadlock se a ordem de travas não for equipe → escalas por id.

### Passo 4 — HTTP
- `app/Http/Requests/Escalas/TransferirDonaRequest.php`.
- `EscalaController::transferirDona` (usa `autorizarGerenciar` e `resposta`) e `EquipeController::transferirDona` (usa `garantirGerenciar`, padrão l.89).
- `routes/api.php`: as rotas entram nos **grupos de `IdempotenciaMiddleware`** das l.~244 (escalas) e l.~230 (equipes), nomes `schedules.transfer-owner` e `equipes.transfer-owner`. A permissão da matriz é checada no controller (`AutorizacaoEscala`/`garantirGerenciar`), não por middleware `can:`; não criar middleware de permissão nem pôr as rotas fora do grupo de idempotência.
- Depende de: 3.

### Passo 5 — Contrato OpenAPI
- `docs/04-api/openapi.yaml`: as duas rotas, requests, campos `dona_id`/`dona_nome`/`pode_transferir_conducao`/`pode_assumir_conducao` no detalhe da escala, `dona_id`/`dona_nome` no resumo da listagem, `pode_transferir`/`pode_assumir` em equipes, `escalas_ignoradas` com motivo, erros novos. Depois, em `frontend/`: `npm run gen:api` e conferir que `src/api/schema.d.ts` mudou (não editar à mão). `docs/04-api/endpoints.md` e matriz de autorização.
- Depende de: 4.

### Passo 6 — Frontend
- `frontend/src/api/escalas.ts`: `transferirDonaEscala`, `transferirDonaEquipe`.
- `escalas/CartaoDaEscala.tsx` / `Escalas.tsx`: mostrar "Dona: <nome>"; botão "Passar a condução" (para dona/chefe/`adm_igreja`) e "Assumir a condução" (para coordenadora vigente que não é a dona; envia a si mesma, sem seletor) — **decidido: a visibilidade vem das flags do backend** (`pode_transferir_conducao`/`pode_assumir_conducao`; `pode_transferir`/`pode_assumir` em equipes); o frontend não reproduz a regra. Diálogo com seletor de coordenadoras (fonte: `GET /ebis/{id}/team`, filtrar `papeis` com `coordenadora`/`coordenadora_chefe`, excluir a dona atual), texto avisando que a vigência na data da sessão é validada pelo servidor (422), e motivo (enum). Mutações enviam o cabeçalho de idempotência como as demais de escala. Listagem de Escalas mostra a dona (`dona_nome`). Após sucesso, `abrir(sessaoId)` + `carregarVagas()` + `carregarEscalas()` (padrão de `escolher`, l.486). Texto de impacto: "A atual deixa a escala; a nova entra confirmada; a aprovação é mantida."
- `EquipesEscala.tsx`: botão "Transferir equipe" para dona/chefe/adm_igreja e "Assumir equipe" para coordenadora vigente sem equipe, exibindo a lista `escalas_ignoradas` da resposta, se houver.
- `frontend/src/pages/Escalas.test.tsx`, `EquipesEscala.test.tsx`: testes novos (04-test-plan).
- Depende de: 5. Rodar `npm run lint` (oxlint) e `npm run build` (`tsc -b && vite build`) em `frontend/`.

### Passo 7 — Documentação e fechamento
- ADR-0037 (`docs/06-arquitetura/decisoes/`), emendando ADR-0034 §3 e baixando (a) e (c) do backlog; registrar nele a decisão de permitir a qualquer coordenadora do EBI assumir a condução, com o risco e as mitigações; a ampliação do ADR-0034 §1 (quem assume a equipe edita o `equipe_membro` de outra pessoa); o "ping-pong" de assumir aceito e visível pela auditoria; a nova autorização e o comportamento da cópia (A17a/b/c). `docs/CHANGELOG.md` versão 2.25, `RF-07-escalas.md`.
- Pint no backend; suíte completa Escalas + Concorrência com `TESTE_PGSQL=1`.

## Riscos
- Duplicidade de fonte (`equipe.coordenadora_id` x `escala.dona_id`): cobrir por teste que cria/copia/transfere.
- A dona que falta nem sempre é membro `coordenadora` (pode não ser membro ou ser auxiliar) e o destino pode já ser `coordenadora`: os quatro cenários estão na spec §3.1 passo 4 e nos testes A1b/A1c/A6b/A10a.
- Corrida `criar` × `transferirEquipe`: resolvida com releitura da equipe sob trava no `criar` (spec §3.2.A); teste C2 determinístico depende disso.
- Deadlock: manter ordem de travas (documentar na classe).
- Sessão `aberta` com presença já registrada para a coordenadora que falta: o membro antigo `substituido` mantém `presente`; a nova entra com `presente` nulo (não é apagado). Aceitável (decisão 4 do usuário: o substituído fica fora do planejado × cumprido).
- **Contra da decisão 1 (autorização ampla):** qualquer coordenadora do EBI pode tirar a escala de uma colega sem a autorização dela (inclusive auto-atribuição), o que enfraquece a regra do ADR-0034 de que só a dona escolhe. Mitigação: território/vigência/estado da sessão preservados; auditoria com executor, dona anterior e `autoatribuicao`; reversão por nova transferência; aviso externo à dona no backlog (E12, sem infraestrutura hoje). Aceito pelo usuário; registrar no ADR-0037.
- Coordenadora comum só assume para si (premissa do arquiteto sobre "assumir/receber"; se o usuário quiser que ela indique terceira, basta remover `so_pode_assumir_para_si`).

## Perguntas abertas (todas resolvidas em 2026-12-17)
1. **Auto-atribuição / quem transfere:** RESOLVIDA, difere da recomendação. Qualquer coordenadora vigente do EBI (inclusive a chefe), o `adm_igreja` e a dona atual. Coordenadora comum assume só para si; contra e mitigações registrados nos Riscos e na spec §5.
2. **Quem pode ser alvo:** RESOLVIDA. Só `coordenadora`/`coordenadora_chefe` vigentes no EBI (hoje e na data da sessão); a chefe pode receber a escala.
3. **Aprovação ao trocar a dona:** RESOLVIDA. Mantém a aprovação.
4. **Lote da equipe com conflito:** RESOLVIDA. Escala em que a nova dona já é auxiliar fica de fora e vai para `escalas_ignoradas`.
5. **Presença da dona que falta:** RESOLVIDA. Substituído fica fora do planejado × cumprido; sem marcação automática de ausência.
6. **Destinatária que já tem equipe:** RESOLVIDA. `409 equipe_existente`, sem fundir.
7. **Motivo:** RESOLVIDA. Enum fixo (`falta_na_sessao`, `afastamento`, `redistribuicao`, `outro`).
8. **Numeração:** RESOLVIDA. ADR 0037 e CHANGELOG 2.25.

## Revisão 2026-12-17 (decisões do usuário)
Atualizados 01, 02, 03 e 04: autorização ampla (nova regra `garantirPodeTransferir`, erros `nao_e_coordenadora_do_ebi` e `so_pode_assumir_para_si` no lugar de `nao_e_dona_da_escala`/`nao_e_dona_da_equipe` no fluxo de transferência), auditoria com executor e dona anterior, riscos e testes. Premissa minha a confirmar na revisão: coordenadora comum só passa a condução para si mesma.

## Review response (review-1)
Todos os 14 achados foram aceitos; nenhuma discordância. O que mudou:
1. **Blocker (corrida criar × transferirEquipe):** `criar` relê a equipe com `lockForUpdate` na transação, tira o `dona_id` dali e revalida (spec §3.2.A; passo 1). Teste C2 passa a ser determinístico.
2. **Destino já coordenadora:** só troca `dona_id`; o membro da dona antiga vira `substituido`, sem criar membro (spec §3.1 passo 4(a)); `membro_ja_escalado` só para auxiliar. Testes A10a/B4a.
3. **Dona antiga sem membro/auxiliar; retorno a `prevista`:** auxiliar não é alterado (só auditoria, `dona_antiga_funcao`); volta a `prevista` via `salvarAlteracao`. Testes A1b/A1c/A6b.
4. **Cópia:** autorização pela equipe da origem; cópia leva como coordenadora a dona da equipe (spec §6). Testes A17a/b/c; ADR-0037.
5. **Flags:** calculadas no backend (`pode_transferir_conducao`, `pode_assumir_conducao`, `pode_transferir`, `pode_assumir`), no openapi e nos testes.
6. **Lote:** trava equipe, depois escalas por id, relê `dona_id`; vigência na data da sessão vai a `escalas_ignoradas` (`coordenadora_invalida`). Testes B4b e C3 reforçado.
7. **Autorização:** três condições explícitas, `$alcanca` sem padrão; ampliação do ADR-0034 §1 no ADR-0037; entradas novas em 13e.
8. **Testes existentes:** afirmação corrigida; lista e `rg` ampliados no passo 1.
9. **Chefe com equipe:** `ConsultaEquipe` l.52 aceita `coordenadora_chefe` (caso em B1).
10. **Unique:** tradução só da restrição certa; relança as demais.
11. **Corridas na edição da equipe:** `incluirMembro`/`retirarMembro` travam e revalidam (spec §3.2.B).
12. **C5:** duas respostas 200, `dona_id` = a segunda, um coordenadora ativo, duas auditorias; ping-pong registrado no ADR.
13. **Rotas:** grupos de idempotência, permissão no controller, cabeçalho no frontend.
14. **Listagem:** `dona_id`/`dona_nome` no resumo e no openapi; caso em D.
Premissas minhas a confirmar com o usuário (spec §8): cópia sem a coordenadora substituta; autorização de cópia pela equipe; caso 4(a) sem apontar `substitui_membro_id`; alinhar `ConsultaEquipe` em vez de restringir o alvo da equipe a `coordenadora`.
