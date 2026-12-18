# 05 — Notas do desenvolvedor: continuidade da escala

Implementação de `03-plan.md` (com `01-story.md`, `02-spec.md`, `04-test-plan.md` e as três notas da revisão 2), em 17/12/2026. Nada foi commitado nem enviado; nenhum serviço foi reiniciado.

## Arquivos criados

| Arquivo | O que faz |
|---|---|
| `backend/app/Domain/Escalas/Contracts/GerirDonaEscala.php` | Contrato das duas transferências de condução (escala e equipe). |
| `backend/app/Domain/Escalas/Services/TransferenciaDeDona.php` | Serviço da transferência: autorização, vigência hoje/na data, efeito na escala, lote da equipe, auditoria e `409 equipe_existente`. Ordem de travas documentada na classe (equipe → escalas por `id` → vaga). |
| `backend/app/Domain/Escalas/Services/SalvadorAlteracao.php` | `salvarAlteracao` extraído do `GerenciadorEscala` para colaborador (uma implementação só, usada pelos dois serviços). |
| `backend/app/Domain/Escalas/Services/SessaoDaEscala.php` | Extração de “sessão editável / intervalo da sessão” do `GerenciadorVaga`, agora compartilhada. |
| `backend/app/Domain/Escalas/Services/DonaDaEscala.php` (métodos novos) | `caminhoDeTransferencia`, `podeTransferir`, `podeAssumir`, `garantirPodeTransferir` — `$alcanca` **sem valor padrão**. |
| `backend/app/Http/Requests/Escalas/TransferirDonaRequest.php` | Validação de `coordenadora_id` e `motivo` (enum). |
| `frontend/src/pages/escalas/TransferirConducao.tsx` | Gatilho + diálogo reutilizável (coordenadora, motivo, impacto, aviso), com `useId`. |
| `docs/06-arquitetura/decisoes/ADR-0037-continuidade-da-escala.md` | ADR da feature: decisão, riscos da autorização ampla, efeitos, lote, cópia e flags. |

## Arquivos alterados

**Backend**
- `database/migrations/2026_11_20_100002_create_escala_tables.php` — `escala.dona_id` (`ulid`, indexado) após `equipe_id`.
- `app/Domain/Escalas/Models/Escala.php` — `dona_id` em `$fillable`.
- `app/Domain/Escalas/Database/Factories/EscalaFactory.php` — `dona_id` vem da coordenadora da equipe resolvida (`closure` sobre `equipe_id`).
- `app/Domain/Escalas/Services/GerenciadorEscala.php` — `criar` relê a equipe sob `lockForUpdate`, grava `dona_id` dessa leitura e revalida; `copiar` autoriza pela equipe da origem e usa `membrosParaCopia` (dona uma vez como coordenadora, sem a coordenadora substituta, dedupe).
- `app/Domain/Escalas/Services/GerenciadorEquipe.php` — `equipeTravada` privado reutilizado por `incluirMembro`/`retirarMembro`, com releitura sob trava e revalidação da dona.
- `app/Domain/Escalas/Services/GerenciadorVaga.php` — passa a usar `SessaoDaEscala` (sem lista de status duplicada).
- `app/Domain/Escalas/Services/DonaDaEscala.php` — `donaId` lê `escala.dona_id` (não mais `equipe.coordenadora_id`).
- `app/Domain/Escalas/Services/PoliticaEquipe.php` — regra de transferência da equipe (dona, supervisão que alcança, coordenadora vigente só para si) e irmãos booleanos.
- `app/Domain/Escalas/Services/ConsultaEscala.php` — `dona_id`, `dona_nome`, `pode_transferir_conducao`, `pode_assumir_conducao` no detalhe e `dona_id`/`dona_nome` na listagem; flags calculadas com `$visao->alcanca`.
- `app/Domain/Escalas/Services/ConsultaEquipe.php` — `pode_transferir`/`pode_assumir` no detalhe e na listagem, recebendo `$alcanca`; `coordenadora_chefe` aceita como dona vigente.
- `app/Domain/Escalas/Services/ConsultaVagaEscala.php` — dona lida de `escala.dona_id`.
- `app/Domain/Escalas/Contracts/{ConsultarEquipe,EscalaVisao,GerirEscala}.php` — assinaturas/campos novos (`$alcanca`, `alcanca`, `dona_*`, `pode_*`, `copiar(..., bool $alcanca)`).
- `app/Http/Support/AutorizacaoEscala.php` — `EscalaVisao::$alcanca` (alcance de `escala.gerenciar` sobre o EBI).
- `app/Http/Controllers/Api/V1/EscalaController.php` — `transferirDona` e `alcanca` em `copy`/detalhe.
- `app/Http/Controllers/Api/V1/EquipeController.php` — `transferirDona` (resposta `equipe` + `escalas_atualizadas` + `escalas_ignoradas`) e `alcanca` nas flags.
- `app/Providers/DomainServiceProvider.php` — binding `GerirDonaEscala` → `TransferenciaDeDona`.
- `routes/api.php` — `POST /schedules/{id}/transfer-owner` e `POST /equipes/{id}/transfer-owner`, dentro dos grupos de `IdempotenciaMiddleware`.
- `tests/Feature/Escalas/CopiarEscalaTest.php` — chamada de `copiar` com `$alcanca` e **teste A17d** (dona entra uma vez como coordenadora; substituta não é copiada).
- `tests/Feature/Escalas/DonaDaEscalaTest.php` — cenários que trocam a equipe passam a refletir `escala.dona_id`.
- `tests/Concorrencia/bin/executar.php` — argumento `$alcanca` na chamada de `copiar`.

