# 02 — Especificação: Dívidas da 2.22 (Escalas no dia a dia)

Referências: ADR-0033 (chefe e regras da escala), ADR-0034 (equipes e vagas), ADR-0027 (escopo), RF-07, RF-15/E12. Critérios: `01-story.md` (CA numerados 1 a 37).

## 1. Princípios

- Nenhuma migration, nenhuma tabela nova, nenhuma coluna nova.
- Mudam o módulo **Escalas** (desfazer, pendências, copiar) e, só no passo isolado do Bloco E, o módulo **Sessões** (remoção da rota individual de contingência de presença) e a camada HTTP correspondente.
- Autorização por operação (`AutorizadorOperacao`) + escopo territorial, como nas demais rotas de escala (`AutorizacaoEscala`).
- Contrato antes do código (`openapi.yaml` + `endpoints.md`).
- Toda escrita de escala sob `TravaEscala` (ordem escala -> vaga) quando mexe em escala existente, e auditada.
- Sem estado mutável em singleton (Laravel Octane).

## 2. Decisões do usuário (14/12/2026) e premissas do arquiteto

| # | Decisão do usuário |
|---|---|
| Q1 | Recorte **A (desfazer escala) + B (pendências no Início) + C (documentação)**. |
| Q2 | **Copiar escala entra** no escopo (Bloco D). |
| Q3 | Desfazer = **remoção física + auditoria `escala.desfeita`**. Escala **aprovada** pode ser desfeita pela dona como qualquer edição. |
| Q4 | **Remover a rota individual de contingência** de presença nesta entrega (Bloco E). Quebra de contrato autorizada: o sistema não está em produção. Passo isolado. Autoriza também migrar para o lote e depois apagar `ContingenciaTest.php`. |
| Q5 | Contadores **sem estado**; janela **hoje..hoje+30**. |
| Q6 | `super_admin` e escopo `pais`: **só contadores pessoais**; os de gestão vêm `0`. |
| Q7 | `trocas_a_decidir` conta **só para quem decide** (`QuemAprova::podeDecidirTroca`). |
| Q8 | Versão **2.23** no CHANGELOG + **ADR-0035**; o arquivo `VERSION` continua `0.1.0`. |

Premissas do arquiteto para o Bloco D (copiar), seguindo o que o código já faz; ajustáveis na revisão sem mudar a estrutura:

- Quem copia: quem pode gerir a escala de **origem** (dona, `coordenadora_chefe`, `adm_igreja` do território), a mesma regra de desfazer. Uma coordenadora que não é dona não lê os membros de outra equipe.
- Inelegíveis no destino são **ignorados e informados** (`ignorados`), não derrubam a cópia.
- A escala de origem pode estar em sessão de **qualquer status** (o caso típico é uma sessão já encerrada); só o destino é restrito (`prevista`/`aberta`).
- Auditoria: evento extra `escala.copiada` além do `escala.criada` que `criar` já grava.
- Premissa do Bloco E: `registrarContingencia` sai do contrato `RegistrarPresenca` e vira método privado de `RegistradorPresenca` (só o lote o usa).

## 3. Bloco A — Desfazer escala

### 3.1 Decisão de modelo: remoção física, não estado `cancelada`

| Opção | Como | Prós | Contras |
|---|---|---|---|
| **A1 (adotada, Q3)** | Apagar a escala e dependentes dentro da trava; auditar com contagens | Sem estado novo (`Escala` só tem `prevista`/`aprovada`); a unicidade `sessao_id` continua valendo e liberar a sessão é natural; nenhuma consulta existente (`DetectorConflito`, `ConsultaEscala`, `minhas`) precisa aprender um status novo | Perde o histórico em tabela (fica na auditoria, com ids e contagens) |
| A2 | Novo `status = cancelada` mantendo a linha | Mantém histórico | `unique(sessao_id)` impede refazer; SQLite dos testes não tem índice parcial (nota na migration `2026_11_20_100002`); todo consumidor de `status` precisa tratar o novo valor; colide com o "cancelada" derivado da sessão |

Vira o ADR-0035. A escala só pode ser desfeita antes de a sessão acontecer, então não há presença da equipe a perder (a presença da equipe só existe com sessão `encerrada`, que é recusada). Escala `aprovada` também pode ser desfeita (Q3): a aprovação não protege contra o desfazer, só a sessão `encerrada`/`cancelada` protege.

### 3.2 Contrato

`DELETE /schedules/{id}` (nome de rota `schedules.destroy`), dentro do grupo `IdempotenciaMiddleware` de `backend/routes/api.php` (junto de `schedules.update`/`schedules.approve`, linhas 247-259).

- Cabeçalhos: `Authorization`, `X-Acting-Scope`, `Idempotency-Key` (parâmetros já definidos no OpenAPI: `XActingScope`, id da escala, `IdempotencyKey`).
- Corpo: nenhum.
- Respostas: `204` sem corpo; `401`; `403` (`sem_permissao`, `nao_e_dona_da_escala`); `404`; `409` (`sessao_em_estado_invalido`).
- Descrição OpenAPI: "Exige `escala.gerenciar`. Só a dona, a `coordenadora_chefe` ou o `adm_igreja` do território. Recusa sessão encerrada ou cancelada (409). Remove membros, trocas, vagas e ofertas. Registra `escala.desfeita`."

