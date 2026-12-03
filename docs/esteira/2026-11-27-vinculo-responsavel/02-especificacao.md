# Especificação técnica

## Solução

Duas rotas novas só para o contexto de responsável, uma escolha nova na decisão da coordenação, uma coluna nova no vínculo, o território do pedido pela presença para a criança sem igreja e o fechamento do cadastro assistido para o responsável. Não há tela nova no menu: tudo entra em **Vínculos**, que já aparece para todos.

### 1. Pedido pela matrícula — `POST /me/guardian-requests`

Controller: `GuardianController::pedirPorMatricula`, em `backend/app/Http/Controllers/Api/V1/GuardianController.php`. Request nova: `backend/app/Http/Requests/Participantes/PedirVinculoPorMatriculaRequest.php`.

1. **Contexto, antes da validação.** O `authorize()` da request lança `ProblemException('acesso_negado', 'Acesso negado', 403, 'Pedido de vínculo é feito no contexto de responsável.')` quando `$this->attributes->get('contexto_atuacao')` não é um `ContextoAtuacao` com `papelCodigo === 'responsavel'`. Como `authorize()` roda antes das regras, a coordenadora recebe 403 mesmo com corpo inválido. Quem acumula papéis manda `X-Acting-Scope` com o contexto de responsável (a tela manda, §7). O limiter (§6) roda antes, então a chamada recusada também conta.
2. **Validação** (só presença e tipo; o formato da matrícula **não** é checado aqui):
   - `matricula`: `required|string|max:32`. Em `prepareForValidation`, normalize **só quando o valor for string**: `if (is_string($v)) { $this->merge(['matricula' => self::normalizarMatricula($v)]); }`, com o método estático público `normalizarMatricula(string $v): string` = `strtoupper((string) preg_replace('/[\s-]/', '', $v))`. Array ou número seguem crus e recebem 422 `validation_failed` da regra `string`, sem `TypeError`. Não use `size:9`: a entrada `ABC` precisa chegar ao passo 3 e receber `matricula_invalida`.
   - `data_nascimento`: `required|date_format:Y-m-d`.
   - `responsavel_nome`: `required|string|max:255`; `tipo_relacao`: `required|string|max:50`; `responsavel_telefone`: `nullable|string|max:30`.
   - **Não há `ebi_id` nesta rota.** O território vem da criança (§4), e sem a pergunta o formulário não revela nada sobre a igreja dela.
3. **Busca e formato.** Método novo `GerirParticipante::porMatriculaEData(string $matricula, string $data): ?Participante`, em `backend/app/Domain/Participantes/Services/GerenciadorParticipante.php` (o controller não toca o model, ADR-0002):
   - se `app(GeradorMatricula::class)->valida($matricula)` for falso, lança `ProblemException('matricula_invalida', 'Dados inválidos', 422, 'Matrícula inválida. Confira os 9 caracteres.')`;
   - senão, `Participante::where('matricula', $m)->where('status', Participante::STATUS_ATIVO)->first()` e compara a data em PHP (`$p->data_nascimento->toDateString() === $data`), porque o cast de data no SQLite difere. Devolve a criança ou `null`.
4. **Sem correspondência** (matrícula inexistente, criança não ativa ou data errada): auditoria `vinculo.pedido_sem_correspondencia`, com `recurso = vinculo_responsavel`, `ator_id`, `escopo = null` e `metadados_minimizados = []`, sem a matrícula nem a data. Responde **202** `{"status":"enviado"}`.
5. **Com correspondência:** `GerirVinculoResponsavel::solicitar($usuarioId, $p->id, ['nome' => responsavel_nome, 'telefone' => responsavel_telefone, 'tipo_relacao' => tipo_relacao], $this->escopos->daIgreja($p->igreja_referencia_id), 'responsavel')`. Para criança sem igreja, o escopo do evento é `null`, como já acontece hoje em `GuardianController::store`. Responde **202** com o mesmo corpo do passo 4.
6. **Duplicidade:** o 409 vem de `solicitar` (§3).

### 2. Cadastro da criança com pedido — `POST /me/participants`

Controller: `GuardianController::cadastrarDependente`. Request nova: `backend/app/Http/Requests/Participantes/CadastrarDependenteRequest.php`.

