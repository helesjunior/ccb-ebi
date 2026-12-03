# Relatório de testes avançados

Intervalo: `f62375c..HEAD`, branch `feat/vinculo-responsavel`. Os testes de corrida rodaram contra HTTP real: `php -S` com 16 workers, PostgreSQL 17 e Redis 7 do compose. Cada cenário foi repetido 10 vezes. O restante rodou no Pest com SQLite. Suíte `tests/Feature/Participantes` depois dos testes novos: **210 passed (829 assertions)**.

## Veredito: APROVADO COM RESSALVAS

Nenhuma rota dá acesso a criança sem aprovação, e nenhuma deixa um papel decidir fora do território. Enumeração, contexto e território resistiram a todos os ataques. As ressalvas aparecem sob concorrência:

- os limites de taxa deixam passar mais chamadas que o configurado;
- duas aprovações simultâneas assumem o mesmo vínculo sem conta (V0);
- a duplicata de R1 pode ter mais de uma linha;
- a auditoria devolve 500 quando há escrita simultânea.

A isso soma-se `decidir`, que não confere o estado do pedido antes de assumir. Nenhum desses pontos vaza dados, mas D1 e D2 precisam de decisão antes do merge.

## Casos

| ID | Hipótese de falha | Como foi testado | Resultado |
|---|---|---|---|
| B3, B12, B13, B14, B17, B18, B20, B23, B26, B28, B29, B30, B32, B33, B34, B35 | Casos [COMPLEXO] do plano | Os testes que já existem no branch (Pedido/Listar/Vinculo/CadastroDependente/CadastroAssistido) | Passam no SQLite com cache array |
| ENUM-1 | A resposta muda quando a matrícula existe ou quando a data bate (status, corpo, cabeçalhos) | Pest: matrícula inexistente × data errada × acerto, comparando status, corpo e o conjunto de cabeçalhos | Passou: respostas idênticas |
| ENUM-2 | Sob carga, um 500 aparece só quando há correspondência e vira oráculo | Corrida com 12 contas e datas erradas na mesma matrícula | Passou: 500 também com data errada (é a auditoria, ver D4), não depende de correspondência |
| LIM-1 | Grafias diferentes (tab, `\n`, espaço, minúscula, hífen) escapam do limite por matrícula | Pest: 5 grafias de 5 contas, depois a 6ª chamada | Passou: mesma chave, 6ª = 429 |
| LIM-2 | NBSP (U+00A0) não é normalizado (regex sem `/u`) e abre uma chave nova | Pest | Não normaliza, mas a validação devolve 422. A cota da matrícula real fica intacta. Sem impacto |
| LIM-3 | 403 e 422 contam no limite (R9) | Pest: 3×403 + 2×422 e depois uma chamada válida | Confirmado: 429. Comportamento esperado do `ThrottleRequests` |
| LIM-4 | `$r->user()` vem nulo com sanctum + Redis e a chave `conta:` vira global | Corrida: 10 contas novas, 20 chamadas cada | Passou: cada conta tem cota própria |
| LIM-5 | Limite por conta (10/h) estoura sob rajada | Corrida: 20 chamadas simultâneas da mesma conta, ×10 | **Falhou: até 12 passaram (D1)** |
| LIM-6 | Limite por matrícula (5/h) estoura sob rajada | Corrida: 12 contas na mesma matrícula, ×10 | **Falhou: até 11 de 12 passaram (D1)** |
| IDEM-1 | Reusar a `Idempotency-Key` com outro corpo cria vínculo sem passar pelo limite | Pest: 1ª chamada com matrícula inexistente e mais 12 com a matrícula real, mesma chave | Passou: devolve a resposta gravada e não grava nada |
| CTX-1 | Conta sem vínculo de acesso ou Super Admin pede ou cadastra dependente | Pest, nas duas rotas | Passou: 403 e nada gravado |
| CTX-2 | Cabeçalho `papel=responsavel` forjado por coordenadora | Pest | Passou: 403 `acting_scope_invalido` |
| ESC-1 | O responsável decide o próprio pedido | Pest: PATCH com token de responsável | Passou: 403 |
| ESC-2 | Quem acumula coordenadora e responsável aprova o próprio pedido assumindo V0 | Pest | Passou: 403 `acesso_negado`, V0 intacto |
| ESC-3 | Coordenadora de outro EBI usa `assumir_vinculo_id` para encerrar V0 alheio | Pest | Passou: 404, V0 intacto |
| ASS-1 | Dois pedidos em sequência assumem o mesmo V0 | Pest | Passou: o segundo recebe 422 `vinculo_assumido_invalido` |
| ASS-2 | Duas aprovações simultâneas assumem o mesmo V0 | Corrida: 2 coordenadoras, ×10 | **Falhou em 9 de 10 (D2)** |
| ASS-3 | `decidir` aceita assumir em pedido já aprovado ou recusado | Pest | **Confirmado (D3)** |
| TER-1 | Presença estornada liga a criança sem igreja ao território | Pest | Passou: fora da lista e 404 no PATCH |
| TER-2 | O filtro `participante_id` de outra igreja abre vínculos (coordenadora e responsável) | Pest | Passou: `data: []` |
| B32+ | Pedido pendente abre o histórico de presença ou a lista de dependentes | Pest | Passou: 403 e lista vazia |
| R1-1 | Pedidos simultâneos da mesma conta geram duplicata | Corrida: 4 simultâneos, ×10 por execução, 2 execuções | **Confirmado, com até 3 linhas (D5)** |
| R1-2 | A duplicata aprovada aparece repetida para o responsável | Pest | Confirmado: `/me/participants` lista a criança 2×; revogar uma linha corrige |
| LEG-1 | Linha legada criada como coordenadora bloqueia o pedido como responsável | Pest | 409 `pedido_em_aberto`. A regra do §42 não filtra por `solicitado_como`. Comportamento coerente com R8 |