**Contrato e frontend**
- `docs/04-api/openapi.yaml` — rotas, `TransferirDonaInput`, `TransferirEquipeResultado`, `dona_id`/`dona_nome`, as quatro flags e os erros novos; texto da aprovação corrigido (“a aprovação é mantida”).
- `frontend/src/api/schema.d.ts` — regenerado com `npm run gen:api` (não editado à mão).
- `frontend/src/api/escalas.ts` — `transferirDonaEscala`, `transferirDonaEquipe`, `MotivoTransferencia` e `Idempotency-Key` por chamada.
- `frontend/src/pages/Escalas.tsx` — coluna “Dona”, “Transferir condução”/“Assumir condução” pelas flags, recarga após sucesso.
- `frontend/src/pages/escalas/CartaoDaEscala.tsx` — linha “Dona: …”, `acoesExtras` e slot de ações.
- `frontend/src/pages/EquipesEscala.tsx` — “Transferir equipe”/“Assumir equipe” pelas flags e alerta das `escalas_ignoradas` com o motivo.

**Documentação**
- `docs/04-api/endpoints.md` — as duas rotas novas e as flags nas rotas de detalhe.
- `docs/05-seguranca-e-privacidade/matriz-de-autorizacao.md` — linha “Escala: transferir condução”, `equipe.gerenciar`/`escala.gerenciar` com as rotas e a regra fina (dona/supervisão vs. “só para si”), parágrafo da 2.25 e ADR-0037.
- `docs/CHANGELOG.md` — versão **2.25 — 17/12/2026**.
- `docs/01-requisitos/funcionais/RF-07-escalas.md` — requisito 12, critérios de aceite, rotas e ADR-0037; item 11 menciona a regra da cópia.
- `docs/06-arquitetura/decisoes/README.md` — linha do ADR-0037.
- `docs/06-arquitetura/decisoes/ADR-0034-...md` — exceção no §1 (quem assume a equipe edita o `equipe_membro` de outra pessoa), remissão no §3 e backlog (a)/(c) baixados.

## Desvios do plano