1. **Contexto:** o mesmo `authorize()` do §1.1 (403 antes da validação). A rota também tem `can:participante.cadastrar`.
2. **Validação:** `nome` (`required|string|max:255`), `nome_social` (`nullable|string|max:255`), `data_nascimento` (`required|date_format:Y-m-d|before_or_equal:today`), `ebi_id` (`required|string` + `Rule::exists('ebis', 'id')->where('status', 'ativo')`), `responsavel_nome` e `tipo_relacao` (`required`), `responsavel_telefone` (`nullable`). `tipo_relacao` é obrigatório aqui porque `solicitar` tem default `'responsavel'`, que esconderia a falta.
3. **Igreja de referência:** `$igrejaId = $this->ebis->dados($ebiId)?->igrejaId` (injete `App\Domain\Organizacao\Contracts\ConsultarEbi`). O responsável não informa ID de igreja. A criança nasce com igreja, então o território é sempre o da igreja.
4. **Gravação** em `DB::transaction`: `GerirParticipante::cadastrar($usuarioId, [nome, nome_social, data_nascimento, 'igreja_referencia_id' => $igrejaId], $escopo)` e `GerirVinculoResponsavel::solicitar($usuarioId, $participante->id, [...], $escopo, 'responsavel')`, com `$escopo = $this->escopos->daIgreja($igrejaId)`. Se qualquer passo falhar, nada fica gravado.
5. **Resposta:** **201** `{"participante": Participante, "vinculo": ResponsavelParticipante}`.

`POST /participants` não muda (P3 = B). `POST /participants/assisted` passa a recusar o responsável (§8).

### 3. Regra de duplicidade em `GerenciadorVinculoResponsavel::solicitar`

Arquivos: `backend/app/Domain/Participantes/Services/GerenciadorVinculoResponsavel.php` e `backend/app/Domain/Participantes/Contracts/GerirVinculoResponsavel.php`.

- Assinatura: `solicitar(string $usuarioId, string $participanteId, array $dados, ?string $escopo = null, ?string $papelSolicitante = null)`. Grava `solicitado_como = $papelSolicitante`.
- **A regra só vale quando `$papelSolicitante === 'responsavel'`.** A coordenadora que registra pedidos na aba **Solicitar** grava a própria conta em `usuario_id` e precisa registrar mãe e pai da mesma criança.
- Com a regra ativa, dentro da transação e antes do `create`, procura linha com o mesmo `usuario_id` e `participante_id` e `fim IS NULL`: `pendente` ou `aguardando_documento` → 409 `pedido_em_aberto`, "Você já tem um pedido em aberto para esta criança."; `aprovada` → 409 `vinculo_ja_aprovado`, "Você já tem vínculo aprovado com esta criança."; `recusada` → pode pedir de novo.
- `GuardianController::store` repassa `$this->contexto($request)?->papelCodigo`, então o responsável que repete pela rota antiga também recebe 409.
- Sem trava de linha (R1).

### 4. Território do pedido: igreja da criança ou presença válida

Decisão P2: para criança sem igreja de referência, decide a coordenação do EBI onde a criança tem presença válida.

- **Reuso, sem método novo:** `AutorizacaoParticipante::ligado($contexto, $participante, $operacao)` (`backend/app/Support/Participantes/AutorizacaoParticipante.php:114`) já faz exatamente isso. Com igreja, só a igreja conta (`cobreIgreja`); sem igreja, conta a presença `valida` em EBI do escopo (`ConsultarPresenca::ebisComPresencaValida`); Super Admin passa pela matriz. É a regra que a correção e a mesclagem já usam (ADR-0027).
- `VisibilidadeVinculoResponsavel::listar` (`backend/app/Support/Participantes/VisibilidadeVinculoResponsavel.php:50-51`): mantém a via de propriedade; troca `$this->autorizacao->pode($contexto, $atorId, $vinculo->participante, Operacoes::VINCULO_GERENCIAR)` por `pode(...) || $this->autorizacao->ligado($contexto, $vinculo->participante, Operacoes::VINCULO_GERENCIAR)`.
- `GuardianRequestController::update` (`backend/app/Http/Controllers/Api/V1/GuardianRequestController.php:42`): troca `cobreTerritorio(...)` por `ligado(...)`. Fora do território a resposta continua 404.
- **Comportamento com várias presenças (P6) e sem presença (P5):** com `ligado` como está, (a) a coordenação de **cada** EBI onde a criança tem presença válida vê e pode decidir, e vale a primeira decisão; (b) sem presença, só o Super Admin vê e decide, e o pedido aparece sozinho para a coordenação depois da primeira presença válida. As duas situações estão em "Pendências para aprovação"; o comportamento descrito é o que `ligado` faz hoje, não uma escolha deste documento.
- **Super Admin:** hoje `cobreTerritorio` devolve falso para criança sem igreja, inclusive para ele (404). Com `ligado`, ele passa a ver e decidir.
- **`ebi_pedido_id` sai do desenho.** Era necessário só para guardar o EBI escolhido pelo responsável; com o território pela presença, não há o que guardar, e a rota da matrícula não pergunta EBI.
- **Pedido e vínculo sem conta na mesma criança:** como os dois usam o mesmo território, a coordenação que decide o pedido vê também os vínculos sem conta da criança sem igreja (via presença). A limitação anterior ("criança sem igreja não abre o diálogo") deixa de existir para a criança com presença.

