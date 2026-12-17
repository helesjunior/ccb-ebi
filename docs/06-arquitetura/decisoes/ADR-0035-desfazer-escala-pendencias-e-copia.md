# ADR-0035 — Desfazer escala, pendências no Início e cópia de escala (Dívidas da 2.22, RF-07)

**Status:** aceito · **Data:** 14/12/2026 · **Aprovado por:** Heles Júnior (a confirmar) · **Resolve:** dívidas da 2.22 (RF-07) · **Emenda:** [ADR-0033](ADR-0033-coordenadora-chefe-e-regras-da-escala.md) (§5), [ADR-0034](ADR-0034-equipes-da-coordenadora-e-vaga-de-escala.md) (§4) · **Relaciona:** ADR-0010, ADR-0022, ADR-0029

## Contexto
A 2.22 fechou a escala "do EBI" (ADR-0033) e a equipe da coordenadora com vaga de falta (ADR-0034), mas três furos do dia a dia ficaram de fora:

- **Erro de montagem não tem volta.** Uma escala criada na sessão errada, ou com a equipe errada, só podia ser "corrigida" membro a membro; a sessão ficava presa ao `unique(sessao_id)` e não aceitava outra escala.
- **A pendência só aparece abrindo a tela.** Chefe, `adm_igreja`, coordenadora e auxiliar descobrem o que espera por eles (aprovação, troca, oferta, sessão sem escala, confirmação, vaga) navegando em `Escalas` e `Minhas escalas`.
- **Repetir a escala é remontar.** A criação pré-preenche com a equipe, mas não repete os reforços e as escolhas feitas na sessão anterior; a coordenadora refaz a escala sessão a sessão.

Havia ainda uma duplicidade herdada: a presença de lista em papel tinha rota individual (`POST /sessions/{id}/contingency-attendance`) e rota de lote (`.../batch`), com a mesma regra e o mesmo evento de auditoria. O único cliente usa o lote desde a 2.22. O sistema não está em produção, então a rota individual pode sair sem migração de clientes.

## Decisão

### 1. Desfazer escala é remoção física, com auditoria antes dos deletes
- **`DELETE /schedules/{id}`** (`schedules.destroy`), no grupo de idempotência de `routes/api.php`; `204` sem corpo. Sem FormRequest (não há corpo).
- **Quem pode:** `escala.gerenciar` no território (404 fora, 403 sem papel) **e** `DonaDaEscala::garantirGerir` (403 `nao_e_dona_da_escala`): a dona, a `coordenadora_chefe` e o `adm_igreja` do território. Auxiliar e `ministerio_local` não desfazem.
- **Quando:** só sessão `prevista` ou `aberta` (409 `sessao_em_estado_invalido`), pela guarda `sessaoEditavel` que já existe. Escala `aprovada` também pode ser desfeita: a aprovação não protege contra o desfazer — só a sessão já ocorrida protege.
- **Como:** dentro da `TravaEscala`, na mesma transação: carrega ids de membros e vagas, audita `escala.desfeita` e apaga explicitamente na ordem **ofertas → trocas → vagas → membros → escala**. As FKs têm `cascadeOnDelete`/`nullOnDelete`, mas a deleção explícita não depende disso e deixa a ordem visível.
- **O que fica registrado:** `escala.desfeita` com `recurso=escala`, `escopo=ebi:<id>` e `metadados_minimizados = {escala_id, sessao_id, equipe_id, status_anterior, membros, trocas_pendentes, vagas_abertas, ofertas_pendentes}`. O histórico da escala desfeita vive na auditoria, com ids e contagens; não fica linha em tabela.
- **Não reutilizar** `CancelamentoTroca`/`EncerradorVaga` para "cancelar antes de apagar": gerariam eventos `escala.troca_cancelada`/`escala.vaga_cancelada` apontando para recursos que deixam de existir. Um evento com contagens basta.
- **Concorrência:** a trava é a da escala, como em `alterarEstimativa`. `desfazer` × escolher/oferecer/confirmar resolvem-se na ordem escala primeiro (o segundo encontra escala/vaga ausente e responde 404). `desfazer` × `criar`: enquanto a escala antiga existe, o `INSERT` da nova espera no índice único de `sessao_id`; se o desfazer confirmar, a criação termina `201`, senão `409 escala_existente`. Nunca 500 (teste de PostgreSQL em `tests/Concorrencia`).
- **No cliente:** botão "Desfazer escala" no detalhe, para quem gere, com confirmação que diz quantas pessoas, trocas pendentes e vagas abertas saem ("Não dá para desfazer."). Ao confirmar: `DELETE`, fecha o detalhe, recarrega a lista.

