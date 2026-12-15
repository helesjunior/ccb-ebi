# 04 — Plano de testes: Dívidas da 2.22

Convenções: Pest feature (SQLite `:memory:`), um ator por requisição (o harness reaproveita o usuário autenticado, ver comentário em `EscalaGestaoTest.php:19-23`), `beforeEach(fn () => $this->seed(PapelSeeder::class))`. Helpers `cenarioEscala()`, `membroEscala()`, `authEscala()` hoje em `backend/tests/Feature/Escalas/EscalaGestaoTest.php` (linhas 26, 56, 73); o plano (passo 2.7) os move para um arquivo compartilhado. Atores do cenário: `coord` (dona da equipe), `coord2` (outra coordenadora do mesmo EBI), `auxi`, `chefe` (`coordenadora_chefe`), `ministro` (`ministerio_local`), `adm` (`adm_igreja`).

Regras de data: **relógio congelado** em todos os testes de pendências e de copiar (`$this->travelTo(...)`); sessões criadas relativas a ele. Lição do PR 57 (`fix/testes-data-fixa`).

Arquivos novos ou alterados:
- `backend/tests/Feature/Escalas/DesfazerEscalaTest.php` (Bloco A)
- `backend/tests/Feature/Escalas/PendenciasEscalaTest.php` (Bloco B)
- `backend/tests/Feature/Escalas/CopiarEscalaTest.php` (Bloco D)
- `backend/tests/Concorrencia/DesfazerEscalaConcorrenciaTest.php` e `CopiarEscalaConcorrenciaTest.php` (PostgreSQL, `TESTE_PGSQL=1`)
- `backend/tests/Feature/Agenda/ContingenciaLoteTest.php` (acréscimos do Bloco E); **remoção** de `backend/tests/Feature/Agenda/ContingenciaTest.php`
- `frontend/src/pages/Escalas.test.tsx` (acrescentar casos; criar se não existir) e `frontend/src/pages/Inicio.test.tsx` (ajustar mock + casos)

Legenda: **[COMPLEXO]** = delegar ao `super-testador`.

## 1. Bloco A: desfazer escala (`DesfazerEscalaTest.php`)

Preparação comum: `cenarioEscala()`, criar a escala por `POST /sessions/{id}/schedules` pela `coord` com `membros` (auxiliares elegíveis), gerar uma troca `pendente`, uma vaga aberta com oferta `pendente` (reutilizar as rotas de `members`, `swaps`, `vacancies`).

| # | Caso | Entrada | Esperado | CA |
|---|---|---|---|---|
| A1 | Dona desfaz escala `prevista` | `DELETE /schedules/{id}` pela `coord`, com `Idempotency-Key` | 204 sem corpo; `Escala`, `EscalaMembro`, `SolicitacaoTrocaEscala`, `VagaEscala`, `OfertaVagaEscala` da escala = 0 linhas | 1 |
| A2 | Desfaz escala `aprovada` | Aprovar (chefe) e desfazer pela `coord` | 204; tudo removido; sessão continua `prevista` | 3 |
| A3 | Sessão `aberta` | Sessão com `status = aberta` | 204 | 3 |
| A4 | Sessão volta a `sem_escala` | Após A1, `GET /ebis/{id}/schedules` | Linha da sessão com `situacao = sem_escala` e `escala_id = null` (conferir também `SessaoResource`) | 2 |
| A5 | Recriar | Após A1, `POST /sessions/{id}/schedules` pela `coord`; outro caso com equipe diferente (segunda `Equipe` com outra coordenadora, que cria) | 201 em ambos; sem `409 escala_existente` | 2 |
| A6 | Sessão encerrada | Sessão `encerrada` (escala criada antes) | 409 `sessao_em_estado_invalido`; nada apagado (contagens iguais) | 3 |
| A7 | Sessão cancelada | Idem com `cancelada` | 409; nada apagado | 3 |
| A8 | Coordenadora que não é dona | `coord2` | 403 `nao_e_dona_da_escala`; nada apagado | 4 |
| A9 | Chefe e `adm_igreja` do território | `chefe`; `adm` da igreja | 204 em ambos (um por teste) | 1 |
| A10 | Papel sem `escala.gerenciar` | `auxi` e `ministro` | 403 `sem_permissao` | 4 |
| A11 | Fora do território / inexistente | Chefe de outro EBI; id inexistente (ULID válido) | 404 (nunca 403) | 4 |
| A12 | Sem autenticação | Sem token | 401 | 4 |
| A13 | Auditoria | Após A1 | Um `EventoAuditoria` `escala.desfeita`, `escopo = ebi:<id>`, `metadados_minimizados` com `escala_id`, `sessao_id`, `equipe_id`, `status_anterior`, `membros`, `trocas_pendentes`, `vagas_abertas`, `ofertas_pendentes` com os números esperados; a serialização do evento **não contém** nome nem e-mail de nenhum usuário do cenário | 5 |
| A14 | Idempotência | Mesma `Idempotency-Key` duas vezes | 204 nas duas; um único `escala.desfeita` | 6 |
| A15 | Membro deixa de ver | Auxiliar escalado: `GET /me/schedules` antes e depois; `GET /schedules/{id}` depois | Antes lista a sessão; depois não lista; detalhe 404 | 7 |
| A16 | Escala sem membros | Criar com `membros` vazio e desfazer | 204; contagens zeradas no evento | 1 |
| A17 | Não apaga outras escalas | Duas sessões com escalas; desfazer uma | A outra e seus membros permanecem | 1 |
| A18 | Atomicidade | Forçar exceção no meio (ex.: mock de `RegistrarEvento` que lança) | Nada foi apagado (transação) e resposta 500 tratada; se o teste ficar frágil, trocar por verificação de que a auditoria e os deletes estão no mesmo `trava->executar` (revisão de código) | 1, 5 |

