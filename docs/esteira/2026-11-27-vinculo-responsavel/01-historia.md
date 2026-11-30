# Responsável pede o vínculo com a criança pela tela

**Como** responsável com conta no portal **quero** pedir o vínculo com a criança pela tela, informando a matrícula e a data de nascimento ou cadastrando a criança, **para** acompanhar meus dependentes sem depender de a coordenação registrar o pedido por mim.

## Contexto

Hoje o responsável não tem como pedir o vínculo pelo portal:

- A aba **Solicitar** de **Vínculos** busca a criança pelo nome (`GET /participants`), o que exige `participante.ler`. O responsável não tem essa permissão, e a aba fica escondida para ele (`frontend/src/pages/Vinculos.tsx`, `podeBuscarParticipante`).
- O manual manda o responsável pedir à coordenação (`docs/wiki/Fluxo-do-responsavel.md`, §1). A pendência veio da esteira `docs/esteira/2026-11-27-wiki-2-22/`.
- Quando o responsável cadastra a criança (`POST /participants`), nenhum vínculo é criado (`GerenciadorParticipante::cadastrar`). A criança fica sem dono e não aparece em **Meus dependentes**.
- O menu oferece **Cadastro assistido** ao responsável (`frontend/src/components/layout/ListaNav.tsx:79`, `CADASTRO`), e a rota `POST /participants/assisted` o aceita. Por ela o responsável cria a criança com vínculo sem conta já aprovado e aceite "assistido" atestado por ele mesmo, em qualquer igreja.
- Quando o responsável atendido no cadastro assistido cria a conta depois, não há como o vínculo sem conta passar para essa conta.

Decisões do humano que definem o desenho:

1. A identificação é feita por matrícula e data de nascimento, e as duas precisam bater. A resposta é sempre "Pedido enviado", e a coordenação aprova.
2. O pedido pendente mostra o nome e a matrícula da criança ao responsável, como hoje.
3. O responsável também pode cadastrar a criança que ainda não tem cadastro, com o pedido pendente. O Cadastro assistido sai do menu do responsável, e a rota `POST /participants/assisted` passa a recusá-lo (P3 = B).
4. Na aprovação, a coordenação escolhe qual vínculo sem conta o responsável assume (P4).
5. Para criança sem igreja de referência, decide a coordenação do EBI onde a criança tem presença válida (P2).
6. A prova é presencial, sem anexo. A tela avisa para levar o documento à coordenação do EBI.
7. Pedido repetido com o anterior em aberto recebe 409; limite de 10 pedidos por hora por conta e de 5 por hora por matrícula (P1 = A).

## Critérios de aceite

