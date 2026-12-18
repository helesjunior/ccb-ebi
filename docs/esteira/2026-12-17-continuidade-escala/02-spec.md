# 02 — Especificação: continuidade da escala

## 1. Decisão de modelo (recomendada)

Hoje a dona é derivada da equipe: `DonaDaEscala::donaId` lê `equipe.coordenadora_id` via `escala.equipe_id`. Mais leituras fazem o mesmo caminho: `ConsultaEscala::equipeDaEscala` (l.170), `ConsultaVagaEscala` (l.119, 216, 288) e `GerenciadorEscala::equipeValida` (l.612).

| Opção | Como | Prós | Contras |
|---|---|---|---|
| **A (recomendada)** | Nova coluna `escala.dona_id` (NOT NULL), copiada de `equipe.coordenadora_id` na criação. `DonaDaEscala::donaId` passa a ler dela. Transferir equipe = atualiza `equipe.coordenadora_id` e `escala.dona_id` das escalas futuras; assumir condução = atualiza só `escala.dona_id`. | Uma fonte de verdade; um mecanismo serve aos dois itens; preserva a dona histórica das sessões encerradas; `equipe_id` segue imutável. | Duas colunas a manter coerentes (cobertas por teste). |
| B | Coluna `escala.conduzida_por_id` nullable (substituta); `donaId = conduzida_por ?? equipe.coordenadora_id`. | Mudança menor no item 2. | Transferir equipe reescreve a dona de escalas encerradas (histórico se perde); duas regras de leitura. |
| C | Mover a escala para a equipe da substituta (`equipe_id` mutável). | Sem coluna nova. | Exige que a substituta tenha equipe; contradiz ADR-0034 §3; mistura membros de equipe e escala. |

Sem produção: edita-se a migration original `backend/database/migrations/2026_11_20_100002_create_escala_tables.php` (tabela `escala`), como a `equipe_id` obrigatória na 2.20. Sem migração de dados.

## 2. Modelo de dados
- `escala.dona_id` ulid, NOT NULL, `index()`; preenchido por `GerenciadorEscala::criar` com `equipe.coordenadora_id`. `Escala::$fillable` ganha `dona_id`; `EscalaFactory` define `dona_id` como **closure sobre o `equipe_id` resolvido** (a factory escolhe a primeira equipe do EBI ou cria uma, l.30-32 e 51-66): `fn (array $a) => Equipe::whereKey($a['equipe_id'])->value('coordenadora_id')`, nunca um valor fixo.
- **Testes existentes que quebram** (correção da afirmação anterior): os que trocam `equipe.coordenadora_id` **depois** de criar a escala para simular outra dona (`tests/Feature/Escalas/DonaDaEscalaTest.php` ~l.194; cenários de `PendenciasEscalaTest.php` que reaproveitam a equipe) passam a testar outra coisa com o `dona_id` congelado: devem gravar `escala.dona_id` ou criar a escala depois de trocar a equipe. `EquipeSchemaTest.php` ~l.39 faz `DB::table('escala')->insert` e precisa da coluna. Lista no passo 1 do plano.
- Sem tabela nova de histórico: a trilha é o evento de auditoria (e o membro `substituido`).
- Invariante: `escala.dona_id` aponta para coordenadora (papel `coordenadora` ou `coordenadora_chefe` vigente hoje no EBI) no momento da gravação; `equipe.coordenadora_id` = dona das escalas **criadas depois**. A invariante vale mesmo sob concorrência porque `criar` relê a equipe sob trava (§3.2.A).
- `ConsultaEquipe` (l.52) calcula `coordenadora_sem_vinculo` só pelo papel `coordenadora`: passa a aceitar também `coordenadora_chefe`, para que uma chefe que receba a equipe não apareça como "sem vínculo". `GerenciadorEquipe::criar` (l.50-51) continua aceitando só `coordenadora` (não muda).