A18 **[COMPLEXO]** (isolamento por mock/transação). A8, A9, A10, A11 **[COMPLEXO]** na matriz de autorização (ver seção 8). Os demais são simples.

## 2. Bloco B: pendências (`PendenciasEscalaTest.php`)

Relógio congelado (ex.: `2026-12-14 10:00` em `America/Sao_Paulo`). Janela: `inicio = 2026-12-14`, `fim = 2027-01-13`. Chamada: `GET /me/schedule-pendencies` com `X-Acting-Scope` do ator.

| # | Caso | Entrada | Esperado | CA |
|---|---|---|---|---|
| B1 | Formato e janela | Qualquer ator | 200; `data` com `inicio`, `fim` e seis inteiros >= 0; datas da janela corretas | 10 |
| B2 | Janela inclui borda | Sessão em hoje; em hoje+30; em hoje+31; em ontem | Contam hoje e hoje+30; não contam +31 e ontem | 10 |
| B3 | Só sessão `prevista`/`aberta` | Sessão encerrada/cancelada com escala/vaga/troca pendente | Não conta em nenhum contador | 10 |
| B4 | `escalas_a_aprovar` pela chefe | Escala `prevista` com equipe mínima atingida; outra sem atingir; outra `aprovada`; outra com equipe mínima atingida mas com um membro sem vínculo vigente (`semVinculo` não vazio) | Chefe vê 1 (a de membro sem vínculo e as demais não contam); coordenadora e auxiliar veem 0 | 11 |
| B5 | `adm_igreja` sem chefe | EBI sem chefe vigente | `adm_igreja` vê a escala a aprovar; com chefe vigente, vê 0 | 11 |
| B6 | `trocas_a_decidir` | Troca `pendente` de auxiliar A em sessão `prevista` e escala `aprovada`; troca `pendente` em sessão `aberta`; troca `pendente` em escala não `aprovada`; troca já decidida | Chefe vê 1 (sessão `aberta` = 0, escala não aprovada = 0, decidida = 0; a `aberta` aparece como `expirada` em `listar()` e não conta); o próprio solicitante vê 0; outra auxiliar vê 0 | 12 |
| B7 | `ofertas_a_escolher` | Vaga aberta com 2 ofertas pendentes e outra sem oferta | A dona vê 1; chefe (não dona) vê 0; auxiliar vê 0 | 13 |
| B8 | `sessoes_sem_escala` | 3 sessões `prevista` (1 já com escala); sessão `aberta` sem escala; EBI com `coord` vigente de uma `Equipe`; segunda coordenadora sem equipe vigente no EBI | `coord` (com equipe) e `chefe` veem 2; coordenadora sem equipe vê 0; `auxi` e `ministro` veem 0; sessão `aberta` não conta (só `prevista`) | 14 |
| B9 | `confirmacoes_pendentes` | Auxiliar escalado em 2 sessões (1 `escalado`, 1 `confirmado`); outra sessão com ele `escalado` em escala `prevista` (não aprovada) | Escala `aprovada` e `escalado` = 1; `escalado` em escala `prevista` = 0; `confirmado` = 0. Depois de aprovar a escala `prevista`, passa a 2 | 15 |
| B10 | `vagas_abertas_para_mim` | Vaga aberta na equipe do usuário; vaga de outro EBI | Igual ao total de `GET /me/schedule-vacancies` na janela; não inclui vaga de outro EBI | 15 |
| B11 | Território | Dados nos EBIs A e B; ator só do EBI A, com `X-Acting-Scope` do A | Contadores só do A, nos seis campos | 16 |
| B12 | `super_admin` e `pais` | Ator com esse escopo, com pendências de gestão existentes | Contadores de gestão = 0; pessoais calculados; nenhuma consulta varre todos os EBIs (verificar número de consultas) | 16 |
| B18 | Gestão sem `X-Acting-Scope` | Usuário com vínculos de gestão em dois EBIs (A e B) com pendências em ambos; chamada **sem** o header; repetir com papel `responsavel` e com escopo `pais`/`global` | Quatro contadores de gestão = 0 (nunca a união de vínculos nem o ramo `responsavel`); pessoais calculados; sem consulta que varra todos os EBIs | 16 |
| B19 | Gestão com `X-Acting-Scope` | Mesmo cenário de B18, com `X-Acting-Scope` do EBI A; depois do EBI B; depois de `igreja` que contém só A | Só os contadores do EBI do header (A; B; A, respectivamente); nada do outro | 16 |
| B13 | Sem estado | Chamar duas vezes; checar tabelas | Resultado igual; nenhuma linha criada em nenhuma tabela (comparar contagens antes/depois, inclusive auditoria) | 17 |
| B14 | Sem pendências | Ator sem nada | Seis zeros | 18 |
| B15 | N+1 | 1 sessão x 5 sessões, mesmo ator | Mesmo número de consultas (`DB::enableQueryLog`) | risco do plano |
| B16 | Borda de meia-noite local | Relógio em 23:30 e 00:30 de São Paulo; sessão na manhã seguinte e no dia anterior | Conta conforme a data local | 10 |
| B17 | Sem autenticação | Sem token | 401 | 10 |

