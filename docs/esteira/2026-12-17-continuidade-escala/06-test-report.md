# Relatório de testes: continuidade da escala (ADR-0037)

## Testes escritos

Backend (Pest):
- `backend/tests/Feature/Escalas/TransferirDonaEscalaTest.php` (série A, 18 testes)
- `backend/tests/Feature/Escalas/TransferirEquipeTest.php` (série B, 11 testes)
- `backend/tests/Concorrencia/TransferirDonaConcorrenciaTest.php` (série C, 4 testes, PostgreSQL)
- Suporte de teste alterado: `backend/tests/Concorrencia/bin/executar.php` (ações `transferir` e `transferir_equipe`) e `backend/tests/Concorrencia/Suporte.php` (`pessoa()` passou a `public`).

Frontend (Vitest):
- `frontend/src/pages/Escalas.test.tsx` (+5 testes)
- `frontend/src/pages/EquipesEscala.test.tsx` (+4 testes)

## Comandos e resultados

| Comando | Resultado |
|---|---|
| `docker exec ebi-dev-app-1 sh -c "cd /app && php artisan test --compact tests/Feature/Escalas/TransferirDonaEscalaTest.php tests/Feature/Escalas/TransferirEquipeTest.php"` | 29 passaram (106 asserções) |
| `docker exec -e TESTE_PGSQL=1 ebi-dev-app-1 sh -c "cd /app && php artisan test --compact tests/Concorrencia/TransferirDonaConcorrenciaTest.php"` | 4 passaram (32 asserções), 3 execuções seguidas estáveis |
| mesmo comando com `DesfazerEscalaConcorrenciaTest.php` e `CopiarEscalaConcorrenciaTest.php` | 9 passaram (regressão do suporte alterado) |
| `php artisan test --compact tests/Feature/Escalas/DonaDaEscalaTest.php tests/Feature/Escalas/CopiarEscalaTest.php tests/Feature/Relatorios/CoberturaEscalaTest.php` | 54 passaram (253 asserções) |
| `npx vitest run src/pages/Escalas.test.tsx src/pages/EquipesEscala.test.tsx` | 2 arquivos, 42 testes passaram |
| `npm run lint` | 0 erros (18 avisos antigos, fora dos arquivos novos) |
| `npx tsc -b` | limpo |

Falhas: nenhuma na versão final. Durante a escrita, 2 asserções da série C estavam erradas (eram expectativas minhas, não bugs): a perdedora da corrida de dois transferir recebe `so_pode_assumir_para_si` (a antiga dona deixou de ser dona), e no par transferir x desfazer, se a transferência vence, o desfazer recebe `nao_e_dona_da_escala` e a escala permanece. Ajustadas para refletir a regra.

Não executado: `tests/Feature/Escalas` inteiro (excedeu 10 minutos no container; rodei só os arquivos afetados) e a suíte completa (proibida). Comando sugerido para o usuário: `docker exec ebi-dev-app-1 sh -c "cd /app && php artisan test --compact tests/Feature/Escalas"` em segundo plano. Não executado: MinhasEscalas.test.tsx e `vite build`.

## Observações sobre o plano

- A13: coordenadora de outro EBI recebe 404 (isolamento por ocultação), não 403; teste afirma 404.
- Variantes do plano (1b/1c/6b/10a/13a-13e/17a-c, B4a-d) foram agrupadas em testes únicos, sem cobrir cada subvariante isoladamente.
- Série C cobre: dois transferir na mesma escala para donas diferentes, transferir x escolher oferta, transferir x desfazer, transferir equipe x transferir escala. Invariantes verificados: sem erro de banco/deadlock, uma única dona e uma única coordenadora ativa, eventos de auditoria batendo com os `ok`, sem órfãos.

## Bugs encontrados

Nenhum bug de produção.

## COMPLEX (para o super-testador)

