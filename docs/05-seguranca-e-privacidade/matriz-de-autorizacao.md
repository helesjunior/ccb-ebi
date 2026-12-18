# Matriz de autorização

**Status:** proposto · Base para o [entregável 5](../07-produto/entregaveis.md).

A implementação combina **RBAC** (papel) com **ABAC** (escopo territorial, vínculo ativo, finalidade e propriedade do recurso). Todo endpoint e toda consulta ao banco aplicam a autorização; esconder botões na interface não basta. Testes automáticos cobrem acesso horizontal (outra unidade do mesmo nível) e vertical (nível acima).

## Matriz inicial

Legenda: **G** gerir · **R** registrar · **L** ler · **A** agregado (sem identificar pessoas) · **—** sem acesso · **\*** só com finalidade registrada.

| Recurso | Super Admin | Adm. Regional | Adm. Setor | Adm. Igreja | Ministério Local | Coordenadora | Auxiliar | Consulta e Ministérios (Central, Regional, Setorial) | Responsável |
|---|---|---|---|---|---|---|---|---|---|
| Estrutura organizacional | G | G (regional) | G (setor) | L | L | L | L | L | — |
| Usuários e vínculos de acesso | G | G (regional) | G (setor) | G (igreja) | — | L (EBI) | — | — | — |
| Participante: identificação | L\* | L\* | L\* | L (igreja) | L (igreja) | L (EBI) | L (EBI) | A | L (dependentes) |
| Participante: cadastro | G\* | — | — | G (igreja) | — | R, cadastro assistido | R | — | R (dependentes) |
| Participante: mesclar e corrigir | G\* | — | — | — | — | G (cadastros ligados a EBI onde atua; a chefe, basta um — [ADR-0027](../06-arquitetura/decisoes/ADR-0027-escopo-de-mesclagem.md)) | — | — | corrige dados permitidos |
| Exceção inclusiva: status | L\* | L | L | L | L | L | L | — | L (dependentes) |
| Exceção inclusiva: decisão | — | — | — | — | — | G (com o responsável) | — | — | solicita e concorda |
| Dado sensível (laudo) | — | — | — | — | — | L\* (EBI) | — | — | L (dependentes) |
| Agenda e sessões | L | L | L | G | L | G (EBI) | L (EBI) | A | L (sessões do dependente) |
| Presença | L\* | L\* | L\* | L | L | R (EBI) | R (EBI) | A | L (dependentes) |
| Estorno de presença | — | — | — | R | — | R (EBI) | — | — | — |
| Escala | L | L | L | G | L | G (EBI) | L (própria) | A | — |
| Escala: aprovar | — | — | — | G (sem chefe vigente) | — | G (chefe do EBI) | — | — | — |
| Escala: transferir condução | — | — | — | G (sem chefe vigente, na transferência da equipe) | — | G (dona, chefe do EBI ou qualquer coordenadora só para si — [ADR-0037](../06-arquitetura/decisoes/ADR-0037-continuidade-da-escala.md)) | — | — | — |
| Equipe da coordenadora | — | — | — | G (cria e transfere em nome de qualquer) | — | G (a própria; a chefe transfere em nome de qualquer; qualquer coordenadora pode assumir para si — [ADR-0037](../06-arquitetura/decisoes/ADR-0037-continuidade-da-escala.md)) | L (EBI) | — | — |
| Vaga: abrir e escolher | — | — | — | — | — | G (dona da escala) | — | — | — |
| Vaga: oferecer e retirar oferta | — | — | — | A | — | A | A | A | — |
| Escala: presença da equipe | — | — | — | G | — | G (EBI) | — | — | — |
| Troca de vaga: pedir e cancelar | — | — | — | — | — | G (EBI) | G (própria) | — | — |
| Troca de vaga: decidir | — | — | — | G (sem chefe, ou pedido da chefe) | — | G (chefe do EBI) | — | — | — |
| Feedback | — | — | — | L | modera e libera | R (EBI) | R (EBI) | — | L (liberados, dependentes) |
| Biblioteca | G | moderação | moderação | L | L | R | R | L | — |
| Relatórios | A + L\* | A + L\* | A + L\* | A + L | A (igreja) | A (EBI) | — | A | — |
| Auditoria | L | L (regional) | L (setor) | — | — | — | — | — | — |

