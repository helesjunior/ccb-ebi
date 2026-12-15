# 05 — Notas do desenvolvedor

**Frente:** Dívidas da 2.22 (desfazer escala, pendências no Início, copiar escala, remoção da rota individual de contingência)
**Data:** 14/12/2026 · **Branch:** `main` (sem commit, conforme a instrução)
**Plano executado:** `03-plan.md`, passos 0 a 12

## Resumo

Os passos 0 a 11 foram implementados. O passo 12 foi executado de forma **direcionada**, conforme a instrução do orquestrador (sem suíte completa; o testador roda os casos). Tudo o que foi rodado passou:

| Verificação | Resultado |
|---|---|
| `pint --format agent` nos arquivos alterados | `passed` |
| `phpstan analyse --memory-limit=-1` | `[OK] No errors` |
| `npm run gen:api` + diff contra `schema.d.ts` | idêntico (gerado em dia) |
| `npm run lint` | exit 0 (só avisos `react(set-state-in-effect)` preexistentes) |
| `npx vitest run` em `Escalas.test.tsx`, `Inicio.test.tsx`, `Presenca.test.tsx` | 3 arquivos, **51 testes** passando |
| `npm run build` | ok (aviso de chunk > 500 kB preexistente) |
| `python scripts/check-endpoints.py` | `OK: 121 operações alinhadas.` (era 122) |
| `route:list --path=schedule` | 26 rotas, com `DELETE /schedules/{id}`, `POST /schedules/{id}/copy` e `GET /me/schedule-pendencies` |
| `route:list --path=contingency` | só `POST /sessions/{id}/contingency-attendance/batch` |
| Pest direcionado (`CopiarEscalaTest`, `DesfazerEscalaTest`, `PendenciasEscalaTest`, `ContingenciaLoteTest`, `EscalaGestaoTest`) | **92 testes / 460 asserções**, exit 0 |

**Nova linha de base do Pest:** 866 − 5 (`ContingenciaTest.php` removido) + 25 (`CopiarEscalaTest`) + 20 (`DesfazerEscalaTest`) + 19 (`PendenciasEscalaTest`) + 3 (`ContingenciaLoteTest`) = **928 testes** na suíte padrão. No vitest: 88 + 19 casos novos em `Escalas.test.tsx`/`Inicio.test.tsx` = **107** (não rodei a suíte completa por instrução).

## Arquivos criados e alterados

### Backend — aplicação

- `backend/app/Domain/Escalas/Contracts/GerirEscala.php` — acrescenta `copiar()` e `desfazer()` ao contrato, com a documentação das regras (cópia nasce `prevista`, inelegíveis voltam em `ignorados`; desfazer só em sessão `prevista`/`aberta` e audita contagens).
- `backend/app/Domain/Escalas/Contracts/ConsultarPendenciasEscala.php` **(novo)** — contrato do cartão de pendências.
- `backend/app/Domain/Escalas/Contracts/ConsultarEscala.php` — o resumo de sessão de `listarDoEbi()` passa a trazer `equipe_id` (aditivo), necessário para o filtro da coordenadora na cópia.
- `backend/app/Domain/Escalas/Services/ConsultaPendenciasEscala.php` **(novo)** — calcula os seis contadores (`escalas_a_aprovar`, `trocas_a_decidir`, `ofertas_a_escolher`, `sessoes_sem_escala`, `confirmacoes_pendentes`, `vagas_abertas_para_mim`) na janela hoje..hoje+30 em `America/Sao_Paulo`; contadores de gestão só com contexto `ebi`/`igreja`; sem nomes; sem estado mutável (Octane).
- `backend/app/Domain/Escalas/Services/ConsultaEscala.php` — inclui `equipe_id` no resumo.
- `backend/app/Domain/Escalas/Services/GerenciadorEscala.php` — implementa `copiar()` (lê a origem antes de autorizar, reusa `criar()` numa transação, audita `escala.copiada`) e `desfazer()` (trava, guarda de dona, sessão editável, auditoria `escala.desfeita` antes dos deletes na ordem ofertas → trocas → vagas → membros → escala); extrai o helper de elegibilidade compartilhado com `criar()` sem mudar o comportamento de `criar()`; corrige a classificação da violação de unicidade.
- `backend/app/Domain/Sessoes/Contracts/RegistrarPresenca.php` — remove `registrarContingencia()` (rota individual extinta); o lote passa a ser a única porta.
- `backend/app/Domain/Sessoes/Services/RegistradorPresenca.php` — o método individual vira privado e o lote reusa a mesma regra.
- `backend/app/Domain/Auditoria/Services/RegistradorAuditoria.php` — lock de transação PostgreSQL (guardado por driver) em volta da inserção do evento, para a sequência de auditoria não colidir sob concorrência; a suíte SQLite não muda.
- `backend/app/Http/Controllers/Api/V1/EscalaController.php` — ações `destroy()` e `copy()` (201 com `escala` e `ignorados`).
- `backend/app/Http/Controllers/Api/V1/MinhasEscalasController.php` — ação `pendencias()` devolvendo `{ data: ... }`.
- `backend/app/Http/Controllers/Api/V1/PresencaController.php` — remove a ação de contingência individual.
- `backend/app/Http/Requests/Escalas/CopiarEscalaRequest.php` **(novo)** — valida `sessao_id` como ULID (mesma regra de `ContingenciaLotePresencaRequest`).
- `backend/app/Http/Requests/Agenda/ContingenciaPresencaRequest.php` — **removido** (só servia à rota individual).
- `backend/app/Providers/DomainServiceProvider.php` — bind `ConsultarPendenciasEscala`.
- `backend/routes/api.php` — `DELETE /schedules/{id}`, `POST /schedules/{id}/copy`, `GET /me/schedule-pendencies`; removida `POST /sessions/{id}/contingency-attendance`.