B4, B5, B6, B7, B8, B9, B11, B12, B15, B16, B18, B19 **[COMPLEXO]**: dependem de combinar papel, escopo, vigência de chefe e relógio; um erro superestima o que a pessoa pode fazer ou vaza contagem de outro território. Os demais são simples.

## 3. Bloco D: copiar escala (`CopiarEscalaTest.php`)

Preparação comum: `cenarioEscala()` com a sessão de origem (escala da `coord` com 3 auxiliares elegíveis: `a1`, `a2`, `a3`) e uma sessão de destino `prevista` do mesmo EBI, sem escala. Relógio congelado. Chamada: `POST /schedules/{origemId}/copy` com corpo `{"sessao_id": "<destino>"}` e `Idempotency-Key`.

| # | Caso | Entrada | Esperado | CA |
|---|---|---|---|---|
| CP1 | Caminho feliz | `coord` copia | 201; `escala.status = prevista`; `equipe_id` e `estimativa_participantes` iguais aos da origem; 3 membros `escalado`; `ignorados = []`; a origem e seus membros inalterados | 19 |
| CP2 | Só membros ativos | Origem com 1 membro `substituido` e 1 `troca_solicitada` | O `substituido` não é copiado; o `troca_solicitada` entra como `escalado` | 19 |
| CP3 | Não copia o que é da execução | Origem `aprovada`, com membro `confirmado`, troca `pendente`, vaga aberta e oferta | Destino: escala `prevista` sem aprovação; membros `escalado`; zero trocas, vagas e ofertas no destino; nenhuma linha dessas alterada na origem | 20 |
| CP4 | Membro inelegível no destino | `a2` com vigência/exceção que não cobre a data do destino | 201; 2 membros copiados; `ignorados = [{usuario_id: a2, motivo: ...}]` | 21 |
| CP5 | Todos inelegíveis | Nenhum membro elegível na data do destino | 201; escala vazia (0 membros); `ignorados` com os 3 | 21 |
| CP6 | Destino já tem escala | Destino com escala; e destino = sessão da própria origem | 409 `escala_existente` nos dois; nada criado | 22 |
| CP7 | Destino encerrada ou cancelada | Dataset `encerrada`, `cancelada` | 409 `sessao_em_estado_invalido`; nada criado | 22 |
| CP8 | Destino `aberta` | Sessão destino `aberta` | 201 | 22 |
| CP9 | Destino de outro EBI / inexistente | Sessão de outro EBI; ULID inexistente | 422 `sessao_fora_do_ebi`; 404 | 22 |
| CP10 | Origem em sessão encerrada | Origem em sessão `encerrada` | 201 (origem aceita qualquer estado) | 22 |
| CP11 | Coordenadora que não é dona da origem | `coord2` | 403 `nao_e_dona_da_escala`; nada criado | 23 |
| CP12 | Chefe e `adm_igreja` | `chefe`; `adm` (um por teste) | 201 | 23 |
| CP13 | Papéis sem `escala.gerenciar` | `auxi`, `ministro` | 403 `sem_permissao` | 23 |
| CP14 | Território / inexistente / sem login | Chefe de outro EBI; origem inexistente; sem token | 404; 404; 401 | 23 |
| CP15 | Auditoria | Após CP1 e CP4 | Um `escala.criada` e um `escala.copiada` por cópia; `escala.copiada` com `escala_id`, `escala_origem_id`, `sessao_id`, `sessao_origem_id`, `copiados`, `ignorados` (número); sem nome/e-mail na serialização | 24 |
| CP16 | Idempotência | Mesma `Idempotency-Key` duas vezes | 201 e a mesma resposta; uma única escala nova e um único `escala.copiada` | 25 |
| CP17 | Membro copiado vê a sessão | Após CP1, `a1` chama `GET /me/schedules` | Lista a sessão de destino com status `escalado` | 19 |
| CP18 | Corpo inválido | Sem `sessao_id`; `sessao_id` que não é ULID (ex.: `abc`, número) | 422 com erro de validação do campo (nunca 500) | 22 |
| CP19 | Equipe da origem sem coordenação vigente | Origem com `equipe_id` cuja coordenação deixou de ser vigente na data do destino (ou equipe desativada) | 422 `equipe_invalida`; nada criado; origem intacta | 22 |
| CP20 | Resumo traz `equipe_id` | `GET /ebis/{id}/schedules` com sessões com e sem escala | Linhas com escala trazem `equipe_id` da escala; sem escala, `null`; campos antigos inalterados | 27, 34 |
| CP21 | Elegibilidade sem N+1 | Cópia de origem com 3 membros x com 10 membros | Mesmo número de consultas de equipe/vínculo (a equipe é carregada uma vez por cópia) | risco do plano |

