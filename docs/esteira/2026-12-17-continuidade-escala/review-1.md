# Revisão 1: continuidade da escala

Revisados: `01-story.md`, `02-spec.md`, `03-plan.md` e `04-test-plan.md`, conferidos contra o código atual e contra os ADR-0033/0034.

Código conferido:
- `DonaDaEscala`, `PoliticaEquipe`, `TravaEscala`;
- `GerenciadorEscala` (`criar`, `copiar`, `equipeValida`), `GerenciadorVaga`, `GerenciadorEquipe`;
- `ConsultaEscala`, `ConsultaVagaEscala`, `ConsultaPendenciasEscala`, `ConsultaEquipe`;
- `EscalaFactory`, a migration `2026_11_20_100002_create_escala_tables.php` e `routes/api.php`;
- no frontend, `frontend/src/pages/Escalas.tsx`;
- os testes existentes em `backend/tests/Feature/Escalas`.

O modelo A (coluna `escala.dona_id`) está bem escolhido. A maior parte do desenho encaixa no código:
- `podeEscolherOferta` e `ofertasAEscolher` passam a valer sozinhos;
- o `abrir` e as checagens das l.143/243 do `GerenciadorVaga` seguem corretos.

A autorização ampla decidida pelo usuário está bem descrita (risco e mitigações). As pendências estão abaixo.

## Achados

### 1. [blocker] Corrida entre `criar` e `transferirEquipe` sem mecanismo de proteção
- **Local:** 02-spec §3.2 ("`criar` apenas lê a equipe"); 03-plan passo 1 ("gravar `dona_id = $equipe->coordenadora_id`"); 04-test-plan C2.
- **Problema:** em `GerenciadorEscala::criar` (l.50-58), `equipeValida` (l.612-631) lê a equipe **fora** da transação e sem trava. Se `transferirEquipe` fizer commit entre essa leitura e o `Escala::create`:
  - a nova escala nasce com `dona_id` = dona antiga, embora a equipe já seja da nova;
  - o lote não a enxerga, porque ela ainda não existia quando o lote travou as escalas.

  A invariante da spec §2 se quebra. O teste C2 exige coerência, mas o plano não desenha nada que a garanta, então o teste não tem como passar de forma determinística.
- **Correção:**
  - Dentro da transação do `criar`, reler a equipe com `lockForUpdate()` (ou `sharedLock()`) e tirar dela o `dona_id`.
  - Revalidar ali que a dona está vigente e que, para `coordenadora`, `coordenadora_id === contexto.usuarioId`; caso contrário, `422 equipe_invalida`.
  - Isso mantém a ordem equipe → escala, a mesma do lote.
  - O `copiar` já envolve o `criar` numa transação, então herda o efeito.
  - Documentar na spec §3.2 e na PHPDoc do `GerenciadorEscala` que `criar` também trava a equipe.

### 2. [major] Destino que já está na escala como `coordenadora` fica bloqueado
- **Local:** 02-spec §3.1 passo 3 ("não é membro ativo da escala, `422 membro_ja_escalado`"); 01-story critério 6 ("já é auxiliar da escala"); 02-spec §3.2 passo 4.
- **Problema:** a story fala só de auxiliar, mas a spec bloqueia qualquer membro ativo. O cenário mais comum de continuidade é a outra coordenadora (ou a chefe) que já está escalada como `coordenadora` na mesma sessão e quer assumir porque a dona faltou.
  - Ela recebe 422.
  - Só a dona ausente ou a supervisão podem retirá-la antes (`retirarMembro` exige `garantirGerir`). A coordenadora comum fica sem saída, o que contraria o objetivo da story.
  - O mesmo acontece no lote da equipe: uma escala futura em que a nova dona já é `coordenadora` falharia ou seria ignorada sem motivo definido.
- **Correção:** separar os casos.
  - **(a)** Destino já é membro ativo com `funcao=coordenadora`: só atualiza `dona_id`.
    - Não cria membro novo.
    - Decidir e documentar o que acontece com o membro da dona antiga. Recomendação: vira `substituido`, com `substitui_membro_id` nulo ou apontando para o membro da nova, para que não fiquem duas coordenadoras sem necessidade.
    - Auditoria com `membro_criado_id` nulo.
  - **(b)** Destino é auxiliar ativo: mantém `422 membro_ja_escalado` (decisão 3).
  - Ajustar o critério 6 da story, os passos 3-4 da spec §3.1 e o passo 4 da §3.2.
  - Novos testes: A10a (destino já coordenadora), B4a (o mesmo no lote).