## 3. Regra de domínio (`DonaDaEscala` e serviço novo)
- `donaId($escalaId)` = `Escala::value('dona_id')`.
- `podeEscolherOferta`, `podeGerir`, `garantirGerir` e `garantirEscolher` seguem iguais (usam `donaId`).
- Novas leituras: `ConsultaEscala::detalheDaEscala` devolve `dona_id`, `dona_nome` e as flags **`pode_transferir_conducao`** e **`pode_assumir_conducao`** (calculadas no backend com o mesmo método de `garantirPodeTransferir`, em modo booleano; o frontend não reproduz a regra); a `equipe` do detalhe mantém `coordenadora_id`/`nome` da equipe. `ConsultaEscala::listarDoEbi` inclui `dona_id` e `dona_nome` no resumo. `ConsultaVagaEscala` usa `escala.dona_id` para `dona_nome`. `ConsultaEquipe` (detalhe e listagem) devolve `pode_transferir` e `pode_assumir`.
  - `pode_assumir_conducao` = o usuário passaria na regra 3.1 passo 1 com destino = ele mesmo, **não é a dona atual**, e a sessão é `prevista`/`aberta`; `pode_transferir_conducao` = passaria com destino livre (dona, chefe, `adm_igreja`) e a sessão é editável. O filtro "vigente na data da sessão" do destino fica para o 422 do servidor (o diálogo avisa isso).
- Serviço novo `TransferenciaDeDona` (contrato `GerirDonaEscala` em `Domain/Escalas/Contracts`, implementação em `Services`), duas operações:

### 3.1 `transferirEscala(escalaId, novaDonaId, ContextoDecisao, autorId)`
Dentro de `TravaEscala::executar` (ordem escala → vaga, ADR-0034 §6):
1. Autorização de quem transfere (**decisão 1: qualquer coordenadora do EBI**). Novo método `DonaDaEscala::garantirPodeTransferir(ContextoDecisao, escalaId, novaDonaId)`, que NÃO reusa `garantirGerir`:
   - o alcance territorial vem **do controller** (`AutorizacaoEscala::garantir`, 404 fora dele) e é passado explicitamente ao método: `garantirPodeTransferir` **não** copia o `$alcanca = true` padrão de `podeGerir`/`garantirGerir`;
   - é permitido se o autor é (a) a dona atual **com** `contexto.papelCodigo ∈ {coordenadora, coordenadora_chefe}` e vínculo vigente hoje nesse papel no EBI da escala (mesmo critério de `podeEscolherOferta`; uma ex-coordenadora que age com outro papel não passa), (b) supervisão (`coordenadora_chefe`/`adm_igreja`) que alcança o território, ou (c) coordenadora com `contexto.papelCodigo ∈ {coordenadora, coordenadora_chefe}` **e** papel vigente hoje do `contexto.usuarioId` **no EBI da escala** (`ConsultarEquipeEbi::papeisVigentesHoje` consultado para esse EBI, não o escopo de atuação); vínculo em outro EBI ou papel diferente no mesmo escopo não abre o caminho; senão `403 nao_e_coordenadora_do_ebi`;
   - no caso (c), sem ser dona nem supervisão, só vale `novaDonaId` = o próprio autor (assumir); outro destino responde `403 so_pode_assumir_para_si`. Dona, chefe e `adm_igreja` indicam qualquer destino válido.
   - a dona ausente não precisa agir. O `403 nao_e_dona_da_escala` deixa de existir neste fluxo (continua em escolher/abrir/cancelar vaga).
2. Sessão `prevista`/`aberta` (reuso do `sessaoEditavel` do `GerenciadorVaga`; extrair para helper compartilhado) senão `409 sessao_em_estado_invalido`.
3. `novaDonaId` ≠ dona atual (`422 nada_a_transferir`); com papel `coordenadora`/`coordenadora_chefe` vigente hoje **e na data da sessão** (`ConsultarEquipeEbi::papeisVigentesHoje` e `AvaliadorEquipe::vigenteEm`) senão `422 coordenadora_invalida`. Situação do destino na escala (três casos):
   - **(a) membro ativo `funcao=coordenadora`:** válido, segue o passo 4(a);
   - **(b) membro ativo `funcao=auxiliar`:** `422 membro_ja_escalado` (decisão 3 do usuário, mantida);
   - **(c) não é membro:** passo 4(c).
