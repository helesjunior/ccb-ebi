# 06 - Relatório de testes: Dívidas da 2.22

Data: 14/12/2026. Execução direcionada (sem suíte completa, sem reiniciar serviços, sem commit).

## Cobertura do plano x testes do desenvolvedor

Conferi `04-test-plan.md` contra os arquivos escritos. Nenhum teste novo foi necessário.

- Bloco A (A1 a A18): `DesfazerEscalaTest.php`, 20 casos. Todos mapeados, inclusive A18 (falha na auditoria desfaz a transação).
- Bloco B (B1 a B19): `PendenciasEscalaTest.php`, 19 casos, um por ID.
- Bloco D (CP1 a CP21): `CopiarEscalaTest.php`, 25 casos. CP21 foi reescrito pelo dev (sem consulta por membro fora do padrão); desvio registrado nas notas dele.
- Concorrência C1 a C6: `DesfazerEscalaConcorrenciaTest.php` (4) e `CopiarEscalaConcorrenciaTest.php` (2).
- Bloco E: `ContingenciaLoteTest.php` com R1 (rota individual 404), motivo de 255 caracteres e lote repetido. R4 conferido por grep: `registrarContingencia(` só existe como método privado e é chamado pelo lote; `ContingenciaPresencaRequest` com 0 ocorrências.
- Frontend F1 a F20: cobertos em `Escalas.test.tsx` e `Inicio.test.tsx` (51 testes nos 3 arquivos, ver abaixo). Não li caso a caso cada F, só confirmei que os arquivos passam.

## Comandos e resultados

Todos no contêiner (`docker compose run --rm ... app`), pois não há `vendor` no host.

| Comando | Resultado |
|---|---|
| `pest` em `DesfazerEscalaTest`, `PendenciasEscalaTest`, `CopiarEscalaTest`, `EscalaGestaoTest`, `ContingenciaLoteTest` (`php -d memory_limit=-1`) | 92 passaram, 460 asserções, 0 falhas, 0 pulados |
| `pest --filter=ModularBoundaries` (`memory_limit=-1`) | 2 passaram (4 asserções) |
| `TESTE_PGSQL=1 pest tests/Concorrencia` (PostgreSQL do compose) | 12 passaram (93 asserções): 6 novos de escala (C1 a C6), mais Presenca e Vaga preexistentes |
| `npx vitest run` em `Escalas.test.tsx`, `Inicio.test.tsx`, `Presenca.test.tsx` | 3 arquivos, 51 testes passaram |

As linhas `level: 400` no stdout do Pest são logs esperados de `ProblemException` (4xx), não falhas.

## Não rodado

- Suíte completa do Pest e do vitest (por instrução).
- Pint, PHPStan, `npm run lint`, `npm run build`, `gen:api`, `check-endpoints.py`, spectral, `route:list` (D1 a D4): não rodei; só os resultados do desenvolvedor existem nas notas dele.
- D5 a D8 e R6 (revisão manual de CHANGELOG, wiki, ADR, matriz): não revisados.
- R2 (`route:list --path=contingency`): não rodado; verifiquei apenas as rotas de escala em `routes/api.php`.
- Mapa de migração R3 (cada caso de `ContingenciaTest.php` removido): o arquivo foi apagado, não comparei com a versão anterior do git.

## Bugs encontrados

Nenhum bug de produção encontrado nesta execução.

Observações (não bloqueiam):
- Mojibake preexistente na mensagem de `GerenciadorEscala::sessaoEditavel` (~linha 510): aparece nos logs como "SÃ³ Ã© possÃ­vel montar a escala...". Já citado pelo dev.
- Nota 7 do dev diz que a rota de cópia não usa `Idempotency-Key`, mas o teste CP16 (mesma chave devolve a mesma cópia e audita uma vez) passa; a nota parece desatualizada (o grupo de rotas provavelmente já aplica o middleware). Vale o dev confirmar e corrigir a nota.

## COMPLEXOS para o super-testador

Os testes de concorrência C1 a C6 passaram em PostgreSQL com a suíte do dev. Itens de segurança/autorização do plano já têm testes que passaram, mas o plano os marca como complexos e eu não fiz análise adversarial independente:
- Matriz de autorização e vazamento de território: A8 a A11, CP11 a CP14, CP19, B4 a B9, B11, B12, B18, B19.
- Elegibilidade na cópia (CP4, CP5) e revalidação em `criar`.
- Atomicidade (A18; cópia sem auditoria e vice-versa).
- N+1 (B15, CP21; CP21 foi enfraquecido).
- Fuso e janela (B2, B16) com relógio congelado.
- Alteração em `RegistradorAuditoria` (lock de transação PostgreSQL, fora do plano), que afeta todos os fluxos de auditoria; recomendo revisão adversarial.

