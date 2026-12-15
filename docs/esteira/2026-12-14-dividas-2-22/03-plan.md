# 03 — Plano de implementação: Dívidas da 2.22

Pré-requisitos: ler `01-story.md` e `02-spec.md`. Base: `main` limpa, Pest 866 e vitest 88 passando. Branch `feat/escalas-desfazer-pendencias-copia`.

Todos os comandos PHP rodam no contêiner (`docker compose run --rm app ...`), como manda o `CONTRIBUTING.md`. Seguir o `backend/CLAUDE.md`: abrir `backend/.ai/rules/index.md` antes de criar/editar arquivos e ler as regras dos globs que cobrem `app/Domain/`, `app/Http/`, `routes/` e `tests/`; `vendor/bin/pint --dirty --format agent` (nunca `--test`); testes Pest feature; regra "não apagar testes sem aprovação" (a aprovação do passo 10 está na decisão Q4 do usuário).

Os blocos A, B, D e E são independentes entre si (só compartilham o contrato OpenAPI e a documentação). Se algum for cortado, pular seus passos. **O Bloco E (passo 10) é um commit separado**, para poder ser revertido sem afetar os demais.

Mapa critério -> passo: A (CA 1-9): passos 1, 2, 5, 6, 9. B (CA 10-18): passos 1, 3, 5, 7. D (CA 19-27): passos 1, 4, 5, 8, 9. E (CA 28-32): passo 10. C (CA 33-37): passos 1, 10 (parte de contrato) e 11.

## Passo 0 — Linha de base

- `docker compose run --rm app php -d memory_limit=-1 vendor/bin/pest --compact` (esperado: 866 verdes; `ModularBoundariesTest` estoura memória sem o `-d memory_limit=-1`, também na `main`).
- `cd frontend && npx vitest run` (88 verdes).
- Anotar o resultado na entrega; falha preexistente fica fora desta entrega.

## Passo 1 — Contrato novo (OpenAPI e catálogo)

Dependência: nenhuma. Contrato antes do código. (A remoção da rota individual é do passo 10, no mesmo commit da remoção do código.)

1. `docs/04-api/openapi.yaml`:
   - Em `/schedules/{id}` (~linha 1265), acrescentar a operação `delete` (`operationId: desfazerEscala`, tag das escalas), parâmetros `$ref` `XActingScope` e `IdempotencyKey`, respostas `204`, `401`, `403`, `404`, `409` (`Problem`). Modelo: `/schedules/{id}/approve` (~1317).
   - Novo path `/schedules/{id}/copy` (`post`, `operationId: copiarEscala`), corpo `CopiarEscalaInput` (`sessao_id` obrigatório), resposta `201` com `CopiarEscalaResultado` (`escala` = o mesmo schema de detalhe que `POST /sessions/{id}/schedules` devolve, `ignorados` = lista de `{usuario_id, motivo}`), erros `401`, `403`, `404`, `409`, `422`. Idempotência como as vizinhas.
   - **[D]** Schema `EscalaResumo` (~linha 3895): acrescentar `equipe_id: { type: [string, 'null'] }`. O erro `422` de `/schedules/{id}/copy` cita `sessao_fora_do_ebi` e `equipe_invalida`.
   - **[B]** Novo path `/me/schedule-pendencies` (`get`, `operationId: pendenciasDasEscalas`), resposta `200` com `PendenciasEscala` e `401`. Schema `PendenciasEscala` com `inicio`, `fim` (`format: date`) e seis inteiros `minimum: 0`, todos `required`.
2. `docs/04-api/endpoints.md` (linhas ~85-98): três linhas novas (`DELETE /schedules/{id}`, `POST /schedules/{id}/copy`, `GET /me/schedule-pendencies`), com `(no OpenAPI)` e `RF-07`, no padrão das vizinhas.
3. Validar: `python scripts/check-endpoints.py` e o spectral (comando no `CONTRIBUTING.md`; conferir o nome exato lá). Risco: o verificador falha enquanto a rota existir no catálogo e não em `routes/api.php`; não abrir PR/CI só com o passo 1.