### 5. Aprovar assumindo o vínculo sem conta

- `DecidirVinculoRequest` ganha `'assumir_vinculo_id' => ['nullable', 'string', 'max:26', 'prohibited_unless:decisao,aprovar']`.
- Assinatura: `GerirVinculoResponsavel::decidir(..., ?string $escopo = null, ?string $assumirVinculoId = null)`.
- **Ordem dentro da transação existente:** carrega o pedido → segregação de funções → **valida o alvo, se veio** → `fill`/`save` do pedido → log do pedido → encerramento do alvo → log do alvo → auditoria.
- **Validação do alvo** (falha = 422 `vinculo_assumido_invalido`, "O vínculo escolhido não é um vínculo sem conta vigente desta criança."): o pedido tem `usuario_id` não nulo e `solicitado_como === 'responsavel'`; o alvo existe, tem o mesmo `participante_id` do pedido, `usuario_id IS NULL`, `validacao = aprovada`, `fim IS NULL` e id diferente do pedido. Como o alvo é da mesma criança, o território do alvo é o mesmo do pedido, já conferido no controller.
- **Encerramento do alvo:** `fim = hoje`, `validacao` continua `aprovada`. Não é apagado (`excecao_etaria.responsavel_concordante_id` pode apontar para ele).
- **Log do alvo** em `solicitacao_vinculo`: `usuario_id` = coordenadora (coluna NOT NULL), `participante_id` = da criança, `responsavel_participante_id` = id do **alvo**, `tipo = revogacao`, `status = recusada` (o que o código grava hoje em toda revogação), `decidido_por` = coordenadora, `decidido_em = now()`, `motivo = "Assumido pelo vínculo {id do pedido}"`.
- A auditoria `vinculo.decidido` recebe `assumiu_vinculo_id`.
- **Filtro novo:** `GET /guardian-requests` aceita `participante_id` (opcional), aplicado em `listar` antes do recorte.
- **Sem correção no produto.** Nenhuma tela ou rota reabre vínculo com `fim`, nem para o Super Admin. Uma escolha errada só se desfaz por intervenção direta no banco, fora do produto. O wiki diz que não há correção e que a coordenação deve conferir nome e relação antes de confirmar. Uma tela de reabertura fica para quando houver o primeiro caso real.
- Pedidos anteriores à migração têm `solicitado_como` nulo e são aprovados sem diálogo (R8).

### 6. Limite de taxa

Em `backend/app/Providers/ApiServiceProvider.php`, um limiter com dois limites (P1 = A):

```php
RateLimiter::for('pedido-vinculo', function (Request $r): array {
    $limites = [Limit::perHour(10)->by('conta:'.$r->user()?->id)];
    $m = $r->input('matricula');
    if ($r->routeIs('me.guardian-requests.store') && is_string($m)) {
        $limites[] = Limit::perHour(5)->by('matricula:'.hash('sha256', PedirVinculoPorMatriculaRequest::normalizarMatricula($m)));
    }

    return $limites;
});
```

- **Por conta:** 10 por hora, contador único nas duas rotas `/me/…`. Toda chamada conta, inclusive 202 sem correspondência, 403, 409 e 422.
- **Por matrícula:** 5 por hora, de quaisquer contas, só em `POST /me/guardian-requests`. A chave é o hash da matrícula normalizada; nada vai para o banco. Valor que não é string fica sem esse limite e recebe 422 da regra.
- O 429 tem corpo padrão do Laravel (`{"message":"Too Many Attempts."}`) e `Retry-After`; a tela decide pelo `response.status`. O OpenAPI documenta o 429 com `$ref Problem`, como o resto do arquivo, e anota a divergência.
- Efeito colateral aceito com P1 = A: quem fizer 5 tentativas com uma matrícula bloqueia por até 1 hora o pedido legítimo daquela criança.