### 2. Pendências são contadores sem estado, num endpoint só
- **`GET /me/schedule-pendencies`** (`me.schedule-pendencies`), sem `Idempotency-Key` e sem Gate de operação: o recorte é o vínculo, como `GET /me/ebis`. Resposta `{data: {inicio, fim, escalas_a_aprovar, trocas_a_decidir, ofertas_a_escolher, sessoes_sem_escala, confirmacoes_pendentes, vagas_abertas_para_mim}}`, todos inteiros `>= 0`, sempre presentes. Só `401`; nunca devolve nome, id ou texto livre.
- **Janela:** hoje e os 30 dias seguintes, em **dias locais da EBI** de cada contador — o fuso da igreja da EBI (`igreja.timezone`), nunca um fuso fixo —, convertidos para UTC no recorte das sessões. Cada EBI tem a sua janela: uma sessão das 23:30 em Manaus termina às 03:30Z do dia seguinte e continua dentro do último dia local. Só sessão `prevista`/`aberta` conta.
- **Cada contador responde à mesma pergunta que a ação correspondente responderia:**
  - `escalas_a_aprovar`: escala `prevista`, membros com vínculo vigente e equipe mínima atingida (as guardas de `aprovar`) **e** `QuemAprova::podeAprovarEscala`. Para quem não aprova, `0`.
  - `trocas_a_decidir`: troca `pendente` em sessão `prevista` com escala `aprovada` **e** `QuemAprova::podeDecidirTroca`; quem pediu não conta o próprio pedido.
  - `ofertas_a_escolher`: **uma por escala**, não por oferta — escala com vaga aberta e ao menos uma oferta pendente, com `DonaDaEscala::podeEscolherOferta` (só a dona; a chefia é avisada, não conta). Duas ofertas para a mesma vaga são uma decisão só.
  - `sessoes_sem_escala`: sessão `prevista` da janela sem escala, no EBI em que a pessoa tem `escala.gerenciar`. Para `coordenadora`, só as sessões das equipes em que ela é a **dona vigente hoje** — `equipe.coordenadora_id` dela no EBI e papel `coordenadora`/`coordenadora_chefe` com vínculo vigente na EBI/igreja, a mesma condição que `equipeValida` exige para montar a escala; chefia e `adm_igreja` contam todas. Assim o contador nunca promete uma sessão que ela não consegue montar.
  - `confirmacoes_pendentes`: `minhas` escalas com `status=escalado`, sessão ativa **e** escala `aprovada` (o mesmo que `confirmar` exige).
  - `vagas_abertas_para_mim`: mesma fonte de `GET /me/schedule-vacancies`.
- **Território da gestão:** os quatro contadores de gestão só são calculados para o **único** contexto de `X-Acting-Scope` do tipo `ebi` ou `igreja`. Sem contexto, ou com `pais`/`global`/`super_admin`, ficam `0`. **Não** se copia de `MeController::ebis` o ramo "sem contexto: todos os vínculos" nem o `responsavel`: somariam gestão de papéis e EBIs que a pessoa não escolheu (ADR-0027/0032). Os contadores pessoais não dependem do contexto.
- **Sem estado e em lote:** o serviço `ConsultaPendenciasEscala` recebe contexto, EBIs e janela por argumento; as sessões de cada EBI são carregadas uma vez por `listar` e reaproveitadas pelos contadores, sem N+1 e sem propriedade mutável (Octane).
- **No Início:** cartão com uma linha por contador `> 0` ("N escalas esperam sua aprovação", "N sessões sem escala nos próximos 30 dias", ...), com atalho para `escalas` ou `minhas-escalas`; todos zero: "Nada pendente nas escalas". Erro na chamada **não** renderiza o cartão e não bloqueia o Início.