## Passo 2 — Backend, Bloco A: desfazer escala

Dependência: passo 1.

1. `backend/app/Domain/Escalas/Contracts/GerirEscala.php`: `desfazer(string $escalaId, ContextoDecisao $contexto, ?string $autorId): void`, docblock em português.
2. `backend/app/Domain/Escalas/Services/GerenciadorEscala.php`: implementar `desfazer` como em 02-spec 3.3 (dentro de `$this->trava->executar`; `garantirGerir`; `sessaoEditavel`; contagens; `RegistrarEvento` `escala.desfeita` **antes** dos deletes na mesma transação; deletes na ordem ofertas, trocas, vagas, membros, escala). Conferir os nomes reais dos modelos em `backend/app/Domain/Escalas/Models/`. Seguir o estilo de `alterarEstimativa`.
3. `backend/app/Http/Controllers/Api/V1/EscalaController.php`: `destroy(Request $request, string $id): JsonResponse` com `autorizarGerenciar` (mesmo helper de `update`), `desfazer`, resposta `204`.
4. `backend/routes/api.php`: no grupo com `IdempotenciaMiddleware` (linhas ~247-259), `Route::delete('schedules/{id}', [EscalaController::class, 'destroy'])->name('schedules.destroy');`.
5. Dublês/implementações de `GerirEscala` nos testes (`grep -rn "GerirEscala" backend/tests`): ajustar se houver.
6. Lista fechada de ações de auditoria (`grep -rn "escala.vaga_cancelada" backend docs`): se houver, acrescentar `escala.desfeita` (e `escala.copiada`).
7. Testes: `backend/tests/Feature/Escalas/DesfazerEscalaTest.php` (casos A1-A18 do `04-test-plan.md`). Helpers `cenarioEscala()`, `membroEscala()`, `authEscala()` são funções globais de `EscalaGestaoTest.php` (linhas 26, 56, 73): só existem quando esse arquivo é carregado na mesma execução. **Decisão:** mover as três funções para `backend/tests/Feature/Escalas/Helpers.php` (carregado por `Pest.php`/`require_once`, sem mudar comportamento), porque agora há três arquivos novos (desfazer, pendências, copiar) que dependem delas; se preferir a mudança mínima, rodar sempre `--filter`/diretório e documentar. Verificar `Pest.php` para o carregamento correto.
8. `docker compose run --rm app vendor/bin/pest --compact --filter=DesfazerEscala`; `vendor/bin/pint --dirty --format agent`.

Riscos: tabelas dependentes esquecidas (listar com `grep -rn "constrained('escala" backend/database/migrations` e conferir que todas são apagadas ou têm cascade); `lockForUpdate` não tem efeito no SQLite (prova só no PostgreSQL, passo 9).

## Passo 3 — **[B]** Backend, Bloco B: pendências

Dependência: passo 1. Independente dos passos 2 e 4.