1. Concorrência: cenários adicionais não cobertos (transferir equipe x desfazer; transferir equipe x equipe; ordem de locks equipe -> escalas -> vaga sob carga; repetição com mais iterações para detectar flakiness).
2. Autorização e isolamento: tentativas de bypass (coordenadora de outro EBI, escopo de ebi diferente no token, `alcanca` falso, Idempotency-Key reaproveitada com corpo diferente).
3. Auditoria e privacidade: conteúdo de `metadados_minimizados` e ausência de texto livre no motivo.
4. Multi-serviço: transferência de equipe com escalas em estados mistos (`escalas_ignoradas`) e membro da nova dona já escalado.

NEEDS_SUPER_TESTADOR: yes

## Super-testador

### Testes escritos

**`backend/tests/Concorrencia/TransferirDonaSuperConcorrenciaTest.php`**

- 8 corridas reais no PostgreSQL, cada uma `->repeat(3)`, o que dá 24 execuções. Todas usam `Suporte::semErro` (sem 500 nem deadlock) e `Suporte::semOrfaos`.

| # | Corrida | Invariante verificado |
|---|---|---|
| 1 | transferir equipe × desfazer | b ∈ {ok, `nao_e_dona_da_escala`}; a escala existe se e só se o desfazer perdeu; 1 evento `equipe.dona_transferida` |
| 2 | transferir equipe × transferir equipe | uma vence e a outra recebe `so_pode_assumir_para_si` |
| 3 | duas equipes → mesma nova dona | uma vence e a outra recebe 409 `equipe_existente`; a unique vira 409, não 500 |
| 4 | transferir × escolher (nova dona com oferta pendente) | oferta ACEITA ou DESCARTADA, coerente com a dona final |
| 5 | transferir × decidir troca (ator chefe) | nova dona com exatamente 1 membro ativo |
| 6 | transferir × retirar | coerência entre dona e membros |
| 7 | transferir × criar (outra sessão) | todas as escalas da equipe com a nova dona |
| 8 | transferir × copiar | todas as escalas da equipe com a nova dona |

Cada corrida exercita a ordem de travas equipe → escalas → vaga: nas 24 execuções não houve deadlock nem 500.

**`backend/tests/Feature/Escalas/TransferirDonaAdversarialTest.php`** (SQLite, 9 testes)

| Teste | Cenário | Resultado esperado |
|---|---|---|
| SA1 | coordenadora e chefe de outro EBI, na equipe e na escala | 404; nada muda; 0 eventos |
| SA2 | destino inválido: coordenadora de outro EBI, vínculo encerrado ontem, ULID inexistente, `' OR 1=1 --` | 422 `coordenadora_invalida`; sem 500 |
| SA3 | coordenadora em dois EBIs atuando com `X-Acting-Scope` do EBI B contra recursos do EBI A | 404 e nada muda; o controle com escopo do EBI A dá 200 |
| SA4 | `X-Acting-Scope` forjado (coordenadora alegando ser `coordenadora_chefe`) | 403 do resolvedor de contexto |
| SA4 | token de desafio `mfa:pendente` | 403 `mfa_pendente` |
| SA5 | serviço direto com `alcanca=false` | chefe do EBI → `so_pode_assumir_para_si`; `adm_igreja` → `nao_e_coordenadora_do_ebi`; chefe de outro EBI com contexto forjado → `nao_e_coordenadora_do_ebi`; vale para equipe e escala; nada muda |
| SA6 | Idempotency-Key reaproveitada com outro `coordenadora_id` | replay silencioso da 1ª resposta; 1 evento (ver achado 1) |
| SA7 | motivo em texto livre | 422 `motivo`, sem evento |
| SA7 | motivo em array | 422 `motivo`, sem evento |
| SA7 | motivo omitido | grava `outro` |
| SA7 | serviço chamado com texto livre | normaliza para `outro` |
| SA8 | `metadados_minimizados` dos dois eventos | conjunto fechado de chaves; sem `nome` nem `email_normalizado` de nenhuma envolvida |
| SA8 | autoria | `executada_por_id` e `ator_id` = usuário autenticado; `papel_executor=supervisao` |
| SA8 | chaves forjadas no corpo (`dona_id`, `executada_por_id`, `ator_id`, `papel_executor`, `autoatribuicao`) | ignoradas; o id da intrusa não aparece na auditoria |
| SA9 | equipe com escalas em estados mistos | ver detalhe abaixo |

