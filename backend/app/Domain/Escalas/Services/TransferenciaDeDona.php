<?php

namespace App\Domain\Escalas\Services;

use App\Domain\Auditoria\Contracts\RegistrarEvento;
use App\Domain\Escalas\Contracts\ConsultarEquipe;
use App\Domain\Escalas\Contracts\EquipeRef;
use App\Domain\Escalas\Contracts\GerirDonaEscala;
use App\Domain\Escalas\Models\Equipe;
use App\Domain\Escalas\Models\EquipeMembro;
use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use App\Domain\Escalas\Models\OfertaVagaEscala;
use App\Domain\Escalas\Models\VagaEscala;
use App\Domain\Identidade\Contracts\ConsultarEquipeEbi;
use App\Domain\Identidade\Contracts\ContextoDecisao;
use App\Domain\Sessoes\Contracts\IntervaloSessao;
use App\Support\ProblemException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/**
 * Continuidade da escala (ADR-0037): transfere a conducao de uma escala ou de
 * uma equipe sem perder o historico. A dona de uma escala e `escala.dona_id`;
 * a dona da equipe e `equipe.coordenadora_id` e vale para as escalas criadas
 * depois dela.
 *
 * Ordem de trava de todo o modulo: equipe -> escalas por `id` ascendente ->
 * vaga. A transferencia de escala usa a `TravaEscala`; a de equipe abre a
 * propria transacao, trava a equipe e so entao as escalas dela.
 *
 * Reusa as rotinas ja existentes em vez de duplicar regra: `SessaoDaEscala`
 * (quais sessoes aceitam alteracao), `DonaDaEscala`/`PoliticaEquipe` (quem
 * transfere), `CancelamentoTroca` (troca pendente do membro substituido),
 * `AvaliadorEquipe` (equipe minima) e `SalvadorAlteracao` (volta a `prevista`
 * so quando a equipe minima deixou de ser satisfeita).
 */
class TransferenciaDeDona implements GerirDonaEscala
{
    /** Papeis de coordenacao vigentes que podem conduzir escala/equipe. */
    private const PAPEIS_COORDENACAO = ['coordenadora', 'coordenadora_chefe'];

    private const MOTIVOS = ['falta_na_sessao', 'afastamento', 'redistribuicao', 'outro'];

    private const MOTIVO_PADRAO = 'outro';

    private const IGNORADA_COORDENADORA_INVALIDA = 'coordenadora_invalida';

    private const IGNORADA_MEMBRO_JA_ESCALADO = 'membro_ja_escalado';

    private const MOTIVO_TROCA_DONA_TRANSFERIDA = 'dona transferida';

    public function __construct(
        private readonly TravaEscala $trava,
        private readonly SessaoDaEscala $sessoes,
        private readonly DonaDaEscala $dona,
        private readonly PoliticaEquipe $politica,
        private readonly ConsultarEquipeEbi $vinculos,
        private readonly AvaliadorEquipe $avaliador,
        private readonly CancelamentoTroca $trocas,
        private readonly SalvadorAlteracao $salvador,
        private readonly ConsultarEquipe $equipes,
        private readonly RegistrarEvento $auditoria,
    ) {}

    public function transferirEscala(
        string $escalaId,
        string $novaDonaId,
        ContextoDecisao $contexto,
        ?string $autorId,
        bool $alcanca,
        string $motivo = self::MOTIVO_PADRAO,
    ): void {
        $motivo = $this->motivo($motivo);

        $this->trava->executar($escalaId, function (Escala $escala) use ($novaDonaId, $contexto, $autorId, $alcanca, $motivo): void {
            $papel = $this->dona->garantirPodeTransferir((string) $escala->id, $novaDonaId, $contexto, $alcanca);
            $sessao = $this->sessoes->editavel((string) $escala->sessao_id);

            if ((string) $escala->dona_id === $novaDonaId) {
                throw new ProblemException('nada_a_transferir', 'Nada a transferir', 422, 'Esta pessoa já conduz a escala.');
            }

            if (! $this->vigenteHoje((string) $escala->ebi_id, (string) $escala->igreja_id, $novaDonaId)) {
                throw new ProblemException('coordenadora_invalida', 'Coordenadora sem vínculo', 422, 'A pessoa escolhida não é coordenadora vigente deste EBI.');
            }

            if (! $this->vigenteNaData((string) $escala->ebi_id, (string) $escala->igreja_id, $novaDonaId, $sessao->dataLocal)) {
                throw new ProblemException('coordenadora_invalida', 'Coordenadora sem vínculo', 422, 'A pessoa escolhida não é coordenadora vigente na data desta sessão.');
            }

            if ($this->impedimento($escala, $novaDonaId) !== null) {
                throw new ProblemException('membro_ja_escalado', 'Membro já escalado', 422, 'Esta pessoa já está na escala desta sessão como auxiliar.');
            }

            $this->aplicar($escala, $sessao, $novaDonaId, $papel, $autorId, $motivo);
        });
    }

