<?php

namespace App\Domain\Escalas\Services;

use App\Domain\Auditoria\Contracts\RegistrarEvento;
use App\Domain\Escalas\Models\Escala;
use App\Domain\Organizacao\Contracts\ConsultarEbi;
use App\Domain\Organizacao\Contracts\EbiDados;
use App\Domain\Sessoes\Contracts\IntervaloSessao;
use App\Support\ProblemException;

/**
 * Persiste uma alteracao na escala que pode desfazer a aprovacao. Extraido do
 * `GerenciadorEscala` para a `TransferenciaDeDona` reusar a mesma rotina
 * (nunca um `forceFill` solto): por padrao a escala volta a `prevista`, copia o
 * divisor atual do EBI, mantem a confirmacao e cancela as trocas pendentes. Num
 * acrescimo (`$acrescimo`) a aprovacao fica como esta: a dona so aumenta a
 * equipe, o divisor e o da aprovacao e as trocas seguem.
 *
 * O chamador ja esta dentro da `TravaEscala` (ou da transacao da equipe, com a
 * escala travada); esta classe nao abre trava.
 */
class SalvadorAlteracao
{
    public function __construct(
        private readonly ConsultarEbi $ebis,
        private readonly CancelamentoTroca $trocas,
        private readonly RegistrarEvento $auditoria,
    ) {}

    public function salvar(Escala $escala, IntervaloSessao $sessao, ?string $autorId, bool $acrescimo = false): Escala
    {
        if ($acrescimo) {
            $this->auditoria->registrar([
                'acao' => 'escala.alterada',
                'recurso' => 'escala',
                'ator_id' => $autorId,
                'origem' => 'api',
                'escopo' => 'ebi:'.$sessao->ebiId,
                'metadados_minimizados' => [
                    'escala_id' => (string) $escala->id,
                    'sessao_id' => $sessao->id,
                    'voltou_prevista' => false,
                    'estimativa_participantes' => (int) $escala->estimativa_participantes,
                    'trocas_canceladas' => 0,
                ],
            ]);

            return $escala->refresh();
        }

        $voltouPrevista = $escala->status !== Escala::STATUS_PREVISTA;
        $ebi = $this->ebi($sessao->ebiId);

        $escala->forceFill([
            'status' => Escala::STATUS_PREVISTA,
            'aprovado_por' => null,
            'aprovado_em' => null,
            'participantes_por_auxiliar' => $ebi->participantesPorAuxiliar,
        ])->save();

        $canceladas = $this->trocas->cancelarPendentes((string) $escala->id, null, 'escala alterada', $autorId);

        $this->auditoria->registrar([
            'acao' => 'escala.alterada',
            'recurso' => 'escala',
            'ator_id' => $autorId,
            'origem' => 'api',
            'escopo' => 'ebi:'.$sessao->ebiId,
            'metadados_minimizados' => [
                'escala_id' => (string) $escala->id,
                'sessao_id' => $sessao->id,
                'voltou_prevista' => $voltouPrevista,
                'estimativa_participantes' => (int) $escala->estimativa_participantes,
                'trocas_canceladas' => $canceladas,
            ],
        ]);

        return $escala->refresh();
    }

    private function ebi(string $ebiId): EbiDados
    {
        return $this->ebis->dados($ebiId)
            ?? throw new ProblemException('not_found', 'Recurso não encontrado', 404, 'EBI não encontrada.');
    }
}