1. Contrato `backend/app/Domain/Escalas/Contracts/ConsultarPendenciasEscala.php` (`pendencias`, docblock descrevendo cada contador).
2. Serviço `backend/app/Domain/Escalas/Services/ConsultaPendenciasEscala.php`, sem propriedades mutáveis (Octane). Seguir a tabela de 02-spec 4.3:
   - Carregar as sessões da janela uma vez por EBI (`ConsultarSessao->listar`; conferir assinatura em `Contracts/ConsultarSessao.php`) e as escalas por `whereIn` (`ConsultarEscala::listarDoEbi`, ver `ConsultaEscala.php`), sem consulta por sessão.
   - `escalas_a_aprovar`: as mesmas guardas de `aprovar` em `GerenciadorEscala` (linhas 212-216): `AvaliadorEquipe::semVinculo($escala, $sessao) === []` e `equipeMinima(...)['atingida']`, mais `QuemAprova::podeAprovarEscala` com o contexto. Escala com membro sem vínculo não conta.
   - `trocas_a_decidir`: `GerirTrocaEscala::listar($ebiId, 'pendente')` filtrado pela janela, contando **só `situacao === 'pendente'`** (nunca `expirada`: sessão não `prevista`; a escala também precisa estar `aprovada`, conferir se `listar()` já cobre e, se não, filtrar por `escala.status`), com `QuemAprova::podeDecidirTroca`.
   - `ofertas_a_escolher`: só vagas abertas com oferta pendente (`ConsultarVagaEscala::doEbi`); `DonaDaEscala::podeEscolherOferta` por escala distinta (memoizar em variável local).
   - `sessoes_sem_escala`: por EBI do contexto, `AutorizadorOperacao->permite($ctx, ESCALA_GERENCIAR, 'ebi', $ebiId)`; para `coordenadora`, só se for `coordenadora_id` vigente hoje de uma `Equipe` do EBI (mesma regra de `equipeValida`); sem equipe, 0. Chefe e `adm_igreja` contam todas as sessões `prevista` sem escala.
   - Pessoais (independentes do contexto): `ConsultarEscala::minhas` filtrando `status = escalado`, `sessao_status` `prevista`/`aberta` **e `escala_status = 'aprovada'`** (campo já presente em cada linha); `ConsultarVagaEscala::paraMim` com `DonaDaEscala::escoposDeEquipe` (como `VagaEscalaController::minhas`, linha 61).
3. Binding em `backend/app/Providers/DomainServiceProvider.php`.
4. `MinhasEscalasController::pendencias`: os contadores de gestão **só** são calculados quando há `ContextoAtuacao` (atributo `contexto_atuacao` da request) com `tipoEscopo` `ebi` ou `igreja`, e os EBIs são os de `listarPorEscopo(tipoEscopo, escopoId)` desse contexto único. Sem contexto, ou com escopo `pais`/`global`, os quatro contadores de gestão ficam 0 e só os pessoais são calculados. **Nunca copiar de `MeController::ebis` (73-99)** o ramo "sem contexto: `vigentesDoUsuario`" (soma todos os vínculos) nem o ramo `responsavel` (`todasAtivas`); o código só reaproveita o ramo "com contexto".
5. Rota em `backend/routes/api.php` ao lado de `me/schedules` (linha ~283): `Route::get('me/schedule-pendencies', ...)->name('me.schedule-pendencies');` (fora do grupo de idempotência).
6. Testes: `backend/tests/Feature/Escalas/PendenciasEscalaTest.php` (B1-B19), **relógio congelado** (`$this->travelTo(...)`) e sessões relativas a ele (lição do PR 57).
7. `... pest --compact --filter=PendenciasEscala`; pint.

Riscos: superestimar `trocas_a_decidir`, `escalas_a_aprovar` ou `confirmacoes_pendentes` contando itens que a ação rejeitaria (CA 11, 12, 15: B4, B6, B9); vazar gestão de outro papel/EBI por copiar o ramo "sem contexto" de `MeController::ebis` (CA 16: B18); N+1 (teste com 1 e 5 sessões, mesmo número de consultas, `DB::enableQueryLog()`); vazamento entre territórios (CA 16); borda de meia-noite em São Paulo (23:30 e 00:30 locais).

## Passo 4 — Backend, Bloco D: copiar escala

Dependência: passo 1. Independente do passo 3. Fazer depois do passo 2 (compartilham `GerenciadorEscala` e `EscalaController`; evita conflito de merge).