CP4, CP5, CP11, CP12, CP13, CP14, CP19 **[COMPLEXO]**: elegibilidade por data e matriz de autorização (copiar leva pessoas de uma escala para outra; erro permite escalar inelegível ou copiar equipe alheia). Os demais são simples.

## 4. Concorrência (PostgreSQL)

Padrão de `backend/tests/Concorrencia/VagaConcorrenciaTest.php` e `PresencaConcorrenciaTest.php`; só roda com `TESTE_PGSQL=1`.

| # | Caso | Esperado | CA |
|---|---|---|---|
| C1 | Desfazer x escolher oferta, ao mesmo tempo | Um dos dois ganha; sem deadlock; sem membro/vaga/oferta órfãos; o perdedor responde 404 (ou 409 coerente), nunca 500 | 9 |
| C2 | Desfazer x criar escala da mesma sessão (a escala já existe; a criação espera o índice único) | Pares aceitos de (desfazer, criar): (204, 201) ou (204 ou 404, 409 `escala_existente`); nunca 500; nenhum `EscalaMembro` sem `Escala`; nenhuma violação de `unique(sessao_id)` visível ao usuário; estado final coerente com o par (uma escala se 409, a nova se 201) | 9 |
| C3 | Desfazer x desfazer (duas requisições) | Um 204 e o outro 404; um único `escala.desfeita` | 5, 9 |
| C4 | Desfazer x oferecer-se à vaga | Sem deadlock (ordem escala -> vaga) | 9 |
| C5 | Copiar x copiar para a mesma sessão de destino | Exatamente um 201 e um 409 `escala_existente`; uma única escala no destino; nenhum 500 | 26 |
| C6 | Copiar x desfazer a origem | Sem deadlock e sem registros órfãos; cópia: 201 ou 404/403, **nunca 500**; desfazer: 204; nunca escala no destino com membros inconsistentes | 26 |