### 7. Frontend

- **`GET /me/ebis` para o responsável.** Em `backend/app/Http/Controllers/Api/V1/MeController.php::ebis`, quando o contexto é `responsavel`, devolva `$this->ebis->todasAtivas()`. O seletor só aparece no modo de cadastro.
- **Contexto enviado.** A aba aparece quando `escopos.some(e => e.papel === 'responsavel')`. Todas as chamadas da aba usam `cabecalhos(undefined, escopoResponsavel)`, com `escopoResponsavel = escopos.find(e => e.papel === 'responsavel')`.
- **Componente novo** `frontend/src/components/PedirVinculo.tsx({ escopo, onSolicitado })`, com dois botões de alternância: **Tenho a matrícula** (Matrícula, Data de nascimento) e **A criança ainda não tem cadastro** (Nome completo, Data de nascimento, **EBI**). Nos dois: **Seu nome**, **Relação com a criança** (`Sugestoes` + `SUGESTOES_RELACAO`), **Telefone (opcional)**.
  - Sucesso pela matrícula: "Pedido enviado. Leve um documento que comprove a relação à coordenação do EBI que a criança frequenta.".
  - Sucesso no cadastro: "Cadastro feito. Matrícula ‹X›. Pedido enviado. Leve um documento que comprove a relação à coordenação do EBI que a criança frequenta.".
  - 429: "Muitos pedidos em pouco tempo. Tente de novo mais tarde."; outros erros: o `detail` de `lerErro`.
- **`frontend/src/pages/Vinculos.tsx`:** aba **Pedir vínculo**; depois do sucesso, recarrega Pedidos **sem trocar de aba**.
- **Diálogo de aprovação:** ao tocar em **Aprovar** num pedido com `solicitado_como === 'responsavel'`, a tela busca `GET /guardian-requests?validacao=aprovada&participante_id=…&finalidade=triagem_vinculo` e filtra `usuario_id === null`. Sem resultado, aprova direto. Com resultado, abre um `Dialog` (`frontend/src/components/ui/dialog.tsx`) com "Esta criança tem responsável cadastrado sem conta. Escolha qual ele assume, ou nenhum. A escolha não pode ser desfeita.", uma opção por vínculo (`nome · relação`) e "Nenhum". **Confirmar aprovação** envia `assumir_vinculo_id` quando há escolha.
- **`ListaNav.tsx`:** `CADASTRO` sem `'responsavel'`.
- **`Dependentes.tsx`:** estado vazio "Peça o vínculo em Vínculos → Pedir vínculo. Quando a coordenação aprovar, a criança aparecerá aqui."

### 8. Cadastro assistido recusa o responsável (P3 = B)

Em `ParticipantController::storeAssisted` (`backend/app/Http/Controllers/Api/V1/ParticipantController.php:44`), **antes** de `escopoDoCadastro` e do `enfileirar` do arquivo:

```php
if ($this->contexto($request)?->papelCodigo === 'responsavel') {
    throw new ProblemException('acesso_negado', 'Acesso negado', 403, 'O cadastro assistido é feito pela coordenação.');
}
```

A matriz não muda: o responsável continua com `participante.cadastrar`, usado por `POST /me/participants` e `POST /participants`.

### 9. Documentação

- `docs/04-api/openapi.yaml` (CRLF, contract-first) e `docs/04-api/endpoints.md`.
- Wiki: `docs/wiki/Fluxo-do-responsavel.md`, `docs/wiki/Mapa-das-telas.md`, `docs/wiki/Participantes.md` e `docs/wiki/images/29-pedir-vinculo.png`.

## Contratos

As matrículas dos exemplos são válidas pelo `GeradorMatricula`: `7K2M9QXAT` (o dígito de `7K2M9QXA` é `T`: como 32 ≡ 1 mod 31, o dígito é a soma dos índices no alfabeto, 7+19+2+20+9+23+29+10 = 119, e 119 mod 31 = 26 = `T`).

### `POST /me/guardian-requests`

Cabeçalhos: `Authorization`; `X-Acting-Scope` com o contexto de responsável (obrigatório para quem acumula papéis; a tela sempre manda); `Idempotency-Key` opcional.

