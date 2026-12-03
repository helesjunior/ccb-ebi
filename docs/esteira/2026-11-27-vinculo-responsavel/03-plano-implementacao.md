# Plano de implementação

Total: 4P, 9M (T1 a T13). Branch `feat/vinculo-responsavel`.

P1 a P4 já foram decididas (seção "Pendências para aprovação" de `02-especificacao.md`). **P5 e P6 continuam em aberto e travam só a T4.** Se as duas respostas forem A, a T4 segue como está escrita. Se qualquer uma for B ou C, o plano precisa de revisão antes da T4. As demais tarefas não dependem de P5 nem de P6. Se a T4 estiver travada, faça T5 a T13 e deixe a T4 por último, antes da T11.

Os IDs entre parênteses em "Atende" são os casos de `04-plano-testes.md` que a tarefa escreve.

**Matrículas nos testes:** toda criança que precisa ser encontrada pela matrícula é criada com `'matricula' => app(GeradorMatricula::class)->gerar()`. A `ParticipanteFactory` gera 9 caracteres aleatórios sem dígito verificador, que recebem 422 `matricula_invalida`. **Não afrouxe a validação para um teste passar.**

## T1 — Contrato OpenAPI e catálogo

- Arquivos: `docs/04-api/openapi.yaml` (fins de linha CRLF; não converta o arquivo); `docs/04-api/endpoints.md`.
- O que fazer:
  1. Em `/me/participants` (cerca da linha 2665), acrescente `post`:
     - corpo `CadastroDependenteInput`; resposta `201` com `CadastroDependente`;
     - `401`, `403`, `422` e `429` com `$ref: '#/components/responses/Problem'`;
     - parâmetros `XActingScope` e `IdempotencyKey`;
     - descrição: "Só no contexto de responsável (403 antes da validação). Conta no mesmo limite de 10 por hora por conta de `POST /me/guardian-requests`. O 429 vem no formato padrão do Laravel (`message`), não problem+json, com `Retry-After`."
  2. Crie `/me/guardian-requests` com `post`:
     - corpo `PedidoVinculoMatriculaInput`;
     - `202` com `{ type: object, properties: { status: { type: string, enum: [enviado] } } }` e a descrição "Resposta idêntica com ou sem correspondência";
     - `401`, `403`, `409`, `422` e `429`. Na descrição, a regra de enumeração, os dois limites (10 por hora por conta, compartilhado com `/me/participants`, e 5 por hora por matrícula, de quaisquer contas) e a mesma nota do 429.
  3. Em `/me/ebis` (linha 335), acrescente à descrição: "No contexto de responsável, devolve todas as EBIs ativas (seletor do cadastro da criança)."
  4. Em `/participants/assisted` (linha 2524), acrescente à descrição do `403`: "Também quando o contexto é de responsável: o cadastro assistido é feito pela coordenação."
  5. Em `GET /guardian-requests`, acrescente o parâmetro de query `participante_id` (opcional, string). Na descrição de `GET` e de `PATCH /guardian-requests/{id}`, escreva: "Para criança sem igreja de referência, o território é o dos EBIs onde ela tem presença válida."
  6. Em `PATCH /guardian-requests/{id}`, documente o `422 vinculo_assumido_invalido`.
  7. Schemas, perto de `VinculoResponsavelInput` (cerca da linha 3577):
     - `PedidoVinculoMatriculaInput`:
       - required `[matricula, data_nascimento, responsavel_nome, tipo_relacao]`, **sem `ebi_id`**;
       - `matricula`: `{ type: string, maxLength: 32, description: 'Normalizada no servidor (maiúsculas, sem espaço nem hífen); formato e dígito verificador conferidos no servidor (422 matricula_invalida).' }`, **sem** `minLength`, e `example: 7K2M9QXAT`;
       - `data_nascimento` com `format: date`; `responsavel_nome` com `maxLength: 255`; `tipo_relacao` com `maxLength: 50`; `responsavel_telefone` `[string, 'null']` com `maxLength: 30`;
     - `CadastroDependenteInput`: required `[nome, data_nascimento, ebi_id, responsavel_nome, tipo_relacao]`, mais `nome_social` e `responsavel_telefone` opcionais;
     - `CadastroDependente`: `{ participante: Participante, vinculo: ResponsavelParticipante }`;
     - em `ResponsavelParticipante` (linha 3560), acrescente `solicitado_como: { type: [string, 'null'] }`;
     - em `DecisaoVinculoInput` (linha 3584), acrescente `assumir_vinculo_id: { type: [string, 'null'], maxLength: 26 }`.
  8. Em `endpoints.md`, seção "Participantes e responsáveis", acrescente:

     ```
     | POST | `/me/participants` | Cadastrar a criança e abrir o pedido de vínculo *novo* (`no OpenAPI`) | RF-02, RF-03 |
     | POST | `/me/guardian-requests` | Pedir vínculo por matrícula e data de nascimento *novo* (`no OpenAPI`) | RF-03 |
     ```
