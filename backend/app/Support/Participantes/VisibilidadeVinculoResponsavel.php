<?php

namespace App\Support\Participantes;

use App\Domain\Identidade\Services\ContextoAtuacao;
use App\Domain\Identidade\Support\Operacoes;
use App\Domain\Participantes\Models\ResponsavelParticipante;

/**
 * Listagem e recorte de visibilidade dos vinculos responsavel-participante (RF-03).
 *
 * Um vinculo e visivel ao ator por duas vias, unidas e deduplicadas:
 * 1. **Propriedade** — o vinculo e dele (`usuario_id`).
 * 2. **Territorio** — o participante do vinculo esta sob o escopo do ator com
 *    `vinculo.gerenciar` (via `AutorizacaoParticipante`, que resolve EBI/igreja).
 *
 * Vive em `app/Support` (fora dos modulos) pelo mesmo motivo que
 * `AutorizacaoParticipante`: precisa do `ContextoAtuacao`, que o modulo
 * `Participantes` nao pode importar (ADR-0002).
 */
class VisibilidadeVinculoResponsavel
{
    public function __construct(private readonly AutorizacaoParticipante $autorizacao) {}

    /**
     * @param  string  $validacao  pendente | aprovada | aguardando_documento | recusada | todos
     * @param  string|null  $participanteId  filtra os vinculos de uma crianca
     * @return array<int, ResponsavelParticipante>
     */
    public function listar(string $atorId, ?ContextoAtuacao $contexto, string $validacao, ?string $participanteId = null): array
    {
        $query = ResponsavelParticipante::query()->with('participante');

        if ($participanteId !== null) {
            $query->where('participante_id', $participanteId);
        }

        if ($validacao !== 'todos') {
            $query->where('validacao', $validacao);

            // Revogar/contestar grava `validacao = recusada` **e** `fim`: sem o
            // recorte por `fim`, um vinculo encerrado reapareceria como
            // pendente e voltaria a aceitar decisao.
            if (in_array($validacao, ['pendente', 'aprovada', 'aguardando_documento'], true)) {
                $query->whereNull('fim');
            }
        }

        $visiveis = $query->orderByDesc('created_at')->orderByDesc('id')->get()
            ->filter(function (ResponsavelParticipante $vinculo) use ($atorId, $contexto): bool {
                if ($atorId !== '' && $vinculo->usuario_id === $atorId) {
                    return true;
                }

                // Sem igreja de referencia, o territorio e o dos EBIs com
                // presenca valida da crianca (ligado, P2).
                return $vinculo->participante !== null
                    && ($this->autorizacao->pode($contexto, $atorId, $vinculo->participante, Operacoes::VINCULO_GERENCIAR)
                        || $this->autorizacao->ligado($contexto, $vinculo->participante, Operacoes::VINCULO_GERENCIAR));
            });

        return $visiveis->unique('id')->values()->all();
    }
}
