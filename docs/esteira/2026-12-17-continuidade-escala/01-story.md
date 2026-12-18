# 01 — História: continuidade da escala

Backlog da 2.20 (CHANGELOG, linha 66) e itens (a) e (c) do backlog do ADR-0034.

## História
Como **chefe do EBI (ou `adm_igreja`)**, quero **passar a condução de uma escala, ou de toda a equipe, para outra coordenadora**, para que o EBI continue funcionando quando a coordenadora dona sai, é remanejada ou falta com a sessão aberta.

Como **coordenadora dona**, quero **entregar a minha escala ou a minha equipe a outra coordenadora**, para não deixar a sessão sem quem escolha as vagas.

Como **qualquer coordenadora do EBI** (`coordenadora` ou `coordenadora_chefe` vigente), quero **assumir a condução da escala (ou da equipe) de uma colega** que faltou ou saiu, sem depender da chefe nem da dona (decisão do usuário, ver "Decisões").

## Decisões do usuário (2026-12-17)
1. **Quem transfere/assume:** qualquer coordenadora vigente do EBI (inclusive a chefe), o `adm_igreja` do território e a dona atual. A coordenadora que não é dona nem supervisão só pode passar a condução **para si mesma** (assumir); dona, chefe e `adm_igreja` podem indicar qualquer coordenadora vigente. Difere da recomendação inicial (só dona/supervisão), com risco registrado em `03-plan.md`.
2. Aprovação **mantida** ao trocar a dona.
3. Lote da equipe: escala em que a nova dona já é auxiliar fica de fora e entra em `escalas_ignoradas`.
4. Presença: o membro substituído fica **fora** do planejado × cumprido.
5. Destino só `coordenadora`/`coordenadora_chefe` vigente no EBI; `409 equipe_existente` sem fundir equipes; motivo em enum fixo; ADR 0037 e CHANGELOG 2.25.

## Problema hoje
- A dona da escala é `equipe.coordenadora_id` (`DonaDaEscala::donaId`) e `escala.equipe_id` é imutável (ADR-0034 §3).
- Se a dona falta ou perde o vínculo, só ela escolhe a oferta (`403 nao_e_dona_da_escala` para a chefe) e `GerenciadorVaga::abrir` responde `409 dona_sem_vinculo`: a escala fica sem quem conduza.
- A equipe não muda de coordenadora: trocar exigiria recriar equipe e escalas.

## Objetivo
Dois fluxos, com a mesma base de dados (dona gravada por escala):
1. **Transferir a equipe** (e as escalas futuras dela) para outra coordenadora.
2. **Assumir a condução de uma escala/sessão** quando a dona falta: outra coordenadora passa a conduzir e a escolher vagas só naquela escala.