Todos **[COMPLEXO]** (corrida real; exige PostgreSQL e processos paralelos; o SQLite ignora `lockForUpdate`). C1 a C4 em `DesfazerEscalaConcorrenciaTest.php`; C5 e C6 em `CopiarEscalaConcorrenciaTest.php`.

## 5. Bloco E: remoção da rota individual de contingência

Execução no passo 10 do plano (commit próprio).

| # | Caso | Entrada / como verificar | Esperado | CA |
|---|---|---|---|---|
| R1 | Rota individual não existe mais | `POST /sessions/{id}/contingency-attendance` autenticado como `adm_igreja` (em `ContingenciaLoteTest.php`) | 404 | 28 |
| R2 | Só o lote ficou registrado | `docker compose run --rm app php artisan route:list --path=contingency` | Apenas `sessions.attendance.contingency.batch` (`POST /sessions/{id}/contingency-attendance/batch`) | 28 |
| R3 | Cobertura migrada | Ler `ContingenciaTest.php` (5 casos) lado a lado com `ContingenciaLoteTest.php` | Mapa: caso 1 -> CT-24; caso 2 -> CT-26 (dataset aberta/prevista/cancelada); caso 3 -> CT-25 (elegibilidade) e CT-24 (`ja_existia`) + **novo**: mesmo lote duas vezes; caso 4 -> CT-27 (2 e 256 caracteres -> 422, 255 ok) + **novo**: participante elegível com motivo de 255 caracteres, **com caractere não ASCII (travessão)**, e verificação da coluna `motivo` do evento `presenca.contingencia`; caso 5 -> CT-28 (403). Depois, `ContingenciaTest.php` apagado | 30 |
| R4 | Código sem uso removido | `grep -rn "registrarContingencia(" backend/app backend/routes backend/tests`; `grep -rn "ContingenciaPresencaRequest" backend/app backend/routes backend/tests`; PHPStan. **Não** varrer `backend/public/spa` (bundle de build, artefato regenerado) | `registrarContingencia` só aparece como método privado em `RegistradorPresenca` e chamado por `registrarContingenciaLote`; sem `ContingenciaPresencaRequest`; PHPStan verde | 29 |
| R5 | Frontend e cliente gerado | `npx vitest run src/pages/Presenca.test.tsx`; `npm run gen:api` e `git diff` de `schema.d.ts` | `Presenca.test.tsx` verde (usa só o lote, `Presenca.tsx:162`); `schema.d.ts` sem o path e sem `PresencaContingenciaInput`; `grep -rn "contingency-attendance" frontend/src` só do lote (o bundle `backend/public/spa` fica fora da checagem) | 31 |
| R6 | Documentos coerentes | `python scripts/check-endpoints.py`; spectral; revisão de `matriz-de-autorizacao.md` e da descrição do lote no OpenAPI | Sem divergência; OpenAPI sem path e schema da rota individual; descrição do lote sem referência ao individual; catálogo sem a linha 123 | 32 |

R1, R3 e R4 simples. R3 exige leitura cuidadosa (risco de perder cobertura): revisar por pessoa diferente de quem migrou.

## 6. Frontend (vitest)