### 3. [major] O caso da dona antiga sem membro coordenador está mal especificado
- **Local:** 02-spec §3.1 passos 4-5; 03-plan, Riscos ("se o passo 4 esquecer o membro, a equipe mínima conta duas coordenadoras ou nenhuma").
- **Problema:** o `criar` do backend não insere a dona como membro. Hoje quem a inclui é o frontend (`Escalas.tsx`, `membrosDaEquipe`, l.349-351). Por isso há variações reais que o passo 4 não cobre:
  - a dona não é membro (retirada, ou escala criada por outra via);
  - a dona é membro com `funcao=auxiliar` (`validarMembros` permite coordenadora como auxiliar; ver `GerenciadorEquipe::PAPEIS_INCLUIVEIS`).

  No segundo caso, a regra "o membro `coordenadora` cuja `usuario_id` é a dona antiga" não acha ninguém. A dona antiga continua ativa como auxiliar na escala que deixou de conduzir, e a nova entra como coordenadora.

  O passo 5 também é ambíguo. Diz "status e aprovação não mudam" e, logo depois, "se a equipe mínima não for satisfeita, volta a `prevista`", mas não diz se esse retorno reaproveita `salvarAlteracao` (que cancela trocas pendentes e registra a alteração) ou faz só um `forceFill` do status.
- **Correção:**
  - Especificar o tratamento quando a dona antiga é auxiliar. Recomendação: não mexer no membro auxiliar e só registrar na auditoria.
  - Especificar que o retorno a `prevista` usa a mesma rotina das demais mudanças (`salvarAlteracao`), com o efeito dela nas trocas.
  - Testes:
    - A1b: dona antiga sem membro;
    - A1c: dona antiga como auxiliar;
    - A6b: equipe mínima deixa de ser satisfeita e a escala volta a `prevista`.

### 4. [major] A cópia de escala regride depois de transferir a equipe
- **Local:** 02-spec §6 ("a cópia nasce com a dona da equipe"); 04-test-plan A17.
- **Problema:** `copiar` (l.210-256) autoriza pela **origem**, com `garantirGerir($escalaOrigemId)`, e cria pela equipe da origem, com `criar(..., origem->equipe_id)`. Com `donaId` lendo `escala.dona_id`:
  - **(a)** Depois de `transferirEquipe`, as escalas encerradas mantêm a dona histórica, por desenho. A nova dona da equipe deixa de conseguir copiar o histórico da própria equipe e recebe `403 nao_e_dona_da_escala`. O frontend (`filtraCandidatas`, l.93-102, filtrado por `equipe_id`) continua oferecendo essas escalas como candidatas, e o resultado é um erro na tela.
  - **(b)** A coordenadora comum que assumiu só a escala passa em `garantirGerir` da origem, mas `equipeValida` (l.622) devolve `422 equipe_invalida`. O frontend não mostra essa candidata a ela, mas a API responde de forma incoerente.
  - **(c)** Copiar uma origem que teve a condução transferida copia o membro `coordenadora` ativo, que é a substituta, para a nova escala. Já o `dona_id` da cópia vem de `equipe.coordenadora_id`: a cópia nasce com uma dona que não está nela e uma coordenadora que não conduz.

  O A17 não diz quem executa nem qual é o resultado de cada caso.
- **Correção:**
  - Definir a autorização da cópia pela equipe: quem gere a equipe da origem (`PoliticaEquipe::ehDona` ou supervisão) pode copiar dela, **ou** quem é a `dona_id` da origem e também dona da equipe.
  - Para (c), decidir se a cópia leva o membro `coordenadora` da origem, ou se troca pela dona da equipe quando a dona da origem for diferente.
  - Escrever os três casos no A17 (A17a/b/c) e registrá-los no ADR-0037.

### 5. [major] As permissões da interface ficam sem decisão
- **Local:** 03-plan passo 6 ("reusar `GET /ebis/{id}/team`/perfil ou campo `pode_transferir` e `pode_assumir` no detalhe... preferível"); 04-test-plan D.
- **Problema:** o plano deixa a escolha para quem implementa. Calcular no frontend obrigaria a reproduzir a regra de vigência, papel, escopo e dona, que é justamente a regra fina que a spec põe no serviço, e os dois lados iam divergir. Também faltam:
  - a flag equivalente para "Transferir equipe" e "Assumir equipe" na listagem ou no detalhe de equipes;
  - qualquer menção a esses campos no contrato OpenAPI (passo 5).
- **Correção:**
  - Decidir pelo cálculo no backend:
    - `pode_transferir_conducao` e `pode_assumir_conducao` no detalhe da escala (`ConsultaEscala::detalheDaEscala`), usando o mesmo método de `garantirPodeTransferir` em modo booleano;
    - `pode_transferir` e `pode_assumir` no detalhe e na listagem de equipes (`ConsultaEquipe`).
  - Incluir esses campos no openapi (passo 5) e nos testes A16 e B.
  - O seletor de destino continua vindo de `GET /ebis/{id}/team`, que não exige permissão extra (`routes/api.php` l.223). O filtro "vigente na data da sessão" fica para o 422 do servidor; documentar isso no texto do diálogo.