1. **`salvarAlteracao` virou `SalvadorAlteracao`** (colaborador injetado no `GerenciadorEscala` e no `TransferenciaDeDona`) em vez de método privado exposto. Atende à nota 2 da revisão 2: uma implementação só, e o `TransferenciaDeDona` chama quando a equipe mínima estava satisfeita e deixou de estar.
2. **`sessaoEditavel`/`garantirSessaoAberta` extraídos para `SessaoDaEscala`** (o plano deixava “extrair ou duplicar o mínimo”): ficou um só lugar com a lista de status.
3. **`pode_gerir` (flag antiga) continua calculado com o padrão de `DonaDaEscala::podeGerir` (`$alcanca = true`)**. As quatro flags novas usam `$visao->alcanca`/`$alcanca` vindo do controller, sem padrão. Não mexi na flag antiga para não alterar comportamento fora do escopo; o `VagaEscalaController`, que serve a projeção de gestão, já passa `$alcanca` explicitamente.
4. **Endpoints de escrita de equipe (`store`, `incluirMembro`, `retirarMembro`) agora devolvem o detalhe atualizado** (antes devolviam o resumo), para a tela recalcular as flags de transferência. É aditivo, mas muda o corpo de resposta.
5. **As mutações de transferência no frontend enviam `Idempotency-Key`** (UUID por chamada), como as demais mutações de escala; o plano não exigia explicitamente, mas as rotas estão no grupo de idempotência.
6. **Testes do plano não escritos além do A17d.** Ficaram para o testador: a série A/B/C de transferência (backend) e `Escalas.test.tsx`/`EquipesEscala.test.tsx`. Só ajustei os testes existentes que quebrariam pela assinatura/coluna novas.
7. **`dona_id` entra na migration existente** (coluna obrigatória, base sem produção), como o plano e o padrão do projeto; não há migration nova.

## Variáveis de ambiente, migração e passos manuais

- **Nenhuma variável de ambiente nova.**
- **Migração:** o schema só existe com `php artisan migrate:fresh --seed` (a coluna `dona_id` é NOT NULL e foi adicionada a uma migration já existente). Rode no seu ambiente de desenvolvimento; não rodei contra o banco de desenvolvimento, apenas o `ebi_teste` foi recriado pelos testes de concorrência.
- Rodar `npm run gen:api` não é necessário de novo (o `schema.d.ts` já está atualizado).

## Verificação executada (só testes direcionados)

Backend, no container `ebi-dev-app-1` (SQLite em memória):

| Conjunto | Resultado |
|---|---|
| `EquipeEbiTest` + `EquipeEscalaTest` + `EscalaGestaoTest` | 52 passaram |
| `EscalaSchemaTest` + `EquipeSchemaTest` + `DonaDaEscalaTest` + `CopiarEscalaTest` + `PendenciasEscalaTest` | 78 passaram |
| `DesfazerEscalaTest` | 20 passaram |
| `CriarEscalaEquipeTest` | 1 passou |
| `VagaDominioTest` + `VagaApiTest` | 46 passaram |
| `AprovacaoEscalaTest` + `PapeisPorFuncaoTest` + `PresencaEquipeTest` | 29 passaram |
| `Aprovacao` + `Confirmacao` + `Troca` + `Acrescimo` | 67 passaram |
| `Aprovacao` + `VagaDominio` + `Avaliador` + `Aviso` + `Conflito` + `PresencaEscalaId` + `VagaSchema` | 61 passaram |
| `CopiarEscalaTest` (reexecução com o A17d) | 28 passaram (172 asserções) |
| `CopiarEscalaConcorrenciaTest` com `TESTE_PGSQL=1` (PostgreSQL, `ebi_teste`) | 2 passaram (24 asserções) |

- **Armadilha de execução (não é regressão):** rodar um `*Test.php` isolado que usa funções auxiliares definidas em outro `*Test.php` (por exemplo `escalaComEquipe`, `escopoAprovacao`) falha com “Call to undefined function”. Basta incluir o arquivo que define a função na mesma execução; foi o que fiz nos conjuntos acima.
- **Pint:** `vendor/bin/pint --format agent` nos caminhos alterados — passou (o `--dirty` não funciona no container, que não vê o `.git`).
- **Frontend:** `npm run lint` (oxlint) sem erros; `npm run build` (`tsc -b && vite build`) concluído. Nenhum artefato de build apareceu no `git status`.
- `php -l` limpo nos controllers novos/alterados.

## O que ficou de fora

- Testes do plano (série A/B/C e frontend) — com o testador.
- Aviso externo à nova dona/equipe (E12), limite de trocas de condução e sugestão de substituta — registrados no backlog do ADR-0037 e no “Fora desta versão” do CHANGELOG.
- Pastas não rastreadas `docs/esteira/2026-12-15-redesign-visual-interface/*` já estavam no diretório de trabalho antes desta feature; não foram tocadas.
