# ADR-0037 — Continuidade da escala: transferir a condução (backlog (a) e (c) do ADR-0034)

**Status:** aceito · **Data:** 17/12/2026 · **Aprovado por:** Heles Júnior · **Resolve:** backlog (a) e (c) do [ADR-0034](ADR-0034-equipes-da-coordenadora-e-vaga-de-escala.md) (RF-07) · **Emenda:** [ADR-0034](ADR-0034-equipes-da-coordenadora-e-vaga-de-escala.md) (§1, §3 e backlog) · **Relaciona:** ADR-0010, ADR-0033, ADR-0035

## Contexto
A escala pertence à equipe da coordenadora: a dona é lida de `equipe.coordenadora_id` (ADR-0034 §2) e `escala.equipe_id` é imutável (ADR-0034 §3). Isso deixou dois furos no dia a dia, já registrados no backlog do ADR-0034:

- **(a) A coordenadora falta com a sessão aberta.** A dona continua quem é; abrir vaga esbarra em `409 dona_sem_vinculo` e escolher a oferta fica travado. Não havia caminho para "quem assume a escala".
- **(c) Transferir a dona.** Mudar de equipe/coordenadora no meio exigia decidir o que acontece com vagas, ofertas e aprovação.

A 2.23 fechou desfazer e copiar escala (ADR-0035), mas copiar autoriza pela escala de origem (`garantirGerir` lê a dona): sem uma dona própria da escala, uma substituição no meio do caminho regride a autorização da cópia.

## Decisão

### 1. A escala passa a ter dona própria, espelhada da equipe na criação
- Coluna nova `escala.dona_id` (**NOT NULL**, FK para `usuarios`), gravada por `GerenciadorEscala::criar` a partir de `equipe.coordenadora_id`, lida sob trava da equipe (§4).
- `DonaDaEscala` passa a ler `escala.dona_id` (não mais a equipe): `podeEscolherOferta`, `podeGerir`, `garantirGerir`, a projeção de gestão do cartão da vaga, as pendências e o `dona_sem_vinculo` de abrir vaga seguem a mesma regra, agora por escala.
- A dona é **histórica**: escala encerrada ou cancelada guarda quem a conduzia, mesmo que a equipe mude depois. Só `prevista`/`aberta` aceitam transferência.
- Sem produção: a coluna entra na migration existente de escalas e exige `migrate:fresh` (padrão do projeto).

### 2. Dois endpoints, um corpo e nenhuma operação nova na matriz
| Método e rota | Operação | Corpo | Resposta |
|---|---|---|---|
| `POST /schedules/{id}/transfer-owner` | `escala.gerenciar` + regra de §3 | `{coordenadora_id, motivo?}` | `200` com o detalhe da escala (`dona_id`, `dona_nome` e flags) |
| `POST /equipes/{id}/transfer-owner` | `equipe.gerenciar` + `PoliticaEquipe` | `{coordenadora_id, motivo?}` | `200` com `{equipe, escalas_atualizadas: [id], escalas_ignoradas: [{escala_id, motivo}]}` |

- As rotas ficam nos grupos de idempotência já existentes (`schedules.*` e `equipes.*`), com os nomes `schedules.transfer-owner` e `equipes.transfer-owner`. A operação da matriz é checada no controller (`AutorizacaoEscala::garantir`/`garantirGerenciar`), sem middleware `can:` novo.
- Corpo por `TransferirDonaRequest`: `coordenadora_id` obrigatório (string, máx. 26) e `motivo` opcional no enum `falta_na_sessao`, `afastamento`, `redistribuicao`, `outro` (padrão `outro`). Sem texto livre — os metadados de auditoria são minimizados.
- Erros: `403 sem_permissao`, `403 nao_e_coordenadora_do_ebi`, `403 so_pode_assumir_para_si`; `404` fora do território (via `AutorizacaoEscala`); `409 sessao_em_estado_invalido`, `409 equipe_existente`; `422 nada_a_transferir`, `422 coordenadora_invalida`, `422 membro_ja_escalado` e validação do corpo.

### 3. Quem transfere: a dona, a supervisão e qualquer coordenadora do EBI (só para si)
Três condições explícitas, sem reaproveitar o `$alcanca = true` padrão de `podeGerir`:
- **(a) Dona atual** com papel de atuação `coordenadora`/`coordenadora_chefe` **e** vínculo vigente hoje nesse papel no EBI da escala (o mesmo critério de escolher oferta; uma ex-coordenadora atuando com outro papel não passa).
- **(b) Supervisão** (`coordenadora_chefe`/`adm_igreja`) que alcança o território, com o alcance vindo do controller (`AutorizacaoEscala::alcanca`).
- **(c) Qualquer coordenadora vigente hoje no EBI** (papel consultado no EBI da escala, não o escopo de atuação). Neste caminho o destino só pode ser ela mesma (`so_pode_assumir_para_si`); dona e supervisão indicam qualquer destino válido.