- Atende: CA1–CA9 e CA11 (contrato) (C1)
- Pronto quando: `python scripts/check-endpoints.py` sai com código 0, e `git diff --stat docs/04-api/openapi.yaml` não mostra o arquivo inteiro alterado (CRLF preservado).
- Estimativa: M

## T2 — Gerar os tipos do frontend

- Arquivos: `frontend/src/api/schema.d.ts` (gerado).
- O que fazer: em `frontend/`, rode `npm run gen:api`. Não edite o arquivo à mão.
- Atende: CA1, CA5, CA8 (tipos)
- Pronto quando: `schema.d.ts` contém `"/me/guardian-requests"`, `assumir_vinculo_id` e `solicitado_como`, e `npm run build` passa.
- Estimativa: P

## T3 — Migração e regra de duplicidade do responsável

- Arquivos:
  - criar `backend/database/migrations/2026_11_27_100000_add_solicitado_como_to_responsavel_participante_table.php`;
  - `backend/app/Domain/Participantes/Models/ResponsavelParticipante.php`;
  - `backend/app/Http/Resources/ResponsavelParticipanteResource.php`;
  - `backend/app/Domain/Participantes/Contracts/GerirVinculoResponsavel.php`;
  - `backend/app/Domain/Participantes/Services/GerenciadorVinculoResponsavel.php`;
  - `backend/app/Http/Controllers/Api/V1/GuardianController.php` (`store`);
  - `backend/tests/Feature/Participantes/VinculoResponsavelTest.php`.
- O que fazer:
  1. Crie a migração da seção "Migração" da especificação: só a coluna `solicitado_como`, com `down` funcional. **Não** crie `ebi_pedido_id`.
  2. Acrescente `solicitado_como` ao `$fillable` do model, e `'solicitado_como' => $this->solicitado_como` ao resource.
  3. Na interface e no serviço, acrescente `?string $papelSolicitante = null` ao fim de `solicitar`.
  4. No serviço:
     - mova a checagem de existência da criança para dentro de `DB::transaction` (mesmo 404);
     - se `$papelSolicitante === 'responsavel'`, antes do `create`:
       ```php
       $aberto = ResponsavelParticipante::query()
           ->where('usuario_id', $usuarioId)->where('participante_id', $participanteId)->whereNull('fim')
           ->whereIn('validacao', [ResponsavelParticipante::VALIDACAO_PENDENTE, ResponsavelParticipante::VALIDACAO_AGUARDANDO_DOCUMENTO, ResponsavelParticipante::VALIDACAO_APROVADA])
           ->value('validacao');
       if ($aberto === ResponsavelParticipante::VALIDACAO_APROVADA) {
           throw new ProblemException('vinculo_ja_aprovado', 'Conflito', 409, 'Você já tem vínculo aprovado com esta criança.');
       }
       if ($aberto !== null) {
           throw new ProblemException('pedido_em_aberto', 'Conflito', 409, 'Você já tem um pedido em aberto para esta criança.');
       }
       ```
     - no `create`, grave `'solicitado_como' => $papelSolicitante`;
     - não use `lockForUpdate` (R1).
  5. Em `GuardianController::store`, passe `$this->contexto($request)?->papelCodigo` como quinto argumento de `solicitar`.
  6. Testes em `VinculoResponsavelTest.php` (rota `POST /participants/{id}/guardians`): B10a e B10b.
  7. Rode a pasta de Participantes. Se algum teste existente fizer o **responsável** pedir duas vezes a mesma criança, troque a segunda chamada para outra conta (R5).