### Backend — testes

- `backend/tests/Feature/Escalas/CopiarEscalaTest.php` **(novo)** — 25 casos (cópia, inelegíveis, autorização, validação, consultas).
- `backend/tests/Feature/Escalas/DesfazerEscalaTest.php` **(novo)** — 20 casos (estados de sessão, dona/supervisão, auditoria, contagens).
- `backend/tests/Feature/Escalas/PendenciasEscalaTest.php` **(novo)** — 19 casos (seis contadores, território, contexto, janela, sem nomes).
- `backend/tests/Feature/Escalas/Helpers.php` **(novo)** — `cenarioEscala()` compartilhado (passo 2.7), visível a arquivo rodado isolado.
- `backend/tests/Feature/Escalas/EscalaGestaoTest.php` — remove o helper local (passou para `Helpers.php`).
- `backend/tests/Feature/Agenda/ContingenciaLoteTest.php` — 3 casos novos: motivo de 255 caracteres na auditoria, lote repetido idempotente e **R1** (rota individual responde 404).
- `backend/tests/Feature/Agenda/ContingenciaTest.php` — **removido** (5 casos; 2 migrados para o lote, os demais já cobertos), conforme autorização do usuário.
- `backend/tests/Concorrencia/CopiarEscalaConcorrenciaTest.php` **(novo)** — 2 cenários.
- `backend/tests/Concorrencia/DesfazerEscalaConcorrenciaTest.php` **(novo)** — 4 cenários (inclui `semOrfaos()`).
- `backend/tests/Concorrencia/Suporte.php` — helpers `semErro()`, `eventos()` e `semOrfaos()`.
- `backend/tests/Concorrencia/bin/executar.php` — ações `oferecer`, `criar`, `copiar`, `desfazer`; `ModelNotFoundException` vira `code:not_found`.
- `backend/tests/Pest.php` — `require_once` de `Feature/Escalas/Helpers.php`.

### Frontend

- `frontend/src/api/escalas.ts` — `desfazerEscala()`, `copiarEscala()`, `listarPendenciasEscala()` e tipos.
- `frontend/src/api/schema.d.ts` — regenerado a partir do OpenAPI.
- `frontend/src/pages/Escalas.tsx` — "Copiar de outra sessão" (candidatas de hoje−56d..hoje+30d, filtro por equipe para a coordenadora), confirmação de desfazer com impactos e botão destrutivo, toasts de cópia.
- `frontend/src/pages/Escalas.test.tsx` — casos novos de cópia e desfazer.
- `frontend/src/pages/Inicio.tsx` — cartão "Pendências de escalas" (seis linhas, só > 0, some em erro, sem bloquear o Início).
- `frontend/src/pages/Inicio.test.tsx` — casos novos do cartão.

### Documentação