Detalhe do SA9. As escalas são: prevista, aberta, encerrada, cancelada, uma com a nova dona como auxiliar e uma com a nova dona já coordenadora.
- `escalas_atualizadas` = prevista, aberta e já-coordenadora. Esta última sem membro duplicado e com `membro_criado_id` null.
- `escalas_ignoradas` = só a escala da auxiliar, com `membro_ja_escalado`.
- Encerrada e cancelada mantêm a dona, e a coordenadora antiga não fica substituída.
- O `EquipeMembro` da nova dona é removido (`removeu_membro=true`).
- `autoatribuicao=true`; 3 eventos `escala.dona_transferida`.

### Comandos e resultados

```
docker exec ebi-dev-app-1 sh -c "cd /app && php artisan test --compact tests/Feature/Escalas/TransferirDonaAdversarialTest.php"
  -> Tests: 9 passed (105 assertions), 30.5s (2 execuções, ambas verdes)

docker exec -e TESTE_PGSQL=1 ebi-dev-app-1 sh -c "cd /app && php artisan test --compact tests/Concorrencia/TransferirDonaSuperConcorrenciaTest.php"
  -> Tests: 24 passed (222 assertions), 231.9s

docker exec ebi-dev-app-1 sh -c "cd /app && vendor/bin/pint --format agent tests/Concorrencia/TransferirDonaSuperConcorrenciaTest.php tests/Feature/Escalas/TransferirDonaAdversarialTest.php"
  -> passed
```

A 1ª execução da concorrência teve 3 falhas (corrida 5). O defeito estava no teste: o harness acionava `decidir` com a dona, e a produção responde `aprovador_invalido`, como deve. Mudei o ator para a chefe, e o arquivo passou inteiro na execução acima.

### Achados

1. **minor** (global, anterior a esta feature): reaproveitar uma `Idempotency-Key` com outro corpo faz replay silencioso da 1ª resposta.
   - Causa: `app/Support/Idempotencia.php` monta a chave com `sha1(usuario|método|path|valor)`, sem hash do corpo, então o conflito não é detectado.
   - Repro: teste SA6. A chefe envia `coordenadora_id=A` com a chave K e recebe 200. Envia `coordenadora_id=B` com a mesma K e recebe 200 com a resposta de A, sem executar nada. Não há efeito indevido nos dados.
   - Sugestão: guardar o hash do corpo e responder 422/409 `idempotency_key_reutilizada` quando ele divergir.
2. **minor** (global, por leitura de código; não testado via HTTP concorrente): `Idempotencia` não tem trava e grava qualquer status por 24 h.
   - Duas requisições simultâneas com a mesma chave executam as duas. Na transferência a segunda falha por regra (`nada_a_transferir` ou `so_pode_assumir_para_si`), então não há efeito duplo.
   - Respostas 4xx também ficam gravadas: depois de corrigir a causa, repetir com a mesma chave devolve o erro antigo por 24 h.
3. **minor** (UX/doc): escalas da equipe com sessão encerrada ou cancelada são puladas sem aparecer em `escalas_ignoradas`. Comportamento coerente com a regra (sessão não editável), mas a resposta não informa o pulo. Fica documentado pelo SA9.

Nenhum blocker ou major. Não houve bypass de autorização, vazamento entre EBIs, texto livre ou dado pessoal na auditoria, deadlock, 500 ou estado incoerente após as corridas.

### Não verificado

- Frontend (diálogo de transferência e alerta de ignoradas): fora do escopo deste estágio.
- Carga e volume realistas (equipe com dezenas de escalas, muitas requisições em paralelo): só pares de requisições concorrentes, 3 repetições cada.
- Troca pendente em que a nova dona é a substituta, via HTTP: coberto apenas indiretamente pela corrida 5.
- Corrida real com a mesma `Idempotency-Key` (achado 2): só leitura de código.

### Suíte completa (para o usuário rodar)

```
docker exec ebi-dev-app-1 sh -c "cd /app && php artisan test --compact"
docker exec -e TESTE_PGSQL=1 ebi-dev-app-1 sh -c "cd /app && php artisan test --compact tests/Concorrencia"
```

READY
