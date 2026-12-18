<?php

namespace App\Http\Controllers\Api\V1;

use App\Domain\Escalas\Contracts\ConsultarEscala;
use App\Domain\Escalas\Contracts\EscalaRef;
use App\Domain\Escalas\Contracts\EscalaVisao;
use App\Domain\Escalas\Contracts\GerirDonaEscala;
use App\Domain\Escalas\Contracts\GerirEscala;
use App\Domain\Identidade\Support\Operacoes;
use App\Domain\Sessoes\Contracts\ConsultarSessao;
use App\Http\Requests\Escalas\AlterarEscalaRequest;
use App\Http\Requests\Escalas\CopiarEscalaRequest;
use App\Http\Requests\Escalas\CriarEscalaRequest;
use App\Http\Requests\Escalas\PresencaEquipeRequest;
use App\Http\Requests\Escalas\TransferirDonaRequest;
use App\Http\Support\AutorizacaoEscala;
use App\Support\ProblemException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Escalas de uma sessao (RF-07). A autorizacao passa pelo `AutorizacaoEscala`
 * para separar 403 (sem papel) de 404 (EBI fora do territorio ou inexistente)
 * e acontece antes de qualquer escrita. A identificacao da escala vem do
 * contrato `ConsultarEscala`; a HTTP nunca carrega modelo de modulo.
 */
class EscalaController
{
    public function __construct(
        private readonly AutorizacaoEscala $autorizacao,
        private readonly GerirEscala $gerir,
        private readonly GerirDonaEscala $dona,
        private readonly ConsultarEscala $consulta,
        private readonly ConsultarSessao $sessoes,
    ) {}

    /** Sessoes do EBI no periodo, cada uma com a situacao da sua escala. */
    public function index(Request $request, string $id): JsonResponse
    {
        $this->autorizacao->garantir($request, Operacoes::ESCALA_LER, $id);
        $dados = $request->validate([
            'inicio' => ['required', 'date_format:Y-m-d'],
            'fim' => ['required', 'date_format:Y-m-d', 'after_or_equal:inicio'],
        ]);

        return new JsonResponse(['data' => $this->consulta->listarDoEbi($id, $dados['inicio'], $dados['fim'])]);
    }

    public function store(CriarEscalaRequest $request, string $sessaoId): JsonResponse
    {
        $sessao = $this->sessoes->detalhe($sessaoId)
            ?? throw new ProblemException('not_found', 'Recurso não encontrado', 404, 'Sessão não encontrada.');
        $this->autorizacao->garantir($request, Operacoes::ESCALA_GERENCIAR, $sessao->ebiId);

        $escala = $this->gerir->criar(
            $sessaoId,
            (int) $request->validated('estimativa_participantes'),
            $request->validated('membros', []),
            $this->autorizacao->contexto($request),
            $this->autorId($request),
            (string) $request->validated('equipe_id'),
        );

        return new JsonResponse(['escala' => $this->consulta->detalheDaEscala($escala, EscalaVisao::interna($this->autorId($request)))], 201);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $referencia = $this->consulta->referencia($id);
        if ($referencia === null) {
            throw $this->naoEncontrada();
        }

        // Quem esta escalado le a propria escala mesmo sem `escala.ler`.
        if (! $this->consulta->ehMembroVigente($id, $this->autorId($request))) {
            $this->autorizacao->garantir($request, Operacoes::ESCALA_LER, $referencia->ebiId);
        }

        return $this->resposta($request, $referencia);
    }

    public function update(AlterarEscalaRequest $request, string $id): JsonResponse
    {
        $referencia = $this->autorizarGerenciar($request, $id);
        $this->gerir->alterarEstimativa($id, (int) $request->validated('estimativa_participantes'), $this->autorizacao->contexto($request), $this->autorId($request));

        return $this->resposta($request, $referencia);
    }