## Defeitos

### D1. Os limites de taxa estouram sob rajada (média)

- **Passos:** fazer N `POST /api/v1/me/guardian-requests` simultâneos com o Redis do compose. Para o limite por conta, usar 20 chamadas da mesma conta. Para o limite por matrícula, usar 12 contas na mesma matrícula.
- **Saída real:**
  - Por conta, limite 10: `12x422 8x429`, `11x422 9x429` e outras.
  - Por matrícula, limite 5: `1x202 1x429 10x500`, `6x202 4x429 2x500` e `1x202 2x429 9x500`. Ou seja, até 11 chamadas passaram pelo limitador.
- **Causa provável:** `ThrottleRequests` faz `tooManyAttempts` em todos os limites e só depois `hit`. As duas etapas não são atômicas entre workers. Com várias contas na mesma matrícula, todas leem o contador antes de qualquer incremento.
- **Onde:** `backend/app/Providers/ApiServiceProvider.php:36-44` e `backend/routes/api.php:201,203`.
- **Impacto:** o limite por matrícula, que é a defesa contra força bruta da data de nascimento, vale aproximadamente "5 por rajada", não 5 por hora. Ainda assim o atacante precisa de várias contas verificadas.
- **Correção sugerida:** limitador atômico (`ThrottleRequestsWithRedis` ou `RateLimiter::attempt`).

### D2. Duas aprovações simultâneas assumem o mesmo V0 (média)

- **Passos:**
  1. Criar uma criança com um V0 (aprovado, sem conta) e dois pedidos pendentes de contas diferentes.
  2. Duas coordenadoras do EBI enviam ao mesmo tempo `PATCH /guardian-requests/{P1|P2}` com `{"decisao":"aprovar","assumir_vinculo_id":V0}`.
- **Saída real:** em 9 de 10 rodadas, `2x200 logs_do_V0=2 eventos_assumiu=2`. Em `solicitacao_vinculo` ficaram duas linhas, "Assumido pelo vínculo P1" e "Assumido pelo vínculo P2". A auditoria tem dois `vinculo.decidido` com o mesmo `assumiu_vinculo_id`.
- **Causa provável:** `alvoAssumido` lê o alvo com `->first()` sem `lockForUpdate()`. As duas transações veem `fim IS NULL`.
- **Onde:** `backend/app/Domain/Participantes/Services/GerenciadorVinculoResponsavel.php:163-172`.
- **Impacto:** o histórico e a auditoria dizem que duas contas herdaram o mesmo responsável sem conta, e o passo é irreversível (R4). Não é o cenário aceito em R1, que trata de pedidos da mesma conta.
- **Correção sugerida:** `->lockForUpdate()` na consulta do alvo.

### D3. `decidir` não confere se o pedido está pendente antes de assumir (baixa)

- **Passos:**
  - Aprovar P, depois enviar `aprovar` de novo com `assumir_vinculo_id=V0`. Resultado: 200 e V0 encerrado.
  - Recusar P, depois enviar `aprovar` com `assumir_vinculo_id=V0`. Resultado: 200, P volta a `aprovada` e V0 é encerrado.