"Chefe" = o vínculo com o papel **Coordenadora chefe** (`coordenadora_chefe`), um por EBI ([ADR-0033](../06-arquitetura/decisoes/ADR-0033-coordenadora-chefe-e-regras-da-escala.md); [ADR-0010](../06-arquitetura/decisoes/ADR-0010-equipe-minima-e-aprovacao-de-escala.md)). A chefe tem todas as operações da coordenadora, mais aprovar escala e decidir troca. Sem chefe vigente no EBI, o `adm_igreja` da igreja aprova e decide no lugar; o pedido de troca da própria chefe é decidido pelo `adm_igreja`. O `super_admin` lê a escala mas não aprova. Mudanças da versão 2.2: coluna Ministério Local ([ADR-0008](../06-arquitetura/decisoes/ADR-0008-moderacao-de-feedback.md)); coordenadora mescla, corrige e faz cadastro assistido ([ADR-0007](../06-arquitetura/decisoes/ADR-0007-cadastro-e-correcao-de-participantes.md), [ADR-0015](../06-arquitetura/decisoes/ADR-0015-cadastro-assistido.md)); coordenadora decide a exceção com o responsável ([ADR-0012](../06-arquitetura/decisoes/ADR-0012-excecao-decidida-pela-coordenadora.md)). Versão 2.3: Ministério da Central, Regional e Setorial têm a mesma visão da Consulta do seu nível ([ADR-0017](../06-arquitetura/decisoes/ADR-0017-hierarquia-e-ministerios.md)).

## Operações implementadas

Cada operação é um gate `can:<operacao>` nas rotas, decidido por **papel × operação** (RBAC, derivado da matriz) **e** escopo territorial (ABAC: o recurso está na subárvore do vínculo). `super_admin` ignora o escopo territorial (bypass explícito). Operações de leitura de estrutura/equipe verificam o papel; as de escrita verificam também o escopo quando há recurso-alvo.

