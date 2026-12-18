<?php

namespace App\Domain\Escalas\Contracts;

use App\Domain\Identidade\Contracts\ContextoDecisao;
use App\Support\ProblemException;

/**
 * Transferencia da conducao (dona) de uma escala ou de uma equipe (ADR-0037).
 *
 * O alcance territorial de `escala.gerenciar`/`equipe.gerenciar` vem sempre do
 * controller; nao existe padrao permissivo. O motivo e um enum fechado, sem
 * texto livre (privacidade).
 */
interface GerirDonaEscala
{
    /**
     * Transfere a conducao de uma escala, tratando o membro da dona antiga e da
     * nova dona.
     *
     * @throws ProblemException
     */
    public function transferirEscala(
        string $escalaId,
        string $novaDonaId,
        ContextoDecisao $contexto,
        ?string $autorId,
        bool $alcanca,
        string $motivo = 'outro',
    ): void;

    /**
     * Transfere a conducao da equipe e das escalas dela que ainda aceitam
     * alteracao. Escalas que nao podem receber a nova dona voltam em
     * `escalas_ignoradas` com o motivo, sem abortar o lote.
     *
     * @return array{equipe: array<string, mixed>, escalas_atualizadas: list<string>, escalas_ignoradas: list<array{escala_id: string, motivo: string}>}
     *
     * @throws ProblemException
     */
    public function transferirEquipe(
        string $equipeId,
        string $novaDonaId,
        ContextoDecisao $contexto,
        ?string $autorId,
        bool $alcanca,
        string $motivo = 'outro',
    ): array;
}