- Atende: CA3 (B10a, B10b)
- Pronto quando: `docker compose run --rm app php artisan test tests/Feature/Participantes` passa.
- Estimativa: M

## T4 — Território pela presença e filtro por criança

**Travada até P5 e P6.** Com as duas respostas A, siga como está.

- Arquivos:
  - `backend/app/Support/Participantes/VisibilidadeVinculoResponsavel.php`;
  - `backend/app/Http/Controllers/Api/V1/GuardianRequestController.php`;
  - `backend/app/Http/Controllers/Api/V1/GuardianController.php` (`pedidos`);
  - `backend/app/Http/Requests/Participantes/ListarVinculosRequest.php`;
  - `backend/tests/Feature/Participantes/ListarVinculosHttpTest.php`.
- O que fazer:
  1. **Não crie método novo.** Use `AutorizacaoParticipante::ligado` (`backend/app/Support/Participantes/AutorizacaoParticipante.php:114`), que já cobre a igreja e, sem igreja, a presença válida.
  2. Em `VisibilidadeVinculoResponsavel::listar`:
     - acrescente o parâmetro `?string $participanteId = null`; quando vier, aplique `$query->where('participante_id', $participanteId)` antes do recorte;
     - no filtro, mantenha a via de propriedade e troque a via territorial por `$this->autorizacao->pode($contexto, $atorId, $vinculo->participante, Operacoes::VINCULO_GERENCIAR) || $this->autorizacao->ligado($contexto, $vinculo->participante, Operacoes::VINCULO_GERENCIAR)`.
  3. Em `ListarVinculosRequest`, acrescente a regra `'participante_id' => ['nullable', 'string', 'max:26']`. Em `GuardianController::pedidos`, repasse `$request->validated('participante_id')`.
  4. Em `GuardianRequestController::update` (linha 42), troque `cobreTerritorio(...)` por `ligado($contexto, $participante, Operacoes::VINCULO_GERENCIAR)`. Fora do território, a resposta continua 404.
  5. Testes (dados em "Dados e ambiente" de `04`): B17, B18, B19, B25, B33 e B34.
- Atende: CA6, CA8 (filtro) (B17, B18, B19, B25, B33, B34)
- Pronto quando: `docker compose run --rm app php artisan test --filter=ListarVinculos` e `docker compose run --rm app php artisan test tests/Feature/Participantes` passam.
- Estimativa: M

## T5 — `POST /me/guardian-requests`, limite por conta e `/me/ebis`

- Arquivos:
  - criar `backend/app/Http/Requests/Participantes/PedirVinculoPorMatriculaRequest.php`;
  - `backend/app/Domain/Participantes/Contracts/GerirParticipante.php` e `backend/app/Domain/Participantes/Services/GerenciadorParticipante.php` (`porMatriculaEData`);
  - `backend/app/Http/Controllers/Api/V1/GuardianController.php`;
  - `backend/app/Http/Controllers/Api/V1/MeController.php` (`ebis`);
  - `backend/app/Providers/ApiServiceProvider.php`;
  - `backend/routes/api.php`;
  - criar `backend/tests/Feature/Participantes/PedidoVinculoMatriculaTest.php`.