### 6. [major] Lote da equipe: falta definir o que se relê sob trava e o caso de vigência por data
- **Local:** 02-spec §3.2 passos 2-4.
- **Problema:**
  - **(a)** Não está dito que a seleção das escalas (`dona_id` = antiga, sessão `prevista`/`aberta`) acontece **depois** de travar a equipe e que o `dona_id` é relido depois de travar cada escala. Uma transferência individual concorrente (C3) pode ter mudado a dona entre a seleção e a trava. Sem essa releitura, o lote sobrescreve uma transferência válida.
  - **(b)** A spec §3.1 passo 3 exige destino vigente "na data da sessão". No lote, não diz o que fazer quando a nova dona é vigente hoje mas não numa sessão futura (vínculo com `fim` antes dela): aborta o lote inteiro (`422`) ou ignora a escala?
- **Correção:**
  - Especificar: travar a equipe, depois `SELECT ... FOR UPDATE` das escalas por `id` ascendente, depois reler o `dona_id` de cada uma e pular as que já não são da dona antiga (sem erro).
  - Para (b), mandar a escala para `escalas_ignoradas` com motivo `coordenadora_invalida`, o mesmo padrão da decisão 3.
  - Testes: B4b (vigência termina antes de uma sessão futura) e reforço do C3.

### 7. [minor] Regra de autorização: tornar explícitas as condições de cada caminho
- **Local:** 02-spec §3.1 passo 1 e §5; 03-plan passo 3.
- **Problema:** com a regra ampla, os detalhes viram segurança.
  - **(a)** O caminho (c) precisa exigir `contexto.papelCodigo ∈ {coordenadora, coordenadora_chefe}` **e** papel vigente hoje do `contexto.usuarioId` no EBI **da escala ou equipe** (não no escopo de atuação). Assim se evita que um vínculo em outro EBI, ou um papel diferente no mesmo escopo, abra o caminho.
  - **(b)** O caminho (a), da dona, deveria seguir o mesmo critério de `podeEscolherOferta`: papel de atuação de coordenação e vínculo vigente. Isso evita que uma ex-coordenadora transfira usando outro papel.
  - **(c)** `podeGerir` e `garantirGerir` têm `$alcanca = true` por padrão. O novo `garantirPodeTransferir` não deve copiar esse padrão: o alcance territorial precisa vir do controller.
- **Correção:**
  - Escrever as três condições na spec e cobri-las no 13e: papel de atuação diferente de coordenação, vínculo de coordenadora em outro EBI, e dona sem vínculo vigente.
  - Confirmar no ADR-0037 que a coordenadora que assume a **equipe** passa a editar o `equipe_membro` de outra pessoa, uma ampliação explícita do ADR-0034 §1.

### 8. [minor] Testes existentes quebram, ao contrário do que a spec afirma
- **Local:** 02-spec §2 ("todo teste que cria `Escala` por factory continua válido sem mudança"); 03-plan passo 1.
- **Problema:**
  - `EscalaFactory` escolhe a primeira equipe do EBI ou cria uma (l.30-32, l.51-66). Por isso o `dona_id` precisa ser um closure sobre o `equipe_id` resolvido (`fn (array $a) => Equipe::whereKey($a['equipe_id'])->value('coordenadora_id')`), e não um valor fixo.
  - Há testes que trocam `equipe.coordenadora_id` **depois** de criar a escala, para simular outra dona. Com o `dona_id` congelado na escala, eles quebram ou passam a testar outra coisa:
    - `tests/Feature/Escalas/DonaDaEscalaTest.php` l.194 (a chefe "monta a própria escala");
    - os cenários de `PendenciasEscalaTest.php` que reaproveitam a equipe.
  - `EquipeSchemaTest.php` l.39 faz `DB::table('escala')->insert` (este o `rg` do passo 1 pega).
- **Correção:**
  - Corrigir a afirmação da spec.
  - Listar no passo 1 que esses testes serão ajustados para gravar `escala.dona_id` (ou criar a escala depois de trocar a equipe).
  - Ampliar a busca para `rg "coordenadora_id' =>|forceFill\(\['coordenadora_id" backend/tests`.

### 9. [minor] Equipe transferida para uma chefe aparece como "sem vínculo"
- **Local:** 02-spec §3.2 passo 2 e 01-story decisão 2 (alvo pode ser `coordenadora_chefe`).
- **Problema:**
  - `ConsultaEquipe` (l.52) calcula `coordenadora_sem_vinculo` olhando só o papel `coordenadora`.
  - `GerenciadorEquipe::criar` (l.50-51) também só aceita `coordenadora`.
  - Uma chefe que tem apenas `coordenadora_chefe` e recebe a equipe aparece como dona sem vínculo, e as telas de equipe a tratam assim.
