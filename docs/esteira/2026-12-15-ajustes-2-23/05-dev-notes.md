# Dev notes — Ajustes pós-2.23 (2026-12-15)

Plano: `03-plan.md` (aprovado). Origem: `docs/esteira/2026-12-14-dividas-2-22/06-test-report.md`.
Sem migração, sem nova versão, sem commit.

## Arquivos alterados

### Código

- `backend/app/Domain/Escalas/Services/ConsultaPendenciasEscala.php` — janelas em dias locais de cada EBI (fuso da igreja) em vez de `America/Sao_Paulo` fixo; contadores pessoais usam o fuso da EBI do contexto de atuação (`fusoDoContexto`); `sessoes_sem_escala` para `coordenadora` só conta quando ela é a dona vigente hoje de uma equipe do EBI (auxiliar `coordenaEquipeVigenteHoje`, mesma condição de `GerenciadorEscala::equipeValida`, aceitando `coordenadora`/`coordenadora_chefe`); construtor ganhou `ConsultarEbi`; removida a const `FUSO`.
- `backend/app/Domain/Escalas/Services/ConsultaVagaEscala.php` — `paraMim` aceita `?string $fuso = null` e converte os dias locais nesse fuso (padrão `America/Sao_Paulo` preserva o painel público).
- `backend/app/Domain/Escalas/Contracts/ConsultarVagaEscala.php` — assinatura de `paraMim` com o parâmetro opcional `$fuso` documentado.
- `backend/app/Domain/Escalas/Services/GerenciadorEscala.php` — `copiar()` tolera a corrida de vínculo: em `membro_inelegivel` relê a equipe do destino (`separarInelegiveis`), move só quem perdeu a vigência para `ignorados` e tenta de novo; sem ninguém para remover, relança o 422 original. `sessaoEditavel()` com o texto UTF-8 corrigido ("Só é possível montar a escala de uma sessão prevista ou aberta.").

### Testes

- `backend/tests/Feature/Escalas/PendenciasEscalaTest.php` — B8 ganhou o caso da equipe apontando para outra coordenadora (contador zera); novo B20 com igreja em `America/Manaus` e relógio congelado, provando que a sessão 23:30 local (03:30Z do dia seguinte) entra na janela e a 00:30 local seguinte fica fora — para trocas, ofertas, confirmações e vagas.
- `backend/tests/Feature/Escalas/CopiarEscalaTest.php` — novo teste com decorator de `ConsultarEquipeEbi` que encerra o vínculo de um membro quando a revalidação roda dentro da transação: a cópia responde 201, o membro cai em `ignorados`, uma única escala e um único evento `escala.criada`, mais um `escala.copiada`. Antes do ajuste responderia 422.

### Documentação

- `docs/06-arquitetura/decisoes/ADR-0035-desfazer-escala-pendencias-e-copia.md` — janela em dias locais de cada EBI (exemplo Manaus), `ofertas_a_escolher` explicitamente uma vez por escala, recorte da coordenadora em `sessoes_sem_escala`, bullet novo da corrida na cópia e backlog (g) atualizado.
- `docs/04-api/openapi.yaml` — descrição de `GET /me/schedule-pendencies` (janela no fuso da EBI, oferta contada por escala, recorte da coordenadora). Schema inalterado.
- `docs/01-requisitos/funcionais/RF-07-escalas.md` — requisito 5 com a janela em dias locais da EBI e critério de aceite do recorte (só o que a pessoa consegue resolver; uma escala com várias vagas conta uma vez).
- `docs/wiki/Escalas.md` — "Pendências no Início" explica o fuso do EBI e o recorte por responsável/uma vez por escala.
- `docs/CHANGELOG.md` — bullet da 2.23 corrigido (não é mais fuso fixo) e bloco "Ajustes (15/12/2026)" com os seis itens. `VERSION` não foi tocada.

## Desvios do plano

1. **Item 1 — interpretação do "vínculo vigente".** O plano fala em vínculo vigente hoje; a implementação usa a mesma condição de `GerenciadorEscala::equipeValida`: existe `Equipe` do EBI com `coordenadora_id` = pessoa e papel de coordenação vigente hoje (`papeisVigentesHoje`). O `ResolvedorContextoAtuacao` já garante que o escopo de atuação tem `VinculoAcesso` vigente, então o recorte observável é "é a dona vigente da equipe". Testar o caso de vínculo expirado pela API não é possível (403 antes do serviço); o B8 cobre a equipe apontando para outra coordenadora.
2. **Item 2 — "por oferta" × "por escala".** O plano diz "manter contagem por oferta", mas o código (e o B7 da 2.22) conta **uma vez por escala**, mesmo com várias ofertas/vagas; foi o que o plano da 2.22 pediu ("por escala distinta"). Não houve mudança de código: a doc, o ADR e o CHANGELOG passaram a declarar o comportamento real. Se a intenção de produto for mesmo contar por oferta, é uma mudança à parte.
3. **Item 3 — extensão de contrato.** Para o `vagas_abertas_para_mim` também seguir o fuso do EBI, `ConsultarVagaEscala::paraMim` ganhou o parâmetro opcional `$fuso`. É além das linhas citadas no plano, mas sem ele o contador continuaria em fuso fixo. O painel público (`VagaEscalaController::minhas`) segue com o padrão e não mudou.
4. **Item 5 — só a mensagem.** O grep por `SÃ`/texto antigo não achou teste nem doc dependendo do mojibake; nada além da mensagem foi ajustado.

Observação: `MinhasEscalasController::pendencias` ainda calcula os dias da janela com `America/Sao_Paulo`; isso só produz as strings `Y-m-d` que cruzam para o serviço, que agora as interpreta no fuso de cada EBI. Não foi alterado para não mexer na borda HTTP além do plano.

## Comandos e resultados

- `docker compose run --rm app vendor/bin/pint --format agent <arquivos alterados>` — passou. (`--dirty` não funciona no container porque o `.git` não é montado.)
- `docker compose run --rm app php -d memory_limit=-1 vendor/bin/phpstan analyse --no-progress <serviços/contrato alterados>` — sem erros após trocar `?->timezone ?? ...` por checagem explícita de `null`.
- `docker compose run --rm app php -d memory_limit=-1 vendor/bin/pest tests/Feature/Escalas/PendenciasEscalaTest.php` — 20 passaram.
- `... pest tests/Feature/Escalas/CopiarEscalaTest.php` — 26 passaram (inclui o teste novo da corrida).
- `... pest tests/Feature/Escalas/VagaDominioTest.php tests/Feature/Escalas/VagaApiTest.php tests/Feature/Escalas/DesfazerEscalaTest.php` — 66 passaram (regressão de `paraMim`, da vaga e do desfazer; a mensagem corrigida aparece nos logs).
- `VagaApiTest.php` sozinho falha por depender de `escalaComEquipe()`, definida em `VagaDominioTest.php` — dependência entre arquivos pré-existente, não relacionada a este ajuste; por isso os dois rodaram juntos.

## Passos manuais

Nenhum. Sem migração, sem variável de ambiente nova, sem `VERSION` nova.

## Pendências

Nada do plano ficou de fora.
