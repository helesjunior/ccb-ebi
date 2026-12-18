<?php

namespace App\Http\Controllers\Api\V1;

use App\Domain\Escalas\Contracts\ConsultarEquipe;
use App\Domain\Escalas\Contracts\EquipeRef;
use App\Domain\Escalas\Contracts\GerirDonaEscala;
use App\Domain\Escalas\Contracts\GerirEquipe;
use App\Domain\Identidade\Support\Operacoes;
use App\Domain\Organizacao\Contracts\ConsultarEbi;
use App\Domain\Organizacao\Contracts\EbiDados;
use App\Http\Requests\Escalas\CriarEquipeRequest;
use App\Http\Requests\Escalas\IncluirMembroEquipeRequest;
use App\Http\Requests\Escalas\TransferirDonaRequest;
use App\Http\Support\AutorizacaoEscala;
use App\Support\ProblemException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Equipes de escala (E07, evolucao). O territorio exige `equipe.gerenciar`
 * na escrita e `escala.ler` na leitura; quem edita cada equipe e decidido no
 * dominio (`PoliticaEquipe`). As flags de transferencia de conducao vem do
 * alcance de `equipe.gerenciar` do leitor no EBI (ADR-0037).
 */
class EquipeController
{
    public function __construct(
        private readonly AutorizacaoEscala $autorizacao,
        private readonly ConsultarEbi $ebis,
        private readonly ConsultarEquipe $consulta,
        private readonly GerirEquipe $gerir,
        private readonly GerirDonaEscala $dona,
    ) {}

    public function index(Request $request, string $ebiId): JsonResponse
    {
        $this->autorizacao->garantir($request, Operacoes::ESCALA_LER, $ebiId);
        $ebi = $this->ebi($ebiId);

        return new JsonResponse(['data' => $this->consulta->resumosDoEbi(
            $ebi->id,
            $ebi->igrejaId,
            $this->autorizacao->contexto($request),
            $this->autorizacao->alcanca($request, Operacoes::EQUIPE_GERENCIAR, $ebi->id),
        )]);
    }

    public function store(CriarEquipeRequest $request, string $ebiId): JsonResponse
    {
        $this->autorizacao->garantir($request, Operacoes::EQUIPE_GERENCIAR, $ebiId);

        $equipe = $this->gerir->criar(
            $ebiId,
            (string) $request->validated('coordenadora_id'),
            $this->autorizacao->contexto($request),
            $this->autorId($request),
        );

        return new JsonResponse(['data' => $this->detalhe($request, (string) $equipe->id, $ebiId)], 201);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $referencia = $this->consulta->referencia($id) ?? throw $this->naoEncontrada();
        $this->autorizacao->garantir($request, Operacoes::ESCALA_LER, $referencia->ebiId);

        return new JsonResponse(['data' => $this->detalhe($request, $referencia->id, $referencia->ebiId)]);
    }

    /**
     * Continuidade da equipe (ADR-0037): troca a dona da equipe e, com ela, a
     * conducao das escalas em aberto dela. A resposta e o detalhe da equipe
     * mais o que foi atualizado e o que foi ignorado (com motivo).
     */
    public function transferirDona(TransferirDonaRequest $request, string $id): JsonResponse
    {
        $referencia = $this->garantirGerenciar($request, $id);

        $resultado = $this->dona->transferirEquipe(
            $id,
            (string) $request->validated('coordenadora_id'),
            $this->autorizacao->contexto($request),
            $this->autorId($request),
            $this->autorizacao->alcanca($request, Operacoes::EQUIPE_GERENCIAR, $referencia->ebiId),
            (string) $request->validated('motivo', 'outro'),
        );

        return new JsonResponse([
            'equipe' => $resultado['equipe'],
            'escalas_atualizadas' => $resultado['escalas_atualizadas'],
            'escalas_ignoradas' => $resultado['escalas_ignoradas'],
        ]);
    }

    public function incluirMembro(IncluirMembroEquipeRequest $request, string $id): JsonResponse
    {
        $referencia = $this->garantirGerenciar($request, $id);

        $this->gerir->incluirMembro(
            $id,
            (string) $request->validated('usuario_id'),
            $this->autorizacao->contexto($request),
            $this->autorId($request),
        );

        return new JsonResponse(['data' => $this->detalhe($request, $referencia->id, $referencia->ebiId)]);
    }

    public function retirarMembro(Request $request, string $id, string $usuarioId): JsonResponse
    {
        $referencia = $this->garantirGerenciar($request, $id);

        $this->gerir->retirarMembro(
            $id,
            $usuarioId,
            $this->autorizacao->contexto($request),
            $this->autorId($request),
        );

        return new JsonResponse(['data' => $this->detalhe($request, $referencia->id, $referencia->ebiId)]);
    }

    private function garantirGerenciar(Request $request, string $equipeId): EquipeRef
    {
        $referencia = $this->consulta->referencia($equipeId) ?? throw $this->naoEncontrada();
        $this->autorizacao->garantir($request, Operacoes::EQUIPE_GERENCIAR, $referencia->ebiId);

        return $referencia;
    }

    /**
     * Detalhe da equipe com as flags calculadas para o leitor da requisicao.
     *
     * @return array<string, mixed>
     */
    private function detalhe(Request $request, string $equipeId, string $ebiId): array
    {
        return $this->consulta->detalhe(
            $equipeId,
            $this->autorizacao->contexto($request),
            $this->autorizacao->alcanca($request, Operacoes::EQUIPE_GERENCIAR, $ebiId),
        ) ?? throw $this->naoEncontrada();
    }

    private function ebi(string $ebiId): EbiDados
    {
        return $this->ebis->dados($ebiId) ?? throw $this->naoEncontrada();
    }

    private function naoEncontrada(): ProblemException
    {
        return new ProblemException('not_found', 'Recurso não encontrado', 404, 'Equipe ou EBI não encontrada.');
    }

    private function autorId(Request $request): string
    {
        return (string) $request->user()?->getAuthIdentifier();
    }
}