1. `GerirEscala`: `copiar(string $escalaOrigemId, string $sessaoDestinoId, ContextoDecisao $contexto, ?string $autorId): array` (docblock com a forma `array{escala: Escala, ignorados: list<array{usuario_id: string, motivo: string}>}`).
2. `GerenciadorEscala::copiar` (02-spec 5.3):
   1. Carregar a origem com `Escala::findOrFail` (404) **antes** de autorizar e ler os membros ativos numa única leitura; depois `$this->dona->garantirGerir($origemId, $contexto)`.
   2. `$this->sessao($sessaoDestinoId)` e checar `ebi_id` igual ao da origem; senão `ProblemException` 422 `sessao_fora_do_ebi` (seguir o formato das exceções vizinhas).
   3. Extrair de `garantirElegivel` (privado, linha 453) o método privado `elegivelOuMotivo(IntervaloSessao $sessao, array $equipe, string $usuarioId, string $funcao): ?string`, que recebe a **lista da equipe já carregada** (`$this->equipe->equipe(...)` uma vez por cópia, não por membro) e devolve `null` ou o código do motivo; `garantirElegivel` passa a chamá-lo e mantém o mesmo comportamento (mesma `ProblemException`). Para cada membro ativo da origem, usar `elegivelOuMotivo` e acumular `{usuario_id, motivo: 'membro_inelegivel'}` em `ignorados`. **Não duplicar a regra.** Mensagens com mojibake (linhas ~470-471): não as copiar para `ignorados`; corrigir se reaproveitadas.
   4. `DB::transaction`: `criar(...)` com `estimativa_participantes` e `equipe_id` da origem e os elegíveis (mantém `sessaoEditavel`, `equipeValida`, 409 `escala_existente`); em seguida `RegistrarEvento` `escala.copiada` (`escala_id`, `escala_origem_id`, `sessao_id`, `sessao_origem_id`, `copiados`, `ignorados`; sem nomes).
   5. Retornar escala e `ignorados`.
3. Pasta de requests de escala (onde está `CriarEscalaRequest`): `CopiarEscalaRequest` com `sessao_id` `['required', 'string', 'ulid']` (IDs são ULID; nunca `uuid`; `CriarEscalaRequest` não tem regra de `sessao_id` porque vem da rota, o padrão `ulid` está em `ContingenciaLotePresencaRequest`).
3a. `backend/app/Domain/Escalas/Services/ConsultaEscala.php::listarDoEbi` (linhas 318-338): acrescentar `'equipe_id' => $escala === null ? null : (string) $escala->equipe_id` (aditivo; OpenAPI no passo 1). Teste CP20.
4. `EscalaController::copy(CopiarEscalaRequest $request, string $id): JsonResponse`: `autorizarGerenciar($request, $id)`, `copiar`, resposta `201` com `['escala' => $this->consulta->detalheDaEscala(...), 'ignorados' => ...]` (mesma montagem de `store`).
5. `backend/routes/api.php`, no grupo de idempotência: `Route::post('schedules/{id}/copy', [EscalaController::class, 'copy'])->name('schedules.copy');`.
6. Dublês de `GerirEscala` (mesmo `grep` do passo 2.5).
7. Testes: `backend/tests/Feature/Escalas/CopiarEscalaTest.php` (CP1-CP21), mesmos helpers; relógio congelado para a elegibilidade por data.
8. `... pest --compact --filter=CopiarEscala`; pint.

Riscos: copiar membro inelegível (revalidar sempre, e `criar` revalida de novo); vazar membros de equipe alheia (`garantirGerir` na origem, teste CP11); duplicar regra de elegibilidade (item 2.3); ler a origem enquanto é desfeita (aceitável: 201, 404 ou 403, nunca 500; C6); consultas repetidas de elegibilidade (item 2.3: equipe carregada uma vez).

## Passo 5 — Cliente gerado e camada de API do frontend

Dependência: passos 1, 2, 3 e 4 no OpenAPI (só o passo 1 é necessário para gerar; o código dos passos 2-4 serve para os testes manuais).

