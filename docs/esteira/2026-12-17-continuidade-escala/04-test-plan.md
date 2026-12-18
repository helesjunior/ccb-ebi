# 04 — Plano de testes: continuidade da escala

Backend em Pest (`backend/`), frontend em Vitest. Concorrência real só com PostgreSQL (`TESTE_PGSQL=1`, `tests/Concorrencia`; SQLite ignora `lockForUpdate`).

## Comandos
```
cd backend
php artisan test --compact tests/Feature/Escalas/TransferirDonaEscalaTest.php
php artisan test --compact tests/Feature/Escalas/TransferirEquipeTest.php
php artisan test --compact tests/Feature/Escalas tests/Feature/Relatorios/CoberturaEscalaTest.php
TESTE_PGSQL=1 php artisan test --compact tests/Concorrencia/TransferirDonaConcorrenciaTest.php
vendor/bin/pint --dirty --format agent
cd ../frontend && npm run gen:api && npx vitest run src/pages/Escalas.test.tsx src/pages/EquipesEscala.test.tsx
npm run lint
npm run build
```
(`lint` = `oxlint`; `build` = `tsc -b && vite build`, conforme `frontend/package.json`.)

## A. Escala (`TransferirDonaEscalaTest`, feature)
| # | Caso | Esperado |
|---|---|---|
| 1 | Chefe transfere a escala `aberta`/`prevista` a coordenadora vigente | 200; `dona_id` novo; antigo membro `substituido`, novo `coordenadora` `confirmado` com `substitui_membro_id`; evento `escala.dona_transferida` com de/para |
| 1b | Dona antiga **sem membro** na escala (retirada) | 200; só cria o novo `coordenadora`; `membro_anterior_id` nulo; nenhum outro membro alterado |
| 1c | Dona antiga é membro **auxiliar** | 200; o auxiliar continua ativo e inalterado; novo `coordenadora` criado; auditoria `dona_antiga_funcao=auxiliar` |
| 2 | `adm_igreja` transfere (sem chefe vigente) | 200 |
| 3 | A dona atual transfere a própria escala | 200 |
| 4 | Nova dona escolhe oferta; antiga e chefe tentam escolher | nova 200; antiga e chefe `403 nao_e_dona_da_escala` |
| 5 | Vaga aberta antes da transferência segue aberta; `abrir` com nova dona funciona; dona antiga sem vínculo não gera `409 dona_sem_vinculo` | ok |
| 6 | Escala aprovada antes | continua `aprovada`, `aprovado_por` e `aprovado_em` intactos, equipe mínima satisfeita |
| 6b | Equipe mínima deixa de ser satisfeita após a transferência | escala volta a `prevista` pela rotina `salvarAlteracao` (trocas pendentes canceladas, alteração registrada); `aprovado_*` conforme essa rotina |
| 7 | Troca pendente do membro antigo | cancelada com motivo; outras trocas intactas |
| 8 | Sessão `encerrada`/`cancelada` | `409 sessao_em_estado_invalido`, nada gravado |
| 9 | Destino sem vínculo de coordenação / auxiliar / vínculo vencido | `422 coordenadora_invalida` |
| 10 | Destino é **auxiliar** ativa da escala | `422 membro_ja_escalado`, nada gravado |
| 10a | Destino já é membro `coordenadora` ativa da mesma escala (ex.: a outra coordenadora assume porque a dona faltou) | 200; só `dona_id` muda; membro da dona antiga `substituido`; nenhum membro criado (`membro_criado_id` nulo); uma só coordenadora ativa |
| 11 | Destino = dona atual | `422 nada_a_transferir` |
| 12 | Oferta pendente da própria nova dona | vira `descartada` |
| 13 | Auxiliar | `403 sem_permissao` |
| 13a | Coordenadora vigente do EBI, que não é dona, assume para si (auto-atribuição), inclusive com a dona ausente e a chefe vigente | 200; `dona_id` = ela; auditoria com `executada_por_id` = ela, `de_usuario_id` = dona anterior, `autoatribuicao` true, `papel_executor` `coordenadora` |
| 13b | Coordenadora comum indica terceira como destino | `403 so_pode_assumir_para_si`, nada gravado |
| 13c | Coordenadora com vínculo vencido/sem vínculo de coordenação no EBI (ou de outro EBI) tenta assumir | `403 nao_e_coordenadora_do_ebi` / 404 por território |
| 13d | Chefe recebe a escala de colega (destino = chefe) e `adm_igreja` indica qualquer coordenadora | 200 |
| 13e | Matriz de papéis × destino (dona, chefe, adm_igreja, coordenadora comum, auxiliar) e as condições de cada caminho: (i) papel de atuação que não é de coordenação (dona ou coordenadora agindo com outro papel); (ii) vínculo de coordenadora em **outro** EBI; (iii) dona sem vínculo vigente (ex-coordenadora); (iv) papel diferente no mesmo escopo | cada combinação com o código esperado (`403 nao_e_coordenadora_do_ebi` nos casos i-iv; nada gravado) |
| 14 | Chefe de outro EBI/território | 404 sem revelar existência |
| 15 | `X-Acting-Scope` de outro escopo (ex.: igreja sem alcance) | 404/403 conforme `AutorizacaoEscala` |
| 16 | Detalhe da escala devolve `dona_id`, `dona_nome`; antiga perde `pode_escolher_oferta`; nova ganha. Flags `pode_transferir_conducao`/`pode_assumir_conducao` por papel: dona, chefe, `adm_igreja`, coordenadora do EBI não dona, coordenadora de outro EBI, auxiliar; falsas com sessão encerrada/cancelada | ok; projeção de vaga `Gestao` só para a nova (ofertas com nome); flags coerentes com a regra 3.1 |
| 17a | Depois de `transferirEquipe`, a **nova dona da equipe** copia uma escala encerrada (dona histórica) da equipe | 200; sem `403` |
| 17b | Coordenadora que assumiu só uma escala (não é dona da equipe) tenta copiá-la | `403 nao_e_dona_da_escala`, nada criado |
| 17c | Copiar escala cuja coordenadora ativa é a substituta que assumiu | cópia com `dona_id` = dona da equipe e membro `coordenadora` = dona da equipe; a substituta não é copiada como coordenadora |
| 18 | Presença/M-06: `ConsultaCoberturaEscala` não conta membro `substituido` | M-06 coerente |
| 19 | Auditoria: ator, escopo `ebi:<id>`, `executada_por_id`, `de_usuario_id`, `para_usuario_id`, `papel_executor`, `autoatribuicao`; sem nome nem texto livre | ok |
| 20 | Aprovação mantida em qualquer executor; membro substituído com presença registrada fora do planejado × cumprido | `aprovada` intacta; M-06 sem o substituído |
| 21 | Reversão: a antiga (agora coordenadora comum) retoma assumindo para si | 200; auditoria registra as duas |

