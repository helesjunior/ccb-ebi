# Plano de testes

## Como rodar

```bash
# Backend (na raiz do repositório)
docker compose exec app php artisan optimize:clear
docker compose run --rm app php artisan migrate --pretend          # confere a migração nova
docker compose run --rm app composer test
docker compose run --rm app php artisan test --filter=PedidoVinculoMatricula
docker compose run --rm app php artisan test --filter=CadastroDependente
docker compose run --rm app php artisan test --filter=VinculoResponsavel
docker compose run --rm app php artisan test --filter=ListarVinculos
docker compose run --rm app php artisan test --filter=CadastroAssistido
docker compose run --rm app composer pint -- --test
docker compose run --rm app composer phpstan

# Contrato
python scripts/check-endpoints.py

# Frontend (em frontend/)
npm run gen:api
npm run test
npm run lint
npm run build
```

## Casos

A coluna "Tarefa" indica a tarefa de `03-plano-implementacao.md` que escreve o caso. "M" é uma matrícula gerada por `app(GeradorMatricula::class)->gerar()` (ver "Dados e ambiente").

| ID | Critério | Nível | Tarefa | Cenário | Resultado esperado |
|---|---|---|---|---|---|
| B1 | CA1 | integração | T5 | O responsável envia M e a data correta de uma criança com igreja (EBI X) | 202 `{"status":"enviado"}`. Existe 1 vínculo `pendente` da conta, com `solicitado_como = responsavel`. `vinculo.solicitado` tem escopo `ebi:X`. `GET /me/participants` vem vazio |
| B2 | CA1 | integração | T5 | Depois de B1, o responsável chama `GET /guardian-requests?finalidade=x` | O pedido aparece com `participante.nome` e `participante.matricula` |
| B3 [COMPLEXO] | CA2 | integração | T5 | Primeiro uma matrícula válida inexistente (`7K2M9QXAT`, sem criança com ela); depois M com a data errada | Nos dois, 202 com JSON **idêntico** ao de B1 e nenhum vínculo criado. Há um `vinculo.pedido_sem_correspondencia` com `metadados_minimizados` vazio, e a matrícula não aparece em nenhum campo do evento |
| B4 | CA2 (erro) | integração | T5 | Matrículas `ABC`, `7K2M9QXA0` (dígito ≠ `T`) e `7K2M9QXAU` (U fora do alfabeto); depois `{"matricula": ["x"]}`, `{"matricula": 123}` e 33 caracteres | Nos três primeiros, 422 com `code = matricula_invalida`. Nos três últimos, 422 `validation_failed`, sem 500. Nenhum evento de auditoria |
| B5 | CA2 | integração | T5 | Entrada derivada de M: `strtolower(substr(M,0,4).'-'.substr(M,4))`, com a data correta | 202 e pedido criado (normalização) |
| B6 | CA2 | integração | T5 | Criança com M e `status = mesclado`; M e a data corretas | 202 e nenhum vínculo (criança não ativa conta como sem correspondência) |
| B7 | CA3 | integração | T5 | Repetir B1 com o pedido `pendente`; depois com ele em `aguardando_documento` | 409 `pedido_em_aberto`; contagem de vínculos inalterada |
| B8 | CA3 | integração | T5 | Repetir B1 com o vínculo `aprovada` e vigente | 409 `vinculo_ja_aprovado` |
| B9 | CA3 | integração | T5 | Repetir B1 depois de `recusar` | 202 e um segundo vínculo `pendente` |
| B10a | CA3 | integração | T3 | O responsável chama `POST /participants/{id}/guardians` duas vezes; a coordenadora recusa; ele chama de novo | 201, 409 `pedido_em_aberto`, 201 |
| B10b | CA3 | integração | T3 | A coordenadora chama `POST /participants/{id}/guardians` duas vezes para a mesma criança ("Mãe", "Pai") | 201 nos dois; dois vínculos `pendente`, com `solicitado_como = coordenadora` |
| B12 [COMPLEXO] | CA4 | integração | T5 | 10 chamadas a `/me/guardian-requests` com matrículas distintas (mistura de acerto, sem correspondência e 422), depois a 11ª | As 10 primeiras não são 429. A 11ª é 429 com `Retry-After` e não cria vínculo |
| B13 [COMPLEXO] | CA4 | integração | T6 | 6 chamadas a `/me/guardian-requests` (matrículas distintas) e 4 a `/me/participants`; depois a 11ª, em `/me/participants` | A 11ª é 429 (contador único) e `Participante::count()` não muda |
| B14 [COMPLEXO] | CA4 | integração | T5 | Outra conta chama depois que a primeira estourou o limite | 202 (o limite é por conta) |
| B15 | CA5 | integração | T6 | `POST /me/participants` com EBI X | 201. `participante.matricula` passa em `GeradorMatricula::valida`. `igreja_referencia_id` é a igreja do EBI X. `vinculo.validacao = pendente`. `participante.cadastrado` e `vinculo.solicitado` têm escopo `ebi:X` |
| B16 | CA5 (erro) | integração | T6 | Sem `nome`; sem `data_nascimento`; sem `ebi_id`; sem `responsavel_nome`; sem `tipo_relacao`; `ebi_id` inexistente; EBI inativo; data futura | 422 em todos. `Participante::count()` e `ResponsavelParticipante::count()` não mudam |
| B17 [COMPLEXO] | CA6 | integração | T4 | Criança **sem** igreja, com presença `valida` numa sessão do EBI A e vínculo pendente; coordenadoras dos EBIs A e B | A vê o pedido em `GET /guardian-requests` e aprova (200). B não vê e recebe 404 no PATCH |
| B18 [COMPLEXO] | CA6 | integração | T4 | Criança **com** a igreja do EBI A e presença `valida` no EBI B; pedido pendente | A decide (200). B não vê e recebe 404 |
| B19 | CA6 | integração | T4 | Cenário de B17, mas a criança passa a ter a igreja do EBI B (update direto no model) | B vê e decide; A deixa de ver |
| B20 [COMPLEXO] | CA9 | integração | T5, T6 | A coordenadora (contexto `ebi`) chama `POST /me/guardian-requests` e `POST /me/participants`, primeiro com corpo válido e depois com corpo vazio `{}` | 403 `acesso_negado` nos quatro (nunca 422); nada gravado |
| B21 | CA9 | integração | T6 | A coordenadora usa `POST /participants` | 201; nenhum `responsavel_participante` criado |
| B22 | CA8 | integração | T7 | Criança com igreja, vínculo sem conta `aprovada` (V0) e pedido pendente do responsável (P, `solicitado_como = responsavel`); a coordenadora aprova P com `assumir_vinculo_id = V0` | P fica `aprovada`. V0 fica com `fim = hoje` e continua `aprovada`. Há log `solicitacao_vinculo` com `responsavel_participante_id = V0`, `usuario_id` = coordenadora, `tipo = revogacao` e `status = recusada`. `vinculo.decidido` traz `assumiu_vinculo_id`. `GET /me/participants` do responsável lista a criança |
| B23 [COMPLEXO] | CA8 (erro) | integração | T7 | `assumir_vinculo_id` aponta para: vínculo de outra criança; vínculo com conta; vínculo encerrado; o próprio P; id inexistente | 422 `vinculo_assumido_invalido`; P continua `pendente`; nenhum `fim` gravado (rollback) |
| B24 | CA8 (erro) | integração | T7 | `assumir_vinculo_id` com `decisao = recusar` | 422 `validation_failed` |
| B25 | CA8 | integração | T4 | A coordenadora chama `GET /guardian-requests?validacao=aprovada&participante_id=<id>` | Só os vínculos daquela criança |
| B26 [COMPLEXO] | CA8 (erro) | integração | T7 | Pedido registrado pela coordenadora (`solicitado_como = coordenadora`); outra coordenadora aprova com um `assumir_vinculo_id = V0` válido | 422 `vinculo_assumido_invalido`; V0 sem `fim`; pedido `pendente` |
| B27 | CA5 | integração | T5 | `GET /me/ebis` com contexto de responsável, havendo 2 EBIs ativos e 1 inativo; repetir com responsável de escopo `ebi` (como no seed) | Os 2 ativos, sem o inativo, nos dois casos |
| B28 [COMPLEXO] | CA9 | integração | T5 | Usuário com os vínculos `responsavel` (central) e `coordenadora` (ebi) chama `/me/guardian-requests` com o `X-Acting-Scope` de responsável; depois com o de coordenadora | 202; depois 403 `acesso_negado` |
| B29 [COMPLEXO] | CA4 | integração | T12 | 5 contas diferentes pedem M com datas erradas; uma 6ª conta pede M com a data **certa**; uma 7ª conta pede outra matrícula válida | 202 nas 5. A 6ª recebe 429 e nenhum vínculo é criado. A 7ª recebe 202 |
| B30 [COMPLEXO] | CA4 | integração | T12 | 5 contas pedem M em grafias diferentes (maiúsculas, minúsculas, com hífen e com espaço), depois uma 6ª conta com M; à parte, 6 contas enviam `{"matricula": ["x"]}` | A 6ª grafia recebe 429 (a chave usa a matrícula normalizada). As 6 chamadas com array recebem 422 `validation_failed`, nunca 429 nem 500 |
| B31 | CA5 (erro) | integração | T6 | `POST /me/participants` com `GerirVinculoResponsavel::solicitar` simulado para lançar exceção | Resposta 500. `Participante::count()` e `ResponsavelParticipante::count()` não mudam (rollback) |
| B32 [COMPLEXO] | CA1 | integração | T5 | Depois de B1, o responsável chama `GET /participants/{id}` da criança | 403; o pedido pendente não dá leitura |
| B33 [COMPLEXO] | CA6 (P5-A) | integração | T4 | Criança **sem** igreja e **sem** presença, com pedido pendente; coordenadoras A e B; Super Admin | A e B não veem e recebem 404 no PATCH. O Super Admin vê e decide (200). *Reescrever se P5 ≠ A.* |
| B34 [COMPLEXO] | CA6 (P6-A) | integração | T4 | Criança **sem** igreja, com presença `valida` nos EBIs A e B e pedido pendente | As coordenadoras A e B veem o pedido. A aprova (200). *Reescrever se P6 ≠ A.* |
| B35 [COMPLEXO] | CA11 | integração | T13 | O responsável chama `POST /participants/assisted` com evidência válida; depois a coordenadora faz o mesmo | Responsável: 403 `acesso_negado`, sem participante, vínculo ou consentimento, e `Storage` sem arquivo novo. Coordenadora: 201, como hoje |
| F1 | CA1 | unidade (vitest) | T8 | `PedirVinculo`, modo matrícula, e o POST devolve 202 | `pedido-enviado` mostra "Pedido enviado. Leve um documento que comprove a relação à coordenação do EBI que a criança frequenta."; `onSolicitado` é chamado; nenhum `GET /me/ebis` |
| F2 | CA2 | unidade | T8 | O POST devolve 422 com o `detail` "Matrícula inválida. Confira os 9 caracteres." | Mostra o texto |
| F3 | CA3 | unidade | T8 | O POST devolve 409 com `detail` | Mostra o `detail`; `onSolicitado` não é chamado |
| F4 | CA4 | unidade | T8 | O POST devolve `response.status = 429` sem `detail` | Mostra "Muitos pedidos em pouco tempo. Tente de novo mais tarde." |
| F5 | CA5 | unidade | T8 | Modo **A criança ainda não tem cadastro**; o POST devolve 201 com a matrícula `7K2M9QXAT` | A mensagem contém "Matrícula 7K2M9QXAT" |
| F6 | CA5 | unidade | T8 | Modo cadastro; `GET /me/ebis` devolve dois EBIs | O seletor mostra `nome — igreja_nome`; **Enviar pedido** fica desabilitado sem EBI escolhido |
| F7 | CA7 | unidade | T9 | `ids(['responsavel'])` e `ids([papel])` para Super Admin, Admin da igreja, coordenadora, coordenadora chefe e auxiliar | Sem `cadastro-assistido` para o responsável; com o item para os demais |
| F8 | CA8 | unidade | T9 | `Vinculos`: aprovar pedido com `solicitado_como = responsavel`; o GET de aprovados da criança devolve um vínculo com `usuario_id: null` | O diálogo abre com o aviso "A escolha não pode ser desfeita."; ao escolher e confirmar, o PATCH recebe `{decisao:'aprovar', assumir_vinculo_id}` |
| F9 | CA8 | unidade | T9 | Mesmo cenário, mas o GET devolve lista vazia | PATCH direto, sem diálogo |
| F10 | CA8 (erro) | unidade | T9 | O PATCH do diálogo devolve 422 | O `detail` aparece dentro do diálogo, que continua aberto |
| F11 | CA1 | unidade | T8 | `Vinculos` com escopos `[responsavel]`; depois `[coordenadora]`; depois um envio com sucesso em **Pedir vínculo** | A aba **Pedir vínculo** aparece só no primeiro. Após o sucesso, a aba continua selecionada e o GET de pedidos é refeito |
| F12 | CA9 | unidade | T8 | `Vinculos` com escopos `[coordenadora, responsavel]` e contexto ativo de coordenadora; enviar um pedido no modo cadastro | As chamadas a `/me/ebis` e `/me/participants` levam `X-Acting-Scope: papel=responsavel;…` |
| F13 | CA8 | unidade | T9 | Aprovar pedido com `solicitado_como = coordenadora` | Nenhum GET de aprovados; PATCH direto, sem `assumir_vinculo_id` |
| D1 | CA10 | revisão manual | T10 | Ler `Fluxo-do-responsavel.md`, `Mapa-das-telas.md` e `Participantes.md` | O §1 descreve Vínculos → Pedir vínculo. A imagem `29-pedir-vinculo.png` existe e é referenciada, ou a falta está em `06-entrega.md` e não há referência. O responsável não aparece no Cadastro assistido. O aviso diz que a escolha não pode ser desfeita, sem prometer correção. Links sem `.md` |
| C1 | CA1–CA9, CA11 | contrato | T1 | `python scripts/check-endpoints.py` | Código de saída 0 |