### 3. Copiar escala reusa `criar` e ignora quem não é mais elegível
- **`POST /schedules/{id}/copy`** (`schedules.copy`), `{id}` = escala de **origem**, no grupo de idempotência. Corpo `{sessao_id}` (ULID, obrigatório) em `CopiarEscalaRequest`. Resposta `201` com o detalhe da escala nova e `ignorados` sempre presente.
- **Quem copia:** `escala.gerenciar` no EBI da origem **e** `garantirGerir` na origem — a mesma regra de desfazer, para que quem não é dona não leia membros de outra equipe. A origem pode estar em sessão de **qualquer status** (o caso típico é repetir a escala do domingo passado).
- **Destino:** existe (404), é do **mesmo EBI** (422 `sessao_fora_do_ebi`), está `prevista`/`aberta` (409 `sessao_em_estado_invalido`) e não tem escala (409 `escala_existente`, inclusive destino = sessão da própria origem). A escala nova nasce `prevista`, com a mesma `equipe_id` e a mesma `estimativa_participantes`.
- **O que se copia:** só membros **ativos** da origem (exclui `substituido`), com a mesma função, todos como `escalado`. **Não** se copiam aprovação, confirmações, trocas, vagas, ofertas nem presença da equipe.
- **Revalidação por pessoa:** cada membro é checado na **data da sessão de destino** com a mesma regra de `criar` (`garantirElegivel`, extraído para `elegivelOuMotivo` e recebendo a equipe carregada uma vez). Quem não passa vai em `ignorados` como `{usuario_id, motivo: 'membro_inelegivel'}` — código, nunca nome ou mensagem — e a cópia continua. Se todos forem ignorados, a escala nasce vazia, como `criar` com lista vazia.
- **Gravação:** em transação, `criar(...)` (com `sessaoEditavel`, `equipeValida`, revalidação estrita e `unique(sessao_id)` → 409 `escala_existente`) e auditoria `escala.copiada` com `{escala_id, escala_origem_id, sessao_id, sessao_origem_id, copiados, ignorados}` — ids e contagens, **sem nomes**.
- **Corrida copiar × encerrar vínculo:** entre o pré-filtro (uma carga da equipe) e a revalidação de cada membro dentro da transação, alguém pode perder a vigência. Nesse caso a revalidação do `criar` recusa (`membro_inelegivel`), a cópia relê a equipe, move só quem caiu para `ignorados` e tenta de novo com os demais — a cópia **não** falha com 422 por causa de uma pessoa. `criar` valida antes de abrir a própria transação, então as tentativas não deixam escrita parcial e sai um único `escala.criada`.
- **Corrida copiar × desfazer a origem:** a origem é lida (escala + membros ativos) **antes** de autorizar. Resultados aceitos: `201` com os membros lidos (escala consistente, sem órfãos) ou `404`/`403` se a origem sumiu antes da leitura/autorização. Nunca 500 e nunca registro órfão. A origem não é travada: uma edição simultânea só muda quais membros são copiados, e o destino é sempre revalidado.
- **Leitura de candidatas:** `EscalaResumo` ganha `equipe_id` (aditivo) para a coordenadora só ver como candidata a escala da própria equipe — sem isso receberia 403 ao copiar. A tela busca candidatas numa janela fixa de **8 semanas para trás e 30 dias à frente** (independente do filtro visível), sem a sessão de destino, da mais recente para a mais antiga; origem mais velha não é oferecida. Sem candidata, o botão "Copiar de outra sessão" não aparece.
- **Sem nomes na resposta:** `ignorados` traz `usuario_id` (o chamador já tem acesso à equipe) e o código; a mensagem ao usuário diz só "N pessoas não foram copiadas porque já não estão elegíveis".

### 4. A rota individual de contingência sai; só o lote fica
- **Quebra de contrato autorizada** (sistema fora de produção): `POST /sessions/{id}/contingency-attendance` deixa de existir (404). O caminho passa a ser só `POST /sessions/{id}/contingency-attendance/batch`, com `sessao.gerenciar` e as mesmas regras por linha.
- Saem junto: o método e o import no `PresencaController`, `ContingenciaPresencaRequest`, `RegistrarPresenca::registrarContingencia` (o serviço mantém a lógica como método **privado**, usado só pelo lote), o path e o schema `PresencaContingenciaInput` do OpenAPI, a linha do catálogo e a referência na matriz. O bundle do SPA não é editado; `schema.d.ts` é regenerado.
- Os casos de teste da rota individual foram migrados para o lote antes de apagar `ContingenciaTest.php`, mantendo a cobertura (motivo de 255 caracteres na auditoria, repetição idempotente, 403, 409).
- Isso **diminui** a superfície: uma rota a menos com o mesmo efeito e o mesmo Gate.

### 5. "Nova atividade" continua adiada
- O cartão de pendências diz **quanto** espera pela pessoa, não **o que é novo** desde a última visita. Estado por leitor ("visto"/"não visto"), notificação por e-mail/push e aviso à chefe ficam para o eixo de notificações (E12).