- CA1 — Dado um responsável que informa matrícula, data de nascimento, seu nome, relação e telefone opcional, e uma criança ativa com essa matrícula e essa data, quando ele toca em **Enviar pedido**, então a tela continua na aba **Pedir vínculo** mostrando "Pedido enviado. Leve um documento que comprove a relação à coordenação do EBI que a criança frequenta.", a aba **Pedidos** passa a listar o pedido como "Pendente", com o nome e a matrícula da criança, e a criança **não** aparece em **Meus dependentes**.
- CA2 — Dado um responsável que informa uma matrícula inexistente, ou uma matrícula existente com a data errada, quando ele envia o pedido, então recebe o mesmo status (202) e o mesmo corpo do CA1, nenhum pedido é criado e a auditoria registra `vinculo.pedido_sem_correspondencia` sem a matrícula nem a data tentadas. Uma matrícula de até 32 caracteres com formato inválido (tamanho diferente de 9, dígito verificador errado ou caractere fora do alfabeto) recebe 422 `matricula_invalida` com "Matrícula inválida. Confira os 9 caracteres."; uma entrada que não é texto ou passa de 32 caracteres recebe 422 `validation_failed`.
- CA3 — Dado um responsável, atuando como responsável, com pedido "Pendente" ou "Aguardando documento" ou com vínculo aprovado e vigente para a mesma criança, quando ele pede de novo, por qualquer das rotas de pedido, então recebe 409 e a tela mostra "Você já tem um pedido em aberto para esta criança." (`pedido_em_aberto`) ou "Você já tem vínculo aprovado com esta criança." (`vinculo_ja_aprovado`), sem segundo pedido. Dado uma coordenadora que registra na aba **Solicitar** dois pedidos para a mesma criança (mãe e pai), então os dois são criados (201), como hoje.
- CA4 — Dado um responsável que já fez 10 chamadas na última hora, somando **Pedir vínculo → Tenho a matrícula** e **A criança ainda não tem cadastro**, com ou sem correspondência, quando ele faz a 11ª, por qualquer das duas, então recebe 429 com `Retry-After`, a tela mostra "Muitos pedidos em pouco tempo. Tente de novo mais tarde." e nada é gravado. Dado que uma mesma matrícula já recebeu 5 pedidos na última hora, de quaisquer contas, quando chega o 6º para ela, então a resposta é a mesma 429, e outras matrículas continuam aceitas.
- CA5 — Dado um responsável cuja criança ainda não tem cadastro, quando ele preenche **A criança ainda não tem cadastro** (nome, data de nascimento, EBI, seu nome, relação e telefone opcional) e envia, então a tela continua na aba mostrando "Cadastro feito. Matrícula ‹X›. Pedido enviado. Leve um documento que comprove a relação à coordenação do EBI que a criança frequenta.", a criança fica com a igreja do EBI escolhido como igreja de referência e o pedido aparece "Pendente" em **Pedidos**. Se faltar o nome da criança, a data, o EBI, o nome do responsável ou a relação, a resposta é 422 e nada é gravado.
- CA6 — Dado um pedido para uma criança **sem** igreja de referência que tem presença válida numa sessão do EBI X, quando a coordenação do EBI X abre **Vínculos**, então vê o pedido e consegue decidir; a coordenação de um EBI onde a criança não tem presença válida não vê o pedido e, se chamar `PATCH /guardian-requests/{id}`, recebe 404. Dado uma criança **com** igreja de referência, decide só a coordenação da igreja, mesmo que a criança tenha presença em outro EBI. *Criança sem igreja e sem presença, e criança sem igreja com presença em mais de um EBI: dependem de P5 e P6.*
- CA7 — Dado um usuário só com o papel responsável, quando ele abre o menu, então **Cadastro assistido** não aparece. Super Admin, Admin da igreja, coordenação, coordenadora chefe e auxiliar continuam vendo o item.
- CA8 — Dado uma criança com um vínculo sem conta aprovado e vigente (do cadastro assistido) e um pedido pendente **aberto pelo próprio responsável**, quando a coordenação que decide o pedido (CA6) toca em **Aprovar**, então um diálogo lista os vínculos sem conta da criança e a opção "Nenhum". Se ela escolher um vínculo e confirmar, o pedido fica "Aprovado", o vínculo sem conta é encerrado com a data do dia e a criança aparece em **Meus dependentes** do responsável. Se o vínculo escolhido não for sem conta, aprovado e vigente da mesma criança, ou se o pedido não tiver sido aberto pelo responsável, a resposta é 422 `vinculo_assumido_invalido` e nada muda. Pedido registrado pela coordenação na aba **Solicitar** é aprovado direto, sem diálogo.
- CA9 — Dado um usuário cujo contexto ativo não é de responsável (por exemplo, a coordenadora), quando ele chama `POST /me/guardian-requests` ou `POST /me/participants`, com corpo válido ou não, então recebe 403. Dado um usuário que acumula os papéis de coordenadora e responsável, com o contexto de coordenadora ativo, quando ele envia o pedido pela aba **Pedir vínculo**, então a tela manda o contexto de responsável e o pedido é aceito. Quando a coordenadora cadastra uma criança em **Participantes**, o cadastro continua sem criar vínculo.
- CA10 — Dado o manual em `docs/wiki/`, quando o responsável lê **Fluxo do responsável**, então o §1 descreve **Vínculos → Pedir vínculo** com a captura `images/29-pedir-vinculo.png`, e o **Mapa das telas** e **Participantes** não listam mais o responsável em Cadastro assistido. Se a captura não puder ser feita, a página não referencia imagem inexistente e a falta fica registrada em `06-entrega.md`.
- CA11 — Dado um usuário no contexto de responsável, quando ele chama `POST /participants/assisted`, então recebe 403 `acesso_negado` e nada é gravado, nem o arquivo enviado. A coordenação continua cadastrando por essa rota.

## Fora do escopo

- O e-mail ao responsável com a decisão (RF-15).
- O envio do documento pelo portal: a prova continua presencial, e o ADR-0018 aguarda o DPO.
- O limite de taxa nas rotas do operador (`POST /participants`, `POST /participants/assisted` e `POST /participants/{id}/guardians`).
- Recusar o responsável em `POST /participants` (P3 = B, não C): ele ainda cria criança sem vínculo por essa rota pela API.
- A deduplicação automática de criança cadastrada em duplicidade pelo responsável: a coordenação usa **Mesclagem**.
- Desfazer um vínculo sem conta assumido por engano: não há correção no produto (especificação, §5).
- O pedido da coordenação na aba **Solicitar** continua gravando a conta da operadora como `usuario_id`.

## Dependências e premissas

- Branch `feat/vinculo-responsavel`, criado a partir da `main` (f62375c).
- A conta criada por `POST /auth/register-guardian` tem o papel `responsavel` com escopo `central` (`GerenciadorConta.php:69-77`); o usuário de teste `responsavel@ebi.test` tem escopo `ebi` (`UsuariosTesteSeeder.php:45`). As rotas novas só olham o papel do contexto.
- O seletor de EBI do cadastro usa `GET /me/ebis`, que passa a devolver todas as EBIs ativas no contexto de responsável.
- "Presença válida" é presença com `status = valida` em sessão do EBI (`ConsultarPresenca::ebisComPresencaValida`), a mesma regra que liga a criança sem igreja à coordenação na correção e na mesclagem (ADR-0027).
- **Pendentes para aprovação:** P5 e P6 em `02-especificacao.md`. A implementação de T4 não começa sem as respostas.