4. Tratamento do membro, conforme a situação da **dona antiga** e do **destino** (o `criar` do backend não insere a dona como membro; quem a inclui é o frontend, então todas as variações existem):
   - **4(a) destino já `coordenadora` ativa:** não cria membro. O `EscalaMembro` `coordenadora` da dona antiga (se houver) vira `substituido` (sem `substitui_membro_id`; o membro do destino não é alterado), para não ficarem duas coordenadoras sem necessidade. Auditoria com `membro_criado_id` nulo.
   - **4(c) destino não é membro:** o `EscalaMembro` `coordenadora` ativo da dona antiga (se houver) vira `substituido`; cria-se novo `EscalaMembro` `coordenadora`, `confirmado`, `confirmado_em=now()`, `substitui_membro_id` = anterior (ou nulo se não havia), mesmo padrão do `escolher` (`GerenciadorVaga` l.249-261).
   - **Dona antiga sem membro** (retirada, ou escala criada por outra via): só o efeito acima sem substituição.
   - **Dona antiga como `auxiliar`** (`validarMembros` permite coordenadora como auxiliar; `GerenciadorEquipe::PAPEIS_INCLUIVEIS`): o membro auxiliar **não é alterado** (continua ativo; a escala deixou de ser conduzida por ela, mas ela segue escalada para atuar), e a auditoria marca `dona_antiga_funcao` (`coordenadora`, `auxiliar` ou `ausente`).
   - `TrocaEscala` pendente do membro substituído: `CancelamentoTroca::cancelarPendentes(..., 'dona transferida')`.
5. `escala.dona_id = novaDonaId`. **Aprovação não muda** (decisão 2 do usuário). O status é reavaliado: se `AvaliadorEquipe` não considera mais satisfeita a equipe mínima (ex.: dona antiga como auxiliar e destino vigente só na data, ou outra variação), o retorno a `prevista` usa **a mesma rotina das demais mudanças de membro/função (`salvarAlteracao`)**, com o efeito dela (cancela trocas pendentes e registra a alteração), e não um `forceFill` solto. Caso contrário o status não muda.
6. Vagas e ofertas ficam como estão. A oferta da própria nova dona (se ela se ofereceu como auxiliar) é descartada: `OfertaVagaEscala` pendente de `usuario_id = novaDonaId` vira `descartada` (ela já está na escala).
7. Auditoria `escala.dona_transferida` (recurso `escala`, escopo `ebi:<id>`), `metadados_minimizados`: `escala_id`, `de_usuario_id` (quem era a dona), `para_usuario_id`, **`executada_por_id`** (autor, igual ao ator do evento), **`papel_executor`** (`dona`, `supervisao` ou `coordenadora`), **`autoatribuicao`** (bool: executor = nova dona), `membro_anterior_id` (nulo se não havia), `membro_criado_id` (nulo no caso 4(a)), `dona_antiga_funcao`, `motivo` (enum, abaixo), `status_antes`/`status_depois`. Sem nomes nem texto livre.
8. **Aviso à dona anterior:** sem notificação externa (não há infraestrutura para escalas; E12). A dona anterior e a supervisão enxergam a mudança pela auditoria e pelo campo `dona_nome` da escala; quando executor ≠ dona anterior o evento leva `papel_executor` para a chefe filtrar. Notificar fica no backlog.