```json
{
  "matricula": "7K2M9QXAT",
  "data_nascimento": "2016-05-10",
  "responsavel_nome": "Marta Souza",
  "tipo_relacao": "mae",
  "responsavel_telefone": "61999990000"
}
```

| Status | Quando | Corpo |
|---|---|---|
| 202 | Com ou sem correspondência | `{"status":"enviado"}` |
| 401 | Sem sessão | problem+json |
| 403 | Contexto diferente de responsável (antes da validação) | problem+json `acesso_negado` |
| 409 | Pedido aberto ou vínculo aprovado da mesma conta para a mesma criança | problem+json `pedido_em_aberto` \| `vinculo_ja_aprovado` |
| 422 | Campo ausente, `matricula` que não é texto ou com mais de 32 caracteres | problem+json `validation_failed` |
| 422 | Matrícula de até 32 caracteres com formato ou dígito inválido | problem+json `matricula_invalida` |
| 429 | 11ª chamada da conta na hora (somando as duas rotas `/me/…`) ou 6ª para a mesma matrícula na hora | `{"message":"Too Many Attempts."}` + `Retry-After` |

### `POST /me/participants`

```json
{
  "nome": "Ana Souza",
  "nome_social": null,
  "data_nascimento": "2016-05-10",
  "ebi_id": "01JD…",
  "responsavel_nome": "Marta Souza",
  "tipo_relacao": "mae",
  "responsavel_telefone": null
}
```

Resposta 201:

```json
{
  "participante": { "id": "01JE…", "matricula": "7K2M9QXAT", "nome": "Ana Souza", "data_nascimento": "2016-05-10", "igreja_referencia_id": "01JC…", "origem_cadastro": "responsavel" },
  "vinculo": { "id": "01JF…", "usuario_id": "01JA…", "participante_id": "01JE…", "nome": "Marta Souza", "tipo_relacao": "mae", "validacao": "pendente", "solicitado_como": "responsavel", "inicio": "2026-11-27", "fim": null }
}
```

Outras respostas: 401, 403 (contexto, antes da validação, ou Gate), 422 e 429 (contador por conta compartilhado).

### `POST /participants/assisted`, resposta nova

403 `acesso_negado` no contexto de responsável.

### `PATCH /guardian-requests/{id}`, campo novo

```json
{ "decisao": "aprovar", "assumir_vinculo_id": "01JB…" }
```

Resposta nova: 422 `vinculo_assumido_invalido`. Com `decisao` diferente de `aprovar`, `assumir_vinculo_id` dá 422 `validation_failed`. A descrição passa a dizer que, para criança sem igreja, o território é o dos EBIs com presença válida.

### `GET /guardian-requests`, filtro novo

`participante_id` (query, opcional, string).

### `ResponsavelParticipante` (schema e resource)

Campo novo `solicitado_como: { type: [string, 'null'] }`.

### OpenAPI

- Schemas novos: `PedidoVinculoMatriculaInput` (`matricula` com `maxLength: 32`, sem `minLength`; **sem `ebi_id`**), `CadastroDependenteInput` (com `ebi_id`) e `CadastroDependente`.
- `DecisaoVinculoInput` ganha `assumir_vinculo_id: { type: [string, 'null'], maxLength: 26 }`.

### Migração

`backend/database/migrations/2026_11_27_100000_add_solicitado_como_to_responsavel_participante_table.php`:

```php
Schema::table('responsavel_participante', function (Blueprint $table): void {
    $table->string('solicitado_como', 40)->nullable();
});
// down: dropColumn('solicitado_como');
```

Linhas existentes ficam com `null`, sem backfill.

### Auditoria

| Ação | Quando | Metadados |
|---|---|---|
| `vinculo.solicitado` (existe) | Pedido criado por qualquer rota | `vinculo_id`, `participante_id`, `tipo` |
| `vinculo.pedido_sem_correspondencia` (nova) | Matrícula e data não batem | nenhum |
| `participante.cadastrado` (existe) | Cadastro pela rota nova | o atual |
| `vinculo.decidido` (existe) | Aprovação | mais `assumiu_vinculo_id` quando houver |

## Decisões