Catálogo `docs/04-api/endpoints.md`: nova linha `| DELETE | /schedules/{id} | Desfazer a escala de uma sessão prevista ou aberta novo (no OpenAPI) | RF-07 |` (a linha existente `GET/PATCH /schedules/{id}` fica; `check-endpoints.py` multiplica método por caminho, então uma linha própria é mais clara).

### 3.3 Domínio

- `GerirEscala` (`backend/app/Domain/Escalas/Contracts/GerirEscala.php`): novo `desfazer(string $escalaId, ContextoDecisao $contexto, ?string $autorId): void`.
- `GerenciadorEscala` (`.../Services/GerenciadorEscala.php`): implementar dentro de `$this->trava->executar($escalaId, ...)`:
  1. `$this->dona->garantirGerir($escalaId, $contexto)` (403 `nao_e_dona_da_escala`).
  2. `$this->sessaoEditavel((string) $escala->sessao_id)` (409 se `encerrada`/`cancelada`; aceita `prevista`/`aberta`). Reusa a guarda existente, sem regra nova.
  3. Levantar contagens: membros ativos, trocas `pendente`, vagas `aberta`, ofertas `pendente`.
  4. Auditar `escala.desfeita` (**antes** de apagar, na mesma transação): `recurso=escala`, `escopo=ebi:<ebi_id>`, `metadados_minimizados = {escala_id, sessao_id, equipe_id, status_anterior, membros, trocas_pendentes, vagas_abertas, ofertas_pendentes}`.
  5. Apagar explicitamente, nesta ordem: `OfertaVagaEscala` (via vagas), `SolicitacaoTrocaEscala` (via membros), `VagaEscala`, `EscalaMembro`, `Escala`. As FKs têm `cascadeOnDelete` e `nullOnDelete` (migrations `2026_11_20_100002`, `2026_11_25_100000`), e `foreign_key_constraints` está ligado (`config/database.php:41`); a deleção explícita não depende disso e deixa a ordem visível.
- Não reutilizar `CancelamentoTroca`/`EncerradorVaga` para "cancelar antes de apagar": gerariam eventos `escala.troca_cancelada`/`escala.vaga_cancelada` com ids de recursos que deixam de existir. Um único evento com contagens basta.
- Escala sem membros é desfeita normalmente. `unique(sessao_id)` fica livre porque a linha some.

### 3.4 HTTP

- `EscalaController::destroy(Request $request, string $id): JsonResponse`: `autorizarGerenciar($request, $id)` (404 fora do território, 403 sem papel, como `update`), depois `$this->gerir->desfazer(...)`, `return new JsonResponse(null, 204)`.
- Sem FormRequest (não há corpo).
- Idempotência: o middleware guarda a resposta; repetir a chave devolve 204. Sem a chave, a repetição vira 404 (a escala já não existe), aceitável.

### 3.5 Concorrência

- Só trava a linha da escala (como `alterarEstimativa`). Ordem escala -> vaga preservada.
- `desfazer` x `escolher oferta`/`oferecer`/`confirmar`: ambos pegam a trava da escala primeiro; o segundo encontra escala/vaga ausente e responde 404 (`TravaEscala::escalaTravada` / `executarPelaVaga`).
- `desfazer` x `criar`: o `desfazer` age sobre um `escala_id` específico e nunca apaga uma escala nova. Enquanto a escala antiga existe, o `INSERT` de `criar` espera no índice único de `sessao_id`: se o desfazer confirmar, a criação termina com 201; se o desfazer não ocorrer (rollback, 404, 409), a criação recebe 409 `escala_existente`. Nunca 500. Teste de PostgreSQL em `tests/Concorrencia` (C2: pares aceitos (204, 201) ou (204/404, 409)).

### 3.6 Frontend

- `frontend/src/api/escalas.ts`: `desfazerEscala(escalaId): Promise<{ error?: unknown }>` usando `api.DELETE('/schedules/{id}', ...)` com `cabecalhos()` (como `retirarOferta`, linha ~199).
- `frontend/src/pages/Escalas.tsx`: em `{podeGerir && (...)}` do detalhe (linha ~484), botão **"Desfazer escala"** (variante destrutiva) visível quando a sessão é `prevista`/`aberta`. Confirmação por diálogo (padrão de `MinhasEscalas.tsx` para "Desistir da troca") com o texto: "Isto remove N pessoas, N trocas pendentes e N vagas abertas desta escala. Não dá para desfazer." Ao confirmar: `desfazerEscala`, `setEscala(null)`, `carregarEscalas()`, mensagem "Escala desfeita.".
- Os números do diálogo saem do detalhe já carregado; se algum não estiver disponível, texto genérico sem número (não criar chamada nova só para isso).

## 4. Bloco B — Pendências das escalas