| # | Arquivo | Caso | Esperado | CA |
|---|---|---|---|---|
| F1 | `Escalas.test.tsx` | Detalhe de escala de sessão `prevista` para quem gerencia | Botão "Desfazer escala" visível | 8 |
| F2 | idem | Sessão `encerrada`/`cancelada`, ou quem não gerencia | Botão ausente | 8 |
| F3 | idem | Clicar no botão | Diálogo com os números de pessoas, trocas e vagas | 8 |
| F4 | idem | Cancelar o diálogo | Nenhuma chamada `DELETE` | 8 |
| F5 | idem | Confirmar | `DELETE /schedules/{id}` chamado uma vez; detalhe some; lista recarregada; mensagem de sucesso | 8 |
| F6 | idem | `DELETE` retorna erro 409 | Mensagem de erro exibida; nada sai da tela | 8 |
| F7 | `Inicio.test.tsx` | Mock por rota (`age-alerts` e `me/schedule-pendencies`); itens > 0 | Só itens > 0, textos com singular/plural certos | 18 |
| F8 | idem | Clicar no botão de cada item | `onSelecionarTela` chamado com `escalas` ou `minhas-escalas` conforme o item | 18 |
| F9 | idem | Todos zero | "Nada pendente nas escalas" | 18 |
| F10 | idem | Chamada de pendências falha | Início renderiza o restante; cartão ausente ou aviso discreto | 18 |
| F11 | idem | Resposta com formato inesperado (a rota devolve o dado de `age-alerts`) | Não lança; cartão ausente | 18 |
| F12 | idem | Testes existentes do Início | Continuam passando com o mock por rota | 18 |
| F13 | `Escalas.test.tsx` | Sessão sem escala, quem gerencia; a lista de candidatas vem de **chamada própria** `listarEscalas(ebiId, hoje-56d, hoje+30d)` (mock verifica os parâmetros) e inclui sessão passada/`encerrada` com escala | Botão "Copiar de outra sessão" visível; a sessão passada aparece no seletor; a sessão de destino não aparece | 27 |
| F14 | idem | Sem sessão candidata; quem não gerencia; chamada de candidatas pendente ou falha; coordenadora com a única escala candidata de outra equipe (`equipe_id` diferente) | Botão ausente em todos; coordenadora só vê candidatas da própria equipe | 27 |
| F15 | idem | Abrir o seletor, escolher a origem e confirmar | `POST /schedules/{origem}/copy` chamado uma vez com `sessao_id` da sessão aberta; a escala nova é aberta; lista recarregada | 27 |
| F16 | idem | Resposta com `ignorados` vazio | Mensagem de sucesso sem aviso de pessoas não copiadas | 27 |
| F17 | idem | Resposta com 2 `ignorados` | Aviso "2 pessoas não foram copiadas porque já não estão elegíveis", sem nomes | 27 |
| F18 | idem | `POST` retorna 409 ou 403 | Mensagem de erro exibida; a tela de montagem continua | 27 |

| F19 | idem | Chefe/`adm_igreja` com candidatas de várias equipes | Seletor lista todas | 27 |
| F20 | idem | Período do filtro da tela é só hoje..+30 | As candidatas passadas continuam disponíveis (não dependem de `resumos`) | 27 |

Todos simples.

## 7. Contrato e documentação