- O que fazer:
  1. Crie a request com as regras do §1.2 da especificação, **sem `ebi_id`**:
     - `authorize()` lança 403 `acesso_negado` fora do contexto de responsável (§1.1). Exemplo:
       ```php
       public function authorize(): bool
       {
           $c = $this->attributes->get('contexto_atuacao');
           if (! $c instanceof ContextoAtuacao || $c->papelCodigo !== 'responsavel') {
               throw new ProblemException('acesso_negado', 'Acesso negado', 403, 'Pedido de vínculo é feito no contexto de responsável.');
           }
           return true;
       }
       ```
     - `matricula` é só `required|string|max:32`;
     - `prepareForValidation` normaliza **só se `is_string`**, pelo método estático público `normalizarMatricula`, que a T12 reutiliza.
  2. Crie `porMatriculaEData` conforme o §1.3: o formato é conferido com `GeradorMatricula::valida` (422 `matricula_invalida`); a busca é por criança ativa; a data é comparada em PHP.
  3. Crie `GuardianController::pedirPorMatricula` conforme o §1, passos 3 a 5:
     - registre a auditoria sem correspondência com `$this->auditoria->registrar([...])`, no formato de `pedidos`;
     - responda `response()->json(['status' => 'enviado'], 202)` nos dois caminhos;
     - o escopo do evento é `$this->escopos->daIgreja($p->igreja_referencia_id)`;
     - chame `solicitar(..., 'responsavel')`.
  4. Em `MeController::ebis`, no início: se `$contexto instanceof ContextoAtuacao && $contexto->papelCodigo === 'responsavel'`, use `$this->ebis->todasAtivas()` como lista, com a mesma ordenação e `EbiResumoResource`.
  5. Em `ApiServiceProvider::boot`, registre o limiter `pedido-vinculo` **só com o limite por conta**: `Limit::perHour(10)->by('conta:'.$r->user()?->id)`. A T12 acrescenta o limite por matrícula.
  6. Em `routes/api.php`, no bloco "Vinculos do responsavel" (cerca da linha 197), dentro do grupo `IdempotenciaMiddleware`:

     ```php
     Route::post('me/guardian-requests', [GuardianController::class, 'pedirPorMatricula'])
         ->middleware('throttle:pedido-vinculo')->name('me.guardian-requests.store');
     ```
  7. Escreva os testes, com `criarUsuarioComPapel('responsavel', 'central', 'c1')` e `igrejaComEbi()`: B1 a B9, B12, B14, B20 (só esta rota), B27, B28 e B32.
- Atende: CA1, CA2, CA3, CA4, CA9 (B1–B9, B12, B14, B20, B27, B28, B32)
- Pronto quando: `docker compose run --rm app php artisan test --filter=PedidoVinculoMatricula` passa.
- Estimativa: M

## T6 — `POST /me/participants` (cadastro com pedido)

- Arquivos:
  - criar `backend/app/Http/Requests/Participantes/CadastrarDependenteRequest.php`;
  - `backend/app/Http/Controllers/Api/V1/GuardianController.php`;
  - `backend/routes/api.php`;
  - criar `backend/tests/Feature/Participantes/CadastroDependenteTest.php`.
- O que fazer:
  1. Crie a request com o mesmo `authorize()` da T5 e as regras do §2.2 da especificação (`tipo_relacao` obrigatório).
  2. Crie `GuardianController::cadastrarDependente`:
     - injete `App\Domain\Organizacao\Contracts\ConsultarEbi` no construtor;
     - `$igrejaId = $this->ebis->dados($ebiId)?->igrejaId`;
     - grave com `DB::transaction(fn () => [cadastrar, solicitar(..., 'responsavel')])`;
     - responda 201 com `participante` (`ParticipanteResource`) e `vinculo` (`ResponsavelParticipanteResource`).
  3. Registre a rota no mesmo grupo da T5:

     ```php
     Route::post('me/participants', [GuardianController::class, 'cadastrarDependente'])
         ->middleware(['can:participante.cadastrar', 'throttle:pedido-vinculo'])->name('me.participants.store');
     ```
  4. Escreva os testes B13, B15, B16, B20 (esta rota), B21 e B31.
- Atende: CA4, CA5, CA9 (B13, B15, B16, B20, B21, B31)
- Pronto quando: `docker compose run --rm app php artisan test --filter=CadastroDependente` passa.
- Estimativa: M

## T7 — Aprovar assumindo o vínculo sem conta

- Arquivos:
  - `backend/app/Http/Requests/Participantes/DecidirVinculoRequest.php`;
  - `backend/app/Domain/Participantes/Contracts/GerirVinculoResponsavel.php`;
  - `backend/app/Domain/Participantes/Services/GerenciadorVinculoResponsavel.php`;
  - `backend/app/Http/Controllers/Api/V1/GuardianRequestController.php`;
  - `backend/tests/Feature/Participantes/VinculoResponsavelTest.php`.