### 4.1 Decisão: contadores sem estado (Q5)

| Opção | Prós | Contras |
|---|---|---|
| **B1 (adotada)** Endpoint agregado `GET /me/schedule-pendencies` com contadores calculados na hora | Sem estado, sem migration; reflete a verdade a cada abertura; uma chamada só | Não diz "o que é novo"; custo de consulta por EBI |
| B2 O Início chama as rotas existentes e conta no cliente | Sem rota nova | 4+ chamadas; a regra "quem decide de fato" (`QuemAprova`) é do domínio e vazaria para o cliente |
| B3 "Nova atividade não vista" (estado por leitor) | Mais próximo do pedido da chefe | Nova tabela, política de "visto", ADR; fora do recorte |

### 4.2 Contrato

`GET /me/schedule-pendencies` (nome `me.schedule-pendencies`), junto de `me/schedules` em `backend/routes/api.php` (linha 283; `me/schedule-vacancies` está na 267), sem `Idempotency-Key`, sem Gate de operação (o recorte é o vínculo, como `GET /me/ebis`).

Resposta 200:

```json
{ "data": {
  "inicio": "2026-12-14", "fim": "2027-01-13",
  "escalas_a_aprovar": 2, "trocas_a_decidir": 1, "ofertas_a_escolher": 0,
  "sessoes_sem_escala": 3, "confirmacoes_pendentes": 1, "vagas_abertas_para_mim": 2
} }
```

Todos os campos inteiros `>= 0`, sempre presentes. Erros: `401` (`403` não ocorre). Schema novo `PendenciasEscala` no OpenAPI. Catálogo: `GET | /me/schedule-pendencies | Pendências das escalas do usuário nos próximos 30 dias novo (no OpenAPI) | RF-07`.

### 4.3 Definição dos contadores (janela `hoje`..`hoje+30`; só sessão `prevista`/`aberta`)

| Campo | Regra | Quem conta |
|---|---|---|
| `escalas_a_aprovar` | `Escala.status = prevista`, `AvaliadorEquipe::semVinculo($escala, $intervalo) === []` **e** `AvaliadorEquipe::equipeMinima($escala, $intervalo)['atingida']` (as mesmas guardas de `GerenciadorEscala::aprovar`, linhas 212-216: uma escala com membro sem vínculo vigente é rejeitada com 422 `membro_sem_vinculo`, então não conta), e `QuemAprova::podeAprovarEscala($ctx, ebiId, igrejaId)` | Chefe vigente (escopo `ebi`) ou `adm_igreja` sem chefe (escopo `igreja`) |
| `trocas_a_decidir` (Q7) | `SolicitacaoTrocaEscala.status = pendente`, sessão `prevista` **e** escala `aprovada` (`GerenciadorTrocaEscala::decidir`, linhas 139-143, responde 409 fora disso; `listar()` mostra essas trocas como `expirada`), e `QuemAprova::podeDecidirTroca($ctx, ebiId, igrejaId, solicitanteId)`. Implementação: reaproveitar `GerirTrocaEscala::listar($ebiId, 'pendente')` e contar só `situacao === 'pendente'` | Idem, excluindo o próprio solicitante. Para quem não decide, `0` |
| `ofertas_a_escolher` | `VagaEscala` aberta com oferta `pendente` e `DonaDaEscala::podeEscolherOferta($escalaId, $ctx)` | Só a dona (coordenadora, ou chefe que é dona). A chefia só é avisada, não conta |
| `sessoes_sem_escala` | Sessões `prevista` da janela sem `Escala`, nos EBIs do contexto, com `AutorizadorOperacao->permite($ctx, ESCALA_GERENCIAR, 'ebi', $ebiId)` por EBI. Para `coordenadora`, só se ela é `coordenadora_id` vigente hoje de uma `Equipe` do EBI (mesma regra de `equipeValida`, `GerenciadorEscala.php:432-446`); sem equipe, `0`. Chefe e `adm_igreja` contam todas as sessões sem escala do EBI | Papéis com `escala.gerenciar` no EBI |
| `confirmacoes_pendentes` | `ConsultarEscala::minhas($usuarioId, inicio, fim)` com `status = escalado`, `sessao_status` `prevista`/`aberta` **e `escala_status = 'aprovada'`** (`ParticipacaoEscala::confirmar`, linha 51, exige escala aprovada; o campo já vem em cada linha de `minhas()`, sem consulta nova) | Qualquer usuário escalado |
| `vagas_abertas_para_mim` | `ConsultarVagaEscala::paraMim($usuarioId, $escopos, inicio, fim)` (`ConsultaVagaEscala.php:63`; mesma fonte de `GET /me/schedule-vacancies`, ver `VagaEscalaController::minhas`, linha 61; `escopos` vêm de `DonaDaEscala::escoposDeEquipe`, linha 39) | Quem tem vínculo de equipe vigente |

