# Revisão

## Rodada 1 — Veredito: REPROVADO

### Bloqueante

- `02-especificacao.md` §3 e Decisões ("409 e trava na criança dentro de `solicitar`"), `03` T3 item 4, `04` B10 — A regra de duplicidade por (`usuario_id`, `participante_id`) no serviço quebra o fluxo atual da coordenação. Em `GuardianController::store` o `usuario_id` gravado é o do **ator** (`solicitar($usuarioId, …)`), e a aba **Solicitar** é usada pela coordenação para registrar o pedido em nome do responsável. Com a regra, a mesma coordenadora não registra mãe e pai da mesma criança (409 `pedido_em_aberto`) e, depois de um aprovado, nunca mais registra outro (409 `vinculo_ja_aprovado`), com a mensagem "Você já tem…", que não se aplica a ela. B10 consagra a regressão como caso de teste. — Restringir a regra aos pedidos feitos no contexto de responsável (as duas rotas `/me/…` e, se quiser, `store` quando o papel for `responsavel`), mantendo a checagem dentro da transação com a trava. Trocar B10 e o teste de T3 por: (a) responsável repete pela rota antiga → 409; (b) coordenadora registra dois responsáveis da mesma criança → 201 nos dois. Ajustar a ação `vinculo` de T8 para exercitar o caminho que aplica a regra.

- `02-especificacao.md` P1, "Segurança e autorização" (Enumeração) e §6 — O risco apresentado ao humano para aceite está subestimado. O limite é só por conta (`by($r->user()->id)`), e a conta de responsável é de criação pública (`POST /auth/register-guardian`, vínculo `central` automático): N contas multiplicam as tentativas por N, então "4.400 datas a 10 por hora" não é o teto. A outra mitigação citada, a auditoria `vinculo.pedido_sem_correspondencia`, não guarda o alvo: não permite ver que uma matrícula específica está sendo testada nem avisar a coordenação daquela criança. O prêmio do ataque é o nome e a data de nascimento de uma criança. — Acrescentar um segundo limite por alvo na rota da matrícula (o `RateLimiter::for` aceita um array de `Limit`; chave = matrícula normalizada, sem gravar nada em banco), com caso de teste (contas diferentes, mesma matrícula → 429), **ou** reescrever P1 dizendo que o limite não contém quem cria várias contas e que a auditoria não identifica o alvo, para o humano aceitar o risco real. Em qualquer das opções, corrigir a frase "mitigado pelo limite e pela auditoria".

- `02-especificacao.md` §7 ("Depois do sucesso, chama `onSolicitado`, que volta para **Pedidos** e recarrega") × `03` T9 item 3 ("recarrega a lista sem trocar de aba, para a mensagem continuar visível") — Contradição que decide CA1 e CA5: o `Alert` fica dentro de `PedirVinculo`; trocar de aba esconde a mensagem do documento e a matrícula gerada, que o responsável precisa anotar. — Deixar uma versão só (a de T9) nos dois documentos.

- `01-historia.md` CA4 ("10 pedidos pela matrícula") e "Fora do escopo" ("O limite vale só para a rota da matrícula") × `02-especificacao.md` §6 e contrato ("as duas rotas somadas") × `04` B13 — Os documentos divergem sobre um comportamento observável: a 11ª chamada a `POST /me/participants` devolve 429 ou 201? O item de "Fora do escopo" ainda cita `POST /participants` como "cadastro com pedido", que agora é `POST /me/participants`. — Decidir e alinhar CA4, "Fora do escopo", §6 e B13. Se o contador for compartilhado, o CA4 precisa dizer isso e ganhar o cenário de B13.

### Recomendado

- `02-especificacao.md` P3 e R6 — O custo da alternativa está errado: para recusar o responsável em `POST /participants/assisted` não é preciso mexer na matriz; basta a mesma checagem de contexto das rotas novas, invertida, em `ParticipantController::storeAssisted`. O risco também está incompleto: por essa rota o responsável cria, via API, vínculo sem conta já `aprovada` e registro de consentimento "assistido" com evidência enviada por ele, em qualquer igreja (`escopoDoCadastro` não checa escopo para o papel `responsavel`). Reapresentar P3 ao humano com custo e risco corretos.