    public function transferirEquipe(
        string $equipeId,
        string $novaDonaId,
        ContextoDecisao $contexto,
        ?string $autorId,
        bool $alcanca,
        string $motivo = self::MOTIVO_PADRAO,
    ): array {
        $motivo = $this->motivo($motivo);

        try {
            return DB::transaction(function () use ($equipeId, $novaDonaId, $contexto, $autorId, $alcanca, $motivo): array {
                // A equipe e travada antes das escalas; a releitura sob trava e
                // a fonte da dona antiga e dos ids do lote.
                $equipe = Equipe::query()->lockForUpdate()->find($equipeId)
                    ?? throw new ProblemException('not_found', 'Recurso não encontrado', 404, 'Equipe não encontrada.');

                $ref = new EquipeRef(
                    (string) $equipe->id,
                    (string) $equipe->ebi_id,
                    (string) $equipe->igreja_id,
                    (string) $equipe->coordenadora_id,
                );
                $papel = $this->politica->garantirPodeTransferir($contexto, $ref, $novaDonaId, $alcanca);
                $antiga = $ref->coordenadoraId;

                if ($antiga === $novaDonaId) {
                    throw new ProblemException('nada_a_transferir', 'Nada a transferir', 422, 'Esta pessoa já conduz a equipe.');
                }

                if (! $this->vigenteHoje($ref->ebiId, $ref->igrejaId, $novaDonaId)) {
                    throw new ProblemException('coordenadora_invalida', 'Coordenadora sem vínculo', 422, 'A pessoa escolhida não é coordenadora vigente deste EBI.');
                }

                $this->garantirSemEquipe($novaDonaId, $ref->ebiId);

                $equipe->forceFill(['coordenadora_id' => $novaDonaId])->save();

                $atualizadas = [];
                $ignoradas = [];

                $escalas = Escala::query()
                    ->where('equipe_id', (string) $equipe->id)
                    ->where('dona_id', $antiga)
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                foreach ($escalas as $escala) {
                    // Relida depois da trava: uma transferencia individual
                    // concorrente pode ter trocado a dona (C3).
                    $escala->refresh();

                    if ((string) $escala->dona_id !== $antiga) {
                        continue;
                    }

                    $sessao = $this->sessoes->intervalo((string) $escala->sessao_id);

                    // Encerradas e canceladas guardam a dona historica.
                    if (! $this->sessoes->aceita($sessao)) {
                        continue;
                    }

                    if (! $this->vigenteNaData($ref->ebiId, $ref->igrejaId, $novaDonaId, $sessao->dataLocal)) {
                        $ignoradas[] = ['escala_id' => (string) $escala->id, 'motivo' => self::IGNORADA_COORDENADORA_INVALIDA];

                        continue;
                    }

                    if ($this->impedimento($escala, $novaDonaId) !== null) {
                        $ignoradas[] = ['escala_id' => (string) $escala->id, 'motivo' => self::IGNORADA_MEMBRO_JA_ESCALADO];

                        continue;
                    }

                    $this->aplicar($escala, $sessao, $novaDonaId, $papel, $autorId, $motivo);
                    $atualizadas[] = (string) $escala->id;
                }

                // A dona nao e auxiliar da propria equipe.
                $removeuMembro = EquipeMembro::query()
                    ->where('equipe_id', (string) $equipe->id)
                    ->where('usuario_id', $novaDonaId)
                    ->delete() > 0;

                $this->auditoria->registrar([
                    'acao' => 'equipe.dona_transferida',
                    'recurso' => 'equipe',
                    'ator_id' => $autorId,
                    'origem' => 'api',
                    'escopo' => 'ebi:'.$ref->ebiId,
                    'metadados_minimizados' => [
                        'equipe_id' => (string) $equipe->id,
                        'de_usuario_id' => $antiga,
                        'para_usuario_id' => $novaDonaId,
                        'executada_por_id' => $autorId,
                        'papel_executor' => $papel,
                        'autoatribuicao' => $autorId === $novaDonaId,
                        'motivo' => $motivo,
                        'escalas_atualizadas' => $atualizadas,
                        'escalas_ignoradas' => $ignoradas,
                        'removeu_membro' => $removeuMembro,
                    ],
                ]);

                return [
                    'equipe' => $this->equipes->detalhe((string) $equipe->id, $contexto, $alcanca)
                        ?? throw new ProblemException('not_found', 'Recurso não encontrado', 404, 'Equipe não encontrada.'),
                    'escalas_atualizadas' => $atualizadas,
                    'escalas_ignoradas' => $ignoradas,
                ];
            });
        } catch (UniqueConstraintViolationException $e) {
            // So a restricao de uma equipe por coordenadora no EBI vira 409: a
            // auditoria da mesma transacao carrega os ids e nao pode ser
            // mascarada como conflito de equipe.
            $mensagem = $e->getMessage();

            if (! str_contains($mensagem, 'equipe_ebi_id_coordenadora_id_unique')
                && ! str_contains($mensagem, 'equipe.ebi_id, equipe.coordenadora_id')) {
                throw $e;
            }

            throw new ProblemException('equipe_existente', 'Equipe já existe', 409, 'Esta coordenadora já conduz uma equipe deste EBI.');
        }
    }