## B. Equipe (`TransferirEquipeTest`)
| # | Caso | Esperado |
|---|---|---|
| 1 | Dona/chefe/adm_igreja transfere a equipe; inclui alvo que é `coordenadora_chefe` | `equipe.coordenadora_id` novo; escalas futuras com `dona_id` novo; encerradas/canceladas mantêm a dona; `escalas_atualizadas` correta; com alvo chefe, `ConsultaEquipe` não marca `coordenadora_sem_vinculo` |
| 2 | Destino já tem equipe no EBI | `409 equipe_existente`, nada gravado |
| 3 | Destino é auxiliar da equipe de origem | sai de `equipe_membro`; registrado |
| 4 | Destino já **auxiliar** numa escala futura | escala em `escalas_ignoradas` (`membro_ja_escalado`); demais aplicadas; antiga dona permanece dona dessa |
| 4a | Destino já `coordenadora` numa escala futura | escala atualizada só com `dona_id` (sem membro novo); não está em `escalas_ignoradas` |
| 4b | Destino vigente hoje, mas o vínculo termina antes de uma sessão futura | essa escala em `escalas_ignoradas` (`coordenadora_invalida`); o lote não aborta; demais aplicadas |
| 4c | Violação de unique de outra restrição durante a transação | não vira `409 equipe_existente` (relançada); só a unique da equipe é traduzida |
| 4d | Edição da equipe: `incluirMembro`/`retirarMembro` pela dona antiga depois da transferência | `403`/recusado após a trava (revalidação de `garantirDona`) |
| 5 | Nova escala depois da transferência | `dona_id` = nova |
| 6 | Auxiliar / coordenadora sem vínculo vigente no EBI / outro território | `403 sem_permissao` / `403 nao_e_coordenadora_do_ebi` / 404 |
| 6a | Coordenadora vigente sem equipe assume a equipe de colega (para si); com equipe própria; indicando terceira | 200 / `409 equipe_existente` / `403 so_pode_assumir_para_si` |
| 6b | Auditoria `equipe.dona_transferida` com executor, dona anterior, `autoatribuicao`, `escalas_atualizadas`, `escalas_ignoradas` | ok |
| 7 | Destino inválido ou igual à atual | `422 coordenadora_invalida` / `422 nada_a_transferir` |
| 8 | Flags de equipe `pode_transferir`/`pode_assumir` (detalhe e listagem) por papel: dona, chefe, `adm_igreja`, coordenadora sem equipe, coordenadora com equipe, auxiliar | coerentes com a regra 3.2 passo 1 |
| 9 | `criar` escala após a transferência da equipe, e `criar` com coordenadora cujo `coordenadora_id` ≠ `usuarioId` | `dona_id` = nova; o segundo `422 equipe_invalida` |