    /**
     * Copia a escala de uma sessao para outra do mesmo EBI (RF-07). A origem
     * pode estar em sessao de qualquer status; o destino e revalidado no
     * dominio. `ignorados` lista quem nao era elegivel na data do destino.
     */
    public function copy(CopiarEscalaRequest $request, string $id): JsonResponse
    {
        $referencia = $this->autorizarGerenciar($request, $id);
        $resultado = $this->gerir->copiar(
            $id,
            (string) $request->validated('sessao_id'),
            $this->autorizacao->contexto($request),
            $this->autorId($request),
            $this->autorizacao->alcanca($request, Operacoes::ESCALA_GERENCIAR, $referencia->ebiId),
        );

        return new JsonResponse([
            'escala' => $this->consulta->detalheDaEscala($resultado['escala'], EscalaVisao::interna($this->autorId($request))),
            'ignorados' => $resultado['ignorados'],
        ], 201);
    }

    /**
     * Continuidade da escala (ADR-0037): passa a conducao da escala para outra
     * coordenadora vigente. Quem pode transferir e decidido no dominio; aqui
     * so se garante `escala.gerenciar` no EBI e se passa o alcance territorial.
     */
    public function transferirDona(TransferirDonaRequest $request, string $id): JsonResponse
    {
        $referencia = $this->autorizarGerenciar($request, $id);

        $this->dona->transferirEscala(
            $id,
            (string) $request->validated('coordenadora_id'),
            $this->autorizacao->contexto($request),
            $this->autorId($request),
            $this->autorizacao->alcanca($request, Operacoes::ESCALA_GERENCIAR, $referencia->ebiId),
            (string) $request->validated('motivo', 'outro'),
        );

        return $this->resposta($request, $referencia);
    }

    /**
     * Desfaz a escala (RF-07): so a dona, a chefe ou o `adm_igreja` do
     * territorio, e so com a sessao prevista ou aberta. Sem corpo na resposta.
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        $this->autorizarGerenciar($request, $id);
        $this->gerir->desfazer($id, $this->autorizacao->contexto($request), $this->autorId($request));

        return new JsonResponse(null, 204);
    }

    /**
     * Aprovacao (RF-07): o territorio exige `escala.aprovar`; quem aprova de
     * fato (chefe vigente, ou `adm_igreja` sem chefe) e decidido no dominio.
     */
    public function aprovar(Request $request, string $id): JsonResponse
    {
        $referencia = $this->autorizarPelaOperacao($request, $id, Operacoes::ESCALA_APROVAR);

        $this->gerir->aprovar($id, $this->autorizacao->contexto($request), $this->autorId($request));

        // Quem aprova decide sobre a escala: ve os conflitos com nomes.
        return $this->resposta($request, $referencia, visaoAmpla: true);
    }

    /**
     * Presenca da equipe (RF-07): planejado x cumprido, so com a sessao
     * encerrada. A resposta e o detalhe da escala.
     */
    public function presenca(PresencaEquipeRequest $request, string $id): JsonResponse
    {
        $referencia = $this->autorizarGerenciar($request, $id);
        $this->gerir->registrarPresencaEquipe($id, $request->membros(), $this->autorizacao->contexto($request), $this->autorId($request));

        return $this->resposta($request, $referencia);
    }

    private function autorizarGerenciar(Request $request, string $escalaId): EscalaRef
    {
        return $this->autorizarPelaOperacao($request, $escalaId, Operacoes::ESCALA_GERENCIAR);
    }

    private function autorizarPelaOperacao(Request $request, string $escalaId, string $operacao): EscalaRef
    {
        $referencia = $this->consulta->referencia($escalaId)
            ?? throw $this->naoEncontrada();
        $this->autorizacao->garantir($request, $operacao, $referencia->ebiId);

        return $referencia;
    }

    private function resposta(Request $request, ?EscalaRef $referencia, int $status = 200, bool $visaoAmpla = false): JsonResponse
    {
        if ($referencia === null) {
            throw $this->naoEncontrada();
        }

        $visao = $visaoAmpla
            ? EscalaVisao::interna($this->autorId($request))
            : $this->autorizacao->visao($request, $this->consulta->ebisEmConflito($referencia->id), $referencia->ebiId);
        $detalhe = $this->consulta->detalhe($referencia->id, $visao);
        if ($detalhe === null) {
            throw $this->naoEncontrada();
        }

        return new JsonResponse(['escala' => $detalhe], $status);
    }

    private function naoEncontrada(): ProblemException
    {
        return new ProblemException('not_found', 'Recurso não encontrado', 404, 'Escala não encontrada.');
    }

    private function autorId(Request $request): string
    {
        return (string) $request->user()?->getAuthIdentifier();
    }
}