## Critérios de aceite
1. A dona atual, a chefe, o `adm_igreja` do território ou **qualquer outra coordenadora vigente hoje no EBI** (esta só para si mesma, "assumir") transfere a dona de uma escala para uma coordenadora (`coordenadora` ou `coordenadora_chefe`) com vínculo vigente hoje no EBI; resposta é o detalhe da escala, que traz `dona_id` e `dona_nome` novos.
2. Depois da transferência a nova dona escolhe a oferta e abre/cancela vaga; a antiga não escolhe mais (`403 nao_e_dona_da_escala`) e a chefe continua sem escolher.
3. Só vale com a sessão `prevista` ou `aberta`; outra situação responde `409 sessao_em_estado_invalido`.
4. A nova dona entra na escala como membro `coordenadora` já `confirmado` (ou continua como está, se já era `coordenadora` ativa da escala); o membro `coordenadora` da antiga fica `substituido` (histórico preservado). Se a antiga não é membro, ou é membro como `auxiliar`, nada é substituído (o auxiliar não é alterado; só a auditoria registra). Se a equipe mínima deixar de ser satisfeita, a escala volta a `prevista` pela mesma rotina das demais alterações (`salvarAlteracao`). A aprovação e o mínimo da equipe são mantidos quando a nova dona é coordenadora vigente na data (equipe mínima segue satisfeita); trocas pendentes da antiga são canceladas com motivo.
5. Vagas abertas e ofertas pendentes permanecem e passam a ser escolhidas pela nova dona.
6. Destino inválido responde 422: `coordenadora_invalida` (sem vínculo de coordenação vigente), `membro_ja_escalado` (já é **auxiliar** ativa da escala) ou mesma pessoa (`422 nada_a_transferir`). Destino que já é membro ativo com função `coordenadora` na escala **não é erro**: só passa a ser a dona (`dona_id`), o membro `coordenadora` da dona antiga vira `substituido` e nenhum membro novo é criado.
7. Não transferem: chefe/`adm_igreja` de outro território (404 por território); coordenadora sem vínculo de coordenação vigente hoje no EBI (`403 nao_e_coordenadora_do_ebi`); coordenadora comum que indica terceira pessoa como destino (`403 so_pode_assumir_para_si`); a auxiliar não tem `escala.gerenciar` e recebe 403 `sem_permissao`. Não há mais `403 nao_e_dona_da_escala` neste fluxo (continua valendo para escolher oferta).
8. Transferir a equipe: a dona da equipe, a chefe, o `adm_igreja` ou qualquer outra coordenadora vigente do EBI (esta só para si) passam `equipe.coordenadora_id` a outra coordenadora vigente que **ainda não tem equipe** no EBI (`409 equipe_existente` se tiver, sem fundir equipes). Escala futura em que a nova dona já é auxiliar, ou em que ela não tem vínculo vigente na data da sessão, fica fora do lote e aparece em `escalas_ignoradas` com motivo (`membro_ja_escalado` ou `coordenadora_invalida`); nova dona já `coordenadora` da escala só tem a dona trocada. As escalas da equipe em sessões `prevista`/`aberta` seguem a nova dona (mesmas regras 1 a 5 aplicadas em lote); escalas de sessões encerradas ou canceladas guardam a dona histórica.
9. Cada transferência grava auditoria com antes/depois, **quem executou** (`executada_por`), **quem era a dona** (`de_usuario_id`), a nova dona, se foi auto-atribuição, e escopo `ebi:<id>` (sem texto livre).
9a. A aprovação da escala é mantida; o membro substituído fica fora do planejado × cumprido (mantém sua presença já registrada, mas não conta como ativo).
10. A tela da escala mostra a dona e os botões "Passar a condução"/"Assumir a condução" conforme as flags `pode_transferir_conducao`/`pode_assumir_conducao` calculadas no backend; a tela de equipes mostra "Transferir equipe"/"Assumir equipe" conforme `pode_transferir`/`pode_assumir`. Tudo usa o contrato gerado (`npm run gen:api`).
11. A coordenadora alvo vê as escalas assumidas em Escalas (a listagem traz `dona_id`/`dona_nome`, indicando que a condução agora é dela) e nos contadores de pendências (vaga a escolher).
12. Criar escala e transferir equipe não deixam escala com `dona_id` diferente da dona da equipe da época: o `criar` relê a equipe sob trava dentro da transação (spec §3.2).
13. Copiar escala: pode copiar quem é a dona atual da equipe da origem ou a supervisão; a cópia nasce com a dona da equipe como dona e como membro `coordenadora` (spec §6).

## Fora de escopo
- Auto-atribuição por quem **não** é coordenadora vigente do EBI (auxiliar, outro EBI). A auto-atribuição por coordenadora do EBI está **dentro** do escopo (decisão 1).
- Notificação (e-mail/push) à dona anterior: o projeto não tem notificação de escalas (só e-mails de Identidade); fica para E12. Mitigação por auditoria.
- Reforço depois do encerramento da sessão (item (b) do backlog).
- Indicador de nova atividade para a chefe e notificação externa (E12).
- Trocar a equipe de origem (`escala.equipe_id`) de uma escala: continua imutável; muda só a dona.
- Transferência automática por ausência/ licença (sem detecção de falta).
- Fundir equipes quando a destinatária já tem uma.
