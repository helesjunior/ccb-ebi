<?php

namespace App\Domain\Escalas\Services;

use App\Domain\Sessoes\Contracts\ConsultarSessao;
use App\Domain\Sessoes\Contracts\IntervaloSessao;
use App\Support\ProblemException;

/**
 * Estado da sessao que aceita montar, alterar ou transferir a conducao da
 * escala: `prevista` ou `aberta`. Extraido para o `GerenciadorEscala`, o
 * `GerenciadorVaga` e a `TransferenciaDeDona` usarem a mesma regra e a mesma
 * resposta (404 para sessao inexistente, 409 para cancelada/encerrada).
 */
class SessaoDaEscala
{
    public const STATUS_ACEITOS = ['prevista', 'aberta'];

    public function __construct(private readonly ConsultarSessao $sessoes) {}

    /** Intervalo da sessao pelo id; inexistente e 404 (sem olhar o status). */
    public function intervalo(string $sessaoId): IntervaloSessao
    {
        return $this->sessoes->intervalos([$sessaoId])[$sessaoId]
            ?? throw new ProblemException('not_found', 'Recurso não encontrado', 404, 'Sessão não encontrada.');
    }

    /** Sessao `prevista`/`aberta`; inexistente e 404, cancelada/encerrada e 409. */
    public function editavel(string $sessaoId): IntervaloSessao
    {
        $sessao = $this->intervalo($sessaoId);
        $this->garantirAberta($sessao);

        return $sessao;
    }

    public function aceita(IntervaloSessao $sessao): bool
    {
        return in_array($sessao->status, self::STATUS_ACEITOS, true);
    }

    public function garantirAberta(IntervaloSessao $sessao): void
    {
        if (! $this->aceita($sessao)) {
            throw new ProblemException(
                'sessao_em_estado_invalido',
                'Sessão em estado inválido',
                409,
                'A sessão precisa estar prevista ou aberta.',
            );
        }
    }
}