    /**
     * Efeito da transferencia numa escala ja travada: trata o membro da dona
     * antiga, garante a nova dona na escala, grava `dona_id`, descarta a oferta
     * pendente da nova dona e audita.
     */
    private function aplicar(
        Escala $escala,
        IntervaloSessao $sessao,
        string $novaDonaId,
        string $papel,
        ?string $autorId,
        string $motivo,
    ): void {
        $antiga = (string) $escala->dona_id;
        $statusAntes = (string) $escala->status;
        $atingidaAntes = $this->avaliador->equipeMinima($escala, $sessao)['atingida'];

        $membroAntigo = $this->membroAtivo($escala, $antiga);
        $donaAntigaFuncao = $membroAntigo === null ? 'ausente' : (string) $membroAntigo->funcao;
        $coordenadoraAntiga = $membroAntigo !== null && $membroAntigo->funcao === EscalaMembro::FUNCAO_COORDENADORA
            ? $membroAntigo
            : null;
        $membroAnteriorId = $coordenadoraAntiga === null ? null : (string) $coordenadoraAntiga->id;
        $membroNovo = $this->membroAtivo($escala, $novaDonaId);
        $membroCriadoId = null;

        if ($coordenadoraAntiga !== null) {
            $coordenadoraAntiga->forceFill(['status' => EscalaMembro::STATUS_SUBSTITUIDO])->save();
            $this->trocas->cancelarPendentes((string) $escala->id, $membroAnteriorId, self::MOTIVO_TROCA_DONA_TRANSFERIDA, $autorId);
        }

        if ($membroNovo === null) {
            $criado = EscalaMembro::query()->create([
                'escala_id' => $escala->id,
                'usuario_id' => $novaDonaId,
                'funcao' => EscalaMembro::FUNCAO_COORDENADORA,
                'status' => EscalaMembro::STATUS_CONFIRMADO,
                'confirmado_em' => now(),
                'substitui_membro_id' => $membroAnteriorId,
            ]);
            $membroCriadoId = (string) $criado->id;
        }

        $escala->forceFill(['dona_id' => $novaDonaId])->save();
        $depois = $escala->refresh();

        // So mexe no status quando a equipe minima estava satisfeita e deixou
        // de estar; nesse caso usa a mesma rotina das demais alteracoes.
        if ($atingidaAntes && ! $this->avaliador->equipeMinima($depois, $sessao)['atingida']) {
            $depois = $this->salvador->salvar($depois, $sessao, $autorId);
        }

        $this->descartarOfertaPendente($escala, $novaDonaId);

        $this->auditoria->registrar([
            'acao' => 'escala.dona_transferida',
            'recurso' => 'escala',
            'ator_id' => $autorId,
            'origem' => 'api',
            'escopo' => 'ebi:'.$sessao->ebiId,
            'metadados_minimizados' => [
                'escala_id' => (string) $escala->id,
                'de_usuario_id' => $antiga,
                'para_usuario_id' => $novaDonaId,
                'executada_por_id' => $autorId,
                'papel_executor' => $papel,
                'autoatribuicao' => $autorId === $novaDonaId,
                'membro_anterior_id' => $membroAnteriorId,
                'membro_criado_id' => $membroCriadoId,
                'dona_antiga_funcao' => $donaAntigaFuncao,
                'motivo' => $motivo,
                'status_antes' => $statusAntes,
                'status_depois' => (string) $depois->status,
            ],
        ]);
    }