1. `cd frontend && npm run gen:api` (atualiza `src/api/schema.d.ts`; o diff deve trazer só os três caminhos novos; a remoção da rota individual vem no passo 10).
2. `frontend/src/api/escalas.ts`: `desfazerEscala(escalaId)`, `copiarEscala(escalaOrigemId, sessaoId)` e **[B]** `minhasPendenciasEscala(signal?)`, no padrão das vizinhas (`api.DELETE`/`api.POST`/`api.GET`, `cabecalhos()`, tipos do `schema.d.ts`).

## Passo 6 — Frontend, Bloco A: "Desfazer escala"

Dependência: passo 5.

1. `frontend/src/pages/Escalas.tsx`: botão destrutivo no bloco de ações de `podeGerir` (linha ~484), visível só com sessão `prevista`/`aberta`; diálogo de confirmação com os impactos (02-spec 3.6); ao confirmar, `desfazerEscala`, limpar o detalhe, `carregarEscalas()` e mensagem de sucesso (padrão de `executar`, com o tratamento de erro/`setErro` existente). Usar os componentes de diálogo de `MinhasEscalas.tsx`.
2. Textos em português com acentos corretos.
3. Testes vitest em `frontend/src/pages/Escalas.test.tsx` (existente; criar se não existir): F1-F6.

## Passo 7 — **[B]** Frontend, Bloco B: cartão de pendências no Início

Dependência: passo 5.

1. `frontend/src/pages/Inicio.tsx`: componente `PendenciasEscala` antes de "Acesso rápido" (02-spec 4.5), tolerante a formato inesperado (`Number.isFinite`), com `AbortController`, sem bloquear o Início em erro.
2. `frontend/src/pages/Inicio.test.tsx`: trocar o mock único (linhas 7-20) por mock por rota (`mockImplementation((caminho) => ...)`); casos F7-F12.
3. Usar um só helper de chamada (o de `FazemDozeAnos` ou `api.GET` de `escalas.ts`) e manter o mock coerente.

## Passo 8 — Frontend, Bloco D: "Copiar de outra sessão"

Dependência: passo 5; fazer depois do passo 6 (mesmo arquivo `Escalas.tsx`).

1. `escalas.ts`/`Escalas.tsx`: **não usar `resumos`** (período padrão hoje..hoje+30, `Escalas.tsx:103-104, 150`, sem as sessões passadas). Ao abrir uma sessão sem escala (quem pode gerir), chamar `listarEscalas(ebiId, hoje-56d, hoje+30d)` (constante nomeada, janela documentada em 02-spec 5.5), independente do filtro visível; manter linhas com `escala_id`, excluir a sessão de destino, ordenar da mais recente para a mais antiga; se o papel é `coordenadora`, filtrar por `equipe_id` (agora no resumo, passo 4.3a) igual à equipe dela; chefe e `adm_igreja` veem todas. Bloco `{!escala && podeGerir && (...)}` (linhas ~448-471): botão "Copiar de outra sessão" e seletor; sem candidata (ou chamada pendente/com falha), sem botão. Confirmar chama `copiarEscala(escalaOrigemId, sessaoAberta)`, abre a escala nova, `carregarEscalas()`, mensagem de sucesso; com `ignorados.length > 0`, aviso "N pessoas não foram copiadas porque já não estão elegíveis" (sem nomes). Erro mostra a mensagem do problema.
2. Testes F13-F20 em `Escalas.test.tsx`.

## Passo 9 — Concorrência (PostgreSQL)

Dependência: passos 2 e 4.

Novos `backend/tests/Concorrencia/DesfazerEscalaConcorrenciaTest.php` (C1-C4) e `CopiarEscalaConcorrenciaTest.php` (C5-C6), no padrão de `VagaConcorrenciaTest.php`/`PresencaConcorrenciaTest.php` (só roda com `TESTE_PGSQL=1`; ver `tests/Concorrencia/bin/executar.php` para o runner de processos paralelos). Executar localmente contra o PostgreSQL do compose.

## Passo 10 — Bloco E: remover a rota individual de contingência (isolado, commit próprio)