### 3.2 `transferirEquipe(equipeId, novaDonaId, ContextoDecisao, autorId)`
Em transação própria, **ordem de trava única em todo o módulo: equipe → escalas por `id` ascendente** (documentar na PHPDoc de `TransferenciaDeDona`, `GerenciadorEscala` e `GerenciadorEquipe`). Passos:
1. Quem (**decisão 1**): mesma regra de 3.1 passo 1 (com as condições (a) a (c) de papel de atuação, vínculo no EBI e alcance) aplicada à equipe: dona da equipe, `coordenadora_chefe`, `adm_igreja` do território, ou qualquer coordenadora vigente hoje no EBI (esta só para si). Estende `PoliticaEquipe` com `garantirPodeTransferir` (alcance territorial vindo do controller, sem `$alcanca = true` padrão); erros `403 nao_e_coordenadora_do_ebi` e `403 so_pode_assumir_para_si` (o `403 nao_e_dona_da_equipe` não se aplica aqui). Na prática, a coordenadora comum só assume equipe se ainda não tiver a sua (senão `409 equipe_existente`). **Ampliação explícita do ADR-0034 §1:** a coordenadora que assume a equipe passa a editar o `equipe_membro` de outra pessoa; registrar no ADR-0037.
2. **Travar a equipe** (`lockForUpdate`) e reler `coordenadora_id`. Alvo: coordenadora vigente hoje no EBI (`422 coordenadora_invalida`), diferente da atual (`422 nada_a_transferir`) e sem equipe no EBI (`409 equipe_existente`, sem fundir equipes). A unique `[ebi_id, coordenadora_id]` é rede de segurança: capturar `UniqueConstraintViolationException` **só** quando casar com `equipe_ebi_id_coordenadora_id_unique` (PostgreSQL) ou `equipe.ebi_id, equipe.coordenadora_id` (SQLite), como o `criar` da escala (l.97-108); qualquer outra violação é relançada (a auditoria da mesma transação leva ids e não pode ser mascarada como `409`).
3. `equipe.coordenadora_id = novaDonaId`.
4. **Seleção sob trava:** só depois de travar a equipe, selecionar as escalas da equipe com `dona_id` = antiga e sessão `prevista`/`aberta` e travá-las com `SELECT ... FOR UPDATE` por `id` ascendente; **reler `dona_id` de cada uma depois da trava** e pular, sem erro, as que já não são da dona antiga (transferência individual concorrente, C3). Para cada escala restante aplicar os passos 3-6 de 3.1 (sem reautorizar nem repetir a regra de sessão), com este tratamento de destino por escala:
   - nova dona **sem vínculo vigente na data da sessão** (vigente hoje, mas o vínculo termina antes de uma sessão futura): a escala **não aborta o lote** e vai para `escalas_ignoradas` com motivo `coordenadora_invalida`;
   - nova dona **auxiliar** ativa da escala: `escalas_ignoradas` com motivo `membro_ja_escalado` (decisão 3);
   - nova dona **já `coordenadora`** da escala: só troca `dona_id` (passo 4(a) de 3.1);
   - escalas ignoradas mantêm a dona antiga até alguém reatribuir por 3.1; encerradas/canceladas guardam a dona histórica.
5. Os membros da equipe (`equipe_membro`) ficam; se a nova dona consta como membro da equipe, é retirada do quadro (a dona não é auxiliar da própria equipe); registrado na auditoria.
6. Auditoria `equipe.dona_transferida` com `equipe_id`, `de`, `para`, `executada_por_id`, `papel_executor`, `autoatribuicao`, `escalas_atualizadas` (ids), `escalas_ignoradas` (id + motivo).
7. Presença (decisão 4): o membro `substituido` não entra no planejado × cumprido (M-06 e `presenca_equipe_pendente` já usam `ativos()`); a presença já registrada fica no histórico e a nova dona entra com `presente` nulo.

#### 3.2.A `GerenciadorEscala::criar` trava a equipe
Hoje `equipeValida` (l.612-631) lê a equipe fora da transação e sem trava; uma transferência concluída entre essa leitura e o `Escala::create` produziria escala com dona antiga que o lote não enxerga. Correção:
- dentro da transação do `criar`, **reler a equipe com `lockForUpdate()`** e tirar dela o `dona_id` (`equipe.coordenadora_id`);
- revalidar ali que a dona está vigente e que, para `coordenadora`, `coordenadora_id === contexto.usuarioId`; senão `422 equipe_invalida`;
- mantém a ordem equipe → escala (a do lote). O `copiar` já envolve `criar` numa transação e herda o efeito;
- registrar na PHPDoc do `GerenciadorEscala` e neste documento que `criar` também trava a equipe.

#### 3.2.B Edição da equipe durante a transferência
`GerenciadorEquipe::incluirMembro` e `retirarMembro` verificam `garantirDona` sem travar a equipe. Nos dois, reler a equipe com `lockForUpdate` dentro da transação e **revalidar `garantirDona`** depois da trava (mesma ordem equipe → escalas), para a dona antiga não incluir membro depois de a equipe ter mudado de dona.


### Motivo
Enum opcional, sem texto livre (privacidade, `metadados_minimizados`): `falta_na_sessao`, `afastamento`, `redistribuicao`, `outro`. Default `outro`.