- `02-especificacao.md` §5 e §7 (diálogo "num pedido com `usuario_id`") — Pedido registrado pela coordenação também tem `usuario_id` (o da operadora). O diálogo de "assumir" abriria para ele e encerraria o vínculo sem conta em favor de um vínculo cuja conta é a da operadora. Limitar a oferta (tela e serviço) a pedido cujo autor seja responsável, ou declarar o comportamento esperado e testá-lo.

- `02-especificacao.md` §5 — Assumir é irreversível pela tela: vínculo com `fim` só aceita "Revogar" (`acoesDoPedido`), e não há como desfazer a escolha errada no diálogo. Escrever o caminho de correção (ex.: novo cadastro assistido do responsável sem conta) no wiki de T11, ou justificar a ausência.

- `02-especificacao.md` §5 (log `revogacao`) — Faltam os campos: `solicitacao_vinculo.usuario_id` é NOT NULL (usar a coordenadora) e `responsavel_participante_id` deve ser o do vínculo assumido (B22 espera isso). O status `aprovada` difere do que o código grava hoje em revogação (`recusada`); dizer que é intencional.

- `02-especificacao.md` §1 passos 2 e 3 × `03` T1 (`minLength/maxLength 9`) × `04` B4 — A checagem de formato aparece na request e no serviço, e a regra da request para `matricula` não está escrita. Se quem implementa puser `size:9`, `ABC` devolve `validation_failed` e B4/F2 falham. Escrever: request só `required|string`; formato só em `porMatriculaEData`.

- `03` T7 item 2 — "depois de `$vinculo->save()`" e "a validação do alvo vem antes de qualquer escrita" se contradizem. Fixar a ordem: validar o alvo logo após a checagem de segregação, antes do `fill`.

- `03` T4/T5/T6/T9/T10 × `04` — Casos sem tarefa que os escreva: B5, B6, B13, B14, B18, B19, F2, F6, F11. CA5 fala em "faltar a relação" e B16 não cobre `tipo_relacao` ausente (e `solicitar` tem default `'responsavel'`, que mascara a falta da regra). Cada tarefa deve listar os IDs de `04` que implementa; acrescentar o caso a B16.

- `02-especificacao.md` contrato ("`X-Acting-Scope` opcional; o responsável só tem um vínculo") e §7 (aba visível com `escopos.some(papel === 'responsavel')`) — Quem acumula papéis (responsável + coordenadora, cenário que já existe em `VinculoResponsavelTest`) é obrigado a mandar o cabeçalho, e com o contexto de coordenadora ativo vê a aba e recebe 403. Definir: aba pelo contexto ativo, ou a tela envia o contexto de responsável nessas duas chamadas.

- `02-especificacao.md` §1.5 e CA1 — Criança com igreja: o EBI escolhido é ignorado em silêncio e a tela manda "levar o documento à coordenação do EBI". O responsável pode levar ao EBI errado, onde ninguém vê o pedido (B18). Registrar em P2 como consequência para o humano, ou trocar o texto para "do EBI que a criança frequenta".

- `02-especificacao.md` R4 e `01` Dependências — `/me/ebis` em escopo `central` lista EBIs inativos (`listarPorEscopo` não filtra); o usuário escolhe um e recebe 422 genérico. `ConsultarEbi::todasAtivas()` já existe. Além disso, `responsavel@ebi.test` do seed tem escopo `ebi`, não `central`: o seletor dele mostra um EBI só. Corrigir a premissa ou dizer que vale só para conta criada por `register-guardian`.

- `02-especificacao.md` §5 — Criança sem igreja com vínculo sem conta (cadastro assistido sem igreja é permitido ao operador): a coordenação que decide via `ebi_pedido_id` não enxerga esse vínculo na listagem (`ebi_pedido_id` nulo, sem território), o diálogo nunca abre e CA8 não se cumpre. Declarar como limitação ou cobrir.

