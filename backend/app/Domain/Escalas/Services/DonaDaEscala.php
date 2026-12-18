<?php

namespace App\Domain\Escalas\Services;

use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use App\Domain\Identidade\Contracts\ConsultarEquipeEbi;
use App\Domain\Identidade\Contracts\ContextoDecisao;
use App\Support\ProblemException;

/**
 * Regra de dona da escala (E07, evolucao): a dona e `escala.dona_id` — nasce da
 * equipe de origem e continua sendo a fonte de verdade depois de uma
 * transferencia de conducao (ADR-0037). A dona e a chefe/adm_igreja escrevem;
 * so a dona escolhe oferta (a chefe so e avisada).
 */
class DonaDaEscala
{
    private const PAPEIS_SUPERVISAO = ['coordenadora_chefe', 'adm_igreja'];

    /** Papeis com que a dona pode atuar (a chefe dona inclui `coordenadora_chefe`). */
    private const PAPEIS_DONA = ['coordenadora', 'coordenadora_chefe'];

    public function __construct(private readonly ConsultarEquipeEbi $equipe) {}

    public function donaId(string $escalaId): string
    {
        return (string) Escala::query()->whereKey($escalaId)->value('dona_id');
    }

    /**
     * Escopos em que a pessoa tem papel de equipe vigente hoje, para o cartao
     * de vagas abertas (`/me`).
     *
     * @return list<array{ebi_id: ?string, igreja_id: string}>
     */
    public function escoposDeEquipe(string $usuarioId): array
    {
        return $this->equipe->escoposDeEquipeVigentes($usuarioId);
    }

    /**
     * Supervisao so vale dentro do territorio (`$alcanca`): a chefe de outro EBI
     * nao supervisiona esta escala nem ve os nomes das ofertantes. A dona decide
     * pelo proprio vinculo de coordenadora, vigente hoje.
     */
    public function podeGerir(string $escalaId, ContextoDecisao $ctx, bool $alcanca = true): bool
    {
        if (in_array($ctx->papelCodigo, self::PAPEIS_SUPERVISAO, true)) {
            return $alcanca;
        }

        return $this->podeEscolherOferta($escalaId, $ctx);
    }

    public function garantirGerir(string $escalaId, ContextoDecisao $ctx, bool $alcanca = true): void
    {
        if (! $this->podeGerir($escalaId, $ctx, $alcanca)) {
            throw new ProblemException(
                'nao_e_dona_da_escala',
                'Acesso negado',
                403,
                'Só a dona da escala (ou a supervisão) pode alterá-la.',
                ['dona_id' => $this->donaId($escalaId)],
            );
        }
    }

    /**
     * Quem pode transferir a conducao desta escala (spec §5). Tres caminhos
     * explicitos, sem o `$alcanca = true` de `podeGerir`:
     * (a) a dona atual atuando como coordenadora, com vinculo vigente hoje;
     * (b) a supervisao que alcanca o territorio; (c) qualquer coordenadora
     * vigente hoje no EBI da escala — esta so pode assumir para si.
     *
     * @return 'dona'|'supervisao'|'coordenadora'|null
     */
    public function caminhoDeTransferencia(string $escalaId, ContextoDecisao $ctx, bool $alcanca): ?string
    {
        if (in_array($ctx->papelCodigo, self::PAPEIS_SUPERVISAO, true) && $alcanca) {
            return 'supervisao';
        }

        if (! in_array($ctx->papelCodigo, self::PAPEIS_DONA, true) || $ctx->usuarioId === '') {
            return null;
        }

        if (! $this->ehCoordenadoraVigenteHoje($escalaId, $ctx->usuarioId)) {
            return null;
        }

        return $this->donaId($escalaId) === $ctx->usuarioId ? 'dona' : 'coordenadora';
    }

    /** Destino livre: a dona atual ou a supervisao que alcanca o territorio. */
    public function podeTransferir(string $escalaId, ContextoDecisao $ctx, bool $alcanca): bool
    {
        $caminho = $this->caminhoDeTransferencia($escalaId, $ctx, $alcanca);

        return $caminho === 'dona' || $caminho === 'supervisao';
    }