Notas:
- **Território da gestão (regra explícita).** Os contadores de gestão (`escalas_a_aprovar`, `trocas_a_decidir`, `ofertas_a_escolher`, `sessoes_sem_escala`) só são calculados quando há `ContextoAtuacao` com `tipoEscopo` `ebi` ou `igreja`; os EBIs são os de `listarPorEscopo(tipoEscopo, escopoId)` desse **único** contexto. **Sem contexto** (sem `X-Acting-Scope`), ou com escopo `pais`/`global`/`super_admin` (Q6), ficam `0`. **Não reproduzir** de `MeController::ebis` (`MeController.php:73-99`) o ramo "sem contexto: todos os vínculos vigentes" nem o ramo `responsavel` ("todas as ativas"): somariam gestão de papéis e EBIs que o usuário não escolheu (ADR-0027/0032: a autorização vale para o papel e escopo em atuação, não para a união). Na prática, a resolução dos EBIs é só o ramo (1) de `ebis()`.
- Os contadores pessoais (`confirmacoes_pendentes`, `vagas_abertas_para_mim`) seguem as regras de `/me/schedules` e `/me/schedule-vacancies` e não dependem do contexto.
- O contexto de atuação (`X-Acting-Scope`) define o papel: o mesmo usuário com dois papéis vê as pendências do papel selecionado, como o resto do sistema.
- Janela: `inicio`/`fim` da resposta são datas em `America/Sao_Paulo` (mesmo fuso fixo que `ConsultaVagaEscala::paraMim` usa nas linhas 73-74); o recorte das sessões segue o mesmo padrão (início do dia local até o fim do dia local + 1 s, em UTC). Fuso por igreja existe (`EbiDados->timezone`, `ConsultarOrganizacao::fusosDasIgrejas`), mas as consultas de escala hoje assumem `America/Sao_Paulo`; seguir esse padrão e registrar como limitação (piloto de fuso único, RN-16).

### 4.4 Domínio e HTTP

- Contrato novo `ConsultarPendenciasEscala` (`backend/app/Domain/Escalas/Contracts/`) com `pendencias(ContextoDecisao $ctx, array $ebisDeGestao, string $inicio, string $fim): array` e implementação `ConsultaPendenciasEscala` (`.../Services/`), registrada em `backend/app/Providers/DomainServiceProvider.php`. Dependências: `ConsultarSessao`, `QuemAprova`, `AvaliadorEquipe`, `DonaDaEscala`, `ConsultarEscala`, `ConsultarVagaEscala`, `GerirTrocaEscala`/consulta de trocas.
- Método `pendencias` em `MinhasEscalasController` (`backend/app/Http/Controllers/Api/V1/MinhasEscalasController.php`, já é o "minhas"): resolve os EBIs de gestão **só** pelo contexto `ebi`/`igreja` (ver nota de território acima; lista vazia sem contexto ou em `pais`/`global`), chama o contrato e responde.
- **Sem estado por requisição em singleton**: o serviço recebe tudo por argumento; nenhuma propriedade mutável.
- Consultas por EBI, em lote por `whereIn` das sessões da janela (não por sessão), para evitar N+1.

### 4.5 Frontend

- `frontend/src/api/escalas.ts`: `minhasPendenciasEscala(signal?)` com `api.GET('/me/schedule-pendencies', ...)`.
- `frontend/src/pages/Inicio.tsx`: componente `PendenciasEscala` (no mesmo arquivo, como `FazemDozeAnos`), logo antes de "Acesso rápido":

| Item | Texto | Tela (`onSelecionarTela`) |
|---|---|---|
| `escalas_a_aprovar` | "N escalas esperam sua aprovação" | `escalas` |
| `trocas_a_decidir` | "N pedidos de troca para decidir" | `escalas` |
| `ofertas_a_escolher` | "N vagas com oferta para você escolher" | `escalas` |
| `sessoes_sem_escala` | "N sessões sem escala nos próximos 30 dias" | `escalas` |
| `confirmacoes_pendentes` | "N escalas esperam sua confirmação" | `minhas-escalas` |
| `vagas_abertas_para_mim` | "N vagas abertas em que você pode se oferecer" | `minhas-escalas` |

  Singular/plural corretos; só mostra itens `> 0`; todos zero: "Nada pendente nas escalas". Busca uma vez por mudança de contexto (padrão do `FazemDozeAnos`, com `AbortController`); erro: não renderiza o cartão (não bloqueia o Início).
- Atenção ao `Inicio.test.tsx`: os testes usam um único `getJson` com `mockResolvedValue` para qualquer rota (`Inicio.test.tsx:7-20`). Com a segunda chamada, a resposta de `age-alerts` chegaria ao cartão novo. O componente é defensivo quanto ao formato e os testes passam a responder **por rota**.

## 5. Bloco D — Copiar escala (Q2)

Caso de uso: a coordenadora repete numa sessão nova a escala de uma sessão anterior (mesma equipe, mesmas pessoas), em vez de remontar. A criação (`POST /sessions/{id}/schedules`) já pré-preenche com a equipe, mas não repete reforços e escolhas feitas na sessão anterior.

### 5.1 Contrato

`POST /schedules/{id}/copy` (`{id}` = escala de **origem**; nome de rota `schedules.copy`), dentro do grupo `IdempotenciaMiddleware` (junto de `schedules.update`/`schedules.approve`).