- `03` T11 item 4 — Falta o que quem implementa precisa para a captura: senha `senha123` (`UsuariosTesteSeeder.php:32`), responsável sem segundo fator, tamanho da janela, e o que fazer se a captura falhar (CA10 depende do arquivo existir). A esteira `2026-11-27-wiki-2-22` T8/T9 traz esse roteiro; copiar o necessário.

### Opcional

- `03` T8 e `02` R1 — A trava e a suíte de concorrência protegem contra dois pedidos pendentes iguais da mesma conta, cujo dano é uma linha repetida na triagem. Dá para cortar T8 (e a trava) sem perder o objetivo.
- `03` T1 item 1 — 429 documentado com `$ref Problem`, enquanto §6 diz que o corpo não é problem+json. Segue o padrão já existente no arquivo; anotar a divergência na descrição.
- `04` F7 — CA7 cita coordenação, Admin da igreja e Super Admin; o teste só confere `auxiliar`.
- `02-especificacao.md` §3 — Pedido `recusada` pode ser refeito sem limite além dos 10 por hora; a coordenação não tem como barrar a insistência.
- `03` T9 item 1 — `Escalas.tsx:396` é a linha 400.

## Rodada 2 — Veredito: REPROVADO

Bloqueantes da rodada 1: os quatro foram resolvidos (regra de duplicidade só com `papelSolicitante = responsavel`, com B10a e B10b; P1 reescrita com o risco de várias contas e a auditoria sem alvo; a tela fica na aba **Pedir vínculo** em §7, T8, CA1, CA5 e F11; contador único nas duas rotas em CA4, "Fora do escopo", §6, contrato e B13). Os recomendados foram atendidos, salvo os dois que voltam abaixo (caminho de correção do vínculo assumido e criança sem igreja).

### Bloqueante

- `04-plano-testes.md` "Dados e ambiente", B1, B5 e os demais casos com correspondência (B2, B7, B8, B9, B12, B18, B28, B29); `03` T10 item 5; `02` contratos — As matrículas dos testes não passam em `GeradorMatricula::valida`, que a própria especificação (§1.3) manda aplicar antes da busca. `ParticipanteFactory` gera `strtoupper(Str::random(9))` (sem dígito verificador e com I, L, O, U possíveis), e os helpers indicados (`participanteNaIgreja`, `Participante::factory()`) usam essa factory: os casos que esperam 202 com pedido criado recebem 422 `matricula_invalida` em cerca de 99% das execuções. O literal `7K2M9QXA3` também é inválido: o dígito de `7K2M9QXA` é `T`. Por isso B5 (`7k2m-9qxa3` como "matrícula da criança certa") não pode dar 202, e a captura de T10 mostraria "Matrícula inválida" em vez de "Pedido enviado". Quem implementa só tem estes arquivos e o caminho mais curto para "passar" é afrouxar a validação. — Escrever em "Dados e ambiente" que a criança dos casos com correspondência é criada com `'matricula' => app(GeradorMatricula::class)->gerar()`; derivar a entrada de B5 dessa matrícula (minúsculas e hífen); trocar o literal de T10 e dos exemplos por um válido (`7K2M9QXAT`, a conferir com `comDigito`), ajustando B4, cujo "DV errado" continua valendo com qualquer dígito diferente de `T`.

### Recomendado

- `02-especificacao.md` §1.2 e `03` T12 — `normalizarMatricula(string)` recebe o valor cru em `prepareForValidation`, antes das regras: `matricula` como array ou número (`{"matricula": ["x"]}`) dá `TypeError` e 500, e em T12 o `(string) $r->input('matricula')` com array também vira erro dentro do limiter. Normalizar só quando `is_string`, deixando o resto para a regra `string` (422), e acrescentar o caso a B4.

- `02-especificacao.md` P1, "Risco real" — O cálculo supõe que o atacante não sabe nada da idade (4.400 datas). Quem tem o crachá em geral viu a criança: com a idade conhecida com um ano de folga são cerca de 730 datas, ou 3 dias com **uma** conta, e 6 dias na opção A. Acrescentar esse cenário ao texto e à linha "Risco que sobra" de A, para o humano não ler "37 dias" como piso. No mais, custo e risco de A a D conferem com o código.