| Operação (gate) | Papéis com acesso | Rotas | Escopo |
|---|---|---|---|
| `organizacao.ler` | super_admin, adm_regional, adm_setor, adm_igreja, coordenadora, auxiliar, ministerio_* | `GET /churches`, `/churches/{id}`, `/regions`, `/regions/{id}/sectors`, `/sectors`, `/ebis`, `/central` | papel |
| `organizacao.gerenciar` | super_admin, adm_regional, adm_setor | `POST/PATCH` de igreja, regional, setor, EBI; `POST /churches/{id}/transfers` | papel + escopo (subárvore) |
| `usuario.ler` | super_admin, adm_regional, adm_setor, adm_igreja, coordenadora | `GET /users`, `/users/{id}` | papel + listagem filtrada pela subárvore |
| `usuario.gerenciar` | super_admin, adm_regional, adm_setor, adm_igreja | `PATCH /users/{id}` | papel |
| `convite.gerenciar` | super_admin, adm_regional, adm_setor, adm_igreja | `GET/POST /invitations`, `DELETE /invitations/{id}` | papel + autoridade (papel e escopo do convite) |
| `acesso.gerenciar` | super_admin, adm_regional, adm_setor, adm_igreja | `POST /access-grants`, `DELETE /access-grants/{id}` | papel |
| `consentimento.ler` | super_admin, adm_regional, adm_setor, adm_igreja | `GET /privacy/consents/{id}` | papel + subárvore do titular |
| `auditoria.ler` | super_admin, adm_regional, adm_setor | `GET /audit-events` | papel + filtro territorial por evento |
| `agenda.gerenciar` | adm_igreja, coordenadora | `GET/POST /ebis/{id}/agenda`, `PATCH/DELETE /agenda/{id}`, `GET/POST /ebis/{id}/agenda-exceptions`, `DELETE /agenda-exceptions/{id}` | papel + escopo (subárvore) |
| `sessao.ler` | super_admin, adm_regional, adm_setor, adm_igreja, coordenadora, auxiliar, ministerio_local | `GET /ebis/{id}/sessions`, `GET /sessions/{id}`, `GET /sessions/{id}/participants` | papel + escopo (subárvore) |
| `sessao.gerenciar` | adm_igreja, coordenadora | `POST /ebis/{id}/sessions/generate`, `PATCH /sessions/{id}`, `POST /sessions/{id}/open`, `/close`, `/cancel`, `POST /sessions/{id}/contingency-attendance/batch` | papel + escopo (subárvore) |
| `presenca.ler` | super_admin, adm_regional, adm_setor, adm_igreja, coordenadora, auxiliar, ministerio_local | `GET /sessions/{id}/attendance`, `GET /participants/{id}/attendance` | papel + escopo (subárvore) + finalidade obrigatória (`422 finalidade_obrigatoria`), auditada como `presenca.lida` |
| `participante.mesclar` | super_admin, coordenadora, coordenadora_chefe | `POST /participants/{id}/merge`, `/merge/undo` | ligado ([ADR-0027](../06-arquitetura/decisoes/ADR-0027-escopo-de-mesclagem.md)): a coordenadora precisa dos dois cadastros ligados a um EBI dela; a chefe, de um |
| `participante.corrigir` | super_admin, coordenadora, coordenadora_chefe | `PATCH /participants/{id}` | ligado (ADR-0027); motivo obrigatório; nova igreja precisa estar no escopo (`422 igreja_fora_do_escopo`) |
| `presenca.registrar` | coordenadora, auxiliar | `POST /sessions/{id}/attendance`, `POST /participants/{id}/attendance` | papel + escopo (subárvore) |
| `relatorio.ler` | super_admin, adm_regional, adm_setor, adm_igreja, ministerio_central, ministerio_regional, ministerio_setorial, ministerio_local, coordenadora | `GET /reports/attendance` (JSON e `formato=csv`) | papel + escopo (nó pedido na subárvore; fora dela, 404). Ver a supressão: a isenção exige papel local **e** escopo de igreja/EBI |
| `presenca.estornar` | adm_igreja, coordenadora | `POST /attendance/{id}/reversal` | papel + escopo (subárvore) |
| `escala.ler` | super_admin, adm_regional, adm_setor, adm_igreja, coordenadora, coordenadora_chefe, ministerio_local | `GET /ebis/{id}/schedules`, `GET /schedules/{id}`, `GET /ebis/{id}/equipes`, `GET /equipes/{id}`, `GET /schedule-vacancies`, `GET /schedule-vacancies/{id}`, `GET /me/schedules` | papel + escopo (`/me/schedules` é por propriedade; o auxiliar **não** tem `escala.ler` e lê escala só pela própria vaga) |
| `escala.gerenciar` | adm_igreja, coordenadora, coordenadora_chefe | `POST /sessions/{id}/schedules`, `PATCH /schedules/{id}`, `DELETE /schedules/{id}`, `POST /schedules/{id}/copy`, `POST /schedules/{id}/transfer-owner`, `POST/PATCH/DELETE /schedules/{id}/members` e `/schedule-members/{id}`, `PUT /schedules/{id}/team-attendance`, `GET /ebis/{id}/team`, `POST /schedules/{id}/vacancies` | papel + escopo (subárvore); desfazer e copiar seguem a regra de dona (`garantirGerir`: a dona ou a supervisão da subárvore); abrir vaga e escolher oferta exigem ser a dona da escala (`403 nao_e_dona_da_escala`). Transferir condução: a dona ou a supervisão para qualquer coordenadora vigente do EBI; qualquer outra coordenadora **só para si** (`403 nao_e_coordenadora_do_ebi`, `422 so_pode_assumir_para_si`) — [ADR-0037](../06-arquitetura/decisoes/ADR-0037-continuidade-da-escala.md) |
| `equipe.gerenciar` | coordenadora, coordenadora_chefe, adm_igreja | `POST /ebis/{id}/equipes`, `POST/DELETE /equipes/{id}/members`, `POST /equipes/{id}/transfer-owner` | papel + escopo; criar só para si (chefe e `adm_igreja`, para qualquer coordenadora vigente) e mexer nos membros só se for a dona (`403 nao_e_dona_da_equipe`). Transferir a equipe: a dona (chefe, em nome de qualquer) para qualquer coordenadora vigente; qualquer outra coordenadora **só para si** (`403 nao_e_coordenadora_do_ebi`, `422 so_pode_assumir_para_si`) — [ADR-0037](../06-arquitetura/decisoes/ADR-0037-continuidade-da-escala.md) |
| `—` (qualquer pessoa com papel de equipe vigente) | qualquer papel vigente no EBI/igreja da sessão | `GET /me/schedule-vacancies`, `POST /schedule-vacancies/{id}/offers`, `DELETE /schedule-vacancy-offers/{id}` | vigência hoje no EBI/igreja da sessão; oferta alheia responde 404 |
| `—` (qualquer pessoa autenticada) | qualquer papel | `GET /me/schedule-pendencies` | por propriedade: os contadores de gestão só aparecem com contexto `ebi`/`igreja` e papel de gestão; sem nomes ([ADR-0035](../06-arquitetura/decisoes/ADR-0035-desfazer-escala-pendencias-e-copia.md)) |
| `—` (o próprio membro) | qualquer papel escalado | `POST /schedule-members/{id}/confirm`, `POST /schedule-swaps`, `POST /schedule-swaps/{id}/cancel` | propriedade: vaga ou pedido de outro responde 404 |
| `escala.aprovar` | coordenadora_chefe, adm_igreja | `POST /schedules/{id}/approve` | papel + escopo; o serviço exige a chefe vigente do EBI e só aceita o `adm_igreja` quando não há chefe ([ADR-0033](../06-arquitetura/decisoes/ADR-0033-coordenadora-chefe-e-regras-da-escala.md)) |
| `troca.decidir` | coordenadora_chefe, adm_igreja | `GET /schedule-swaps` (lista do EBI), `PATCH /schedule-swaps/{id}` | papel + escopo; a chefe não decide o próprio pedido, e o `adm_igreja` decide o da chefe ou quando não há chefe |