- O que fazer:
  1. Na request, acrescente `'assumir_vinculo_id' => ['nullable', 'string', 'max:26', 'prohibited_unless:decisao,aprovar']`.
  2. Na interface e no serviço, acrescente `?string $assumirVinculoId = null` ao fim de `decidir`.
  3. No serviço, dentro da transação existente:
     - **logo após a checagem de segregação e antes do `fill`**, se `$assumirVinculoId !== null`, valide o pedido e o alvo conforme o §5 da especificação e guarde o alvo numa variável;
     - depois do `save` e do log do pedido, encerre o alvo (`fim = hoje`);
     - grave o log do alvo com os campos do §5: `usuario_id` = coordenadora, `responsavel_participante_id` = alvo, `tipo = revogacao`, `status = recusada`, `decidido_por`, `decidido_em` e `motivo`;
     - acrescente `assumiu_vinculo_id` aos metadados de `vinculo.decidido`.
  4. No controller, repasse `$request->validated('assumir_vinculo_id')`.
  5. Escreva os testes B22, B23, B24 e B26.
- Atende: CA8 (B22, B23, B24, B26)
- Pronto quando: `docker compose run --rm app php artisan test --filter=VinculoResponsavel` passa.
- Estimativa: M

## T8 — Tela "Pedir vínculo"

- Arquivos:
  - criar `frontend/src/components/PedirVinculo.tsx`;
  - criar `frontend/src/components/PedirVinculo.test.tsx`;
  - `frontend/src/pages/Vinculos.tsx`;
  - criar `frontend/src/pages/Vinculos.test.tsx`.
- O que fazer:
  1. Crie `PedirVinculo({ escopo, onSolicitado }: { escopo: ContextoAtuacao; onSolicitado: () => void })`:
     - dois botões de alternância: **Tenho a matrícula** e **A criança ainda não tem cadastro**;
     - modo matrícula: **Matrícula** (id `pedido-matricula`, em caixa alta) e **Data de nascimento** (`type="date"`, `max={hojeIso()}`). **Sem seletor de EBI**;
     - modo cadastro: **Nome completo**, **Data de nascimento** e **EBI**. Os EBIs vêm de `api.GET('/me/ebis', { headers: cabecalhos(undefined, escopo) })`, carregados só nesse modo, e vão num `Select` com id `pedido-ebi` que mostra `nome — igreja_nome`, como em `frontend/src/pages/Escalas.tsx:400`;
     - nos dois modos: **Seu nome**, **Relação com a criança** (`Sugestoes` + `SUGESTOES_RELACAO`) e **Telefone (opcional)**;
     - **Enviar pedido** fica desabilitado no modo cadastro enquanto nenhum EBI for escolhido.
  2. Envie por `api.POST('/me/guardian-requests', …)` ou `api.POST('/me/participants', …)`, **sempre** com `headers: cabecalhos(undefined, escopo)`:
     - `response.status === 429`: mostre "Muitos pedidos em pouco tempo. Tente de novo mais tarde.";
     - outro erro: mostre `lerErro(error, 'Não foi possível enviar o pedido.').detail`;
     - sucesso: mostre um `Alert` com `data-testid="pedido-enviado"` e o texto do §7 da especificação (com a matrícula no modo cadastro), limpe os campos e chame `onSolicitado()`.
  3. Em `Vinculos.tsx`:
     - `const escopoResponsavel = escopos.find((e) => e.papel === 'responsavel')`;
     - quando ele existir, acrescente `<TabsTrigger value="pedir">Pedir vínculo</TabsTrigger>` e o `TabsContent` com `<PedirVinculo escopo={escopoResponsavel} onSolicitado={() => void carregar()} />`;
     - **não** chame `setAba`: a aba continua aberta, com a mensagem visível;
     - atualize o comentário de `podeBuscarParticipante`: o responsável pede em **Pedir vínculo**.
  4. Escreva os testes no padrão de `frontend/src/pages/Dependentes.test.tsx` (mock de `../api/client`): F1 a F6 em `PedirVinculo.test.tsx`; F11 e F12 em `Vinculos.test.tsx`.
- Atende: CA1, CA2, CA3, CA4, CA5, CA9 (F1–F6, F11, F12)
- Pronto quando: `npm run test -- PedirVinculo Vinculos` e `npm run lint` passam.
- Estimativa: M

## T9 — Diálogo de aprovação, menu e Dependentes

- Arquivos:
  - `frontend/src/pages/Vinculos.tsx`;
  - `frontend/src/pages/Vinculos.test.tsx`;
  - `frontend/src/components/layout/ListaNav.tsx`;
  - `frontend/src/components/layout/ListaNav.test.tsx`;
  - `frontend/src/pages/Dependentes.tsx`.