| Decisão | Alternativa descartada | Motivo |
|---|---|---|
| Rotas novas em `/me/…` só para o contexto de responsável | Abrir `GET /participants` ao responsável | A busca por nome expõe crianças de terceiros (RF-03.4). |
| Rota separada para o cadastro (`POST /me/participants`) | Campo `vinculo` opcional em `POST /participants` | Resposta e regras diferem; misturar quebraria CA9. |
| Regra de duplicidade no serviço, só com `papelSolicitante = responsavel` | Regra sempre ativa; ou só nas rotas novas | Sempre ativa quebra a coordenadora que registra mãe e pai; só nas novas deixaria o responsável repetir pela antiga. |
| Sem trava de linha nem suíte de concorrência | `lockForUpdate` + teste em PostgreSQL | O dano da corrida é uma linha repetida que a coordenação recusa. |
| Coluna `solicitado_como` | Descobrir o papel pelos vínculos de acesso do autor | Quem acumula papéis torna a consulta ambígua. |
| Território sem igreja por `AutorizacaoParticipante::ligado` (P2) | Método novo `cobreTerritorioDoVinculo` com `ebi_pedido_id` | `ligado` já existe e já é a regra de correção e mesclagem; a decisão do humano dispensa o EBI do pedido. |
| Sem `ebi_id` na rota da matrícula | Manter o campo obrigatório | O EBI não decide nada nessa rota; o campo só existia para não revelar se a criança tem igreja, e sem ele nada é revelado. |
| 403 de contexto no `authorize()` das requests | Checagem no controller | `authorize()` roda antes das regras: o 403 não depende do corpo. |
| Normalização só para string | Normalizar sempre | Array ou número dariam `TypeError` (500); a regra `string` devolve 422. |
| Igreja derivada do EBI no cadastro pelo responsável | Campo livre de ID da igreja | O responsável não conhece IDs. |
| `/me/ebis` devolve `todasAtivas()` para o responsável | Filtrar inativos na tela | A tela não deve mostrar o que a request recusa. |
| Vínculo sem conta encerrado (`fim`), não reatribuído | Trocar o `usuario_id` da linha antiga | Preserva histórico e a referência de `excecao_etaria`. |
| A coordenação escolhe o vínculo assumido (P4) | Casar pelo nome | Decisão do humano; nomes coincidem ou mudam de grafia. |
| Log do alvo com `status = recusada` | `aprovada` | É o que o código grava hoje em toda revogação. |
| Dois limites no mesmo limiter (conta e matrícula) (P1 = A) | Tabela de tentativas | `RateLimiter::for` aceita array de `Limit`; nada vai para o banco. |
| Recusa do responsável só em `/participants/assisted` (P3 = B) | Tirar `participante.cadastrar` da matriz | A matriz é usada pela rota nova; a checagem de contexto basta. |

## Segurança e autorização

- **Quem pede:** só o contexto `responsavel` (403 antes da validação). O cadastro também exige `participante.cadastrar` (`AutorizadorOperacao.php:146`).
- **O pedido não dá acesso:** nasce `pendente`; `/me/participants` só lista vínculos `aprovada` e vigentes, e `GET /participants/{id}` exige `participante.ler`, que o responsável não tem.
- **Quem decide:** com igreja, a coordenação da igreja; sem igreja, a dos EBIs com presença válida (P5 e P6 em aberto). A segregação de funções continua. Quem pede não escolhe mais quem decide (o risco da antiga P2 deixa de existir).
- **Enumeração (P1 = A), risco que sobra:** a resposta é igual com ou sem correspondência; a matrícula tem 40 bits aleatórios e dígito verificador; por matrícula, no máximo 5 tentativas por hora, qualquer que seja o número de contas. Sem saber nada da idade (0 a 12 anos, ~4.400 datas), o atacante que tem a matrícula leva até ~37 dias. Quem viu a criança e acerta a idade com um ano de folga (~730 datas) leva até ~6 dias. O prêmio continua sendo o nome e a data de nascimento da criança, e a auditoria não identifica a criança visada.
- **Cadastro assistido:** o responsável não autoatesta mais vínculo aprovado (CA11).
- **LGPD:** a auditoria sem correspondência não guarda matrícula nem data; nenhum dado da criança vai a quem não acertou os dois.

## Riscos e mitigação