COMPLEX: itens acima (revisão adversarial opcional; os testes existentes passam).

NEEDS_SUPER_TESTADOR: yes

## Super-testador

### Casos examinados

- **Autorização e território** (A8-A11, CP11-CP14, CP19, B4-B9, B11, B12, B18, B19): li `GerenciadorEscala::copiar`/`desfazer`/`criar`, `DonaDaEscala::garantirGerir`, `AutorizacaoEscala` e `ConsultaPendenciasEscala`, junto com os testes que os cobrem.
  - Em `desfazer`, a autorização vem depois da trava e antes de qualquer escrita.
  - Em `copiar`, a ordem é: `garantirGerir` na origem, depois o destino é carregado; destino inexistente dá 404 e destino de outro EBI dá 422.
  - As pendências não varrem EBIs fora do escopo (pendVarreuEbis em B12, B14 e B18).
  - Não encontrei bypass.
- **Elegibilidade na cópia e revalidação em `criar`** (CP4, CP5): o pré-filtro usa `elegivelOuMotivo` na data do destino. Depois, `criar` revalida tudo (`sessaoEditavel`, `equipeValida`, `validarMembros`).
- **Atomicidade**:
  - A18 (desfazer) já estava coberto.
  - A cópia com falha na auditoria `escala.copiada` não tinha teste. Escrevi um (abaixo).
- **N+1** (B15, CP21): análise de código.
- **Fuso e janela** (B2, B16): análise de código.
- **Lock de auditoria fora do plano**: `RegistradorAuditoria::travarCadeia` faz `pg_advisory_xact_lock(4820371)`, só em pgsql.
- **Nota 7 do dev-notes versus CP16**.

### Nota 7: confirmado que está desatualizada

Em `backend/routes/api.php`, `schedules.copy` (POST `schedules/{id}/copy`) e `schedules.destroy` estão dentro do grupo com `IdempotenciaMiddleware`. CP16 passa: a mesma chave devolve a mesma cópia e audita uma vez. A frase "Repetir a chamada cria outra escala" da nota 7 está errada e deve ser corrigida no dev-notes. Isso afeta só a documentação, não o código.

### Lock de auditoria: deadlock e ordem de locks

- **Ordem dos locks.** Todo fluxo de escala segue a mesma ordem: trava `lockForUpdate` da escala (TravaEscala), depois o advisory lock (quando audita), depois vagas e filhas.
  - Nenhum fluxo toma o advisory lock e depois tenta travar uma escala.
  - Nenhum laço trava várias escalas.
  - Os demais usos de `lockForUpdate` (AceitadorConvite, ServicoTransferencia, CanceladorSessoesPrevistas, EstornadorPresenca, GerenciadorSessao) também travam a linha de domínio antes de auditar.
  - Não há ciclo possível.
- **Duas cópias para o mesmo destino.** A segunda bloqueia no índice único `escala_sessao_id_unique` antes de chegar ao advisory lock e recebe 409. Não há ciclo.
- **Semântica.** O advisory lock aninhado vira savepoint e só é solto no commit da transação mais externa. Ele serializa todas as transações auditadas até o commit. O lock anterior, `lockForUpdate` na linha de maior `sequencia`, já tinha esse efeito global na prática, e ainda falhava com a tabela vazia. Não vejo regressão funcional.
  - O custo é vazão: transações longas que auditam no início seguram a cadeia inteira. Por exemplo, `desfazer` audita antes dos deletes. Aceitável no volume do EBI.
- **SQLite.** O lock é no-op, então só os testes de concorrência (PG) exercitam esse caminho. Rodei os 12 com `TESTE_PGSQL=1`, todos auditando: copiar, desfazer, vaga e presença em lote. Todos passaram, sem deadlock nem timeout.

### Teste escrito

`backend/tests/Feature/Escalas/CopiarEscalaTest.php`, teste "falha na auditoria escala.copiada desfaz a copia inteira":
- Envolve o `RegistrarEvento` real num decorador que lança `RuntimeException` só para `acao = escala.copiada`. Assim `escala.criada` é gravada de verdade dentro do savepoint de `criar`.
- Espera:
  - resposta 500;
  - nenhuma escala no destino;
  - contagem de `Escala` e `EscalaMembro` igual à de antes;
  - zero eventos `escala.criada`/`escala.copiada`.