## Dados e ambiente

- **Matrícula válida obrigatória.** A `ParticipanteFactory` gera `strtoupper(Str::random(9))`, sem dígito verificador e com I, L, O e U possíveis. Esses valores recebem 422 `matricula_invalida`.
  - Em todo caso que espera correspondência (B1, B2, B5–B9, B12, B22, B28, B29, B30, B32), crie a criança com `'matricula' => app(GeradorMatricula::class)->gerar()`, por exemplo `participanteNaIgreja($igreja, ['matricula' => app(GeradorMatricula::class)->gerar(), 'data_nascimento' => '2016-05-10'])`.
  - Nos casos que precisam de várias matrículas distintas (B12, B13, B29), gere uma por chamada.
  - `7K2M9QXAT` é válida (o dígito de `7K2M9QXA` é `T`). Use-a só onde **não** deve haver criança com ela (B3, F5).
- Os testes de Feature do Pest rodam com SQLite e cache `array`. O `beforeEach` de `backend/tests/Pest.php` limpa o cache, o que zera o rate limiter entre os testes.
- Helpers:
  - `criarUsuarioComPapel('responsavel', 'central', 'c1')` e `criarUsuarioComPapel('coordenadora', 'ebi', $ebi->id)`;
  - `igrejaComEbi()` e `participanteNaIgreja($igreja, [...])`;
  - `Participante::factory()->create(['igreja_referencia_id' => null])` para criança sem igreja;
  - `ResponsavelParticipante::factory()->create(['usuario_id' => null, 'validacao' => 'aprovada'])` para o vínculo do cadastro assistido;
  - `Ebi::factory()->create(['status' => 'inativo'])`.
