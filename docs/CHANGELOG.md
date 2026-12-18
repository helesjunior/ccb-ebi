# Histórico de versões

Formato: versão, data, autor e mudanças. Itens mais recentes primeiro.

## 2.25 — 17/12/2026

Continuidade da escala: transferir a condução de uma escala ou de uma equipe quando a coordenadora falta (dívidas (a) e (c) da 2.20, ADR-0037).

- **Dona da escala (RF-07, ADR-0037):** `escala` ganha `dona_id`, que nasce da dona da equipe na criação e passa a ser a fonte de verdade da condução — inclusive depois de uma transferência. `Escala` e `EscalaResumo` expõem `dona_id`/`dona_nome`, e as flags `pode_transferir_conducao`/`pode_assumir_conducao` dizem à tela o que oferecer.
- **Transferir a condução da escala:** `POST /schedules/{id}/transfer-owner` (`escala.gerenciar`), com `coordenadora_id` e `motivo` (`falta_na_sessao`, `afastamento`, `redistribuicao`, `outro`; padrão `outro`). A dona ou a supervisão da subárvore transfere para qualquer coordenadora vigente do EBI; qualquer outra coordenadora só assume **para si** (`422 so_pode_assumir_para_si`, `403 nao_e_coordenadora_do_ebi`). O membro da dona antiga vira `substituido`, suas trocas pendentes são canceladas, a nova dona entra como `coordenadora` confirmada (`substitui_membro_id`), a oferta pendente dela é descartada e a auditoria grava `escala.dona_transferida` sem nomes. A **aprovação é mantida**; o status só volta a `prevista` quando a equipe mínima estava satisfeita e deixou de estar, pela mesma rotina das demais alterações. Escala encerrada ou cancelada responde `409` e guarda a dona histórica; sem alteração, `422 nada_a_transferir`; pessoa sem vínculo na data, `422 coordenadora_invalida`; auxiliar já escalada, `422 membro_ja_escalado`.
- **Transferir a condução da equipe:** `POST /equipes/{id}/transfer-owner` (`equipe.gerenciar`) troca `equipe.coordenadora_id` e alcança, na mesma transação, as escalas futuras da equipe em que a nova dona já era coordenadora. Escalas encerradas/canceladas e as que ela não pode conduzir voltam em `escalas_ignoradas` (`coordenadora_invalida`, `membro_ja_escalado`), sem derrubar o lote; a resposta traz `equipe`, `escalas_atualizadas` e `escalas_ignoradas` (a tela lista as ignoradas com o motivo). Quem já conduz outra equipe do EBI responde `409 equipe_existente`; a auditoria grava `equipe.dona_transferida`. `Equipe` e `EquipeResumo` expõem `pode_transferir`/`pode_assumir`.
- **Cópia pela equipe:** copiar escala passa a colocar a dona da equipe na cópia **uma única vez, como coordenadora** e não copia a substituta que era coordenadora na origem — evita `422 membro_ja_escalado` quando a nova dona era auxiliar na origem. Copiar continua aceito para a dona da equipe e para a supervisão.
- **Tela:** a página Escalas mostra a coluna "Dona" e a ação "Transferir condução" (ou "Assumir condução") com escolha da coordenadora e do motivo; a página Equipes de escala ganha "Transferir equipe"/"Assumir equipe" e o alerta das escalas ignoradas. As ações só aparecem com as flags da API.
- **Quebras de contrato e migração:** rotas novas no OpenAPI e no cliente gerado; campos novos nas respostas de escala e equipe (aditivos). A coluna `dona_id` entra na migration existente de escalas — sem produção, o ambiente é refeito com `migrate:fresh --seed`; não há migration de dados nem operação nova de gate.
- **Fora desta versão:** avisar a equipe e a nova dona da transferência (E12); limite de trocas de condução; sugestão automática de substituta.

## 2.24 — em desenvolvimento (15/12/2026)

Redesign visual e de usabilidade do portal, sem mudança de comportamento, API ou regra de negócio (ADR-0036).

- **Identidade visual e design system (ADR-0036):** paleta índigo profundo com ouro discreto, fontes Lexend (títulos) e Source Sans 3 (corpo) empacotadas localmente, tokens de cor/tipografia/medida em `index.css` (claro e escuro) e novo símbolo do EBI em `Marca.tsx`. Nenhuma tela usa cor bruta: trocar a paleta é editar os tokens.
- **Casca do portal:** barra lateral índigo fixa no desktop e gaveta no celular/tablet, cabeçalho com o título da tela e o botão de tema, link "Pular para o conteúdo", alvos de 44 px, foco visível e menu da conta com "Sair" em destaque destrutivo.
- **Login e aceite de convite:** layout de marca em duas colunas, campos com rótulo e ajuda, botão mostrar/ocultar senha e botões com estado de carregamento; ids, textos e o fluxo de verificação em duas etapas continuam os mesmos.
- **Início:** saudação com os papéis, aniversários e pendências de escala em cartões de número (mesmos `data-testid`), atalhos como cartões interativos e alerta de segurança destacado.
- **Participantes, dependentes e vínculos:** as telas do módulo passam a usar o mesmo cabeçalho com descrição, cartões de seção e formulários com rótulo e ajuda. Meus dependentes e Vínculos mostram **cartões no celular** (a tabela continua no computador), com a situação em selo; busca, cadastro, cadastro assistido, exceção inclusiva e mesclagem mantêm campos, textos, `data-testid` e regras.
- **Sessões, presença e escalas:** cabeçalho de página com descrição, filtros em cartão de seção e tabelas com esqueleto de carregamento e estado vazio; no celular, as tabelas largas viram cartões (Relatórios mantém a tabela em região rolável com aviso). A agenda, a presença e a escala mantêm todas as ações e a lógica de estados; cancelar, encerrar e corrigir sessão seguem em diálogo de confirmação com motivo obrigatório, com o botão de cancelamento em destaque destrutivo.
- **Administração e conta:** Equipe, Auditoria, Meu perfil, Dispositivos e Privacidade recebem o mesmo padrão de página, com filtros recolhíveis no celular, selos de papel e confirmação nas ações sensíveis (revogar dispositivo, renovar MFA, cancelar convite, mesclar cadastro, desfazer escala, recusar termo).
- **Acessibilidade conferida:** varredura com axe nas 22 telas alcançáveis (claro e escuro) sem violação WCAG 2.0/2.1/2.2 A/AA, teste de contraste dos tokens (64 pares) e ordem de tabulação iniciando no link "Pular para o conteúdo". O aceite de convite não é alcançável sem token válido e fica para a conferência manual.
- **Wiki:** as imagens das páginas do wiki foram recapturadas com os dados de demonstração, mantendo nomes e numeração.