| ID | Risco | Mitigação |
|---|---|---|
| R1 | Corrida de dois pedidos iguais da mesma conta cria duplicata | Aceito: uma linha repetida na triagem, que a coordenação recusa. |
| R2 | Diferença de tempo entre "achou" e "não achou" | Busca por índice único nos dois casos. Aceito, sem medição. |
| R3 | O `throttle` conta 422 de digitação | 10 por hora sobra para o uso normal. |
| R4 | Escolha errada no diálogo de assumir não tem correção no produto | O diálogo mostra nome e relação e avisa que não pode ser desfeito; o wiki repete. |
| R5 | Teste existente em que o **responsável** pede duas vezes a mesma criança passa a receber 409 | T3 roda a pasta de Participantes e ajusta o teste. |
| R6 | `POST /participants` continua aberto ao responsável pela API (criança sem vínculo, em qualquer igreja) | Fora do escopo pela decisão P3 = B. |
| R7 | Responsável recusado insiste no mesmo pedido | Freio pelos dois limites. |
| R8 | Pedido antigo, sem `solicitado_como`, não oferece o diálogo; e o responsável não consegue pedir de novo enquanto ele está pendente (409) | A coordenação recusa o pedido antigo; o responsável pede de novo pela matrícula e o novo oferece o diálogo. |
| R9 | 5 tentativas com uma matrícula bloqueiam por 1 hora o pedido legítimo dela | Aceito com P1 = A; a mensagem do 429 manda esperar. |
| R10 | `criarComMatricula` repete em colisão dentro da transação de `POST /me/participants`; no PostgreSQL a transação já está abortada e a repetição falha (500) | Aceito: colisão em 40 bits é rara, e `cadastrarAssistido` já tem o mesmo comportamento. |
| R11 | Super Admin passa a decidir pedido de criança sem igreja (antes recebia 404) | Intencional: é quem resolve a criança sem presença (P5). |

## Pendências para aprovação

### Decididas pelo humano

- **P1 — enumeração:** A, 5 por hora por matrícula (§6; T12; CA4).
- **P2 — quem decide sem igreja:** a coordenação do EBI onde a criança tem presença válida (§4; CA6; T4).
- **P3 — rotas antigas:** B, recusar o responsável em `POST /participants/assisted` (§8; T13; CA11).
- **P4 — vínculo assumido:** a coordenação escolhe no diálogo (§5; CA8).

### Em aberto — surgiram da decisão P2 (a T4 não começa sem as respostas)

**P5 — Criança sem igreja e sem nenhuma presença válida.** Acontece com criança cadastrada sem igreja pela coordenação (`POST /participants` ou assistido) que ainda não foi a nenhuma sessão.

| Opção | O que acontece | Custo | Risco |
|---|---|---|---|
| **A — Só o Super Admin decide até a primeira presença** | É o que `ligado` faz. O pedido fica pendente; aparece sozinho para a coordenação quando a criança tiver presença válida. | Zero além da T4. | O responsável espera sem saber; o Super Admin raramente olha **Vínculos**. Se a criança nunca for a uma sessão, o pedido nunca é decidido. |
| **B — Sem presença, decide o EBI escolhido pelo responsável no pedido** | Volta o campo `ebi_id` na rota da matrícula e a coluna `ebi_pedido_id`, usados só quando não há igreja nem presença. | ~M: coluna, campo, ramo a mais em `listar` e `update`, casos de teste. | Volta o risco da antiga P2 nesse caso: quem pede escolhe quem decide. O campo obrigatório volta à tela da matrícula. |
| **C — A coordenação de qualquer EBI decide** | Para criança sem igreja e sem presença, `vinculo.gerenciar` em qualquer escopo basta. | ~P: um ramo a mais em `ligado` só para vínculo. | Qualquer coordenação do país aprova o vínculo de uma criança que não conhece. |

**P6 — Criança sem igreja com presença válida em mais de um EBI.**

| Opção | O que acontece | Custo | Risco |
|---|---|---|---|
| **A — Qualquer um desses EBIs decide; vale a primeira decisão** | É o que `ligado` faz. | Zero além da T4. | Duas coordenações veem o mesmo pedido; uma pode recusar o que a outra aprovaria. A segregação de funções vale. |
| **B — Só o EBI da presença válida mais recente** | Método novo `ConsultarPresenca::ebiDaPresencaValidaMaisRecente(string $participanteId): ?string` e uso dele no lugar de `ligado` em `listar` e `update`. | ~M: método, regra própria (diverge da correção e da mesclagem, que continuam com `ligado`), casos de teste. | Quem frequentou um EBI anos atrás e outro na semana passada fica com o da semana passada; um registro de presença em visita muda quem decide. |

## Respostas à revisão

### Rodada 1

