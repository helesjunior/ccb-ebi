<?php

namespace App\Http\Controllers\Api\V1;

use App\Domain\Auditoria\Contracts\RegistrarEvento;
use App\Domain\Identidade\Services\ContextoAtuacao;
use App\Domain\Organizacao\Contracts\ConsultarEbi;
use App\Domain\Organizacao\Contracts\ConsultarOrganizacao;
use App\Domain\Participantes\Contracts\AvaliarElegibilidade;
use App\Domain\Participantes\Contracts\GerirParticipante;
use App\Domain\Participantes\Contracts\GerirVinculoResponsavel;
use App\Http\Requests\Participantes\CadastrarDependenteRequest;
use App\Http\Requests\Participantes\ListarVinculosRequest;
use App\Http\Requests\Participantes\PedirVinculoPorMatriculaRequest;
use App\Http\Requests\Participantes\SolicitarVinculoRequest;
use App\Http\Resources\ParticipanteResource;
use App\Http\Resources\ResponsavelParticipanteResource;
use App\Support\Participantes\AutorizacaoParticipante;
use App\Support\Participantes\EscopoAuditoria;
use App\Support\Participantes\VisibilidadeVinculoResponsavel;
use App\Support\ProblemException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Vinculos do responsavel (RF-03). A criacao do vinculo parte do responsavel
 * autenticado; a decisao e da coordenadora (rota sob `vinculo.gerenciar`).
 */
class GuardianController
{
    public function __construct(
        private readonly GerirVinculoResponsavel $vinculos,
        private readonly GerirParticipante $participantes,
        private readonly AutorizacaoParticipante $autorizacao,
        private readonly EscopoAuditoria $escopos,
        private readonly VisibilidadeVinculoResponsavel $visibilidade,
        private readonly RegistrarEvento $auditoria,
        private readonly AvaliarElegibilidade $elegibilidade,
        private readonly ConsultarOrganizacao $organizacao,
        private readonly ConsultarEbi $ebis,
    ) {}

    public function store(SolicitarVinculoRequest $request, string $participantId): JsonResponse
    {
        $usuarioId = (string) $request->user()?->getAuthIdentifier();

        $participante = $this->participantes->encontrar($participantId)
            ?? throw new ProblemException('not_found', 'Recurso não encontrado', 404, 'Participante não encontrado.');

        // H2: so quem tem `vinculo.gerenciar` sobre a igreja do participante, o
        // proprio responsavel (solicitacao nasce pendente) ou quem ja tem vinculo
        // pode abrir o pedido. Conhecer a matricula nao basta (RF-03.4).
        if (! $this->autorizacao->podeSolicitarVinculo($this->contexto($request), $usuarioId, $participante)) {
            throw new ProblemException('acesso_negado', 'Acesso negado', 403, 'Você não pode solicitar vínculo para este participante.');
        }

        $vinculo = $this->vinculos->solicitar(
            $usuarioId,
            $participantId,
            $request->validated(),
            $this->escopos->daIgreja($participante->igreja_referencia_id),
            $this->contexto($request)?->papelCodigo,
        );

        return (new ResponsavelParticipanteResource($vinculo))->response()->setStatusCode(201);
    }

    /**
     * Pedido pela matricula e data de nascimento (RF-03). A resposta e a mesma
     * com ou sem correspondencia, para nao revelar se a crianca existe.
     */
    public function pedirPorMatricula(PedirVinculoPorMatriculaRequest $request): JsonResponse
    {
        $usuarioId = (string) $request->user()?->getAuthIdentifier();
        $p = $this->participantes->porMatriculaEData(
            (string) $request->validated('matricula'),
            (string) $request->validated('data_nascimento'),
        );

        if ($p === null) {
            // Sem matricula nem data: a trilha nao guarda o alvo (LGPD).
            $this->auditoria->registrar([
                'acao' => 'vinculo.pedido_sem_correspondencia',
                'recurso' => 'vinculo_responsavel',
                'ator_id' => $usuarioId,
                'origem' => 'api',
                'escopo' => null,
                'motivo' => null,
                'metadados_minimizados' => [],
                'ocorrido_em' => now(),
            ]);
        } else {
            $this->vinculos->solicitar(
                $usuarioId,
                (string) $p->id,
                [
                    'nome' => $request->validated('responsavel_nome'),
                    'telefone' => $request->validated('responsavel_telefone'),
                    'tipo_relacao' => $request->validated('tipo_relacao'),
                ],
                $this->escopos->daIgreja($p->igreja_referencia_id),
                'responsavel',
            );
        }

        return response()->json(['status' => 'enviado'], 202);
    }

