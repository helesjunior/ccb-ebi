# RF-07 — Escalas

**Status:** implementado na Etapa 7 (E07); a notificação do item 5 chegou dentro do sistema na 2.23 e o e-mail/push ficam para o E12; a transferência de condução chegou na 2.25 · **Épico:** [E07](../../07-produto/backlog-epicos.md) · **Fase:** 2

## Requisitos
1. Criar escalas de coordenadoras e auxiliares por sessão, com função, situação do membro (escalado, confirmado, troca solicitada, substituído) e a presença conferida ao fim da sessão. A situação da escala é `prevista` ou `aprovada`; alterar a equipe ou a estimativa depois de aprovada faz a escala voltar a `prevista` ([ADR-0033](../../06-arquitetura/decisoes/ADR-0033-coordenadora-chefe-e-regras-da-escala.md)).
2. Detectar conflitos de horário entre igrejas e alertar sobre lacunas de cobertura. O conflito é informativo e não bloqueia a escala.
3. Toda sessão exige a **equipe mínima** definida no [ADR-0010](../../06-arquitetura/decisoes/ADR-0010-equipe-minima-e-aprovacao-de-escala.md) (fórmula, estimativa digitada e aviso durante a sessão); a escala é **aprovada pela coordenadora chefe** do EBI — ou pelo `adm_igreja` quando não há chefe vigente —, que também decide as trocas ([ADR-0033](../../06-arquitetura/decisoes/ADR-0033-coordenadora-chefe-e-regras-da-escala.md)).
4. Permitir confirmação e pedido de troca pela equipe.
5. Notificar a equipe sobre novas escalas, alterações e lembretes, conforme preferências. *(dentro do sistema: cartão "Pendências de escalas" no Início (2.23), na janela de hoje a hoje+30 em dias locais da EBI; e-mail/push no E12)*
6. Manter histórico de escala planejada versus cumprida: o relatório compara a escala aprovada com a presença registrada e o M-06 mostra a cobertura.
7. Cada coordenadora monta e mantém a **própria equipe** de auxiliares; uma auxiliar pode servir a mais de uma coordenadora. A escala nasce de uma dessas equipes e pertence à equipe: a dona da equipe é a dona da escala ([ADR-0034](../../06-arquitetura/decisoes/ADR-0034-equipes-da-coordenadora-e-vaga-de-escala.md)).
8. A escala cresce no dia: incluir membro depois de aprovada **preserva a aprovação**; retirar membro, mudar função ou estimativa faz voltar a `prevista`.
9. Faltas: a dona abre uma **vaga**, visível a todos os auxiliares do EBI; cada um pode se oferecer, e **só a dona escolhe**. Quem é escolhida entra já `confirmado`. A chefe é avisada e não aprova a vaga.
10. Desfazer uma escala de sessão `prevista` ou `aberta` remove a escala e o que pende dela (membros, vagas, ofertas e trocas), com registro de auditoria; escala de sessão encerrada não é desfeita ([ADR-0035](../../06-arquitetura/decisoes/ADR-0035-desfazer-escala-pendencias-e-copia.md)).
11. Copiar uma escala de outra sessão do mesmo EBI reaproveita as pessoas ainda elegíveis e informa quem ficou de fora; a cópia nasce `prevista`, sem aprovação, confirmações, trocas ou vagas; a dona da equipe entra uma só vez, como coordenadora ([ADR-0035](../../06-arquitetura/decisoes/ADR-0035-desfazer-escala-pendencias-e-copia.md)).
12. Transferir a condução quando a coordenadora falta: a dona (ou a supervisão da subárvore) passa uma escala ou a equipe inteira para outra coordenadora vigente do EBI, e qualquer outra coordenadora pode assumir a condução **para si**; a escala mantém a aprovação e a transferência da equipe alcança as escalas futuras, informando as que ficaram de fora ([ADR-0037](../../06-arquitetura/decisoes/ADR-0037-continuidade-da-escala.md)).