- **Causa provável:** a transação de `decidir` não valida `validacao` atual do pedido. Re-decidir já era possível antes, mas agora o efeito encerra V0 de forma irreversível.
- **Onde:** `GerenciadorVinculoResponsavel.php:92-108`.
- **Impacto:** exige uma coordenadora do próprio território, então não é escalada de privilégio. É uma porta para assumir por engano fora do diálogo.
- **Testes:** `VinculoResponsavelAtaqueTest`, "assumir: decidir nao confere…" e "pedido recusado volta…". Os dois documentam o comportamento atual; se a regra for corrigida, troque as asserções.

### D4. Escrita auditada simultânea devolve 500 (pré-existente, agora alcançável pelo responsável)

- **Saída real:** 234 erros `SQLSTATE[23505] … evento_auditoria_sequencia_unique` numa execução. Com o mesmo volume, a rodada por matrícula teve até 10 respostas 500 de 12.
- **Causa:** `RegistradorAuditoria` usa `orderByDesc('sequencia')->lockForUpdate()->first()`. No PostgreSQL em READ COMMITTED, quem espera o lock relê a mesma linha, não a nova. Por isso a sequência colide mesmo com a tabela não vazia, ao contrário do que diz o comentário `shortcut:`.
- **Onde:** `backend/app/Domain/Auditoria/Services/RegistradorAuditoria.php:16-26`.
- **Impacto:** a transação faz rollback, então não há dado corrompido. O responsável recebe 500 em vez de 202 ou 409, e com isso a corrida de R1 perde gravações em vez de duplicá-las.
- **Correção sugerida:** advisory lock. Já está previsto no próprio comentário.

### D5. R1 gera mais de uma linha repetida (dentro do risco aceito, com ressalva)

- **Saída real:** com 4 pedidos simultâneos da mesma conta, rodadas com `linhas=2` e uma com `linhas=3` (`3x202 1x409`).
- **Dano medido:** fica restrito a linhas pendentes repetidas, todas da mesma conta e da mesma criança. Não dá acesso sem aprovação. Se a coordenação aprovar duas, a criança aparece 2× em `/me/participants`; revogar uma corrige.
- **Comparação com a spec:** a spec fala em "uma linha repetida" que a coordenação recusa. Na prática são N linhas, e aprovar as duas por engano duplica a lista.
- **Onde:** `GerenciadorVinculoResponsavel.php:33-45`.

### Higiene (já relatado pelo testador)

- `backend/ebi`: binário SQLite versionado no commit `722b0cf`.
- Mojibake em `VinculoResponsavelTest.php:73`.

## Testes adicionados

- `backend/tests/Feature/Participantes/VinculoResponsavelAtaqueTest.php`, commit `6c17658` (`test: ataques ao vinculo pedido pelo responsavel …`). São 18 casos e todos passam:
  - enumeração;
  - grafias e NBSP no limite;
  - R9;
  - contexto;
  - escalada;
  - assumir em sequência;
  - D3;
  - território;
  - R1 aprovado;
  - idempotência;
  - legado.
- Os testes de corrida (D1, D2, D5) **não ficaram no projeto**. Eles dependem de servidor HTTP com vários workers, PostgreSQL e Redis, e a suíte `tests/Concorrencia` não tem a ação de vínculo. Eram scripts descartáveis em `backend/tests/Concorrencia/tmp_super/`. **Essa pasta e o arquivo `corrida2.txt`, na raiz, ainda estão no disco, não rastreados: a remoção foi negada pela permissão do shell. Apague os dois antes do merge.** O banco `ebi_super_vinculo` já foi removido.

## Não verificado

- Se um responsável com vínculo aprovado vê, via `GET /guardian-requests?participante_id=…`, os pedidos de outros responsáveis da mesma criança. A propriedade dá `pode()`, mas o caso não foi exercitado.
- Se o replay por `Idempotency-Key` consome cota do limite. O teste aceita 202 ou 429 e não fixa qual dos dois.
- D1 sob Octane/FrankenPHP, que é o servidor de produção. A corrida usou `php -S` com workers.
- Comportamento dos limites com o Redis indisponível (falha parcial).
- O caso [COMPLEXO] B23/B26 e os de limite (B12, B13, B14, B29, B30) no PostgreSQL pelo Pest. No PG e no Redis eles foram cobertos só pela corrida HTTP.
- Colisão de matrícula dentro da transação de `POST /me/participants` (R10): é rara demais para reproduzir.