- O que fazer:
  1. Em `Vinculos.tsx`, `decidir(id, 'aprovar')`, num pedido com `solicitado_como === 'responsavel'`, busca os vínculos sem conta da criança (§7 da especificação).
     - Se houver algum, abre um `Dialog` com o aviso do §7 e `input type="radio"` nativos (`name="assumir"`): primeiro "Nenhum", depois `nome · rotuloStatus(tipo_relacao)` de cada vínculo.
     - **Confirmar aprovação** chama o PATCH com `assumir_vinculo_id` quando há escolha.
     - Um erro aparece dentro do diálogo, que continua aberto.
     - Pedido sem `solicitado_como === 'responsavel'` é aprovado direto, como hoje.
  2. Em `ListaNav.tsx:79`, tire `'responsavel'` de `CADASTRO`.
  3. Em `ListaNav.test.tsx`, escreva F7:
     ```ts
     it('Cadastro assistido nao aparece para o responsavel', () => {
       expect(ids(['responsavel'])).not.toContain('cadastro-assistido')
       for (const papel of ['super_admin', 'adm_igreja', 'coordenadora', 'coordenadora_chefe', 'auxiliar']) {
         expect(ids([papel])).toContain('cadastro-assistido')
       }
     })
     ```
  4. Em `Dependentes.tsx`, troque o texto do estado vazio pelo do §7 da especificação. Se algum teste de `Dependentes.test.tsx` procurar o texto antigo, atualize-o.
  5. Em `Vinculos.test.tsx`, escreva F8, F9, F10 e F13.
- Atende: CA7, CA8 (F7–F10, F13)
- Pronto quando: `npm run test` e `npm run build` passam.
- Estimativa: M

## T10 — Wiki e captura

- Arquivos:
  - `docs/wiki/Fluxo-do-responsavel.md`;
  - `docs/wiki/Mapa-das-telas.md`;
  - `docs/wiki/Participantes.md`;
  - criar `docs/wiki/images/29-pedir-vinculo.png`;
  - criar `docs/esteira/2026-11-27-vinculo-responsavel/06-entrega.md` só se a captura falhar.
- O que fazer:
  1. `Fluxo-do-responsavel.md`:
     - **§1** passa a se chamar "Pedir vínculo com a criança" e tem passos numerados: menu **Administração → Vínculos** → aba **Pedir vínculo** → **Tenho a matrícula** (matrícula e data de nascimento) ou **A criança ainda não tem cadastro** (nome, data de nascimento e EBI) → **Seu nome**, **Relação com a criança** e **Telefone** → **Enviar pedido**.
     - Em seguida, explique que:
       - a resposta é sempre "Pedido enviado";
       - o pedido aparece em **Pedidos** se a matrícula e a data estiverem certas;
       - o responsável deve **levar um documento que comprove a relação à coordenação do EBI que a criança frequenta**;
       - a matrícula está com a coordenação ou num documento do EBI.
     - Inclua `![Pedir vínculo](images/29-pedir-vinculo.png)` só se a imagem existir (passo 5).
     - **§5:** quem foi atendido no Cadastro assistido e criou a conta depois pede o vínculo pela matrícula. Na aprovação, a coordenação liga a essa conta o cadastro feito com ele.
     - **Dúvidas:**
       - "Posso cadastrar meu filho sozinho?" → "Sim, em Vínculos → Pedir vínculo → A criança ainda não tem cadastro";
       - nova: "Enviei e não aparece em Pedidos" → confira a matrícula e a data e envie de novo; depois de muitos envios, espere 1 hora;
       - nova: "Apareceu 'já tem um pedido em aberto'".
  2. `Mapa-das-telas.md`:
     - na linha 15, tire "Responsável" do Cadastro assistido;
     - na linha 19 e na seção "Vínculos" (linha 126), diga que o responsável pede na aba **Pedir vínculo**.
  3. `Participantes.md`:
     - a seção "Vínculo com o responsável" passa a dizer que:
       - o responsável pede pela tela e a coordenação decide;
       - para criança sem igreja de referência, decide a coordenação do EBI onde a criança tem presença;
       - quando a criança tem responsável sem conta, a aprovação pergunta qual deles o responsável assume.
     - Acrescente o aviso para a coordenação: **a escolha não pode ser desfeita no sistema. Confira o nome e a relação antes de confirmar.** Não cite Super Admin nem outro caminho de correção, porque ele não existe.
     - Na tabela "Quem faz o quê", tire "responsável" do Cadastro assistido.
  4. **Ambiente** (na raiz do repositório; só dados de demonstração e só banco local):
     1. `docker compose up -d --build`; espere `docker compose ps` mostrar `app` como `healthy`.
     2. `docker compose exec app php artisan migrate --seed` e `docker compose exec app php artisan db:seed --class=UsuariosTesteSeeder`. O `DatabaseSeeder` não chama esse seeder.
     3. Em `frontend/`: `npm ci` e `npm run build`. O build grava em `backend/public/spa`, servido em `http://localhost:8000`.
     4. Entre em `http://localhost:8000` com `responsavel@ebi.test`, senha `senha123` (`UsuariosTesteSeeder.php:32`). O papel `responsavel` não pede segundo fator.
  5. **Captura:**
     - janela de cerca de 1280 × 800, em PNG;
     - em **Vínculos → Pedir vínculo → Tenho a matrícula**, preencha a matrícula `7K2M9QXAT`, a data `2016-05-10`, "Marta Souza" e "mãe" e toque em **Enviar pedido**;
     - a matrícula é válida e não existe na base, então a tela mostra "Pedido enviado…" (CA2). As matrículas do `ParticipanteSeeder` (`SEED…`) não têm o formato válido e dariam "Matrícula inválida";
     - capture com a mensagem visível. Nenhuma captura pode mostrar dado real nem o terminal;
     - salve como `docs/wiki/images/29-pedir-vinculo.png`.
  6. **Se a captura não puder ser feita** (sem navegador, ou o ambiente não sobe):
     - não crie a imagem e não insira a referência no §1;
     - crie `06-entrega.md` com a tabela "Capturas" (`| Arquivo | Situação | Motivo |`) registrando `29-pedir-vinculo.png` como pendente.