- Corpo: `{ "sessao_id": "<ULID da sessão de destino>" }` (obrigatório). Request nova `CopiarEscalaRequest` (seguir `CriarEscalaRequest`).
- Resposta `201`: `{ "escala": <detalhe da escala nova, como POST /sessions/{id}/schedules>, "ignorados": [ { "usuario_id": "...", "motivo": "membro_inelegivel" } ] }`. `ignorados` sempre presente (lista vazia quando ninguém é ignorado). O `motivo` é o código do problema, nunca texto livre nem nome.
- Erros: `401`; `403` (`sem_permissao`, `nao_e_dona_da_escala`); `404` (origem inexistente ou fora do território; sessão de destino inexistente); `409` (`sessao_em_estado_invalido`, `escala_existente`); `422` (`sessao_fora_do_ebi`, `equipe_invalida`, validação do corpo). `equipe_invalida` vem de `criar` (`equipeValida`) quando a coordenadora da equipe da origem já não tem coordenação vigente hoje. `membro_invalido`/`membro_ja_escalado` não ocorrem com origem válida e ficam fora do contrato.
- `CopiarEscalaRequest`: `sessao_id` `required`, `string`, `ulid` (os IDs do projeto são ULID; `CriarEscalaRequest` não valida `sessao_id` porque vem da rota, então a regra `ulid` segue a dos demais requests, como `ContingenciaLotePresencaRequest`). Nunca `uuid`.
- OpenAPI: operação `copiarEscala`; schemas `CopiarEscalaInput` e `CopiarEscalaResultado` (`escala`, `ignorados`). Catálogo: `| POST | /schedules/{id}/copy | Copiar a escala de uma sessão para outra sessão do mesmo EBI novo (no OpenAPI) | RF-07 |`.

### 5.2 Regras

1. Autorização: `escala.gerenciar` no EBI da origem (404 fora do território; helper `autorizarGerenciar` do `EscalaController`) e `DonaDaEscala::garantirGerir($origemId, $contexto)` (403 `nao_e_dona_da_escala`). A origem pode estar em sessão de **qualquer status**.
2. Sessão de destino: existe (404); é do **mesmo EBI** da origem (422 `sessao_fora_do_ebi`); está `prevista` ou `aberta` (409 `sessao_em_estado_invalido`, guarda `sessaoEditavel`); não tem escala (409 `escala_existente`; inclui o caso destino = sessão da própria origem).
3. A escala nova nasce `prevista`, com a mesma `equipe_id` e a mesma `estimativa_participantes` da origem. A aprovação não é copiada.
4. Copia só membros **ativos** da origem (`membros()->ativos()`, exclui `substituido`), com a mesma função (`coordenadora`/`auxiliar`). Todos nascem `escalado`, inclusive quem estava `confirmado` ou `troca_solicitada` na origem.
5. Não copia: confirmações, trocas, vagas, ofertas, presença da equipe.
6. Cada membro é revalidado na **data da sessão de destino** com a mesma regra de `criar` (`garantirElegivel`: vínculo vigente, papel, ativo; `vigenteNaData`). Quem não passa é ignorado e vai em `ignorados` com `usuario_id` e `motivo`. Se todos forem ignorados, a escala nasce vazia (como `criar` com `membros` vazio) e `ignorados` lista todos.
7. A origem não muda.

### 5.3 Domínio

- `GerirEscala`: novo `copiar(string $escalaOrigemId, string $sessaoDestinoId, ContextoDecisao $contexto, ?string $autorId): array` retornando `['escala' => Escala, 'ignorados' => list<array{usuario_id: string, motivo: string}>]`.
- `GerenciadorEscala::copiar`:
  1. Carregar a origem com `Escala::findOrFail` (404 se não existir) **antes** de autorizar, e ler os membros ativos numa única leitura (`membros()->ativos()->get()`); depois `dona->garantirGerir`. Assim, se a origem sumir entre o controller e o serviço (desfazer concorrente), o resultado é 404, e a cópia segue com o que foi lido (ver 5.3, corrida).
  2. Resolver a sessão de destino (`sessao()`), checar o mesmo EBI (422 `sessao_fora_do_ebi`).
  3. Extrair de `garantirElegivel` um método privado `elegivelOuMotivo(IntervaloSessao $sessao, array $equipe, string $usuarioId, string $funcao): ?string` (devolve `null` se elegível, ou o código do motivo), que **recebe a lista da equipe já carregada** (`$this->equipe->equipe($ebiId, $igrejaId)` chamada **uma vez** por cópia); `garantirElegivel` passa a usá-lo e continua lançando a mesma `ProblemException`. A cópia usa o mesmo método para o pré-filtro e acumula `{usuario_id, motivo: 'membro_inelegivel'}` em `ignorados`. As mensagens existentes (linhas ~470-471) têm acentuação corrompida (`Ã `, `Ã§Ã£o`): se forem reaproveitadas, corrigir; o `motivo` de `ignorados` é só o código, nunca a mensagem.
  4. Em `DB::transaction`: `criar($sessaoDestinoId, $origem->estimativa_participantes, $elegiveis, $contexto, $autorId, $origem->equipe_id)` (reusa `sessaoEditavel`, `equipeValida`, revalidação estrita e a captura de `UniqueConstraintViolationException` -> 409 `escala_existente`) e auditar `escala.copiada`: `recurso=escala`, `escopo=ebi:<ebi_id>`, `metadados_minimizados = {escala_id, escala_origem_id, sessao_id, sessao_origem_id, copiados, ignorados}` (ids e contagens; **sem nomes**).
  5. Retornar a escala nova e `ignorados`.