## Critérios de aceite novos
- Toda escala tem uma equipe dona (`equipe_id` obrigatório); sem equipe da coordenadora, montar oferece o atalho "Criar minha equipe".
- Montar pré-seleciona a dona como coordenadora e os membros vigentes da equipe como auxiliares, numa chamada só.
- Incluir membro numa escala `aprovada` mantém `aprovada`, `aprovado_por`/`aprovado_em` e as trocas pendentes.
- Só a dona abre, cancela e escolhe vaga (chefe e `adm_igreja` recebem `403 nao_e_dona_da_escala`).
- A vaga aberta aparece em "Minhas escalas" de quem tem vínculo vigente no EBI/igreja da sessão e **não** está na escala; oferecer e retirar a própria oferta funcionam.
- A pessoa escolhida entra `confirmado` sem nova confirmação; a vaga vira `preenchida` e as demais ofertas `descartada`.
- A supervisão (`ministerio_local` e acima) vê a contagem de ofertas e quem foi escolhida, **nunca** os nomes de quem não foi escolhida.
- O cartão de pendências só conta o que a pessoa consegue resolver: a coordenadora vê apenas as sessões sem escala das equipes em que é a dona vigente hoje, e uma escala com várias vagas a escolher conta uma vez.
- Toda escala tem uma dona (`dona_id`), que nasce da equipe e sobrevive à transferência; o detalhe da escala e da equipe dizem se a pessoa pode transferir ou assumir a condução.
- A dona anterior sai da escala como `substituído` (com as trocas pendentes canceladas) e a nova dona entra `confirmado` como coordenadora; a aprovação é mantida, e o status só volta a `prevista` quando a equipe mínima deixou de ser satisfeita.
- Qualquer outra coordenadora só assume para si (`422 so_pode_assumir_para_si`); transferir para terceiros exige ser a dona ou a supervisão.
- A transferência da equipe devolve as escalas que não pôde alcançar (`escalas_ignoradas`, com motivo) sem derrubar o lote; escala encerrada ou cancelada guarda a dona histórica.

## Relacionados
- Fluxos: [FL-04](../fluxos/FL-04-escala.md)
- Critérios de aceite: [CA-12](../criterios-de-aceite.md#ca-12), [CA-20](../criterios-de-aceite.md#ca-20)
- Métricas: [M-06](../../02-regras-de-negocio/metricas-e-indicadores.md)
- Dados: `equipe`, `equipe_membro`, `escala`, `escala_membro`, `solicitacao_troca_escala`, `vaga_escala`, `oferta_vaga_escala`, `vinculo_acesso.chefe_de_ebi_id`
- API: `GET /ebis/{id}/schedules`, `GET /schedules/{id}`, `POST /sessions/{id}/schedules`, `POST /schedules/{id}/approve`, `DELETE /schedules/{id}`, `POST /schedules/{id}/copy`, `POST /schedules/{id}/transfer-owner`, `/schedule-swaps`, `GET /me/schedules`, `GET /me/schedule-pendencies`, `GET/POST /ebis/{id}/equipes`, `GET /equipes/{id}`, `POST/DELETE /equipes/{id}/members`, `POST /equipes/{id}/transfer-owner`, `/schedule-vacancies`, `GET /me/schedule-vacancies`, `/schedule-vacancy-offers/{id}`
- Decisão: [ADR-0033](../../06-arquitetura/decisoes/ADR-0033-coordenadora-chefe-e-regras-da-escala.md), [ADR-0034](../../06-arquitetura/decisoes/ADR-0034-equipes-da-coordenadora-e-vaga-de-escala.md), [ADR-0035](../../06-arquitetura/decisoes/ADR-0035-desfazer-escala-pendencias-e-copia.md), [ADR-0037](../../06-arquitetura/decisoes/ADR-0037-continuidade-da-escala.md)