**Risco aceito (decisão do usuário):** qualquer coordenadora do EBI pode tirar a escala de uma colega sem a autorização dela, inclusive a auto-atribuição — o que enfraquece a regra do ADR-0034 de que só a dona escolhe. Mitigações:
1. território, vigência no EBI e estado da sessão preservados (só `prevista`/`aberta`);
2. o destino precisa ser coordenadora vigente hoje **e na data da sessão** (`422 coordenadora_invalida`);
3. auditoria com executor, dona anterior, `papel_executor` e `autoatribuicao`;
4. a dona anterior ou a chefe revertem com nova transferência;
5. aviso externo à dona anterior no backlog (E12, sem infraestrutura hoje).

**Ping-pong aceito:** duas coordenadoras assumindo a mesma escala em sequência recebem `200` as duas vezes (a segunda revalida sob a trava e assume de novo); fica visível na auditoria, com o executor de cada evento. Um limite de frequência, se houver abuso, fica no backlog. O `403 nao_e_dona_da_escala` deixa de existir neste fluxo; continua em abrir, cancelar e escolher vaga.

### 4. O que muda na escala transferida
Dentro da `TravaEscala` (ordem escala → vaga, ADR-0034 §6):
- **Membro da dona antiga:** se ela tinha `EscalaMembro` `coordenadora` ativo, ele vira `substituido` (sem `substitui_membro_id` quando o destino já é coordenadora) e as trocas pendentes dele são canceladas. Se ela estava como **auxiliar**, o membro não é tocado — ela segue escalada para atuar, e a auditoria registra `dona_antiga_funcao`.
- **Destino:** se já é `coordenadora` ativa, não se cria membro; se não é membro, entra como `coordenadora` `confirmado`, com `substitui_membro_id` do anterior (mesmo padrão de escolher oferta); se é **auxiliar** ativa, `422 membro_ja_escalado` (decisão do usuário, mantida).
- **Oferta pendente da nova dona** (ela havia se oferecido como auxiliar) vira `descartada`.
- **Aprovação é mantida** (decisão do usuário): `status`, `aprovado_por`, `aprovado_em` e o divisor ficam como estão. O status só volta a `prevista` quando a equipe mínima **estava satisfeita e deixou de estar** — e a volta usa a **mesma rotina das demais alterações de membro/função** (extraída de `GerenciadorEscala` para `SalvadorAlteracao`), com o efeito dela (cancela trocas pendentes e registra a alteração), nunca um `forceFill` solto.
- Vagas e ofertas ficam como estão; os nomes de quem se ofereceu passam a ser visíveis à nova dona e deixam de ser à antiga (a projeção de gestão segue a dona).

### 5. Transferir a equipe é um lote, com escalas ignoradas
Em transação própria, ordem única de trava em todo o módulo: **equipe → escalas por `id` ascendente** (documentada em `TransferenciaDeDona`, `GerenciadorEscala` e `GerenciadorEquipe`).
- Atualiza `equipe.coordenadora_id` e transfere, uma a uma, as escalas da equipe com dona antiga e sessão `prevista`/`aberta`. Relê `dona_id` de cada escala depois da trava e **pula em silêncio** a que já mudou de dona (transferência individual concorrente).
- A escala que não pode receber a nova dona **não aborta o lote**: vai para `escalas_ignoradas` com `coordenadora_invalida` (vínculo não vigente na data) ou `membro_ja_escalado` (auxiliar ativa). Ela mantém a dona antiga até alguém reatribuir individualmente.
- A nova dona **não pode já ter equipe no mesmo EBI** (`409 equipe_existente`, sem fundir equipes); a unique `[ebi_id, coordenadora_id]` é rede de segurança, e só a violação dela vira `409` (qualquer outra é relançada, para não mascarar a auditoria).
- Se a nova dona consta em `equipe_membro` da equipe, é retirada do quadro (a dona não é auxiliar da própria equipe).
- **Ampliação do ADR-0034 §1:** a coordenadora que assume a equipe passa a editar o `equipe_membro` de outra pessoa (incluir e retirar auxiliares). É o efeito necessário para a equipe continuar viva sem a dona anterior.
- Para a transferência não escapar da trava, `GerenciadorEscala::criar` passa a reler e travar a equipe dentro da transação (revalidando a dona e o `coordenadora_id` para o papel `coordenadora`), e `incluirMembro`/`retirarMembro` releem a equipe com `lockForUpdate` e revalidam `garantirDona` depois da trava.