## 4. Contrato / API (`docs/04-api/openapi.yaml`, depois `npm run gen:api` em `frontend/`)
Todos com `X-Acting-Scope` (já global: componente `X-Acting-Scope`, openapi l.3131) e problem+json.

| Método e rota | Operação (matriz) | Corpo | Resposta |
|---|---|---|---|
| `POST /schedules/{id}/transfer-owner` | `escala.gerenciar` + regra de coordenadora do EBI/dona/supervisão (3.1) | `{coordenadora_id, motivo?}` | 200, detalhe da escala (inclui `dona_id`, `dona_nome`) |
| `POST /equipes/{id}/transfer-owner` | `equipe.gerenciar` + `PoliticaEquipe` | `{coordenadora_id, motivo?}` | 200, `{equipe, escalas_atualizadas: [id], escalas_ignoradas: [{escala_id, motivo}]}` |

Erros: 403 `sem_permissao`; 403 `nao_e_coordenadora_do_ebi`; 403 `so_pode_assumir_para_si`; 404 (EBI fora do território ou inexistente, via `AutorizacaoEscala::garantir`); 409 `sessao_em_estado_invalido`, `equipe_existente`; 422 `coordenadora_invalida`, `membro_ja_escalado`, `nada_a_transferir`, validação do corpo. Corpo validado por `TransferirDonaRequest` (padrão de `CriarEquipeRequest`: `coordenadora_id` required string max 26; `motivo` in enum). As rotas entram nos **grupos de `IdempotenciaMiddleware`** existentes (l.~244 escalas, l.~230 equipes); a operação da matriz é verificada no controller (`AutorizacaoEscala`/`garantirGerenciar`), sem middleware `can:`. O frontend envia o cabeçalho de idempotência como nas demais mutações de escala.
Campos novos (todos no openapi): `dona_id`, `dona_nome`, `pode_transferir_conducao`, `pode_assumir_conducao` no detalhe da escala; `dona_id`, `dona_nome` no resumo da listagem de escalas; `pode_transferir`, `pode_assumir` no detalhe e na listagem de equipes; `dona_nome` já existe no cartão de vaga. O seletor de destino continua vindo de `GET /ebis/{id}/team` (sem permissão extra, `routes/api.php` l.223). Sem remoção de campo: retrocompatível.

## 5. Segurança e autorização
- Matriz: nenhuma operação nova (reusa `escala.gerenciar` e `equipe.gerenciar`); a regra fina é de serviço, como em `DonaDaEscala`/`PoliticaEquipe`. Auxiliar não tem `escala.gerenciar` (403 antes do serviço). `super_admin` não transfere (não tem as operações).
- **Risco da decisão 1:** a dona pode perder a escala sem consentir, por qualquer coordenadora do EBI (inclusive auto-atribuição). Contras aceitos pelo usuário; mitigação: (i) escopo territorial e vigência do EBI inalterados (só quem coordena hoje o mesmo EBI); (ii) destino vigente na data da sessão; (iii) sessão só `prevista`/`aberta`; (iv) auditoria com executor, dona anterior e `autoatribuicao`; (v) a dona anterior ou a chefe podem reverter transferindo de volta; (vi) aviso externo no backlog (E12). Sugestão de revisão futura: limite de frequência, se houver abuso.
- Território: controller usa `AutorizacaoEscala::garantir($request, op, $ebiId)` com o EBI da escala/equipe (404 fora do território); supervisão só vale se `$alcanca` (como `podeGerir`).
- Nova dona só pode ser coordenadora vigente no mesmo EBI: impede entregar a escala a quem não é da coordenação.
- Privacidade: a lista de quem se ofereceu continua só da dona; ao mudar a dona, os nomes das ofertas passam a ser visíveis à nova dona e deixam de ser à antiga (efeito desejado, a antiga perde `podeEscolherOferta` e a projeção `Gestao` pela mesma regra de `ConsultaEscala` l.113/161; se a antiga é supervisão continua vendo, como hoje).
- Auditoria sem nomes nem texto livre.
- Concorrência: escala via `TravaEscala`; transferir × escolher oferta na mesma escala serializa pela trava (escolher revalida `garantirEscolher` dentro da trava); equipe: ordem equipe → escalas por id, documentada nas classes; `criar` trava a equipe (§3.2.A); `incluirMembro`/`retirarMembro` travam a equipe (§3.2.B). Duas coordenadoras assumindo a mesma escala em sequência: ambas recebem 200 (a segunda, ao revalidar sob trava, encontra a primeira como dona e assume de novo); "ping-pong" aceito, visível pela auditoria, e registrado no ADR-0037.
- Condições explícitas de cada caminho (item 1 de 3.1): (a) dona = papel de atuação de coordenação + vínculo vigente (não basta ter sido dona); (b) supervisão = papel de atuação `coordenadora_chefe`/`adm_igreja` com alcance territorial; (c) coordenadora = papel de atuação de coordenação + papel vigente hoje no EBI da escala/equipe. O alcance vem sempre do controller.