## 2.23 - 14/12/2026

Dívidas da 2.22: desfazer e copiar escala, pendências de escala no Início, vínculo pedido pelo responsável e a saída da rota individual de contingência.

- **Desfazer escala (RF-07):** `DELETE /schedules/{id}` (`escala.gerenciar`) apaga a escala inteira de uma sessão `prevista` ou `aberta` — ofertas de vaga, trocas, vagas, membros e a escala — e deixa a sessão livre para montar outra. Só a dona, a `coordenadora_chefe` e o `adm_igreja` do território (`403 nao_e_dona_da_escala`); sessão em outro estado responde `409 sessao_em_estado_invalido`. O evento `escala.desfeita` é gravado antes dos deletes, na mesma transação, com as contagens. Na tela Escalas, o botão destrutivo só aparece com a sessão `prevista`/`aberta`, e a confirmação lista os impactos.
- **Copiar de outra sessão (RF-07):** `POST /schedules/{id}/copy` cria a escala de outra sessão do mesmo EBI, com a mesma equipe e estimativa. A origem pode estar em qualquer status; o destino precisa estar `prevista` ou `aberta` e sem escala (`409 escala_existente`; `422 sessao_fora_do_ebi`). Só os membros ativos elegíveis na data do destino entram — quem não passa volta em `ignorados` (`membro_inelegivel`), sem derrubar a cópia. Não copia aprovação, confirmações, trocas, vagas nem presença, e audita `escala.copiada` sem nomes. A tela busca as sessões de 56 dias atrás a 30 dias à frente e, para a coordenadora, só as da própria equipe.
- **Pendências de escala no Início (RF-07):** `GET /me/schedule-pendencies` devolve os contadores da janela de hoje a hoje+30 (dias locais de cada EBI, pelo fuso da igreja): escalas a aprovar, trocas a decidir, ofertas a escolher, sessões sem escala, confirmações pendentes e vagas abertas para mim. Cada contador usa a mesma regra da ação que ele leva, e os de gestão só são calculados com `X-Acting-Scope` de escopo EBI ou igreja. O cartão do Início não bloqueia a tela quando a chamada falha.
- **Vínculo pedido pelo responsável (PR #52, RF-03):** o responsável pede o vínculo com a criança em **Vínculos → Pedir vínculo**, por matrícula e data de nascimento (as duas precisam bater), ou cadastra a criança que ainda não tem cadastro. A resposta é sempre "Pedido enviado" e a coordenação aprova; na aprovação, ela escolhe qual vínculo sem conta o responsável assume. Limite de 10 pedidos por hora por conta e 5 por hora por matrícula (`429` com `Retry-After`); pedido repetido em aberto responde `409`. O Cadastro assistido sai do menu do responsável, e `POST /participants/assisted` passa a recusá-lo (`403`), continuando aceito para a coordenação.
- **Quebras de contrato:** `POST /sessions/{id}/contingency-attendance` deixa de existir (404). A lista em papel é lançada só pelo lote, `POST /sessions/{id}/contingency-attendance/batch`, que já era o usado pela tela; o OpenAPI, o catálogo de endpoints e o cliente gerado perdem a rota individual.
- **Ajustes (15/12/2026):** as pendências passam a contar a janela em **dias locais de cada EBI** (fuso da igreja, nunca fixo em Brasília) — inclusive `vagas_abertas_para_mim`; `sessoes_sem_escala` mostra à coordenadora só as sessões das equipes em que ela é a dona vigente hoje (chefia e `adm_igreja` seguem vendo tudo); `ofertas_a_escolher` conta **uma vez por escala**, mesmo com várias ofertas para a mesma vaga; copiar escala tolera a corrida de vínculo — quem perde a vigência entre o pré-filtro e a revalidação vai para `ignorados` em vez de derrubar a cópia com `422`; e a mensagem de `409 sessao_em_estado_invalido` foi corrigida (estava com UTF-8 corrompido). Sem nova versão e sem migração.
- **Fora desta versão:** notificação externa da equipe e da chefia (E12); indicador de "nova atividade"; mesclar presenças; restringir a presença da contingência ao território; seletor de igreja no formulário de correção; conflito de horário sem bloqueio na vaga; transferir a dona da escala; coordenadora falta com a sessão aberta; reforço da escala depois do encerramento.

## 2.22 - 27/11/2026

Dívidas acumuladas da 2.16 a 2.21: telas que faltavam, aviso dos 12 anos, contingência em lote e escopo na auditoria.

- **Tela de correção de cadastro (CA-27):** botão "Corrigir" na busca de Participantes para coordenadora, coordenadora chefe e `super_admin` (pelo papel do contexto de atuação). O diálogo manda só os campos alterados, com motivo obrigatório, e os erros da API ficam no próprio diálogo.
- **Aviso dos 12 anos (RF-15):** quem faz 12 anos nos próximos 30 dias (fuso da igreja), sem exceção inclusiva aprovada vigente na data, é avisado na tela. O responsável vê o aviso em "Meus dependentes" (`faz_12_em` em `GET /me/participants`). A coordenadora e a chefe com escopo `ebi` veem o bloco "Fazem 12 anos nos próximos 30 dias" no Início (`GET /ebis/{id}/age-alerts`, com finalidade obrigatória e `participante.lido` auditado).
- **Contingência em lote (RNF-03):** `POST /sessions/{id}/contingency-attendance/batch` lança até 100 participantes com um único motivo. Cada linha falha sozinha (`inelegivel`, `not_found` para inexistente ou mesclado), e uma sessão que não está `encerrada` barra o lote todo (409). Na tela, a contingência passa a ter multisseleção e o botão "Lançar N presenças". Teste de concorrência novo no PostgreSQL.
- **`escopo` nos eventos de participante:** cadastro, cadastro assistido, leitura, mesclagem e desfazer, vínculo (pedido, decisão, listagem) e exceção (pedido, decisão) gravam o escopo territorial (`EscopoAuditoria`), e a auditoria por território (`GET /audit-events`) passa a encontrá-los. O pedido do responsável usa o território da criança. Os eventos antigos continuam com `escopo = null`, sem migração.
- **"Desistir da troca" em Minhas escalas:** `GET /me/schedules` expõe `troca_id` da troca pendente, e a tela cancela o pedido com confirmação.
- **Território na decisão de exceção:** `PATCH /age-exceptions/{id}` exige que a exceção esteja no território do ator; fora dele, responde 404.
- **Quebras de contrato:** motivo limitado a 255 caracteres (contingência, estorno, cancelamento e correção de sessão, `reason` da transferência de igreja); motivo da exceção de agenda de 3 a 247; `igreja_referencia_id` precisa existir no cadastro, e o operador só cadastra em igreja do próprio escopo (`422 igreja_fora_do_escopo`, também no cadastro assistido); `404` fora do território na decisão de exceção.
- **Fora desta versão:** notificação da equipe e da chefia, conflito sem bloqueio opcional e cancelamento ou cópia de escala (2.19); e-mail, push e preferências do RF-15 (E12); mesclar presenças; remover a rota individual de contingência; restringir ao território a presença devolvida pela contingência; seletor de igreja no formulário de correção.
- **Ajustes (15/12/2026):** as pendências passam a contar a janela em **dias locais de cada EBI** (fuso da igreja, nunca fixo em Brasília) — inclusive `vagas_abertas_para_mim`; `sessoes_sem_escala` mostra à coordenadora só as sessões das equipes em que ela é a dona vigente hoje (chefia e `adm_igreja` seguem vendo tudo); `ofertas_a_escolher` conta **uma vez por escala**, mesmo com várias ofertas para a mesma vaga; copiar escala tolera a corrida de vínculo — quem perde a vigência entre o pré-filtro e a revalidação vai para `ignorados` em vez de derrubar a cópia com `422`; e a mensagem de `409 sessao_em_estado_invalido` foi corrigida (estava com UTF-8 corrompido). Sem nova versão e sem migração.

## 2.21 - 26/11/2026

Dívidas da Etapa 6: escopo de mesclagem/correção (CA-27) e finalidade nas leituras de presença.

- **Escopo de mesclagem (CA-27, ADR-0027):** cadastro "ligado" ao ator pela igreja de referência ou, sem igreja, por presença `valida` em EBI do escopo. A coordenadora mescla e desfaz só com os dois cadastros ligados; a coordenadora chefe, com um.
- **Correção de cadastro:** nova rota `PATCH /participants/{id}` (`participante.corrigir`), com `motivo` obrigatório, auditoria com escopo e estado anterior, `409 participante_mesclado`, `422 nada_a_corrigir` e `422 igreja_fora_do_escopo`. A correção do principal sobrevive ao desfazer da mesclagem. Só API, sem tela.
- **Finalidade nas leituras de presença:** `GET /sessions/{id}/attendance` e `GET /participants/{id}/attendance` exigem `finalidade` (`422 finalidade_obrigatoria`/`finalidade_invalida`) e auditam `presenca.lida`; o responsável fica isento. O portal envia `registro_presenca` e `consulta_historico`.
- **Dívidas:** `escopo` nos eventos de mesclagem e cadastro; tela de correção.

## 2.20 — 25/11/2026

Etapa 7 — correção do modelo de escalas: equipe da coordenadora e vaga (E07, RF-07).

- **Equipe da coordenadora (ADR-0034):** cada coordenadora monta e mantém a **própria equipe** (`equipe`, `equipe_membro`); uma auxiliar pode servir a mais de uma coordenadora. Os membros só a dona edita; a chefe e o `adm_igreja` criam equipe em nome de qualquer coordenadora vigente e supervisionam. Operação nova `equipe.gerenciar`; tela **Equipes de escala** no grupo *Participantes*.
- **A escala nasce de uma equipe:** `escala.equipe_id` passa a ser obrigatório e a dona da equipe é a dona da escala. Montar pré-seleciona a dona (coordenadora) e os membros vigentes (auxiliares) numa chamada só; sem equipe, o atalho "Criar minha equipe".
- **Acréscimo preserva a aprovação:** incluir membro numa escala aprovada mantém `status`, `aprovado_por`/`aprovado_em` e as trocas pendentes. Retirar membro, mudar função ou estimativa volta a `prevista`, recopia o divisor do EBI e cancela as trocas **pendentes** (ADR-0033 §4 e §5 emendados).
- **Vaga de escala:** a dona abre vaga de acréscimo ou de substituição, e **só a dona escolhe** quem preenche (`403 nao_e_dona_da_escala` para a chefe e o `adm_igreja`); a escolhida entra já `confirmado`. A chefe é avisada pelo painel "Vagas do EBI" e não aprova.
- **Privacidade da vaga:** a vaga aberta aparece para todos os auxiliares do EBI (`GET /me/schedule-vacancies`, sem `escala.ler`), que se oferecem e retiram a oferta. A supervisão vê só a contagem e quem foi escolhida; os nomes de quem se ofereceu e não foi escolhida ficam com a dona. A observação da vaga é pública para o EBI e a tela avisa.
- **Conflito e concorrência:** oferecer em conflito de horário responde `422 conflito_de_horario` (o único ponto em que o conflito bloqueia; fora da vaga ele segue informativo), e a oferta reforça `422 membro_ja_escalado`; escolher revalida os dois. A trava passou a ser sempre **escala → vaga** (`TravaEscala::executarPelaVaga`), eliminando o deadlock (`40P01`) entre aceite e retirada; testes de concorrência novos contra PostgreSQL (`tests/Concorrencia`, `TESTE_PGSQL=1`).
- **Quebra (sem migração de dados — sistema não está em produção):** `escala.equipe_id` vira obrigatório editando a migration original; `GET /ebis/{id}/team` sai de `escala.ler` para `escala.gerenciar`; o auxiliar **não** tem mais `escala.ler` (lê a própria escala por `/me/schedules` e a própria vaga). O `M-06` fica como implementado (sessões com escala aprovada e equipe mínima confirmada ÷ sessões previstas), registrado no ADR-0033 §7.
- **Contrato e telas:** rotas de equipe e de vaga no OpenAPI (`npm run gen:api`), painéis de vaga nas telas Escalas e Minhas escalas, e `GET /sessions/{id}` expõe `escala_id`.
- **Backlog:** coordenadora falta com a sessão aberta; reforço depois do encerramento; transferir dona; indicador de "nova atividade" para a chefe; notificação externa (E12).

## 2.19 — 24/11/2026

Etapa 7 — Escalas (E07, RF-07).

- **Coordenadora chefe (ADR-0033):** papel novo `coordenadora_chefe`, superconjunto da coordenadora e só em escopo de EBI; **uma por EBI**, garantida por `vinculo_acesso.chefe_de_ebi_id` (único, zerado ao encerrar) e conferida no serviço nos três caminhos — convite, aceite e concessão respondem `422 chefe_ja_definida` ou `422 escopo_invalido_para_papel`.
- **Escala por sessão:** uma escala por sessão, com membros por função (coordenadora/auxiliar), estimativa digitada e divisor copiado do EBI na criação; equipe mínima conferida no servidor. Aprovação pela chefe vigente, com o `adm_igreja` no lugar quando não há chefe; alterar a escala aprovada volta a `prevista` e cancela as trocas abertas.
- **Confirmação e trocas:** o membro confirma a própria vaga; pede a troca, e a chefe decide (o pedido da própria chefe passa pelo `adm_igreja`). Quem não é escalado e não é da chefia responde 404 na vaga alheia.
- **Conflito e minhas escalas:** conflito de horário entre igrejas é informativo, recortado por território, e `GET /me/schedules` lista as vagas do próprio usuário.
- **Planejado × cumprido:** presença da equipe registrada na sessão `encerrada` e **M-06** (cobertura da escala) no relatório — percentual de sessões com a equipe confirmada atingindo o mínimo, com o divisor da própria escala, nunca suprimido e "—" quando não há denominador.
- **Telas:** Escalas, Minhas escalas, bloco "Presença da equipe" na sessão, M-06 nos relatórios e a chefe nos menus e em Sessões/Presença/Vínculos/Equipe.
- **Dívidas:** notificação da equipe e da chefia (RF-07, item 5), conflito sem bloqueio opcional, sem cancelamento nem cópia de escala e tela de trocas sem botão "Desistir".

## 2.18 — 17/11/2026

Etapa 6 — Sessões e presença (E04).

- **Agenda (RF-06):** faixas semanais por EBI (mais de uma no mesmo dia), vigência sem reescrever o passado, exceções `feriado`/`cancelamento` (dia inteiro) e `horario_especial` (por faixa). Feriado criado depois cancela as sessões `prevista` do dia, com autor e auditoria.
- **Sessões previstas (RF-06, CA-23):** geração idempotente pelo comando `sessoes:gerar` (diário no `scheduler`) e por `POST /ebis/{id}/sessions/generate`; sem duplicar, sem sobrepor e sem ressuscitar sessão cancelada.
- **Ciclo da sessão:** abrir, encerrar informando se foi realizada, cancelar com motivo e corrigir sessão encerrada com motivo, `antes/depois` em `sessao_correcao` e evento de auditoria.
- **Presença (RF-08, CA-02):** busca nacional auditada (finalidade obrigatória, 3+ caracteres, 20 resultados) com elegibilidade calculada no fuso da igreja; registro idempotente (índice único parcial), uma presença válida por participante/sessão, aviso de presença simultânea em outra igreja.
- **Estorno e histórico (CA-13):** estorno com motivo, autor e data preservando o original; histórico por participante para operador (escopo) e responsável (propriedade).
- **Contingência (RNF-03):** lançamento posterior da lista em papel em sessão encerrada, com motivo e auditoria.
- **Equipe mínima (ADR-0010):** aviso não bloqueante a partir de `auxiliares_escalados` informado na sessão (a escala nominal é a E07).
- **Contrato e portal:** 22 operações novas no OpenAPI e telas de Sessões e Presença; histórico no perfil do participante e do dependente.
- **Dívidas:** CA-27 (presença no escopo de mesclagem/correção), contingência em lote, `finalidade` nas listas/histórico (E06), aviso dos 12 anos (RF-15).

## 2.17 — 12/11/2026

Portal Web — usabilidade (sem mudança de estrutura, rotas ou contrato).

- **Navegação:** menu agrupado (Participantes, Administração, Minha conta) com ícones, marca do portal, contexto de atuação com rótulos legíveis ("Coordenação · Igreja") e menu do usuário com iniciais.
- **Tela inicial:** saudação neutra, papéis do usuário, aviso para ativar MFA e atalhos para as telas permitidas ao perfil.
- **Feedback:** estados de carregamento e de lista vazia nas tabelas, toasts de sucesso, confirmação antes de ações difíceis de desfazer (revogar sessão, cancelar convite, mesclar, retirar consentimento).
- **Formulários:** campos obrigatórios marcados, papel do convite em seletor, sugestões para relação e finalidade, busca por Enter, data de nascimento limitada a hoje, nome do arquivo de evidência exibido.
- **Leitura:** datas em dd/mm/aaaa, códigos (papel, status, escopo) com rótulos em português, colunas secundárias ocultas no celular.
- **Acessibilidade (RNF-05):** link "Pular para o conteúdo", foco no título ao trocar de tela, `document.title` por tela, `role="alert"` nos erros, rótulos "Fechar" em português, respeito a `prefers-reduced-motion`, roxo primário ajustado para contraste AA (5,4:1).
- **Correção:** tokens `--card` e `--popover` ausentes no tema deixavam cartões, menus e seletores com fundo transparente.

## 2.16 — 11/11/2026

Etapa 5 — Participantes e responsáveis (E03).

- **Cadastro do participante (RF-02):** `POST /participants` com matrícula nacional de **8 caracteres Crockford + dígito verificador** (gerada com retry em colisão; nunca derivada de sequência/data), origem `responsavel`/`assistido`, auditoria da escrita.
- **Vínculos do responsável (RF-03, CA-04):** `responsavel_participante` (situação corrente) + `solicitacao_vinculo` (log append-only). O vínculo nasce `pendente`; a coordenadora aprova/recusa/pede documento/revoga/contesta. **Autorização por propriedade** — `GET /me/participants` e `VerificadorPropriedadeParticipante` (não por território nem por conhecer a matrícula).
- **Elegibilidade etária e exceção inclusiva (RN-16, CA-17, CA-19):** `AvaliadorElegibilidade` decide a idade no **fuso da igreja**, com regra de 29/02; `< 3` bloqueado sempre (ADR-0013); `>= 12` só com exceção `aprovada` e vigente. Exceção inclusiva decidida pela coordenadora (ADR-0012).
- **Dedup + mesclagem reversível (CA-27, ADR-0007):** detecção por nome normalizado + data; mesclar funde, move vínculos e marca o duplicado `mesclado` guardando **snapshot**; desfazer restaura. Auditado.
- **Cadastro assistido (FL-01, CA-16):** `POST /participants/assisted` com **evidência de aceite obrigatória**; responsável **sem conta** e vínculo nasce `aprovada`; consentimento com usuário nulo e origem `assistido`.
- **Pipeline de storage (E08, ADR-0005):** `App\Support\Arquivo` — quarentena → validação de tipo real (magic number) → antivírus (clamd) → bucket privado **cifrado** (SSE-S3). Infectado/inválido é apagado e auditado.
- **Finalidade declarada na leitura (`*` da matriz):** leituras identificáveis exigem `finalidade` e gravam `participante.lido`; a finalidade de leitura **não** reusa a do termo.
- **Contrato e portal:** OpenAPI com 11 operações de participante (59 no total); telas de Participantes, Dependentes, Cadastro assistido, Vínculos, Exceção inclusiva e Mesclagem.
- **Dívidas (E03 e além):** exceção completa do ADR-0029 (CCB/DPO), `*` nas demais leituras, RF-15 (aviso antes do 12º aniversário), anexo de laudo (FL-06), concordância do adulto, reuso do pipeline pela E08, escopo de mesclagem por presença (E04), cifra client-side vs SSE-S3. Escopo e dívidas no [ADR-0032](06-arquitetura/decisoes/ADR-0032-vinculos-responsavel-e-participante.md).

## 2.15 — 11/11/2026

Frontend — fundação de UI (Tailwind + shadcn).

- **Tailwind CSS v4** integrado ao build (plugin `@tailwindcss/vite`), preservando o build multi-destino (`/spa/` para o Laravel, `/` para o nginx).
- **shadcn/ui configurado** (`components.json`, utilitário `cn()` em `src/lib/utils.ts`, estilo `new-york`) e **alias de import `@/*` → `src/*`**.
- **Tema único** no estilo shadcn (`src/index.css`), com o roxo atual (`#aa3bff`) como `--primary`; **tema escuro automático** (`prefers-color-scheme`), sem toggle. Uma camada base preserva o visual das telas ainda não migradas.
- **Componente-piloto** `Button` (shadcn) renderizado no botão "Sair" da casca.
- Remoção do CSS morto (`App.css`).
- **Dívidas:** migrar a casca e as 7 telas para componentes shadcn; runner/cobertura de teste de frontend; biblioteca de componentes além do `button`.

## 2.14 — 10/11/2026

Etapa 4 — Privacidade e auditoria (sub-etapa A2).

- **Dados sensíveis com chave própria:** módulo `App\Domain\DadosSensiveis` com `SENSITIVE_DATA_KEY` (variante `_FILE`), **separada da `APP_KEY`**, cifra AES-256-GCM e **sem fallback** — ausente/inválida falha explicitamente ([ADR-0006](06-arquitetura/decisoes/ADR-0006-segredos-backups-e-observabilidade.md)).
- **Entidade `dado_sensivel_participante`** (conteúdo cifrado ou referência segura; `finalidade`, `base_legal`, `controle_acesso`, `prazo_retencao`; `participante_id` sem FK real até o E03) e serviços de **armazenar** e **ler**.
- **Leitura de dado sensível auditada (via contrato):** `LerDadoSensivel` decifra, aplica o `controle_acesso` (403 fora da lista) e grava `acao=dado_sensivel.ler` com `ator_id` e finalidade; leitura sem ator é erro. A garantia vale para leituras pelo contrato (consumidores futuros devem ler por ele); a tabela segue consultável por model direto. Fecha a condição "pronto" da Etapa 4 (RNF-07).
- **Retenção configurável e desligada por padrão:** `config/privacidade.php` (`retencao.ativa` default `false`; mapa de prazos tipo→mês **reservado**, ainda não consultado — o vencimento é decidido por `prazo_retencao` por linha) e comando `php artisan privacidade:expurgar [--force]` (expurgo/anonimização **idempotente** e **auditado**; sem `--force` com a retenção desligada, apenas relata).
- **Dívidas (A2 e além):** consumidor real (E03/E08); prazos aprovados pelo DPO; bucket próprio/antivírus (E08); frontend e rota com contrato OpenAPI; rework da consulta de auditoria (herdado da A1, gatilho de volume). Escopo e dívidas no [ADR-0031](06-arquitetura/decisoes/ADR-0031-dados-sensiveis-e-retencao.md).

## 2.13 — 09/11/2026

Etapa 4 — Privacidade e auditoria (sub-etapa A1).

- **Termos versionados e consentimento:** `termo_versao` + `GerirTermos` (uma versão vigente por finalidade; publicar fecha a anterior). Consulta em `GET /privacy/terms`. Manifestação de privacidade (aceito/recusado/retirado; origem próprio/assistido) com evidência de aceite (IP, User-Agent e hash do termo — CA-16). `GET/POST /privacy/consents` (titular) e `GET /privacy/consents/{id}` sob a operação `consentimento.ler`, com checagem de subárvore do titular.
- **Aceite obrigatório no cadastro:** o `register-guardian` valida o termo vigente e grava o consentimento na mesma transação do cadastro.
- **Direitos do titular:** `POST /privacy/requests` (acesso, correção, revogação) gera protocolo (RF-16).
- **Publicação de termos:** comando `php artisan privacidade:publicar-termo` (texto via `--texto=`/`--arquivo=`) e `TermoVersaoSeeder` (placeholder) para um ambiente novo conseguir concluir o `register-guardian`.
- **Auditoria consultável:** `GET /audit-events` sob a operação `auditoria.ler` (super_admin, adm_regional, adm_setor — não adm_igreja), com filtro territorial por linha de evento; índice `(escopo, id)` em `evento_auditoria` (a reescrita da consulta fica em A2).
- **`ator_id` nas escritas auditadas** (`GerenciadorUsuario`, `GerenciadorVinculo`, `ServicoTransferencia`); a transferência passa a gravar escopo `setor:<id>`.
- **Portal:** telas de Privacidade e Auditoria.
- **Dívidas (A2 e além):** registro de finalidade (`*`) e exceção do [ADR-0029](06-arquitetura/decisoes/ADR-0029-dados-identificaveis-acima-da-igreja.md) (aguardam recurso sensível); dados sensíveis com chave própria e retenção (A2); cadastro assistido completo (E03); textos finais do termo (jurídico). Escopo e dívidas no [ADR-0030](06-arquitetura/decisoes/ADR-0030-privacidade-e-auditoria.md).

## 2.12 — 09/11/2026

- D-04: padrão provisório conservador no [ADR-0019](06-arquitetura/decisoes/ADR-0019-base-normativa-lgpd.md) (base legal, termo de crianças, dado religioso, adulto com deficiência, cadastro assistido, retenção, incidentes, DPO), aprovado pelo produto. Desenvolvimento segue com dados fictícios; dados reais só depois do parecer do jurídico e do DPO (portão na etapa 8).
- Novo [pacote para o jurídico](05-seguranca-e-privacidade/pacote-para-o-juridico.md) com os 8 itens para validar.
- Dicionário de dados com os prazos de retenção provisórios; ADR-0015, ADR-0016, FL-07 e perfis atualizados.

## 2.11 — 09/11/2026

Decisões D-06, D-10 e D-18 a D-22 respondidas pelo responsável do produto.

- D-18 ([ADR-0023](06-arquitetura/decisoes/ADR-0023-linguagem-de-genero.md)): papel sem gênero; a tela segue o cadastro da pessoa.
- D-19 ([ADR-0024](06-arquitetura/decisoes/ADR-0024-escala-de-participacao.md)): escala de participação com 3 níveis.
- D-20 ([ADR-0025](06-arquitetura/decisoes/ADR-0025-minimo-de-avaliacoes.md)): média só a partir de 5 avaliações.
- D-21 ([ADR-0026](06-arquitetura/decisoes/ADR-0026-confirmacoes-do-bloco-de-idade.md)): RN-15, RN-16, cadastro antecipado e validade da exceção aprovados; bloco de idade pronto para implementar. Novo CA-26.
- D-22 ([ADR-0027](06-arquitetura/decisoes/ADR-0027-escopo-de-mesclagem.md)): coordenadora só mescla e corrige participantes dos seus EBIs. Novo CA-27.
- D-06 ([ADR-0028](06-arquitetura/decisoes/ADR-0028-politica-editorial-dos-pdfs.md)) e D-10 ([ADR-0029](06-arquitetura/decisoes/ADR-0029-dados-identificaveis-acima-da-igreja.md)): regra conservadora aprovada pelo produto; aguardam CCB, jurídico e DPO.

## 2.10 — 09/11/2026

Etapa 3 — Identidade e acesso (E01).

- **Identidade in-place:** a tabela `atores` (andaime) vira `usuarios` com ULID; Sanctum passa a `ulidMorphs`. Cadastro de responsável com verificação de e-mail, login com desafio de MFA e sessão plena.
- **MFA TOTP obrigatório** no primeiro acesso para todo perfil ≠ Responsável: inscrição/confirmação em `/me/mfa/totp`, códigos de recuperação, contingência. Token de desafio (`mfa:pendente`) não alcança a área operacional (CA-15).
- **Sessões por dispositivo** (`/me/sessions`): expiração por perfil (12 h responsável, 8 h demais) e revogação individual.
- **Recuperação de senha sem enumeração** (`/auth/password/forgot`, `/auth/password/reset`); redefinir revoga as sessões.
- **Autorização por operação** (substitui o gate provisório `gerir-organizacao`): Policies como superfície delegando a um núcleo único de escopo (`ResolverEscopo`), com escopo por descendência, `super_admin` ignorando o território e `X-Acting-Scope` revalidado no servidor (RN-11, CA-03). Matriz de autorização vira a fonte da verdade papel × operação.
- **Equipe (RF-05):** listagem/gestão de usuários restrita ao escopo, convites (criação/listagem/cancelamento com autoridade por papel e escopo) e aceite de convite sem login (token secreto de uso único). Concessões de acesso diretas (nomeação/afastamento) auditadas (RN-10).
- **`/me` e `/me/scopes`** expõem o usuário e os contextos de atuação para o seletor do portal.
- **OpenAPI e catálogo** atualizados: 42 operações alinhadas (`scripts/check-endpoints.py`). `frontend/src/api/schema.d.ts` regenerado.
- **Fora do escopo (dívidas):** captura de finalidade (`*` da matriz), passkey/WebAuthn, federação real, WhatsApp, trilha de auditoria consultável/retenção (E05); testes de frontend (Vitest) ainda não existem — ver [ADR-0022](06-arquitetura/decisoes/ADR-0022-identidade-e-acesso.md).

## 2.9 — 09/11/2026

Correção do build do portal (CI e imagem) após o bump do TypeScript para 7.

- O Dependabot subiu `typescript` para `~7.0.2`, mas `openapi-typescript@7.13.0` (última versão) ainda exige `typescript@^5.x` e usa a API de compilador (`ts.factory.*`) que o TypeScript 7 removeu. Isso fazia o `npm ci` falhar com `ERESOLVE` no CI (`Frontend (lint, build)`) e no build da imagem (`Publish / ccb-ebi-web`).
- `frontend/.npmrc`: `legacy-peer-deps=true`, para o `npm ci` tolerar o peer desatualizado do `openapi-typescript`. A fonte do conflito é metadata do pacote; o código de produção (que usa `openapi-fetch`) não depende do TypeScript 7.
- `frontend/package.json`: dependência apelidada `typescript5` (`npm:typescript@^5.9.0`), isolando um TypeScript 5 só para o codegen.
- `frontend/tools/gen-api.mjs` + `tools/ts5-loader.mjs`: o `npm run gen:api` passa a rodar o `openapi-typescript` com o TypeScript 5 via um loader de resolução, mantendo o TypeScript 7 no build e no lint. O `schema.d.ts` regenerado é idêntico ao versionado.
- `frontend/Dockerfile`: copia o `.npmrc` antes do `npm ci`, para o build da imagem respeitar o peer tolerado.
- Remover a tolerância quando o `openapi-typescript` suportar o TypeScript 7.

## 2.8 — 09/11/2026

Regra territorial da Organização (Etapa 2).

- [RN-09](02-regras-de-negocio/regras-de-negocio.md): reescrita. Transferências organizacionais **não criam data de corte**: o território (setor e regional) de uma igreja é sempre o vigente atual. Ao transferir, todos os dados da igreja — inclusive de períodos anteriores — passam a ser atribuídos ao novo setor; o vínculo com vigência preserva o histórico de transferências (RF-01), não a atribuição territorial dos dados.
- [CA-18](01-requisitos/criterios-de-aceite.md): reescrito para refletir a mesma regra (a igreja é a âncora; o setor é sempre o vigente).
- [Modelo conceitual](03-dados/modelo-conceitual.md): `sessao` deixa de gravar `setor_id`/`regional_id` próprios; setor e regional derivam do vínculo vigente da igreja.

## 2.7 — 09/11/2026

Correções residuais da avaliação externa.

- [`scripts/check-endpoints.py`](../scripts/check-endpoints.py): documentadas no cabeçalho as premissas de layout do catálogo das quais o parser depende, para que uma mudança de formato não faça a conferência falhar em silêncio.
- [Dicionário de dados](03-dados/dicionario-de-dados.md): campo `participante.matricula` passa a registrar o formato definido em RF-02 e CA-25 (8 caracteres base32 Crockford + dígito verificador).

## 2.6 — 09/11/2026

- Novo script [`scripts/check-endpoints.py`](../scripts/check-endpoints.py): confere se toda operação do OpenAPI está marcada `no OpenAPI` em endpoints.md e vice-versa. O Spectral valida só o OpenAPI, então sem essa conferência os dois podiam divergir.
- Plano de desenvolvimento: o script entra no CI da etapa 0 e na definição de pronto.
- endpoints.md e convenções da API citam a conferência.

## 2.5 — 08/11/2026

Correções a partir de uma avaliação externa da documentação.

### Alta
- README: tabela "quem aprova o quê". `aprovado` passa a significar aprovado pelo responsável do produto (Heles Júnior); aprovação institucional da CCB, jurídico e TI continuam pendentes onde indicado.
- Elegibilidade etária: status do bloco RN-13 a RN-16 numa tabela única, com o que falta aprovar (D-21).
- Equipe mínima: ADR-0010 é a única fonte; RF-07 e M-06 só apontam para ele.
- Concordância do participante adulto: RF-02, RF-03, FL-06 e o índice de decisões apontam para o mesmo item aberto (D-04 / ADR-0019). D-13 passa a "em parte".

### Média
- FL-03: moderação editorial incluída no texto, como já estava no diagrama.
- Requisitos com critério objetivo: matrícula (RF-02, CA-25), mínimo de avaliações (RF-12, D-20), taxa de comparecimento marcada como pendente (RF-14), notificações listadas (RF-15), escala de participação (RF-09, D-19).
- Duplicações removidas: supressão (RF-14 e métricas), GPS (RF-08 aponta para RN-04), moderação de feedback (RF-09 aponta para ADR-0008), parágrafo solto em RF-12.
- Referências: justificativa obsoleta em fluxos, CA-15 aponta para RNF-01, links para ADR-0005, D-06 e matriz em RF-10, RF-11 e RF-13.
- Novos CA-23 (RF-06) e CA-24 (RF-15); RF-13 e RF-15 no mesmo modelo dos demais.
- OpenAPI declarado fonte da verdade; endpoints.md vira mapa de planejamento.

### Baixa
- Termo "participante" nos exemplos de métricas.
- Linguagem de gênero registrada como D-18.
- Regra de versionamento: a versão sobe a cada mudança integrada.

## 2.4 — 08/11/2026

- Novo [plano de desenvolvimento](07-produto/plano-de-desenvolvimento.md) do MVP Brasília: o que bloqueia e o que não bloqueia o início, etapas 0 a 8 com critérios de pronto e definição de pronto por tarefa.
- Portal Web em React com TypeScript (ADR-0021).

## 2.3 — 08/11/2026

### Decisões (ADR-0017 a ADR-0019)
- D-01: hierarquia Central (Brás) → Regional → Setor → Igreja → EBI, com Ministério Regional, Setorial e Local; mais de um EBI por igreja é permitido (ADR-0017). Novos perfis Ministério Regional e Ministério Setorial.
- D-03: certidão de nascimento ou documento judicial, pedido pela coordenadora só em caso de dúvida (ADR-0018). Novo estado de vínculo `aguardando_documento`.
- D-04: referência nas normas para instituição filantrópica; itens para o jurídico listados (ADR-0019).
- D-09 concluída: 1 coordenadora + 1 auxiliar para cada 4 participantes (estimativa), com aviso durante a sessão (ADR-0010 atualizado).
- Novo perfil Ministério da Central (visão nacional); administradores podem acumular o papel de ministério (ADR-0017).
- D-15: "< 5" para contagens de 1 a 4; participante ativo = presença em 12 meses ou cadastro em 90 dias; EBI ativo = sessão em 90 dias (ADR-0020).

### Documentos atualizados
- Visão geral (hierarquia), perfis, glossário, RF-01, RF-03, FL-01, estados, LGPD, métricas.

## 2.2 — 08/11/2026

Registro das decisões tomadas por Heles Júnior em 08/11/2026.

### Decisões (ADR-0007 a ADR-0015)
- D-02: o responsável cria o cadastro; a coordenadora mescla e corrige (ADR-0007).
- D-05: feedback só chega ao responsável depois de moderado pelo irmão do Ministério Local (ADR-0008). Novo perfil **Ministério Local**.
- D-07: um único app para todas as visões (ADR-0009). Titular das lojas continua em aberto.
- D-09: equipe mínima obrigatória e escala aprovada pela **coordenadora chefe** (ADR-0010). Tamanho da equipe continua em aberto.
- D-12: faixa de 3 anos até a véspera do 12º aniversário confirmada (ADR-0011).
- D-13: exceção sem limite de idade, decidida pela coordenadora do dia com o responsável (ADR-0012). Validação jurídica pendente.
- D-14: menores de 3 anos bloqueados (ADR-0013).
- D-16: avaliação por utilização (ADR-0014).
- D-17: cadastro assistido pela coordenadora (ADR-0015).
- D-08: offline só para registro de presença, junto com o app na fase 3 (ADR-0016).

### Documentos atualizados
- Perfis, glossário, matriz de autorização (coluna Ministério Local), visão geral (app único).
- Elegibilidade etária, FL-01, FL-04, FL-05, FL-06; novo FL-07 (cadastro assistido).
- RF-02, RF-03, RF-07, RF-09, RF-12, RF-13; novos critérios CA-19 a CA-22.
- Modelo de dados, estados (novo diagrama de escala), endpoints, backlog, riscos (R-14), LGPD.

## 2.1 — 08/11/2026

### Arquitetura
- ADR-0004: contêineres Docker e orquestração com Compose, uma VM por ambiente no piloto.
- ADR-0005: PDFs em MinIO com bucket de quarentena e verificação por ClamAV.
- ADR-0006: segredos em arquivos montados, backups com WAL-G fora da VM e stack de observabilidade.
- Arquitetura de referência atualizada: Laravel confirmado e diagrama de contêineres.
- Pasta `infra/` com rascunho do `compose.yml`.

## 2.0 — 08/11/2026

Reorganização da especificação em documentos por assunto, com correções de consistência. O conteúdo original está preservado em [arquivo/especificacao-v2-original.md](arquivo/especificacao-v2-original.md).

### Estrutura
- Documento único dividido na pasta `docs/`, com IDs estáveis, status por item e matriz de rastreabilidade.
- Regra de idade e exceção inclusiva consolidada em um só documento.
- Decisões D-01 a D-12 movidas para o índice de decisões; ADR-0001 a ADR-0003 criados.

### Correções
- Versão: o arquivo se chamava "v2" e o cabeçalho dizia "1.0". Adotada a versão 2.0 com este histórico.
- Critérios de aceite: a numeração repetia 6 e 7. Renumerados de CA-01 a CA-16 e ligados aos requisitos.
- Regras de negócio: RN-13 a RN-15 apareciam antes de RN-02. Mantidos os IDs, exibição agrupada por domínio.
- Entidade `crianca`, descrita como "legada" sem existir sistema legado, renomeada para `participante` (ADR-0003).
- RN-15 citava "vencimento" da exceção sem status nem campo correspondente. Incluídos o status `expirada` e o campo `vigente_ate`.
- RN-09 exigia preservar a igreja histórica da sessão, mas o modelo só guardava `ebi_id`. A sessão agora grava a unidade territorial vigente na data (snapshot).
- Modelo de dados: incluída a entidade `central_nacional`; `presenca` ganhou origem e campos de estorno; `utilizacao_atividade` ganhou adaptação local.
- Fases × backlog: aplicativos (E11) e geolocalização (E12) estavam em prioridades que não batiam com as fases. Cada épico agora aponta para uma fase.
- Validação de idade/exceção incluída como item P0 do épico E04, pois é pré-requisito do registro de presença no MVP.
- MFA: explicitado que é obrigatório para todo perfil que não seja Responsável, incluindo perfis de Consulta.
- API: rota `/ebis/{id}/roster` substituída por `/ebis/{id}/schedules` para evitar ambiguidade com lista de participantes; `/children` virou `/participants`.
- Perfil "Consulta Todas Regionais" renomeado para "Consulta Nacional".

### Acréscimos
- FL-06: fluxo de solicitação e revisão da exceção inclusiva (não existia).
- RN-16: cálculo da idade no fuso da igreja e regra para nascidos em 29/02.
- CA-17 (exceção revogada ou expirada) e CA-18 (transferência de igreja preserva histórico).
- RNF-07: retenção e registros.
- Diagramas de estado para exceção, sessão, presença, vínculo, feedback e atividade.
- Matriz de autorização inicial (perfil × recurso).
- Endpoints que faltavam: ciclo da sessão, estorno, exceção, escalas, moderação, estrutura organizacional, recuperação de senha.
- Entidades que faltavam: histórico de vinculação da igreja, exceções de agenda, troca de escala, denúncia, solicitações de vínculo e do titular, fatores MFA, convites.
- Riscos R-12 e R-13.
- Proposta de aviso ao responsável antes do 12º aniversário.

### Lacunas registradas como decisões em aberto
- D-13: participante adulto com deficiência (capacidade civil, consentimento, conta própria).
- D-14: regra para menores de 3 anos.
- D-15: limiar de supressão nos relatórios e definição de "ativo".
- D-16: regra de avaliação de atividades (uma nota por utilização ou por usuário e versão).
- D-17: cadastro assistido para famílias sem e-mail.

## 1.0 — data não registrada

Versão inicial em documento único (arquivo recebido como "v2", com cabeçalho "Versão 1.0").