    /**
     * O responsavel cadastra a crianca e abre o pedido de vinculo numa so
     * transacao. A igreja de referencia vem do EBI escolhido.
     */
    public function cadastrarDependente(CadastrarDependenteRequest $request): JsonResponse
    {
        $usuarioId = (string) $request->user()?->getAuthIdentifier();
        $dados = $request->validated();
        $igrejaId = $this->ebis->dados((string) $dados['ebi_id'])?->igrejaId;
        $escopo = $this->escopos->daIgreja($igrejaId);

        [$participante, $vinculo] = DB::transaction(function () use ($usuarioId, $dados, $igrejaId, $escopo): array {
            $participante = $this->participantes->cadastrar($usuarioId, [
                'nome' => $dados['nome'],
                'nome_social' => $dados['nome_social'] ?? null,
                'data_nascimento' => $dados['data_nascimento'],
                'igreja_referencia_id' => $igrejaId,
            ], $escopo);

            $vinculo = $this->vinculos->solicitar($usuarioId, (string) $participante->id, [
                'nome' => $dados['responsavel_nome'],
                'telefone' => $dados['responsavel_telefone'] ?? null,
                'tipo_relacao' => $dados['tipo_relacao'],
            ], $escopo, 'responsavel');

            return [$participante, $vinculo];
        });

        return response()->json([
            'participante' => (new ParticipanteResource($participante))->resolve($request),
            'vinculo' => (new ResponsavelParticipanteResource($vinculo))->resolve($request),
        ], 201);
    }

    /** Dependentes do ator autenticado (autorizacao por propriedade, CA-04). */
    public function meusDependentes(Request $request): JsonResponse
    {
        $dependentes = $this->vinculos->dependentesDe((string) $request->user()?->getAuthIdentifier());
        $fusos = $this->organizacao->fusosDasIgrejas(array_values(array_unique(array_filter(
            array_map(fn ($p): string => (string) $p->igreja_referencia_id, $dependentes),
        ))));

        return response()->json([
            'data' => array_map(fn ($p): array => array_merge((new ParticipanteResource($p))->resolve($request), [
                'faz_12_em' => $this->elegibilidade->aviso12Anos(
                    $p,
                    now(),
                    $fusos[(string) $p->igreja_referencia_id] ?? 'America/Sao_Paulo',
                ),
            ]), $dependentes),
        ]);
    }

    /**
     * Pedidos de vinculo visiveis ao ator: territorio para quem gerencia,
     * propriedade para os demais (RF-03).
     */
    public function pedidos(ListarVinculosRequest $request): JsonResponse
    {
        $finalidade = (string) $request->validated('finalidade');
        $vinculos = $this->visibilidade->listar(
            (string) $request->user()?->getAuthIdentifier(),
            $this->contexto($request),
            (string) ($request->validated('validacao') ?? 'pendente'),
            $request->validated('participante_id'),
        );

        // Leitura identificavel (nome/matricula do participante): a finalidade
        // declarada vai para a trilha, como em `GET /participants` (ADR-0032).
        $this->auditoria->registrar([
            'acao' => 'vinculo.listado',
            'recurso' => 'vinculo',
            'ator_id' => (string) $request->user()?->getAuthIdentifier(),
            'origem' => 'api',
            'escopo' => EscopoAuditoria::doContexto($this->contexto($request)),
            'motivo' => $finalidade,
            'metadados_minimizados' => [
                'vinculo_ids' => array_map(static fn ($v): string => (string) $v->id, $vinculos),
            ],
            'ocorrido_em' => now(),
        ]);

        return response()->json([
            'data' => ResponsavelParticipanteResource::collection($vinculos)->resolve($request),
        ]);
    }

    private function contexto(Request $request): ?ContextoAtuacao
    {
        $contexto = $request->attributes->get('contexto_atuacao');

        return $contexto instanceof ContextoAtuacao ? $contexto : null;
    }
}
