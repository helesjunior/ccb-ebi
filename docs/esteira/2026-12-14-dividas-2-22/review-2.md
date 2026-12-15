# Revisão 2: Dívidas da 2.22 (desfazer escala, pendências, copiar escala, remoção da contingência individual)

Revisor: rodada 2. Escopo: conferir se os achados M1–M4 e m1–m7 da `review-1.md` foram corrigidos em `01-story.md`, `02-spec.md`, `03-plan.md` e `04-test-plan.md`, checando contra o código, e procurar bloqueadores novos. Não abro tópicos menores novos. Abaixo ficam apenas duas observações residuais, que nascem das próprias correções.

## Verificação dos achados da rodada 1

| Achado | Situação | Evidência |
|---|---|---|
| **M1** `trocas_a_decidir` | **Corrigido** | O CA 12, a spec 4.3 e o passo 3 exigem sessão `prevista`, escala `aprovada` e `podeDecidirTroca`, e mandam contar só `situacao === 'pendente'`. Isso confere com o código: `GerenciadorTrocaEscala::decidir` (138-144) e `listar()` (200-202). O `listar()` **não** confere `escala.status` e não devolve o status da escala. O passo 3 já prevê isso ("conferir se `listar()` já cobre e, se não, filtrar por `escala.status`"), então quem implementar precisa do filtro adicional. O B6 cobre a sessão `aberta`, a escala não aprovada e a troca já decidida. |
| **M2** `confirmacoes_pendentes` | **Corrigido** | O CA 15, a spec 4.3 e o passo 3 filtram `escala_status = 'aprovada'`. O campo existe em `minhas()` (`ConsultaEscala.php:264`), e `ParticipacaoEscala::confirmar` exige escala aprovada (linha 50). O B9 cobre a escala `prevista` com resultado 0 e a passagem para 2 depois de aprovar. |
| **M3** território sem contexto | **Corrigido** | O CA 16, a spec 4.3 (nota "Território da gestão"), a spec 4.4 e o passo 3.4 dizem que a gestão só é calculada com contexto `ebi`/`igreja` e proíbem reproduzir os ramos "sem contexto" e `responsavel` de `MeController::ebis` (73-99, conferido). Os casos B18 (sem header, `responsavel`, `pais`/`global`) e B19 (header de um EBI só) foram adicionados. A coordenadora só conta sessões sem escala quando tem equipe vigente. Isso está documentado no CA 14 e testado no B8. |
| **M4** candidatas da cópia | **Corrigido** | `equipe_id` entra no resumo de `listarDoEbi` (`ConsultaEscala.php:329-338`, conferido) e no `EscalaResumo` do OpenAPI (3895-3907). O CP20 cobre o backend. As candidatas vêm de uma chamada própria (hoje-56d..hoje+30d), excluem a sessão de destino e são filtradas pela equipe quando quem usa é a coordenadora. O mecanismo para saber a equipe dela já existe na tela (`equipesDisponiveis` com `coordenadora_id === usuario.id`, `Escalas.tsx:450`). F13, F14, F19 e F20 foram ajustados ou criados. |
| **m1** `escalas_a_aprovar` | **Corrigido** | O CA 11, a spec 4.3 e o passo 3 aplicam as duas guardas de `aprovar` (`semVinculo` na linha 211, `equipeMinima` na 215). O B4 tem o caso do membro sem vínculo. |
| **m2** `equipe_invalida` | **Corrigido** (ver observação 2) | Está no CA 22, na spec 5.1, no passo 1 (OpenAPI) e no CP19. |
| **m3** desfazer x criar | **Corrigido** | A spec 3.5 foi reescrita. O C2 aceita os pares (204, 201) ou (204/404, 409). |
| **m4** copiar x desfazer a origem | **Corrigido** | `findOrFail` antes de autorizar e leitura única dos membros (spec 5.3, passo 4.2.1). Os resultados aceitos (201, 404 ou 403, nunca 500) estão no CA 26 e no C6. |
| **m5** ULID | **Corrigido** | `CopiarEscalaRequest` usa `ulid`, como `ContingenciaLotePresencaRequest.php:20`. A11, CP9 e CP18 falam em ULID. |
| **m6** elegibilidade e mojibake | **Corrigido**, com ressalva (ver observação 1) | `elegivelOuMotivo` recebe a equipe carregada uma vez. O mojibake (linhas 470-471, conferido) não vai para `ignorados`. |
| **m7** grep e bundle do SPA | **Corrigido** | O grep ficou restrito a `backend/app backend/routes backend/tests ...`, e `backend/public/spa` está documentado como artefato de build. O motivo com caractere não ASCII foi mantido no caso migrado (R3). |

## Observações residuais (não bloqueiam)

### 1. [minor, residual do m6] O CP21 espera um número de consultas que o plano não entrega

- **Local:** `04-test-plan.md` CP21; `02-spec.md` 5.3 item 3; `03-plan.md` passo 4.2.3.
- **Problema:** o CP21 espera o "mesmo número de consultas de equipe/vínculo" numa cópia com 3 membros e numa com 10. O plano, porém, só tira do laço a chamada `$this->equipe->equipe(...)`. A busca `$this->equipe->vigencias([$usuarioId], ...)` (`GerenciadorEscala.php:475`) continua sendo feita uma vez por membro. Além disso, `criar` revalida cada membro por `validarMembros` → `garantirElegivel` (linhas 412-420), que segue carregando a equipe a cada membro. Do jeito que está escrito, o CP21 falha, ou empurra quem implementar a mexer em `criar`, contrariando o risco "sem mudar `criar`" do plano.
- **Correção sugerida:** ajustar o CP21 para medir só o pré-filtro da cópia: a busca da equipe acontece 1 vez por cópia, e as vigências são consultadas em lote (`vigencias($todosIds, ...)`) se a ideia for que o total não cresça com o número de membros. Outra saída é aceitar crescimento linear e documentar isso. A revalidação dentro de `criar` fica fora da medição.

### 2. [minor, residual do m2] A preparação do CP19 cita a data errada

- **Local:** `04-test-plan.md` CP19.
- **Problema:** o caso diz "coordenação deixou de ser vigente **na data do destino** (ou equipe desativada)". Só que `equipeValida` confere `papeisVigentesHoje` (`GerenciadorEscala.php:443`), ou seja, a vigência **hoje**, e não lê nenhum indicador de equipe desativada. Um cenário em que o vínculo vale hoje mas termina antes da data do destino não gera 422: a cópia volta 201 e a coordenadora entra em `ignorados`. O CA 22 já está certo ("já não vale hoje").
- **Correção sugerida:** no CP19, montar o cenário com o vínculo da coordenadora encerrado **antes de hoje** (relógio congelado) e tirar a menção a "equipe desativada".

### Nota sobre o B6

Uma troca `pendente` numa escala não `aprovada` não se forma pela API. `salvarAlteracao` devolve a escala para `prevista` e cancela as trocas pendentes (linhas 334-344). Para testar esse caso, o B6 precisa montar o estado direto no banco. O filtro continua valendo como defesa.

## Bloqueadores novos

Nenhum. As correções não mudam a ordem de trava, a idempotência nem a autorização já aprovadas na rodada 1. A mudança aditiva em `EscalaResumo` não quebra nenhum consumidor.

## Conclusão

Os quatro `major` e os sete `minor` da rodada 1 foram tratados nos documentos, e as referências conferem com o código. As duas observações residuais são ajustes de redação nos casos de teste (CP21 e CP19) e podem entrar na implementação sem nova rodada.

VERDICT: APPROVED