- **Presença válida** (B17, B18, B19, B33, B34): copie `correcaoPresencaValida` de `backend/tests/Feature/Participantes/CorrecaoParticipanteTest.php:33-40`, ou seja, `Sessao::factory()->create(['ebi_id' => …, 'igreja_id' => …])` seguido de `Presenca::factory()->create(['sessao_id' => …, 'participante_id' => …, 'registrado_por' => …, 'status' => Presenca::STATUS_VALIDA])`.
- Cabeçalho da coordenadora: `X-Acting-Scope: papel=coordenadora;escopo=ebi:<id>`, como em `VinculoResponsavelTest.php`. Super Admin: `criarUsuarioComPapel('super_admin', 'central', 'c1')`.
- B28: crie o segundo vínculo de acesso do mesmo usuário com `VinculoAcesso::query()->create([...])`, como em `GerenciadorConta.php:69-77`.
- B31: `$this->mock(GerirVinculoResponsavel::class, fn ($m) => $m->shouldReceive('solicitar')->andThrow(new RuntimeException('falha')))`.
- B35 usa o `beforeEach` de `CadastroAssistidoTest.php` (termo vigente, `Storage::fake` e mock de `ClienteAntivirus`).
- Frontend: mock de `../api/client` com `GET`, `POST` e `PATCH` em `vi.fn()`, no padrão de `frontend/src/pages/Dependentes.test.tsx`. Simule o 429 com `{ error: {}, response: { status: 429 } }`.

## Fora da cobertura automática

- A captura `docs/wiki/images/29-pedir-vinculo.png` (T10, com `responsavel@ebi.test` e a matrícula `7K2M9QXAT`).
- A leitura humana do wiki e das mensagens da tela.
- O canal lateral que sobra em P1 = A (até ~6 a ~37 dias por criança, conforme o que o atacante sabe da idade): risco aceito, sem teste.
- A corrida de dois pedidos iguais da mesma conta (R1): aceita, sem teste.
- O tempo de resposta com e sem correspondência (R2): não medido.
- A publicação do wiki no GitHub Wiki após o merge (`docs/wiki/Manutencao-do-wiki.md`, "Publicar").
