# Revisão 2 (final): continuidade da escala

Rodada 2. Conferi se os achados da `review-1.md` foram resolvidos em `01-story.md`, `02-spec.md`, `03-plan.md` e `04-test-plan.md`, e procurei só blockers novos. Também conferi o código atual:
- `GerenciadorEscala`: `criar` (l.50-110), `copiar` (l.210-296), `salvarAlteracao` (l.493-542), `equipeValida` (l.612-631);
- `DonaDaEscala`, `PoliticaEquipe`, `TravaEscala`, `AvaliadorEquipe`, `GerenciadorEquipe`, `ConsultaPendenciasEscala` (l.330-374);
- `EscalaMembro::PAPEIS_POR_FUNCAO`;
- os usos de `lockForUpdate` em `backend/app`;
- os scripts de `frontend/package.json`.

## Verificação dos achados da rodada 1

| # | Sev. | Situação | Onde foi resolvido |
|---|---|---|---|
| 1 | blocker | **Resolvido** | Spec §3.2.A, §2 (invariante) e §5. Plano passo 1 e Riscos. Teste C2. O `criar` relê a equipe com `lockForUpdate` dentro da transação e tira o `dona_id` dessa leitura. Nenhum outro caminho do código trava a equipe depois de uma escala (o único `lockForUpdate` hoje em Escalas é o da `TravaEscala`), então a ordem equipe → escala não fecha ciclo. O `copiar` chama `criar` dentro do próprio `DB::transaction` sem travar a origem antes, então herda a trava sem inverter a ordem. |
| 2 | major | **Resolvido** | Story critérios 4, 6 e 8. Spec §3.1, passos 3 e 4(a), e §3.2 passo 4. Testes A10a e B4a. |
| 3 | major | **Resolvido**, com nota abaixo | Spec §3.1 passos 4 e 5, com as quatro variações e o retorno a `prevista` via `salvarAlteracao`. Testes A1b, A1c e A6b. |
| 4 | major | **Resolvido em parte**: falta um caso, ver R1 | Spec §6 (A/B/C). Story critério 13. Testes A17a/b/c. Registro no ADR-0037 (passo 7). |
| 5 | major | **Resolvido**, com nota abaixo | Flags calculadas no backend (spec §3, §4). Plano passos 2, 5 e 6. Testes A16, B8 e D. |
| 6 | major | **Resolvido** | Spec §3.2 passo 4: seleção depois da trava da equipe, `FOR UPDATE` por id, releitura de `dona_id`, `coordenadora_invalida` na data em `escalas_ignoradas`. Testes B4b e C3. |
| 7 a 14 | minor | **Resolvidos** | Três condições explícitas e `$alcanca` sem padrão (§3.1, §5, plano passo 3, 13e). Testes existentes listados (§2, passo 1). `ConsultaEquipe` l.52 com caso em B1. Unique traduzida só pela restrição certa (B4c). Travas em `incluirMembro`/`retirarMembro` (§3.2.B, B4d, C6). C5 com resultado fixo. Rotas no grupo de idempotência. `dona_*` na listagem. Comandos `npm run lint`/`npm run build` conferidos no `package.json`. |

## Pendência residual

### R1. [major, não bloqueante] Cópia pela nova dona quando ela já está na origem como auxiliar
- **Local:** 02-spec §6 (C); 04-test-plan A17a/A17c.
- **Problema:** este cenário é justamente o do A17a. A nova dona da equipe costuma ter sido auxiliar dessa equipe antes (B3 a retira do quadro), então aparece como `auxiliar` ativa nas escalas encerradas que vai copiar.
  - A regra §6 (C) põe a dona da equipe como membro `coordenadora` da cópia.
  - Os membros da origem continuam sendo copiados, e ela vem junto como `auxiliar`.
  - Com isso, `validarMembros` (l.595-596) lança `422 membro_ja_escalado`.
  - O `copiar` só trata `membro_inelegivel` (l.258) e relança o resto.
  - Resultado: a cópia falha justamente no fluxo que o achado 4 queria destravar.
- **Correção (para a implementação, sem nova rodada):**
  - Na montagem dos membros da cópia, a dona da equipe entra **uma vez só**, como `coordenadora`. Uma entrada dela como `auxiliar` na origem é descartada.
  - Na mesma regra, fica explícito o destino da substituta que era `coordenadora` na origem: ela **não é copiada**. Não vira auxiliar.
  - Novo teste A17d: a nova dona era auxiliar na escala de origem, e a cópia sai com 200, ela como `coordenadora` e sem duplicidade.

## Notas para a implementação (ligadas aos achados 3 e 5, sem severidade nova)
- **Achado 3:** `salvarAlteracao` é `private` no `GerenciadorEscala` (l.493). Sempre que roda, ela volta a escala a `prevista`, zera `aprovado_*` e cancela **todas** as trocas pendentes da escala.
  - `TransferenciaDeDona` precisa reutilizá-la, extraindo para um colaborador compartilhado ou expondo no contrato. Não deve duplicar.
  - Ela só pode ser chamada na **transição** "estava satisfeita e deixou de estar". Se a escala já era `prevista` e sem equipe mínima antes da transferência, não se chama, para não cancelar trocas sem motivo.
- **Achado 5:** `ConsultaEscala::detalheDaEscala` hoje chama `podeGerir` com o `$alcanca = true` padrão (l.113). Como o método booleano novo não tem padrão, o controller precisa passar o alcance de `escala.gerenciar`, via `AutorizacaoEscala::alcanca`, para a consulta. O mesmo vale para `ConsultaEquipe` com `equipe.gerenciar`.

## Blockers novos
Nenhum.

VERDICT: APPROVED