    /** Assumir: coordenadora vigente hoje no EBI que ainda nao e a dona. */
    public function podeAssumir(string $escalaId, ContextoDecisao $ctx, bool $alcanca): bool
    {
        if ($this->donaId($escalaId) === $ctx->usuarioId) {
            return false;
        }

        return $this->caminhoDeTransferencia($escalaId, $ctx, $alcanca) !== null;
    }

    /**
     * Autoriza a transferencia e devolve o `papel_executor` da auditoria.
     * A dona, a supervisao e o `adm_igreja` indicam qualquer destino; a
     * coordenadora comum so assume para si (`403 so_pode_assumir_para_si`).
     */
    public function garantirPodeTransferir(string $escalaId, string $novaDonaId, ContextoDecisao $ctx, bool $alcanca): string
    {
        $caminho = $this->caminhoDeTransferencia($escalaId, $ctx, $alcanca);

        if ($caminho === null) {
            throw new ProblemException(
                'nao_e_coordenadora_do_ebi',
                'Coordenação de outro EBI',
                403,
                'Só uma coordenadora vigente deste EBI (ou a supervisão que o alcança) transfere a condução.',
            );
        }

        if ($caminho === 'coordenadora' && $novaDonaId !== $ctx->usuarioId) {
            throw new ProblemException(
                'so_pode_assumir_para_si',
                'Assumir apenas para si',
                403,
                'Como coordenadora deste EBI, você só pode assumir a condução para você mesma.',
            );
        }

        return $caminho;
    }

    /** Papel de coordenacao vigente hoje do usuario no EBI da escala. */
    private function ehCoordenadoraVigenteHoje(string $escalaId, string $usuarioId): bool
    {
        $escala = Escala::query()->find($escalaId);
        if ($escala === null) {
            return false;
        }

        $papeis = $this->equipe->papeisVigentesHoje([$usuarioId], (string) $escala->ebi_id, (string) $escala->igreja_id)[$usuarioId] ?? [];

        return array_intersect($papeis, self::PAPEIS_DONA) !== [];
    }

    /**
     * Escolher oferta e da dona atuando como coordenadora, com vinculo vigente
     * hoje; a chefia so e avisada e nao escolhe. Vale tambem para a chefe que e
     * dona da equipe, mas ela e reconhecida pelo vinculo de coordenadora.
     */
    public function podeEscolherOferta(string $escalaId, ContextoDecisao $ctx): bool
    {
        if (! in_array($ctx->papelCodigo, self::PAPEIS_DONA, true) || $ctx->usuarioId === '') {
            return false;
        }

        $escala = Escala::query()->find($escalaId);
        if ($escala === null) {
            return false;
        }

        $donaId = $this->donaId($escalaId);
        if ($donaId === '' || $donaId !== $ctx->usuarioId) {
            return false;
        }

        $papeis = $this->equipe->papeisVigentesHoje([$donaId], (string) $escala->ebi_id, (string) $escala->igreja_id);

        return in_array('coordenadora', $papeis[$donaId] ?? [], true)
            || in_array('coordenadora_chefe', $papeis[$donaId] ?? [], true);
    }

    public function garantirEscolher(string $escalaId, ContextoDecisao $ctx): void
    {
        if (! $this->podeEscolherOferta($escalaId, $ctx)) {
            throw new ProblemException(
                'nao_e_dona_da_escala',
                'Acesso negado',
                403,
                'Só a dona da escala escolhe quem preenche a vaga.',
                ['dona_id' => $this->donaId($escalaId)],
            );
        }
    }

    /** Membros ativos da escala (quem ja ocupa lugar). */
    /** @return array<int, string> */
    public function usuariosNaEscala(string $escalaId): array
    {
        return EscalaMembro::query()
            ->where('escala_id', $escalaId)
            ->where('status', '!=', EscalaMembro::STATUS_SUBSTITUIDO)
            ->pluck('usuario_id')
            ->map(fn ($id): string => (string) $id)
            ->values()
            ->all();
    }
}