Passou. A transação externa de `copiar` desfaz o `criar` aninhado. Pint passou no arquivo.

### Resultados

- `docker compose run --rm app php -d memory_limit=-1 vendor/bin/pest --compact tests/Feature/Escalas/CopiarEscalaTest.php tests/Feature/Escalas/DesfazerEscalaTest.php tests/Feature/Escalas/PendenciasEscalaTest.php tests/Feature/Escalas/EscalaGestaoTest.php`: **83 passed (413 assertions)**, incluindo o teste novo.
- `docker compose run --rm -e TESTE_PGSQL=1 app php -d memory_limit=-1 vendor/bin/pest tests/Concorrencia`: **12 passed (93 assertions)**.
- `docker compose run --rm app vendor/bin/pint --format agent tests/Feature/Escalas/CopiarEscalaTest.php`: passed.

### Achados

Nenhum blocker, nenhum major.

1. **minor: fuso misto nas pendências.** Em `ConsultaPendenciasEscala::pendencias` (linhas 58-59), `$deUtc`/`$ateUtc` vêm da constante `FUSO = 'America/Sao_Paulo'` e alimentam `trocas_a_decidir`, `ofertas_a_escolher` e `confirmacoes_pendentes`. Já `escalas_a_aprovar` e `sessoes_sem_escala` usam `sessoes->listar`, que converte com `igreja.timezone` do EBI.
   - Repro (análise): num EBI com timezone `America/Manaus` (UTC-4), uma sessão em `fim` às 23:30 local cai às 03:30Z do dia seguinte. Ela entra na janela de sessões, mas fica fora de `$ateUtc` (fim do dia em SP é 03:00Z). Assim, uma troca dessa sessão não é contada, embora a sessão seja.
   - Hoje é latente: todas as igrejas usam o fuso de Brasília/SP. Sugestão: derivar a janela UTC por EBI.
2. **minor/informativo: oráculo de existência na cópia.** Um destino de outro EBI responde 422 `sessao_fora_do_ebi`, e um destino inexistente responde 404. Isso revela que o ULID existe em outro território.
   - Está especificado no 02-spec e exige autorização prévia sobre a origem.
   - ULIDs não são enumeráveis na prática. Risco baixo; registrar para decisão de produto.
3. **minor/performance: custo linear em `criar` e no pré-filtro da cópia.**
   - `garantirElegivel` chama `equipe->equipe(...)` (carrega a equipe inteira do EBI) e `vigencias([$usuarioId])` uma vez por membro.
   - O pré-filtro da cópia também consulta vigências por membro.
   - Nas pendências, há avaliador por escala e `intervalos` chama `ebis->dados()` por sessão a aprovar.
   - CP21 aceita custo linear (`consultas - membros == 1`). Com escalas de menos de 20 membros e janela de 30 dias, isso é irrelevante. Não verifiquei com volume real.
4. **minor: corrida entre pré-filtro e revalidação.** Se um membro perde a vigência entre o pré-filtro e o `criar`, a cópia inteira falha com 422 em vez de ignorar só esse membro. É fail-safe, não gera dado inconsistente e a janela é de milissegundos.
5. **minor (preexistente): mojibake** em `GerenciadorEscala::sessaoEditavel` (~linha 514), já apontado.
6. **Produto (já levantado pelo testador):** o recorte de `sessoes_sem_escala` para a coordenadora e a semântica de `ofertas_a_escolher`.

Hipótese refutada: suspeitei de erro de FK ou órfão ao desfazer uma escala com troca de membro substituído. As migrations usam cascade/nullOnDelete, e A1-A7 passam.

### Não verificado

- Suíte completa Pest/vitest, PHPStan, lint, build, `gen:api`, spectral e `route:list` (fora do escopo por instrução).
- Desempenho com volume real.
- Dados de produção com EBI fora do fuso de SP.
- O advisory lock sob carga concorrente alta: só os 12 cenários de concorrência existentes.

Comandos para o usuário rodar a suíte completa:
- `docker compose run --rm app php -d memory_limit=-1 vendor/bin/pest`
- `docker compose run --rm -e TESTE_PGSQL=1 app php -d memory_limit=-1 vendor/bin/pest tests/Concorrencia`
- `cd frontend && npx vitest run`

### Veredito

READY. Não há blockers. Os achados são minor e podem ir para o backlog. Antes do PR, corrigir a nota 7 do dev-notes.