Dependência: nenhuma dos outros passos (pode ser feito antes ou depois; recomendado depois de 9, com a suíte verde). Autorizado pelo usuário (quebra de contrato; sistema sem produção).

1. **Antes de apagar:** `grep -rn "contingency-attendance\|registrarContingencia\|ContingenciaPresencaRequest" backend/app backend/routes backend/tests frontend/src docs/04-api docs/05-seguranca-e-privacidade scripts docs/wiki` (**sem `backend/public/spa`**: o bundle `index-*.js` é artefato de build, regenerado pelo build do front; não editar nem tratar como remoção incompleta) e conferir contra a tabela do 02-spec seção 6. Os resultados em `docs/superpowers`, `docs/arquivo`, ADRs antigos, RF-08, modelo-conceitual, riscos e plano de desenvolvimento são históricos: não editar.
2. **Testes primeiro (migrar):** em `backend/tests/Feature/Agenda/ContingenciaLoteTest.php`, acrescentar os casos que não existem (02-spec seção 6, tabela de migração): (a) motivo de 255 caracteres inteiro na coluna `motivo` do evento `presenca.contingencia`; (b) repetir o mesmo lote duas vezes (`ja_existiam` = total, uma presença por participante). No caso (a), usar um motivo com caractere não ASCII (travessão, como no teste original) para manter a cobertura de codificação. Os demais casos de `ContingenciaTest.php` já são cobertos por CT-24, CT-25, CT-26, CT-27, CT-28 (conferir lendo os dois arquivos lado a lado). Rodar o lote (`--filter=CT-2`) verde.
3. `backend/routes/api.php` (linhas 320-323): remover a rota `sessions.attendance.contingency`; manter `.../batch`. Se o `use`/importação do controller continuar necessário, manter.
4. `PresencaController`: remover `contingencia` (linhas 89-99) e o `use ContingenciaPresencaRequest` (linhas 17-18); manter `contingenciaLote`.
5. Apagar `backend/app/Http/Requests/Agenda/ContingenciaPresencaRequest.php`.
6. `backend/app/Domain/Sessoes/Contracts/RegistrarPresenca.php`: remover `registrarContingencia` (linha 9). `RegistradorPresenca` (linha 80): trocar para `private`. Conferir dublês: `grep -rn "registrarContingencia(" backend` (chamadores restantes: só `registrarContingenciaLote`; `tests/Concorrencia/bin/executar.php:55` e `PresencaConcorrenciaTest` já usam o lote).
7. Apagar `backend/tests/Feature/Agenda/ContingenciaTest.php` (aprovação: Q4 do usuário). Registrar na descrição do PR: "5 casos removidos, migrados para o lote".
8. Teste de regressão da remoção: em `ContingenciaLoteTest.php`, caso novo R1: `POST /sessions/{id}/contingency-attendance` (ator `adm_igreja` autenticado) responde 404.
9. `docs/04-api/openapi.yaml`: remover o path `/sessions/{id}/contingency-attendance` (linhas ~2169-2201) e o schema `PresencaContingenciaInput` (~4228-4233); reescrever a descrição do lote (~2206-2212) sem "contingência individual" (descrever a regra do lote por si: elegibilidade, unicidade, `ja_existia`, auditoria por linha). `docs/04-api/endpoints.md`: apagar a linha 123.
10. `docs/05-seguranca-e-privacidade/matriz-de-autorizacao.md` (linha 59): tirar o caminho individual de `presenca.registrar`; conferir se o lote aparece sob `sessao.gerenciar` (linha 55) e, se não, acrescentá-lo lá.
11. `docs/wiki/Sessoes-e-agenda.md` (65-86, 96) e `Fluxo-da-coordenacao.md` (65): conferir; só alterar se citarem a rota ou o fluxo individual.
12. `cd frontend && npm run gen:api` (o diff deve só remover o path e o schema da rota individual); `npx vitest run src/pages/Presenca.test.tsx` verde.
13. Verificações: `python scripts/check-endpoints.py`; `docker compose run --rm app php artisan route:list --path=contingency` (só `batch`); `vendor/bin/phpstan`; `pest --filter=Contingencia` e `--filter=Presenca`.
14. O texto do CHANGELOG (Quebras de contrato) é do passo 11.