| # | Verificação | Comando | Esperado | CA |
|---|---|---|---|---|
| D1 | Catálogo x rotas | `python scripts/check-endpoints.py` | Sem divergência (três rotas novas no catálogo e em `routes/api.php`; rota individual fora dos dois) | 28, 34 |
| D2 | OpenAPI | Comando do spectral descrito no `CONTRIBUTING.md` | Sem erros | 34 |
| D3 | Cliente gerado | `cd frontend && npm run gen:api && git diff --exit-code src/api/schema.d.ts` (após commitar o gerado) | Sem diferença residual | 34 |
| D4 | Rotas registradas | `docker compose run --rm app php artisan route:list --path=schedule` | `schedules.destroy` (DELETE), `schedules.copy` (POST) e `me.schedule-pendencies` (GET) | 1, 10, 19 |
| D5 | CHANGELOG | Revisão manual | Entrada 2.23 com desfazer, pendências, copiar, vínculo do responsável (#52) e a seção **Quebras de contrato** (remoção de `POST /sessions/{id}/contingency-attendance`); `VERSION` continua 0.1.0 | 33 |
| D6 | Wiki | Revisão manual, seguindo `Manutencao-do-wiki.md` | `Escalas.md` e fluxos descrevem desfazer, copiar e pendências; nenhuma menção à rota individual de contingência | 35 |
| D7 | ADR e índice | Revisão manual | `ADR-0035-desfazer-escala-pendencias-e-copia.md` presente e listado em `decisoes/README.md` | 36 |
| D8 | Requisitos e matriz | Revisão manual de RF-07, rastreabilidade e `matriz-de-autorizacao.md` | Itens novos presentes; `presenca.registrar` sem o caminho individual | 37, 32 |

## 8. Matriz critério x teste (37 critérios)

| CA | Casos | CA | Casos |
|---|---|---|---|
| 1 | A1, A9, A16, A17, D4 | 20 | CP3 |
| 2 | A4, A5 | 21 | CP4, CP5 |
| 3 | A2, A3, A6, A7 | 22 | CP6 a CP10, CP18, CP19 |
| 4 | A8, A10, A11, A12 | 23 | CP11, CP12, CP13, CP14 |
| 5 | A13, A18, C3 | 24 | CP15 |
| 6 | A14 | 25 | CP16 |
| 7 | A15 | 26 | C5, C6 |
| 8 | F1 a F6 | 27 | F13 a F20, CP20 |
| 9 | C1 a C4 | 28 | R1, R2, D1 |
| 10 | B1, B2, B3, B16, B17, D4 | 29 | R4 |
| 11 | B4, B5 | 30 | R3 |
| 12 | B6 | 31 | R5 |
| 13 | B7 | 32 | R6, D8 |
| 14 | B8 | 33 | D5 |
| 15 | B9, B10 | 34 | D1, D2, D3, CP20 |
| 16 | B11, B12, B18, B19 | 35 | D6 |
| 17 | B13 | 36 | D7 |
| 18 | F7 a F12, B14 | 37 | D8 |
| 19 | CP1, CP2, CP17, D4 | | |

## 9. Comandos

Backend (sempre no contêiner):

```
docker compose run --rm app vendor/bin/pest --compact --filter=DesfazerEscala
docker compose run --rm app vendor/bin/pest --compact --filter=PendenciasEscala
docker compose run --rm app vendor/bin/pest --compact --filter=CopiarEscala
docker compose run --rm app vendor/bin/pest --compact --filter=Contingencia
docker compose run --rm app vendor/bin/pest --compact tests/Feature/Escalas
docker compose run --rm app php artisan route:list --path=contingency
docker compose run --rm app php artisan route:list --path=schedule
```

Observação: rodar um arquivo novo isolado falha com "função indefinida" se `cenarioEscala()` continuar em `EscalaGestaoTest.php` (precisa carregar o diretório). Usar `--filter`, a pasta, ou mover os helpers (passo 2.7 do plano).

Suíte completa e qualidade:

```
docker compose run --rm app php -d memory_limit=-1 vendor/bin/pest --compact
docker compose run --rm app vendor/bin/pint --format agent
docker compose run --rm app composer phpstan
```

Concorrência (PostgreSQL do compose):

```
docker compose run --rm -e TESTE_PGSQL=1 app vendor/bin/pest tests/Concorrencia
```

Frontend:

```
cd frontend && npx vitest run src/pages/Escalas.test.tsx src/pages/Inicio.test.tsx src/pages/Presenca.test.tsx
cd frontend && npx vitest run && npm run lint && npm run build
```

Contrato:

```
cd frontend && npm run gen:api
python scripts/check-endpoints.py
```

Linha de base esperada antes de mexer: Pest 866 e vitest 88 verdes; `ModularBoundariesTest` precisa de `memory_limit=-1` (também na `main`). Depois do passo 10, o total de Pest = 866 - 5 + casos novos; a queda de 5 vem da remoção de `ContingenciaTest.php` (cobertura migrada, R3).

## 10. O que o `super-testador` deve cobrir (resumo)

1. **Concorrência (C1 a C6)** em PostgreSQL: corridas reais (desfazer x escolher oferta/criar/desfazer/oferecer-se; copiar x copiar; copiar x desfazer a origem) e verificação de órfãos, deadlock e 500; SQLite não reproduz.
2. **Matriz de autorização** de desfazer, copiar e pendências, por papel e território, com 403 x 404 (A8 a A11, CP11 a CP14, CP19, B4 a B9, B11, B12, B18, B19): erro típico é vazar contagem, permitir a não-dona ou copiar equipe alheia.
3. **Elegibilidade na cópia** (CP4, CP5): vigência por data do destino, exceção ausente ou inválida, e que `criar` revalida mesmo depois do filtro.
4. **Idempotência** (A14, CP16): replay sem segundo evento e o caso sem chave.
5. **Janela e fuso** das pendências (B2, B16) com relógio congelado.
6. **Atomicidade** da remoção e da cópia com auditoria (A18; cópia sem escala sem auditoria e vice-versa).
7. **N+1** (B15, CP21).
8. **Migração da cobertura da contingência** (R3): conferir que cada caso de `ContingenciaTest.php` tem equivalente antes da remoção do arquivo.