### 6. A cópia passa a autorizar pela equipe, e a dona entra uma vez
`GerenciadorEscala::copiar` (ADR-0035) deixa de autorizar pela escala de origem:
- **Autorização:** a dona atual da **equipe** da origem (`PoliticaEquipe::ehDona`) ou a supervisão que alcança o território. Depois de transferir a equipe, a nova dona copia até o histórico encerrado (que guarda a dona histórica); a coordenadora que assumiu só a escala não copia (`403 nao_e_dona_da_escala`), coerente com o filtro por equipe que a tela já aplica.
- **Membro coordenadora (A17a/b/c):** a cópia nasce com `dona_id` = dona da equipe e **não leva** o membro `coordenadora` da origem quando ele difere da dona da equipe (a substituta que assumiu só aquela escala).
- **Dona entra uma vez (A17d):** a dona da equipe é forçada a `coordenadora` e deduplicada, mesmo que na origem constasse como auxiliar ou aparecesse duas vezes. Sem isso, a cópia de uma escala conduzida por substituta devolveria `422 membro_ja_escalado` quando a nova dona era auxiliar na origem.
- Demais membros seguem a regra atual (elegibilidade na data do destino; quem não passa volta em `ignorados`).

### 7. Leitura e interface
- `GET /schedules/{id}` e a listagem do EBI passam a devolver `dona_id`/`dona_nome`; o detalhe ganha `pode_transferir_conducao` e `pode_assumir_conducao`. As equipes ganham `pode_transferir` e `pode_assumir`. **As flags são calculadas no backend** (mesma regra do serviço, em modo booleano); o frontend não reproduz autorização.
- O alcance territorial usado nas flags vem do controller, por `AutorizacaoEscala::alcanca` (escalas) e pela consulta de equipe (`equipe.gerenciar`), sem `$alcanca = true` padrão.
- Na tela Escalas, o cartão mostra "Dona: …" e, para quem gere, "Passar a condução" (diálogo com nova coordenadora e motivo); quem pode assumir vê "Assumir a condução". Em Equipes, o detalhe ganha "Transferir equipe" e "Assumir equipe", e o resultado lista as escalas ignoradas com o motivo.

## Alternativas descartadas
- **Exigir aceite da nova dona ou da dona anterior:** sem infraestrutura de notificação (E12); travaria a escala justamente quando alguém faltou.
- **Trocar `escala.equipe_id` na transferência:** mistura o quadro de duas equipes e o histórico de `equipe_membro`; a dona muda sem tocar na equipe (§5 cuida do caso de a equipe inteira mudar).
- **Transferir só pela equipe:** não cobre a falta pontual, em que a equipe continua da mesma dona e só aquela sessão precisa de outra condução.
- **Motivo em texto livre:** vazaria nomes e detalhes para a auditoria; o enum basta.

## Consequências
- Eventos de auditoria novos: `escala.dona_transferida` (escala, `ebi:<id>`, com `de_usuario_id`, `para_usuario_id`, `executada_por_id`, `papel_executor`, `autoatribuicao`, `membro_anterior_id`, `membro_criado_id`, `dona_antiga_funcao`, `motivo`, `status_antes`/`status_depois`) e `equipe.dona_transferida` (`equipe_id`, dona anterior e nova, executor, `autoatribuicao`, ids das escalas atualizadas e ignoradas com motivo). Sem nomes nem texto livre.
- `dona_id` NOT NULL sai do espelho da equipe na criação: `criar` trava a equipe; `copiar` herda a trava por envolver `criar` numa transação.
- Presença: o membro `substituido` não entra no planejado × cumprido (M-06 e `presenca_equipe_pendente` já usam `ativos()`); a presença registrada fica no histórico e a nova dona entra com `presente` nulo.
- API só ganha rotas e campos; nenhum campo removido. Sem produção, a migration editada exige `migrate:fresh`.
- RF-07, matriz de autorização, catálogo de endpoints, OpenAPI e cliente gerado acompanham; backlog (a) e (c) do ADR-0034 ficam resolvidos. O ADR-0034 §1 passa a admitir que a nova dona edite o quadro de outra pessoa.

## Backlog
- **Aviso à dona anterior (E12):** hoje ela descobre pela auditoria ou pelo `dona_nome`; não há notificação externa para escalas.
- **Limite de frequência de transferências:** só se houver abuso da autorização ampla; a auditoria já registra cada evento com executor.
- **Fila de "quem assume" sugerida:** a tela não sugere a substituta; a escolha é manual entre as coordenadoras vigentes do EBI.