Parecer: `05-revisao.md`, rodada 1.

| Item | Tipo | O que mudou |
|---|---|---|
| Duplicidade quebra a coordenação | Bloqueante | Regra só com `papelSolicitante = responsavel` (§3); B10a e B10b. |
| P1 com risco subestimado | Bloqueante | P1 reescrita; o humano escolheu A (§6). |
| Contradição da aba após o sucesso | Bloqueante | Fica na aba **Pedir vínculo** (§7). |
| Limite: uma rota ou duas | Bloqueante | Contador por conta único nas duas rotas `/me/…`. |
| P3 com custo e risco errados | Recomendado | Reapresentada; o humano escolheu B (§8). |
| Diálogo para pedido da coordenação | Recomendado | Coluna `solicitado_como`; oferta só para `responsavel`. |
| Assumir é irreversível | Recomendado | Ver rodada 2. |
| Campos do log de revogação | Recomendado | Escritos no §5 (`status = recusada`, como o código atual). |
| Formato da matrícula em dois lugares | Recomendado | Formato só em `porMatriculaEData`. |
| Ordem em T7 | Recomendado | Validação do alvo logo após a segregação. |
| Casos sem tarefa | Recomendado | Coluna "Tarefa" no plano de testes. |
| Papéis acumulados | Recomendado | A aba manda o contexto de responsável. |
| EBI ignorado com igreja | Recomendado | Texto "do EBI que a criança frequenta". Com P2 decidida, a rota da matrícula não pergunta mais EBI. |
| `/me/ebis` com inativos e seed | Recomendado | `todasAtivas()` para o responsável; premissa corrigida. |
| Criança sem igreja com vínculo sem conta | Recomendado | Resolvido pela decisão P2: o vínculo sem conta e o pedido têm o mesmo território (§4). |
| Roteiro da captura | Recomendado | T10. |
| Opcionais (T8, 429, F7, recusado, linha 400) | Opcional | Aceitos; recusado registrado como R7. |

### Rodada 2

| Item | Tipo | O que mudou |
|---|---|---|
| Matrículas dos testes inválidas; literal `7K2M9QXA3` | Bloqueante | Literal trocado por `7K2M9QXAT`, com a conta do dígito em "Contratos". `04` "Dados e ambiente" manda criar a criança com `'matricula' => app(GeradorMatricula::class)->gerar()` em todo caso com correspondência; B5 deriva a entrada dessa matrícula; B4 usa `7K2M9QXA0` (dígito ≠ `T`). T10 usa `7K2M9QXAT`: as matrículas do `ParticipanteSeeder` (`'SEED'` + 4 hex, 8 caracteres) não passam em `valida`, e a matrícula válida sem correspondência já mostra "Pedido enviado" (CA2), que é o que a captura precisa. |
| `normalizarMatricula` com array ou número | Recomendado | Normaliza só string (§1.2) e o limiter só aplica o limite por matrícula a string (§6). B4 ganha `{"matricula": ["x"]}` → 422 `validation_failed`. |
| P1, cenário de idade conhecida | Recomendado | "Segurança e autorização" traz os dois cenários (~37 e ~6 dias). |
| Caminho de correção inexistente | Recomendado | §5 e wiki dizem que não há correção no produto e pedem conferência antes de confirmar; o diálogo avisa. |
| Correção da igreja sem presença dá 403 | Recomendado | O aviso foi retirado: com P2, a criança sem igreja com presença já abre o diálogo, sem corrigir a igreja. Sem presença, cai em P5. |
| 403 depois da validação | Recomendado | Checagem no `authorize()` das duas requests (§1.1, §2.1); B20 testa com corpo vazio. |
| P3 opção A, consequência faltante | Recomendado | Prejudicado: o humano escolheu B, que fecha o autoatestado. |
| R8 com 409 | Opcional | R8 diz que a coordenação recusa o antigo antes. |
| `max:32` × CA2 | Opcional | CA2 separa `matricula_invalida` (até 32) de `validation_failed` (não texto ou acima de 32). |
| `decidir` sem território do alvo | Opcional | Prejudicado: alvo e pedido são da mesma criança e, sem `ebi_pedido_id`, têm o mesmo território (§5). |
| `criarComMatricula` na transação | Opcional | Registrado como R10. |
| Faltam casos de rollback e de leitura | Opcional | B31 (rollback de `/me/participants`) e B32 (pendente não abre `GET /participants/{id}`). |