- Atende: CA10 (D1)
- Pronto quando:
  - os links da wiki não têm `.md`;
  - `grep -n "Cadastro assistido" docs/wiki/Mapa-das-telas.md` não mostra "Responsável" na linha da tabela;
  - `grep -n "Super Admin" docs/wiki/Participantes.md` não mostra caminho de correção do vínculo assumido;
  - `docs/wiki/images/29-pedir-vinculo.png` existe e é referenciada no §1, **ou** a falta está em `06-entrega.md` e o §1 não referencia a imagem.
- Estimativa: M

## T12 — Limite por matrícula (P1 = A)

Feita depois da T5 e antes da T11.

- Arquivos: `backend/app/Providers/ApiServiceProvider.php`; `backend/tests/Feature/Participantes/PedidoVinculoMatriculaTest.php`.
- O que fazer:
  1. Troque o limiter da T5 pelo do §6 da especificação. Ele devolve um array e acrescenta `Limit::perHour(5)->by('matricula:'.hash('sha256', …))` só quando a rota é `me.guardian-requests.store` **e** `matricula` é string.
  2. Escreva os testes B29 e B30.
- Atende: CA4 (B29, B30)
- Pronto quando: `docker compose run --rm app php artisan test --filter=PedidoVinculoMatricula` passa.
- Estimativa: P

## T13 — Cadastro assistido recusa o responsável (P3 = B)

- Arquivos: `backend/app/Http/Controllers/Api/V1/ParticipantController.php`; `backend/tests/Feature/Participantes/CadastroAssistidoTest.php`.
- O que fazer:
  1. Em `storeAssisted` (linha 44), **antes** de `escopoDoCadastro` e do upload, acrescente a checagem do §8 da especificação. Use o `contexto()` já existente no controller (linha 201).
  2. Escreva o teste B35.
- Atende: CA11 (B35)
- Pronto quando: `docker compose run --rm app php artisan test tests/Feature/Participantes` passa.
- Estimativa: P

## T11 — Checagem final

Fica por último: roda depois da T12, da T13 e da T4.

- Arquivos: nenhum novo.
- O que fazer: rode todos os comandos de "Como rodar" de `04-plano-testes.md` e corrija o que falhar (pint, phpstan, lint e build).
- Atende: todos (C1 e conferência geral)
- Pronto quando: todos os comandos de "Como rodar" passam.
- Estimativa: P
