<?php

namespace App\Domain\Sessoes\Contracts;

interface RegistrarPresenca
{
    public function registrar(string $sessaoId, string $participanteId, string $usuarioId, string $origem = 'web'): ResultadoPresenca;

    /**
     * Lista em papel: cada linha roda isolada e falha sozinha. Sessao
     * inexistente (404) ou nao encerrada (409) barra o lote todo.
     *
     * @param  array<int, string>  $participanteIds  distintos, 1..100
     * @return array<int, array{participante_id: string, resultado: 'criada'|'ja_existia'|'erro', erro?: string, motivo_bloqueio?: ?string, presenca?: PresencaRegistrada}>
     */
    public function registrarContingenciaLote(string $sessaoId, array $participanteIds, string $motivo, string $usuarioId): array;
}