## Alternativas descartadas
- **Status `cancelada` em vez de apagar.** Manteria o histórico em tabela, mas `unique(sessao_id)` impediria refazer a escala da sessão (o SQLite dos testes não tem índice parcial), todo consumidor de `status` precisaria aprender o valor novo e ele colidiria com o "cancelada" derivado da sessão. Descartada a A2.
- **"Cancelar" trocas e vagas antes de apagar, reusando os serviços.** Geraria eventos apontando para recursos apagados e três transações para uma operação. Descartada.
- **Proibir desfazer escala aprovada.** A aprovação não é um contrato com o participante; a dona continua corrigindo até a sessão acontecer. Descartada a restrição.
- **O Início chamar as rotas existentes e contar no cliente.** Seriam 4+ chamadas e a regra de "quem decide de fato" (`QuemAprova`, `DonaDaEscala`) vazaria para o cliente. Descartada a B2.
- **Estado "visto" por leitor no cartão.** Mais próximo do pedido original da chefe, mas exige tabela, política de "visto" e ADR próprios; fora do recorte. Descartada a B3.
- **Tomar os EBIs de `MeController::ebis` sem contexto.** Somaria gestão de EBIs e papéis que a pessoa não está atuando; a autorização vale para o papel e o escopo em atuação, não para a união (ADR-0027/0032). Descartada a cópia.
- **Cópia bloqueada por membro inelegível.** Uma pessoa que saiu da faixa etária ou perdeu vínculo impediria repetir a escala inteira; ignorar e informar é mais útil. Descartada a falha total.
- **Copiar a aprovação, as confirmações e as trocas.** A escala nova é outra escala, com outra data; aprovação e confirmações valem para a sessão anterior. Descartada a cópia de estado.
- **Manter as duas rotas de contingência.** A individual não tem cliente e duplica a regra do lote. Descartada a compatibilidade.

## Consequências
- Sem migration: desfazer libera a sessão porque a linha some (`unique(sessao_id)`), e o histórico fica na auditoria, com ids e contagens — não em tabela. O rollback é reverter o código.
- Eventos de auditoria novos: `escala.desfeita` e `escala.copiada` (ids e contagens, sem nomes). Leitura de pendências não é auditada.
- A matriz de autorização ganha `DELETE /schedules/{id}` e `POST /schedules/{id}/copy` em `escala.gerenciar`; `presenca.registrar` perde a rota individual (o Gate real do lote é `sessao.gerenciar`).
- O OpenAPI, o catálogo de endpoints e o cliente gerado perdem `POST /sessions/{id}/contingency-attendance` e `PresencaContingenciaInput`; `check-endpoints.py` passa a ver 121 operações.
- `EscalaResumo` ganha `equipe_id` (aditivo) e `schema.d.ts` é regenerado; nenhum cliente depende da ausência do campo.
- No cliente: "Desfazer escala" no detalhe (sessão `prevista`/`aberta`), "Copiar de outra sessão" no bloco de criação e o cartão de pendências no Início. O Início continua funcionando se a chamada de pendências falhar.
- A tela `Escalas` passa a precisar da equipe da coordenadora para filtrar candidatas; a janela fixa de 8 semanas é uma constante e ampliá-la é mudança de uma linha.
- `ContingenciaTest.php` foi apagado com a cobertura migrada para `ContingenciaLoteTest.php` (autorizado pelo usuário no recorte da 2.22).

## Backlog
- **(a) Notificação externa (E12):** e-mail/push para aprovação, troca, oferta e confirmação; hoje o cartão do Início só aparece quando a pessoa abre o sistema. Inclui o aviso à chefe de que apareceu vaga ou oferta nova.
- **(b) "Nova atividade" (estado por leitor):** saber o que chegou desde a última visita exige tabela e política de "visto"; adiado.
- **(c) Janela de candidatas à cópia:** 8 semanas para trás é constante; ampliar (ou deixar a pessoa escolher o período) fica para depois.
- **(d) Desfazer/restaurar depois da sessão:** desfazer só vale antes de a sessão acontecer, e não há como recuperar uma escala desfeita pela tela (só pela auditoria).
- **(e) Mesclar presenças:** dívida herdada da 2.22, fora desta entrega.
- **(f) Restringir a contingência ao território:** o lote mantém a regra atual; o recorte territorial da lista em papel continua pendente.
- **(g) Fuso nas demais consultas:** as pendências já usam o fuso da EBI (ajuste da 2.23); as outras consultas de escala seguem no piloto de fuso único (RN-16) e migram para o fuso da igreja quando o produto decidir.