- `02-especificacao.md` §5 ("Irreversível pela tela") e `03` T10 item 3(a) — O caminho de correção escrito ("peça ao Super Admin, que reabre a linha pelo suporte") não existe no produto: nenhuma tela ou rota reabre vínculo com `fim`, nem para o Super Admin. O wiki prometeria um procedimento que ninguém consegue executar. Dizer o que de fato acontece (intervenção direta no banco, por quem e com qual registro) ou escrever no wiki que não há correção e a coordenação deve conferir antes de confirmar.

- `02-especificacao.md` §5 ("Limitação: criança sem igreja") e `03` T10 item 3(b) — "Corrija a igreja em **Participantes → Corrigir**" só funciona para a coordenação se a criança tiver presença válida num EBI do escopo dela (`AutorizacaoParticipante::ligado`, usado por `ParticipantController::update`); sem presença, a correção devolve 403 e só o Super Admin resolve. É o caso típico da criança recém-cadastrada. Escrever a condição na especificação e no aviso do wiki.

- `02-especificacao.md` §1.1 e §2.1 × `04` B20 — O 403 de contexto está no controller, depois da validação da request: a coordenadora com corpo incompleto recebe 422, não 403. B20 só vale com corpo válido e o cenário não diz isso. Escrever "com corpo válido" em B20, ou mover a checagem para o `authorize()` das duas requests, que roda antes das regras.

- `02-especificacao.md` P3, opção A — Faltou uma consequência: o vínculo sem conta que o responsável cria para si pelo cadastro assistido entra depois no diálogo de CA8 como se tivesse sido atestado pela coordenação. Acrescentar à coluna de risco. O restante de P3 (custo de B e C, testes afetados, linhas citadas) confere.

### Opcional

- `02-especificacao.md` R8 — A mitigação ("o responsável antigo pede de novo pela matrícula") não funciona enquanto o pedido antigo estiver pendente: a regra de duplicidade olha só `usuario_id` e devolve 409 `pedido_em_aberto`. A coordenação precisa recusar o antigo antes.
- `02-especificacao.md` §1.2 × CA2 — Matrícula com mais de 32 caracteres recebe `validation_failed`, e CA2 promete `matricula_invalida` para "tamanho diferente de 9". Tirar o `max:32` ou ajustar o CA.
- `02-especificacao.md` §5 — `decidir` não confere o território do alvo. Para criança sem igreja, a coordenação do EBI do pedido consegue encerrar, pela API e conhecendo o id, um vínculo sem conta que a listagem não mostra a ela. Risco baixo; registrar.
- `02-especificacao.md` §2.4 — `criarComMatricula` repete em colisão dentro da transação nova; no PostgreSQL a transação já está abortada e a repetição falha. O `cadastrarAssistido` atual tem o mesmo comportamento e a colisão é rara (40 bits); basta registrar como risco aceito.
- `04-plano-testes.md` — Sem caso de rollback para §2.4 ("se qualquer passo falhar, nada fica gravado") e sem caso de que o pedido pendente não abre `GET /participants/{id}`; hoje só `/me/participants` vazio (B1).

## Aprovação humana

Aprovado pelo humano em 30/11/2026, opção "Aprovar com as correções": o bloqueante da rodada 2 (matrículas válidas pelo GeradorMatricula) e os recomendados entram sem nova revisão.

Decisões das pendências:
- P1: A — limite de 5 pedidos por hora por matrícula, somando as contas (T12 deixa de ser condicional).
- P2: decide a coordenação do EBI onde a criança sem igreja tem presença válida (sai o `ebi_pedido_id`).
- P3: B — o responsável recebe 403 em `POST /participants/assisted` (T13 deixa de ser condicional).
- P4: a coordenação escolhe, no diálogo, o vínculo sem conta que o responsável assume.
- P5: A — criança sem igreja e sem presença válida: só o Super Admin decide.
- P6: A — criança sem igreja com presença em mais de um EBI: qualquer um deles decide; vale a primeira decisão.

Com P5 = A e P6 = A, a T4 segue como está escrita, com os casos B33 e B34. Não há pendência aberta.