- A origem é lida sem `TravaEscala`: uma edição simultânea da origem só altera quais membros são copiados; o destino é sempre revalidado por `criar`. A nova escala ainda não existe para ser travada; a corrida entre duas cópias para a mesma sessão é decidida por `unique(sessao_id)` (409 `escala_existente`).
- **Corrida copiar x desfazer a origem.** Resultados aceitos: 201 (com os membros lidos antes; a nova escala é consistente, sem órfãos), ou 404/403 se a origem sumiu antes da leitura/autorização (a coordenadora pode ver 403 em vez de 404, pois `garantirGerir` roda sobre a escala já ausente; a chefe/`adm_igreja` pode ver 201 com escala parcial ou vazia). Nunca 500 e nunca registro órfão.
- Não copiar as mensagens com mojibake de `GerenciadorEscala`; textos novos com acentos corretos.

### 5.4 HTTP

`EscalaController::copy(CopiarEscalaRequest $request, string $id): JsonResponse`: `autorizarGerenciar($request, $id)` (contexto e território da origem), `$this->gerir->copiar(...)`, resposta `201` com `['escala' => $this->consulta->detalheDaEscala($escala, EscalaVisao::interna($autorId)), 'ignorados' => $ignorados]` (mesma montagem de `store`).

### 5.5 Frontend

- `frontend/src/api/escalas.ts`: `copiarEscala(escalaOrigemId, sessaoId)` com `api.POST('/schedules/{id}/copy', ...)`, `cabecalhos()` e `Idempotency-Key` como as vizinhas.
- **Backend, `equipe_id` no resumo.** `ConsultaEscala::listarDoEbi` (linhas 318-338) passa a incluir `'equipe_id' => $escala === null ? null : (string) $escala->equipe_id` em cada linha. Mudança aditiva: schema `EscalaResumo` do OpenAPI ganha `equipe_id: { type: [string, 'null'] }` (linhas ~3895-3907) e o `schema.d.ts` é regenerado. Necessário para a coordenadora só ver candidatas da própria equipe (sem isso receberia 403 `nao_e_dona_da_escala` ao copiar).
- **Candidatas da origem (chamada própria).** A lista `resumos` da tela vem de `listarEscalas(ebiId, inicio, fim)` com período padrão hoje..hoje+30 (`Escalas.tsx:103-104`, `150`), que não contém a sessão passada/encerrada do caso principal ("repetir a escala do domingo passado"). Ao abrir uma sessão sem escala para montar (quem pode gerir), o front chama `listarEscalas(ebiId, hoje-56d, hoje+30d)` (janela fixa de 8 semanas para trás e 30 dias à frente, documentada aqui), independente do filtro visível, e usa o resultado só para o seletor. Mantém linhas com `escala_id` não nulo, exclui a sessão de destino, ordena da mais recente para a mais antiga. Se o papel atual é `coordenadora`, filtra por `equipe_id` igual à equipe dela (a equipe vem do detalhe/`useAuth` já usado na tela para `podeGerir`; conferir o mecanismo ao implementar); chefe e `adm_igreja` veem todas. Origem mais antiga que 8 semanas não é oferecida (limitação aceita; ampliar a janela é mudança de uma constante).
- `frontend/src/pages/Escalas.tsx`, no bloco de criação (`{!escala && podeGerir && (...)}`, linhas ~448-471): botão **"Copiar de outra sessão"** que abre o seletor acima. Sem candidata (ou enquanto a chamada não terminou, ou se falhou), o botão não aparece. Confirmar chama `copiarEscala`; ao concluir, carregar o detalhe da escala nova, `carregarEscalas()` e mostrar mensagem de sucesso; se `ignorados.length > 0`, acrescentar "N pessoas não foram copiadas porque já não estão elegíveis" (sem nomes; a lista de quem sobrou aparece na própria escala). Erros (403, 409, 422) aparecem com a mensagem do problema.

## 6. Bloco E — Remover a rota individual de contingência (Q4)

Passo **isolado**, em commit próprio, para poder ser revertido sem afetar A, B, D. Quebra de contrato **autorizada** pelo usuário (sistema fora de produção). O que existe hoje e o que muda:

| Item | Hoje | Depois |
|---|---|---|
| Rota | `backend/routes/api.php:320-323`: `POST sessions/{id}/contingency-attendance` (`sessions.attendance.contingency`) e `.../batch` (`sessions.attendance.contingency.batch`) | Só o lote |
| Controller | `PresencaController::contingencia` (linhas 89-99) e imports de `ContingenciaPresencaRequest` (linhas 17-18) | Método e import removidos; `contingenciaLote` (101-117) fica |
| Request | `backend/app/Http/Requests/Agenda/ContingenciaPresencaRequest.php` | Arquivo apagado (o lote usa `ContingenciaLotePresencaRequest`) |
| Contrato de domínio | `RegistrarPresenca::registrarContingencia` (linha 9) | Removido do contrato; `registrarContingenciaLote` (linha 18) fica |
| Serviço | `RegistradorPresenca::registrarContingencia` (linha 80, público; chamado por `registrarContingenciaLote`, linha 138) | `private` (mesma lógica: status `encerrada`, elegibilidade, replay, transação, auditoria `presenca.contingencia`) |
| OpenAPI | path `/sessions/{id}/contingency-attendance` (linhas 2169-2201), schema `PresencaContingenciaInput` (4228-4233); descrição do lote (2206-2212) diz "roda como a contingência individual" | Path e schema removidos; descrição do lote reescrita sem a referência |
| Catálogo | `docs/04-api/endpoints.md` linha 123 | Linha apagada (a 124, do lote, fica) |
| Matriz | `docs/05-seguranca-e-privacidade/matriz-de-autorizacao.md` linha 59 lista a rota individual em `presenca.registrar` (o Gate real é `sessao.gerenciar`, `PresencaController`) | Remover o caminho individual e conferir que o lote consta no Gate certo |
| Frontend | `Presenca.tsx:162` e `Presenca.test.tsx:110` só usam o lote | Sem mudança de código; `schema.d.ts` regenerado sem o path |
| Testes | `backend/tests/Feature/Agenda/ContingenciaTest.php` (5 casos) usa a rota individual | Casos únicos migrados para `ContingenciaLoteTest.php`; `ContingenciaTest.php` apagado (autorizado em Q4) |
| CHANGELOG | 2.22 lista "remover a rota individual de contingência" em "Fora desta versão" | 2.23 registra em **Quebras de contrato** e tira do "Fora" |
| Wiki | `Sessoes-e-agenda.md` (linhas 65-86, 96) e `Fluxo-da-coordenacao.md` (linha 65) descrevem só o lote ("Lançar lista em papel") | Confirmar que nada cita a rota individual; sem mudança esperada |

Migração dos testes (individual -> lote), mantendo a cobertura:

| Caso em `ContingenciaTest.php` | Onde passa a ser coberto (`ContingenciaLoteTest.php`) |
|---|---|
| Lança em sessão encerrada com motivo e auditoria (201, `origem=contingencia`, `motivo`/`escopo` na auditoria) | Já coberto por CT-24 (contagem, auditoria, escopo) |
| Recusa sessão prevista/aberta/cancelada (409) | Já coberto por CT-26 (dataset aberta/prevista/cancelada, 409 `sessao_em_estado_invalido`, nenhuma presença criada) |
| Elegibilidade (`excecao_ausente_ou_invalida`) e unicidade (segunda vez devolve a linha como `ja_existia`) | Elegibilidade já coberta por CT-25 (`inelegivel` + `motivo_bloqueio`); `ja_existia` por CT-24. Acrescentar só a repetição do **mesmo lote** duas vezes (segunda resposta com `ja_existiam` = total e uma única presença por participante) |
| Limite do motivo (2 e 256 caracteres -> 422; 255 aceito; 255 caracteres na auditoria) | CT-27 cobre a validação (2 e 256 -> 422; 255 aceito). Acrescentar um caso com participante elegível e motivo de 255 caracteres, verificando que a coluna `motivo` do evento `presenca.contingencia` guarda os 255 inteiros |
| Auxiliar -> 403 | CT-28 já cobre (outro EBI/auxiliar) |

Depois: ler cada caso migrado contra o original antes de apagar o arquivo; `grep -rn "contingency-attendance" backend/app backend/routes backend/tests frontend/src docs/04-api scripts` só pode achar o `/batch`. **Não incluir `backend/public/spa`**: o bundle compilado do SPA (`backend/public/spa/assets/index-*.js`) é artefato de build, regenerado no build do front; não editar. No caso migrado de auditoria do motivo, manter um motivo com caractere não ASCII (o teste original usava travessão) para preservar a cobertura de codificação.

Risco: `scripts/check-endpoints.py` falha se a linha do catálogo for apagada sem apagar a rota (ou o contrário) em passos diferentes; fazer tudo no mesmo commit.

## 7. Bloco C — Documentação