- **Correção:** escolher uma das duas saídas e cobrir com um caso em B1:
  - restringir o alvo da **equipe** a `coordenadora`;
  - ou alinhar `ConsultaEquipe` l.52 para aceitar `coordenadora_chefe` também.

### 10. [minor] Unique da equipe: traduzir só a restrição certa
- **Local:** 02-spec §3.2 passo 2.
- **Problema:** a auditoria gravada na mesma transação leva ids nos metadados. Capturar `UniqueConstraintViolationException` sem conferir o nome da restrição pode mascarar outra violação como `409 equipe_existente`. O `criar` da escala já trata exatamente isso (l.97-108); o `GerenciadorEquipe::criar` (l.84) não trata.
- **Correção:** casar com `equipe_ebi_id_coordenadora_id_unique` (PostgreSQL) e com `equipe.ebi_id, equipe.coordenadora_id` (SQLite), e relançar qualquer outra.

### 11. [minor] Corridas na edição da equipe durante a transferência
- **Local:** 02-spec §3.2 passo 5.
- **Problema:** `GerenciadorEquipe::incluirMembro` e `retirarMembro` verificam `garantirDona` sem travar a equipe. A dona antiga pode incluir um membro depois de a equipe já ter mudado de dona, inclusive a própria nova dona, desfazendo o passo 5.
- **Correção:** nos dois métodos, reler a equipe com `lockForUpdate` dentro da transação e revalidar `garantirDona`. É a mesma ordem do lote (a equipe primeiro).

### 12. [minor] C5 tem resultado esperado ambíguo
- **Local:** 04-test-plan C5.
- **Problema:** a regra decidida permite que a segunda coordenadora, ao revalidar dentro da trava, encontre a primeira como dona e simplesmente assuma de novo. O esperado "uma vence; a outra... ou falha" não é verificável.
- **Correção:** fixar o resultado:
  - as duas chamadas retornam 200 em sequência;
  - ao final, `dona_id` = a segunda;
  - há exatamente um membro `coordenadora` ativo e duas auditorias.

  Registrar no ADR-0037 que o "ping-pong" é aceito e fica visível pela auditoria.

### 13. [minor] Rotas: grupo certo e idempotência
- **Local:** 03-plan passo 4 ("grupos existentes de `escala.gerenciar` (l.~244) e `equipe.gerenciar` (l.~230)").
- **Problema:** em `routes/api.php`, os grupos das l.230 e l.244 são de `IdempotenciaMiddleware`. A permissão é checada no controller (`AutorizacaoEscala`/`garantirGerenciar`), não por middleware `can:`. O texto pode levar alguém a criar um middleware de permissão ou a pôr as rotas fora do grupo de idempotência.
- **Correção:** dizer explicitamente que as rotas entram nesses grupos de idempotência e que a operação da matriz é verificada no controller. No frontend, enviar o cabeçalho de idempotência como nas demais mutações de escala.

### 14. [minor] Critério 11: a listagem de Escalas não mostra quem conduz
- **Local:** 01-story critério 11; 03-plan passo 6.
- **Problema:** o resumo de `listarDoEbi` traz só `equipe_id`. A nova dona vê a escala assumida no detalhe e nas pendências (`ofertasAEscolher`), mas a listagem não indica que agora a condução é dela.
- **Correção:** incluir `dona_id` (e opcionalmente `dona_nome`) no resumo da listagem e no openapi, com um caso em D.

## Cobertura de testes
- Seções A e B cobrem bem a matriz de autorização decidida (13a-13e, 6a). Faltam os casos dos achados:
  - 2: A10a, B4a;
  - 3: A1b, A1c, A6b;
  - 4: A17a/b/c;
  - 6: B4b;
  - 7: entradas novas em 13e;
  - 9: caso em B1.
- C2 só passa depois do achado 1.
- Os comandos estão coerentes com o projeto (Pest e `TESTE_PGSQL=1` em `tests/Concorrencia`, Vitest no frontend). Fixar `npm run lint` e `npx tsc --noEmit` (ou o script equivalente do `frontend/package.json`) em vez de "segue o `package.json`".

## Migration original
Editar `2026_11_20_100002_create_escala_tables.php` é compatível com o padrão do projeto: sem produção, `migrate:fresh`, o mesmo que foi feito com `equipe_id` na 2.20. Pontos a observar:
- `dona_id` como `ulid()->index()` sem FK é coerente com `equipe.coordenadora_id` (comentário da l.25: usuário é de outro módulo).
- O `down()` não muda.
- A coluna NOT NULL exige os ajustes do achado 8.

VERDICT: CHANGES_REQUESTED