## C. Concorrência (complexo, `super-testador`)
Em `tests/Concorrencia` (padrão `VagaConcorrenciaTest`, `Suporte.php`), PostgreSQL com processos paralelos:
1. Transferir × escolher oferta na mesma escala: um só efeito consistente (a escolha pela antiga falha `403` ou conclui antes da transferência; nunca dois `coordenadora` ativos).
2. Transferir equipe × criar escala da equipe: determinístico por causa da releitura da equipe sob trava no `criar` (spec §3.2.A): toda escala fica com `dona_id` = dona da equipe no commit; ou `criar` espera e nasce com a nova dona, ou nasce antes e o lote a enxerga.
3. Transferir equipe × transferir escala individual: sem deadlock (`40P01`), valida a ordem equipe → escalas por id; reforço: a individual muda a dona entre a seleção e a trava do lote, e o lote **pula** a escala (releitura de `dona_id`) sem sobrescrever a transferência válida.
4. Duas transferências para a mesma destinatária: uma vence; a outra `409/422`, sem unique violada crua.
5. Duas coordenadoras assumindo a mesma escala em sequência/ao mesmo tempo: as duas chamadas retornam 200 (a segunda, ao revalidar sob trava, encontra a primeira como dona e assume de novo); ao final `dona_id` = a segunda, exatamente um membro `coordenadora` ativo e duas auditorias.
6. Transferir equipe × `incluirMembro`/`retirarMembro` da dona antiga: a edição revalida `garantirDona` sob trava e não desfaz o passo 5 da transferência.
Por que complexo: SQLite não serializa; só PostgreSQL com processos reais revela deadlock e corridas.

## D. Frontend (Vitest)
- Visibilidade dos botões vem **só das flags do backend** (mock de `pode_transferir_conducao`/`pode_assumir_conducao` e `pode_transferir`/`pode_assumir`); o teste não recalcula papéis no front.
- Escalas: listagem exibe a dona (`dona_nome`); após assumir, a escala aparece como conduzida por ela.
- Escalas: botão "Assumir a condução" quando `pode_assumir_conducao` (sem seletor, envia a si mesma); ausente quando falsa.
- Escalas: botão "Passar a condução" quando `pode_transferir_conducao`; diálogo avisa que a vigência na data da sessão é validada pelo servidor; seletor lista só coordenadoras (exclui a dona atual); confirmar chama a API, recarrega o detalhe e a lista; erro 422 mostra o problema e mantém o diálogo; dona exibida.
- Escalas: `pode_escolher_oferta` passa a refletir a nova dona após recarregar.
- EquipesEscala: "Transferir equipe"/"Assumir equipe" conforme `pode_transferir`/`pode_assumir`; mostra `escalas_ignoradas`; `409 equipe_existente` exibido.
- `npm run gen:api` não deixa diff pendente em `schema.d.ts` além do esperado.

## E. Regressão
`tests/Feature/Escalas` inteiro, `tests/Feature/Relatorios/CoberturaEscalaTest.php`, concorrência existente com `TESTE_PGSQL=1`, `Escalas.test.tsx`, `MinhasEscalas.test.tsx`, `EquipesEscala.test.tsx`.