Notas: o `*` (finalidade registrada) é aplicado nas leituras nominais de participante e de presença (2.21); nas demais, ainda não — fora do escopo da Etapa 3 ([ADR-0022](../06-arquitetura/decisoes/ADR-0022-identidade-e-acesso.md)). A listagem de `/users` já filtra por subárvore; as demais listagens de organização ainda são apenas por papel (dívida registrada). As operações `consentimento.ler` e `auditoria.ler` chegaram com a **Etapa 4 (sub-etapa A1)** ([ADR-0030](../06-arquitetura/decisoes/ADR-0030-privacidade-e-auditoria.md)). A operação `relatorio.ler` chegou com a **Etapa 7** ([ADR-0020](../06-arquitetura/decisoes/ADR-0020-supressao-e-definicao-de-ativo.md)): o relatório é agregado, sem nomes, e não exige finalidade nem auditoria de leitura; a exportação é auditada (`relatorio.exportado`, sem nomes) e a supressão segue a fronteira da igreja — quem atua acima dela recebe "< 5" e "Não divulgado". Ficam isentos só papéis locais (`coordenadora`, `coordenadora_chefe`, `adm_igreja`, `ministerio_local`) em escopo de igreja ou de EBI; qualquer outro papel nesse escopo (inclusive administrativo) continua suprimido. A busca `GET /participants` corta grupos de 1 a 4 candidatos por igreja de referência para quem atua acima da igreja, e o corte roda sobre os candidatos já autorizados pelo território do ator. Na lista, a isenção inclui o **auxiliar** em escopo de igreja ou EBI: ele tem `participante.ler` e atua na própria igreja, embora não tenha `relatorio.ler`.

As operações `consentimento.ler` e `auditoria.ler` chegaram com a **Etapa 4 (sub-etapa A1)** ([ADR-0030](../06-arquitetura/decisoes/ADR-0030-privacidade-e-auditoria.md)).

**Correção da versão anterior:** o **auxiliar não tem `escala.ler`** (ele lê a escala da qual é membro por `/me/schedules`, por propriedade, e vê a própria vaga); `GET /ebis/{id}/team` deixou de estar sob `escala.ler` e passou para `escala.gerenciar` — a lista de quem pode ser escalado só é oferecida a quem monta a escala. A consulta da equipe do EBI (`/ebis/{id}/team`) e as equipes das coordenadoras (`/ebis/{id}/equipes`, `/equipes/{id}`) seguem por papel + escopo.

As operações de vaga e equipe chegaram com a **E07 (evolução)** ([ADR-0034](../06-arquitetura/decisoes/ADR-0034-equipes-da-coordenadora-e-vaga-de-escala.md)): `equipe.gerenciar` e as rotas de vaga. A leitura do cartão da vaga tem três projeções — pública (o próprio auxiliar: a própria oferta e os próprios conflitos), leitor (`escala.ler`: contagem de ofertas, motivo de encerramento, nome do substituído) e gestão (a dona da escala: nomes de quem se ofereceu e de quem foi escolhida). O nome de quem se ofereceu e não foi escolhida nunca chega ao `ministerio_local` nem a administradores acima da igreja.

Desfazer escala (`DELETE /schedules/{id}`), copiar escala (`POST /schedules/{id}/copy`) e o cartão de pendências do Início (`GET /me/schedule-pendencies`) chegaram na **2.23** (dívidas da 2.22) ([ADR-0035](../06-arquitetura/decisoes/ADR-0035-desfazer-escala-pendencias-e-copia.md)). Copiar e desfazer continuam sob `escala.gerenciar`; desfazer só é aceito em sessão `prevista` ou `aberta`.

Transferir a condução de uma escala ou de uma equipe (`POST /schedules/{id}/transfer-owner`, `POST /equipes/{id}/transfer-owner`) chegou na **2.25** ([ADR-0037](../06-arquitetura/decisoes/ADR-0037-continuidade-da-escala.md)). A porta continua sendo `escala.gerenciar` / `equipe.gerenciar`, mas o serviço restringe: a dona (ou a supervisão da subárvore) transfere para qualquer coordenadora vigente do EBI; qualquer outra coordenadora só assume **para si**. A transferência da escala mantém a aprovação e não abre exceção territorial; a da equipe só alcança as escalas futuras do EBI em que a nova dona já é coordenadora, e as demais são devolvidas em `escalas_ignoradas`.

## A validar- A matriz é uma proposta para revisão. Acima da igreja, só dados agregados; acesso identificado só por exceção com finalidade, prazo e aprovação do DPO ([ADR-0029](../06-arquitetura/decisoes/ADR-0029-dados-identificaveis-acima-da-igreja.md), aguarda CCB e DPO).
- Acesso da coordenadora ao laudo, quando existir: proposta de leitura só com finalidade registrada.