- `docs/04-api/openapi.yaml` — três rotas novas, remoção do path individual e do schema `PresencaContingenciaInput`, descrição do lote reescrita.
- `docs/04-api/endpoints.md` — catálogo alinhado (121 operações).
- `docs/CHANGELOG.md` — entrada **2.23** com desfazer, copiar, pendências, vínculo do responsável (PR #52), **Quebras de contrato** e "Fora desta versão"; `VERSION` intacto.
- `docs/06-arquitetura/decisoes/ADR-0035-desfazer-escala-pendencias-e-copia.md` **(novo)** — decisão, alternativas descartadas, consequências e backlog.
- `docs/06-arquitetura/decisoes/README.md` — índices do ADR-0035 e do ADR-0034 (este estava faltando).
- `docs/wiki/Escalas.md` — seções "Copiar de outra sessão", "Desfazer a escala", "Pendências no Início" e tabela de permissões.
- `docs/wiki/Fluxo-da-coordenacao.md` — cartão do Início, dica de cópia no passo 3, desfazer no passo 4 e FAQ novo.
- `docs/wiki/Fluxo-do-auxiliar.md` — parágrafo sobre o cartão de pendências.
- `docs/wiki/Mapa-das-telas.md` — Início cita o cartão.
- `docs/01-requisitos/funcionais/RF-07-escalas.md` — itens 10 e 11 (desfazer/copiar), nota no item 5 (notificação interna na 2.23; e-mail/push no E12), rotas novas na linha `API:` e ADR-0035 nas decisões.
- `docs/01-requisitos/rastreabilidade.md` — testes novos na linha da RF-07 e nota da entrega 2.23.
- `docs/05-seguranca-e-privacidade/matriz-de-autorizacao.md` — `DELETE /schedules/{id}` e `POST /schedules/{id}/copy` em `escala.gerenciar`; linha própria para `GET /me/schedule-pendencies` (qualquer autenticado, por propriedade); nota da 2.23.

## Desvios do plano

1. **Passo 12 sem suíte completa.** A instrução do orquestrador proíbe a suíte completa; rodei apenas o direcionado listado acima. A suíte de concorrência (`tests/Concorrencia` com `TESTE_PGSQL=1`) também não foi rodada nesta verificação final — fica para o testador/super-testador.
2. **CP21 reescrito.** O invariante de "mesmo número de consultas com 3 e 10 membros" era inviável como escrito (a validação de elegibilidade roda por membro). O caso passou a verificar que a cópia não faz consulta por membro fora do padrão (sem N+1 descontrolado), mantendo o objetivo do m6.
3. **`cenarioEscala()` em `Helpers.php`.** Movido de `EscalaGestaoTest.php` para `tests/Feature/Escalas/Helpers.php`, com `require_once` no `Pest.php` (passo 2.7 previa exatamente isso).
4. **Correções necessárias para a concorrência (fora do plano, mas dentro do comportamento):**
   - `RegistradorAuditoria`: lock de transação PostgreSQL em volta do insert, porque a unicidade da sequência de auditoria colidia quando dois processos gravavam o primeiro evento ao mesmo tempo (cenário C6). Guardado por driver; SQLite intacto.
   - `GerenciadorEscala::criar`: a detecção de `escala_existente` passou a olhar só as constraints da escala. O insert de auditoria carrega `sessao_id` no metadata e o trecho anterior classificava esse caso como conflito de escala (409 falso).
5. **Anotação de tipo em `ConsultaPendenciasEscala`.** `igreja_id` vem do join com `escala`; o PHPStan nível 8 não enxerga a coluna no model. Resolvido com array shape `SolicitacaoTrocaEscala&object{...}`, sem mudança de comportamento.
6. **Índice de ADRs.** O ADR-0034 não estava listado em `docs/06-arquitetura/decisoes/README.md`; incluí junto com o ADR-0035.
7. **Idempotência.** As rotas de cópia e de desfazer usam `IdempotenciaMiddleware`; repetir a chamada com a mesma `Idempotency-Key` devolve a mesma resposta (coberto pelo CP16). Nota corrigida após o super-testador.

## Variáveis de ambiente, migrações e passos manuais

- **Nenhuma variável de ambiente nova.**
- **Nenhuma migração nova** (desfazer só apaga linhas existentes; nenhuma tabela/coluna criada).
- **Screenshots do wiki desatualizados** (não dá para recapturar sem subir a aplicação). Recapturar manualmente:
  - `docs/wiki/images/02-inicio-chefe.png` (cartão "Pendências de escalas")
  - `docs/wiki/images/09-inicio-coordenadora.png` (idem)
  - `docs/wiki/images/10-inicio-auxiliar.png` (idem)
  - `docs/wiki/images/04-escalas-chefe.png` ("Copiar de outra sessão")
  - `docs/wiki/images/04b-escalas-chefe-detalhe.png` ("Copiar de outra sessão" e "Desfazer escala")
- **Rodar a suíte completa e a de concorrência** (testador/super-testador), incluindo `TESTE_PGSQL=1 vendor/bin/pest tests/Concorrencia`.
- `npm run build` reescreveu o bundle em `backend/public/spa` (artefato de build; não versionado neste repositório).

## Perguntas abertas / pontos de atenção

- **(a) `sessoes_sem_escala` da coordenadora:** implementado contando só as sessões dos EBIs em que ela tem **equipe vigente** (decisão do arquiteto). Confirmar com o usuário se é o recorte desejado.
- **(b) Janela fixa da cópia:** candidatas de hoje−56d..hoje+30d, fixa no código (`DIAS_DE_CANDIDATAS = 56`). Registrada no backlog do ADR-0035.
- **(c) `equipe_id` da coordenadora no front:** resolvido com `listarEquipes` filtrando `coordenadora_id === usuario.id` (não foi preciso rota nova).
- **(d) `ofertas_a_escolher`:** conta ofertas pendentes por escala gerida, não pessoas distintas; se o mesmo auxiliar se oferecer a duas vagas, conta duas. Confirmar se é o número que o Início deve mostrar.
- **Mojibake preexistente** em `GerenciadorEscala::sessaoEditavel` (mensagem "SÃ³ Ã© possÃ­vel...", ~linha 510). Não foi tocado para não misturar correção de texto com esta entrega; vale um ajuste avulso.
- **`ContingenciaPresencaRequest.php` removido:** se algum cliente externo usava a rota individual, a quebra está registrada no CHANGELOG 2.23 e no ADR-0035 (sistema ainda fora de produção, Q4).