## 6. Impacto nos módulos
- `DonaDaEscala`, `GerenciadorEscala::criar` (grava `dona_id`), `ConsultaEscala` (flags e `dona_*`), `ConsultaEquipe` (flags e `coordenadora_sem_vinculo`), `GerenciadorEquipe` (travas), `ConsultaVagaEscala`, `ConsultaPendenciasEscala` (sem mudança de código: usa `podeEscolherOferta`; `coordenaEquipeVigenteHoje` continua por `equipe`).
- `GerenciadorEscala::copiar` (`copiarEscala`, ADR-0035): hoje autoriza pela origem (`garantirGerir($escalaOrigemId)`) e cria com `criar(..., origem->equipe_id)`. Com `donaId` lendo `escala.dona_id` isso regride depois de transferir. Regra nova:
  - **Autorização pela equipe da origem:** pode copiar quem é a dona atual da equipe (`PoliticaEquipe::ehDona`) ou a supervisão que alcança o território. (A) Depois de `transferirEquipe`, a nova dona da equipe copia o histórico encerrado (que mantém a dona histórica) sem receber `403`. (B) A coordenadora que assumiu só a escala (não é dona da equipe) **não** copia: `403 nao_e_dona_da_escala`, de forma coerente com o que o frontend (`filtraCandidatas`, filtrada por `equipe_id`) já mostra.
  - **(C) Membro `coordenadora` da cópia:** a cópia nasce com `dona_id` = dona da equipe e **não leva o membro `coordenadora` da origem quando ele difere da dona da equipe** (ex.: substituta que assumiu só aquela escala): o membro `coordenadora` da cópia é a dona da equipe. Assim não há dona que não está na escala nem coordenadora que não conduz. Demais membros seguem a regra atual de cópia.
  - Casos A17a/b/c no plano de testes; registrar no ADR-0037.
- `GerenciadorVaga::abrir` (`dona_sem_vinculo`) e as checagens de "dona já escalada" (l.143, 243) seguem corretas pois leem `donaId`.
- Frontend: `Escalas.tsx` e `escalas/CartaoDaEscala.tsx`, `EquipesEscala.tsx`, `src/api/escalas.ts`, `schema.d.ts` (gerado).
- Docs a atualizar na implementação: ADR novo (0037, "Continuidade da escala"; emenda ADR-0034 §3 e backlog), `docs/CHANGELOG.md` (versão 2.25), `docs/04-api/openapi.yaml`, `docs/04-api/endpoints.md`, `docs/05-seguranca-e-privacidade/matriz-de-autorizacao.md`, `docs/01-requisitos/funcionais/RF-07-escalas.md`.

## 7. Compatibilidade
Sem produção: coluna NOT NULL via migration editada exige `migrate:fresh` (padrão do projeto). API só ganha rotas e campos. `equipe_id` imutável preservado; `GET /ebis/{id}/team` e demais rotas intactas.

## 8. Perguntas abertas
As do usuário estão resolvidas (ver fim de `03-plan.md`). Premissas do arquiteto na revisão 1, a confirmar (não bloqueiam): (i) cópia não leva a coordenadora da origem quando difere da dona da equipe (§6 C); (ii) autorização de cópia pela equipe (§6); (iii) caso 4(a): membro da dona antiga vira `substituido` sem apontar para o do destino; (iv) `ConsultaEquipe` passa a aceitar `coordenadora_chefe` como vínculo da dona da equipe.