    /**
     * Motivo pelo qual a escala nao pode receber a nova dona, ou null. A
     * vigencia "hoje" e checada uma vez por operacao; aqui so a situacao do
     * membro na escala.
     */
    private function impedimento(Escala $escala, string $novaDonaId): ?string
    {
        $membro = $this->membroAtivo($escala, $novaDonaId);

        if ($membro !== null && $membro->funcao !== EscalaMembro::FUNCAO_COORDENADORA) {
            return self::IGNORADA_MEMBRO_JA_ESCALADO;
        }

        return null;
    }

    private function membroAtivo(Escala $escala, string $usuarioId): ?EscalaMembro
    {
        if ($usuarioId === '') {
            return null;
        }

        return $escala->membros()
            ->where('usuario_id', $usuarioId)
            ->where('status', '!=', EscalaMembro::STATUS_SUBSTITUIDO)
            ->orderBy('created_at')
            ->orderBy('id')
            ->first();
    }

    /** A oferta pendente da nova dona e descartada: ela ja esta na escala. */
    private function descartarOfertaPendente(Escala $escala, string $novaDonaId): void
    {
        OfertaVagaEscala::query()
            ->whereIn('vaga_id', VagaEscala::query()->where('escala_id', (string) $escala->id)->select('id'))
            ->where('usuario_id', $novaDonaId)
            ->where('status', OfertaVagaEscala::STATUS_PENDENTE)
            ->update(['status' => OfertaVagaEscala::STATUS_DESCARTADA, 'updated_at' => now()]);
    }

    private function garantirSemEquipe(string $usuarioId, string $ebiId): void
    {
        $existe = Equipe::query()
            ->where('ebi_id', $ebiId)
            ->where('coordenadora_id', $usuarioId)
            ->exists();

        if ($existe) {
            throw new ProblemException('equipe_existente', 'Equipe já existe', 409, 'Esta coordenadora já conduz uma equipe deste EBI.');
        }
    }

    private function vigenteHoje(string $ebiId, string $igrejaId, string $usuarioId): bool
    {
        $papeis = $this->vinculos->papeisVigentesHoje([$usuarioId], $ebiId, $igrejaId)[$usuarioId] ?? [];

        return array_intersect($papeis, self::PAPEIS_COORDENACAO) !== [];
    }

    private function vigenteNaData(string $ebiId, string $igrejaId, string $usuarioId, string $dataLocal): bool
    {
        $vigencias = $this->vinculos->vigencias([$usuarioId], $ebiId, $igrejaId)[$usuarioId] ?? [];

        return $this->avaliador->vigenteEm($vigencias, $dataLocal, EscalaMembro::FUNCAO_COORDENADORA);
    }

    private function motivo(string $motivo): string
    {
        return in_array($motivo, self::MOTIVOS, true) ? $motivo : self::MOTIVO_PADRAO;
    }
}