- `docs/CHANGELOG.md`: versão **2.23** (data de entrega; formato do topo do arquivo, itens em negrito, com **Quebras de contrato** e **Fora desta versão**): A, B, D, **vínculo do responsável pela tela** (PR #52: `POST /me/guardian-requests`, `POST /me/participants`, aba "Pedir vínculo", cadastro assistido recusa responsável), **Quebras de contrato**: remoção de `POST /sessions/{id}/contingency-attendance` (usar `/batch`). "Fora desta versão" nova, sem "copiar escala" nem "remover a rota individual": notificação externa (E12), nova atividade, mesclar presenças, restringir contingência ao território, seletor de igreja, conflito sem bloqueio, transferir dona, coordenadora falta com sessão aberta, reforço após o encerramento. O arquivo `VERSION` não muda.
- `docs/06-arquitetura/decisoes/ADR-0035-desfazer-escala-pendencias-e-copia.md`: seguir o formato do ADR-0034. Decisões: (1) desfazer é remoção física com auditoria; (2) pendências são contadores sem estado; (3) copiar reusa `criar` e ignora inelegíveis; (4) a rota individual de contingência foi removida (contrato quebrado de propósito, sem produção); (5) "nova atividade" continua adiada. Atualizar `docs/06-arquitetura/decisoes/README.md` (índice).
- `docs/wiki/`: `Escalas.md` (Desfazer escala; Copiar de outra sessão; Pendências no Início; permissões), `Fluxo-da-coordenacao.md`, `Fluxo-do-auxiliar.md` (confirmações e vagas no Início), `Mapa-das-telas.md`/`Home.md` se citarem o Início; `Sessoes-e-agenda.md`/`Fluxo-da-coordenacao.md` conferidos para a remoção. Seguir `Manutencao-do-wiki.md`.
- `docs/01-requisitos/rastreabilidade.md`, `docs/01-requisitos/funcionais/RF-07-escalas.md`: ligação com as rotas novas e nota no item 5 (notificação): "dentro do sistema, cartão de pendências no Início (2.23); e-mail/push no E12". `docs/05-seguranca-e-privacidade/matriz-de-autorizacao.md`: linhas de `escala.gerenciar` com as rotas `DELETE /schedules/{id}` e `POST /schedules/{id}/copy`.

## 8. Segurança e autorização

| Ponto | Regra |
|---|---|
| Desfazer | `escala.gerenciar` + território (404 fora) + `DonaDaEscala::garantirGerir` (dona, chefe, `adm_igreja`; chefia só dentro do território). Auxiliar e ministério local: 403 |
| Copiar | Mesma regra de desfazer, aplicada à escala de **origem**, para que quem não é dona não leia membros de outra equipe; destino restrito ao mesmo EBI (422 `sessao_fora_do_ebi`); mesma elegibilidade de `criar` |
| Pendências | Sem Gate; cada contador respeita a regra do próprio domínio (`QuemAprova`, `DonaDaEscala`, `AutorizadorOperacao`) e o território. Nunca devolve nome, id ou texto livre, só inteiros |
| Auditoria | `escala.desfeita` e `escala.copiada` com ids e contagens; sem nome (minimização). `ignorados` na resposta traz `usuario_id` (o chamador já tem acesso à equipe) e código, nunca nome. Leitura de pendências não é auditada |
| Vazamento | Contagem de EBI fora do território seria vazamento: testar com ator de outro EBI. Para `pais`/`super_admin`, gestão = 0 |
| LGPD | Sem dado novo de pessoa; sem criança envolvida |
| Idempotência | `DELETE` e `POST /copy` no grupo `IdempotenciaMiddleware` |
| Remoção da rota individual | Diminui superfície; o lote mantém `sessao.gerenciar` e as mesmas regras |

## 9. Impacto nos módulos existentes

- `Escalas`: `GerirEscala` ganha dois métodos (`desfazer`, `copiar`); todo implementador/dublê precisa ser atualizado (`grep -rn "GerirEscala" backend/tests`).
- `Sessoes`: `RegistrarPresenca` perde `registrarContingencia` (dublês e chamadores a conferir por `grep -rn "registrarContingencia" backend`); `RegistradorPresenca` mantém o método como privado.
- `SessaoResource` expõe `escala_id`: depois de desfazer, volta a `null` (sem mudança de código, só confirmar no teste).
- `ConsultaEscala::listarDoEbi` ganha o campo aditivo `equipe_id` (Bloco D); `minhas` e `DetectorConflito`: sem mudança.
- `Auditoria`: ações novas `escala.desfeita` e `escala.copiada`; nenhum catálogo fechado de ações foi encontrado no código (a busca por `escala.vaga_cancelada` só aparece no serviço, testes e docs).
- Frontend: `Escalas.tsx`, `Inicio.tsx`, `api/escalas.ts`, `schema.d.ts` (`Presenca.tsx` sem mudança).

## 10. Retrocompatibilidade

- Bloco A, B, D: só adições (`DELETE /schedules/{id}`, `GET /me/schedule-pendencies`, `POST /schedules/{id}/copy`); nenhum cliente depende da ausência delas.
- Bloco E: **quebra de contrato** (remoção de `POST /sessions/{id}/contingency-attendance`). Autorizada; o único cliente (o frontend) usa o lote. Registrada no CHANGELOG e no ADR-0035.
- Sem migration: o rollback é reverter o código. O Bloco E é um commit separado justamente para isso.
- O `Inicio` continua funcionando se a chamada de pendências falhar.
