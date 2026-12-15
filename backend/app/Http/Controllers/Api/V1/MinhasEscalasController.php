<?php

namespace App\Http\Controllers\Api\V1;

use App\Domain\Escalas\Contracts\ConsultarEscala;
use App\Domain\Escalas\Contracts\ConsultarPendenciasEscala;
use App\Domain\Identidade\Contracts\AutorizarOperacao;
use App\Domain\Identidade\Services\ContextoAtuacao;
use App\Domain\Identidade\Support\Operacoes;
use App\Domain\Organizacao\Contracts\ConsultarEbi;
use App\Http\Support\AutorizacaoEscala;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * "Minhas escalas" (RF-07): as vagas da propria pessoa no periodo, com os
 * proprios conflitos, e os contadores de pendencias do painel inicial. Nao
 * exige `escala.ler`: o recorte pessoal e sempre o do usuario autenticado; os
 * contadores de gestao dependem do contexto de atuacao (header
 * `X-Acting-Scope`) e so olham as EBIs daquele escopo.
 */
class MinhasEscalasController
{
    /** Mesmo teto das listagens de sessao. */
    private const DIAS_MAXIMOS = 92;

    /** Janela do painel de pendencias: hoje e os 30 dias seguintes (dias locais). */
    private const DIAS_PENDENCIAS = 30;

    private const FUSO = 'America/Sao_Paulo';

    public function __construct(
        private readonly ConsultarEscala $consulta,
        private readonly ConsultarPendenciasEscala $pendencias,
        private readonly AutorizacaoEscala $autorizacao,
        private readonly AutorizarOperacao $autorizar,
        private readonly ConsultarEbi $ebis,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $dados = $request->validate([
            'inicio' => ['required', 'date_format:Y-m-d'],
            'fim' => ['required', 'date_format:Y-m-d', 'after_or_equal:inicio'],
        ]);

        $inicio = CarbonImmutable::parse($dados['inicio'], self::FUSO);
        $fim = CarbonImmutable::parse($dados['fim'], self::FUSO);

        if ($fim->gt($inicio->addDays(self::DIAS_MAXIMOS))) {
            throw ValidationException::withMessages([
                'fim' => 'O intervalo não pode exceder '.self::DIAS_MAXIMOS.' dias.',
            ]);
        }

        return new JsonResponse(['data' => $this->consulta->minhas(
            (string) $request->user()?->getAuthIdentifier(),
            $inicio->utc()->toDateTimeString(),
            $fim->addDay()->utc()->toDateTimeString(),
        )]);
    }

    /**
     * Contadores de pendencias (RF-07) da janela padrao do painel. Os
     * contadores de gestao so sao calculados com contexto de atuacao de EBI ou
     * igreja; sem contexto, ou com escopo de pais/global, ficam em zero e so os
     * pessoais respondem.
     */
    public function pendencias(Request $request): JsonResponse
    {
        $hoje = CarbonImmutable::now(self::FUSO)->startOfDay();

        return new JsonResponse(['data' => $this->pendencias->pendencias(
            $this->autorizacao->contexto($request),
            (string) $request->user()?->getAuthIdentifier(),
            $this->ebisDeGestao($request),
            $hoje->toDateString(),
            $hoje->addDays(self::DIAS_PENDENCIAS)->toDateString(),
        )]);
    }

    /**
     * EBIs em que o ator gerencia escala, dentro do unico escopo do contexto.
     * Sem contexto — ou fora de EBI/igreja — a lista e vazia: nunca somamos os
     * vinculos do usuario nem varremos todas as EBIs.
     *
     * @return array<int, string>
     */
    private function ebisDeGestao(Request $request): array
    {
        $contexto = $request->attributes->get('contexto_atuacao');

        if (! $contexto instanceof ContextoAtuacao
            || $contexto->usuarioId === null
            || $contexto->escopoId === ''
            || ! in_array($contexto->tipoEscopo, ['ebi', 'igreja'], true)) {
            return [];
        }

        $ebis = [];

        foreach ($this->ebis->listarPorEscopo($contexto->tipoEscopo, $contexto->escopoId) as $ebi) {
            if ($this->autorizar->permite($contexto, Operacoes::ESCALA_GERENCIAR, 'ebi', $ebi->id)) {
                $ebis[] = $ebi->id;
            }
        }

        return $ebis;
    }
}
