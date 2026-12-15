<?php

namespace App\Domain\Escalas\Contracts;

use App\Domain\Identidade\Contracts\ContextoDecisao;

/**
 * Contadores de pendencias de escala de um usuario (RF-07), usados pelo painel
 * inicial e pelas telas de escalas.
 *
 * Junta pendencias pessoais — o que o proprio usuario precisa confirmar ou pode
 * escolher — com as de gestao — o que ele precisa aprovar ou decidir. Os
 * contadores de gestao so olham as EBIs entregues pelo chamador, que ja aplicou
 * a autorizacao territorial e de papel; o servico nunca varre EBIs por conta
 * propria.
 */
interface ConsultarPendenciasEscala
{
    /**
     * Contadores da janela `$inicio`..`$fim` (dias locais, inclusivos).
     *
     * @param  ContextoDecisao  $contexto  ator que pede as pendencias (papel e escopo vigentes)
     * @param  string  $usuarioId  dono das pendencias pessoais
     * @param  array<int, string>  $ebisDeGestao  EBIs em que o ator pode gerenciar escala (vazio = nenhuma)
     * @param  string  $inicio  primeiro dia local da janela (Y-m-d)
     * @param  string  $fim  ultimo dia local da janela (Y-m-d)
     * @return array{
     *     inicio: string,
     *     fim: string,
     *     escalas_a_aprovar: int,
     *     trocas_a_decidir: int,
     *     ofertas_a_escolher: int,
     *     sessoes_sem_escala: int,
     *     confirmacoes_pendentes: int,
     *     vagas_abertas_para_mim: int
     * }
     */
    public function pendencias(
        ContextoDecisao $contexto,
        string $usuarioId,
        array $ebisDeGestao,
        string $inicio,
        string $fim,
    ): array;
}