Riscos: quebrar o catálogo (apagar linha sem apagar rota ou vice-versa: mesmo commit); perder cobertura (item 2 antes do 7); a contagem do Pest cai (ver passo 12).

## Passo 11 — Documentação (Bloco C)

Dependência: comportamento final dos passos 2 a 10.

1. `docs/CHANGELOG.md`: entrada **2.23** (data real da entrega) no formato do topo do arquivo (itens em negrito): desfazer escala, pendências no Início, copiar escala, vínculo do responsável (PR #52), **Quebras de contrato** (remoção de `POST /sessions/{id}/contingency-attendance`; usar `/batch`) e "Fora desta versão" sem copiar escala nem remover a rota (restam: notificação externa/E12, nova atividade, mesclar presenças, restringir contingência ao território, seletor de igreja, conflito sem bloqueio, transferir dona, coordenadora falta, reforço pós-encerramento). `VERSION` não muda.
2. ADR-0035 (`docs/06-arquitetura/decisoes/ADR-0035-desfazer-escala-pendencias-e-copia.md`), formato do ADR-0034; atualizar `docs/06-arquitetura/decisoes/README.md`.
3. Wiki (`docs/wiki/`): `Escalas.md` (Desfazer escala, Copiar de outra sessão, Pendências no Início, permissões), `Fluxo-da-coordenacao.md`, `Fluxo-do-auxiliar.md`, `Mapa-das-telas.md`/`Home.md` se citarem o Início. Seguir `Manutencao-do-wiki.md` (rodar o script/verificação que ele indicar).
4. `docs/01-requisitos/rastreabilidade.md` e `docs/01-requisitos/funcionais/RF-07-escalas.md` (nota no item 5); `docs/05-seguranca-e-privacidade/matriz-de-autorizacao.md`: `DELETE /schedules/{id}` e `POST /schedules/{id}/copy` em `escala.gerenciar`.

## Passo 12 — Verificação final

```
docker compose run --rm app vendor/bin/pint --format agent   # o backend/CLAUDE.md proíbe --test
docker compose run --rm app composer phpstan                  # ou vendor/bin/phpstan analyse --memory-limit=1G
docker compose run --rm app php -d memory_limit=-1 vendor/bin/pest --compact
docker compose run --rm -e TESTE_PGSQL=1 app vendor/bin/pest tests/Concorrencia
cd frontend && npm run gen:api && git diff --exit-code src/api/schema.d.ts   # nada pendente após commitar o gerado
cd frontend && npm run lint && npx vitest run && npm run build
python scripts/check-endpoints.py
docker compose run --rm app php artisan route:list --path=schedule
docker compose run --rm app php artisan route:list --path=contingency
```

Critério de pronto: tudo verde; **nova linha de base do Pest** = 866 - 5 (casos de `ContingenciaTest.php` removidos) + casos novos (desfazer, pendências, copiar, 2-3 no lote); vitest >= 88 + novos; os 37 critérios do `01-story.md` com teste ou verificação correspondente (matriz no `04-test-plan.md`). Registrar na entrega o número final de testes e que a queda de 5 casos vem do passo 10.

## Ordem e dependências resumidas

```
1 contrato -> 2 backend A -> 4 backend D ----\
          \-> 3 backend B [B] ---------------+-> 5 gen:api + escalas.ts -> 6 front A -> 8 front D
                                              \                          \-> 7 front B [B]
2,4 -> 9 concorrência     10 remoção (isolado, commit próprio)     11 docs (após 2-10)     12 verificação final
```

## Riscos gerais

| Risco | Mitigação |
|---|---|
| Datas fixas nos testes (hoje é 14/12/2026; testes com `hoje+30` quebram com o tempo) | Relógio congelado e sessões relativas a ele em todos os testes novos |
| Helpers `cenarioEscala()` não visíveis ao rodar arquivo novo isolado | Mover para `Helpers.php` compartilhado (passo 2.7) |
| `ModularBoundariesTest` estoura memória | `php -d memory_limit=-1` (preexistente na `main`) |
| Apagar dado sem volta (desfazer) | Confirmação na UI com impactos + auditoria com contagens + só sessão `prevista`/`aberta` |
| Cartão do Início custar a toda abertura | Uma chamada, consultas em lote, sem pendência de gestão para `pais`/`super_admin`; medir com `DB::getQueryLog` |
| `GerirEscala` com mais dois métodos quebra dublês | Passos 2.5 e 4.6 |
| Copiar duplicar a regra de elegibilidade | Extrair helper compartilhado com `criar` sem mudar `criar` (passo 4.2.3) |
| Remover a rota individual perder cobertura ou quebrar o verificador de catálogo | Passo 10: migrar testes antes de apagar; rota, OpenAPI e catálogo no mesmo commit |
| Quebra de contrato afetar algum cliente fora do repositório | Sistema fora de produção (Q4); registrado em CHANGELOG e ADR-0035 |

## Review response

Revisão 1 (`review-1.md`, CHANGES_REQUESTED). Cada ponto foi conferido no código antes de aplicar; todos procedem.

- **M1** (trocas): confirmado em `GerenciadorTrocaEscala::decidir` (139-143: escala `aprovada` e sessão `prevista`) e `listar()` (200: `expirada`). `trocas_a_decidir` conta só `situacao = pendente`. Spec 4.3, CA 12, passo 3, casos B6 (sessão `aberta` = 0; escala não aprovada = 0).
- **M2** (confirmações): confirmado em `ParticipacaoEscala::confirmar` (51). Filtro `escala_status = 'aprovada'`. CA 15, spec 4.3, passo 3, B9.
- **M3** (território): regra explícita "gestão só com contexto `ebi`/`igreja`, nunca união de vínculos nem ramo `responsavel`" (confirmado: `MeController::ebis` tem esses dois ramos). Spec 4.3/4.4, CA 16, passo 3.4, casos B18 (sem `X-Acting-Scope` = 0; com header de um EBI, só ele) e B19. `sessoes_sem_escala` da coordenadora: só com equipe vigente (decisão do arquiteto, ver pergunta aberta).
- **M4** (cópia na UI): confirmado que `resumos` é hoje..+30 e que `listarDoEbi` não traz `equipe_id`. Adicionado `equipe_id` ao resumo (aditivo; OpenAPI, passo 1; CP20), chamada própria de candidatas (hoje-56d..hoje+30d) e filtro por equipe para coordenadora. F13/F14 ajustados e F19/F20 novos.
- **m1**: `escalas_a_aprovar` exclui escalas com `semVinculo` (confirmado em `aprovar`, linha 212). B4 ganha o caso.
- **m2**: `equipe_invalida` (422) no CA 22, spec 5.1, OpenAPI e caso CP19.
- **m3**: texto de desfazer x criar reescrito (3.5) e C2 com os pares aceitos.
- **m4**: origem com `findOrFail` antes de autorizar; C6 aceita 201, 404 ou 403, nunca 500.
- **m5**: IDs são ULID; `CopiarEscalaRequest` usa `ulid`; testes A11/CP9/CP18 ajustados. Observação: `CriarEscalaRequest` não valida `sessao_id` (vem da rota), então a referência é `ContingenciaLotePresencaRequest`.
- **m6**: `elegivelOuMotivo` recebe a equipe carregada uma vez; mojibake não vai para `ignorados`. Acrescentado teste de consultas na cópia (CP21).
- **m7**: grep restrito a `backend/app routes tests`; bundle `backend/public/spa` documentado como artefato; motivo não ASCII mantido no caso migrado.

Discordâncias: nenhuma.
