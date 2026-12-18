<?php

namespace App\Domain\Escalas\Services;

use App\Domain\Escalas\Contracts\EquipeRef;
use App\Domain\Identidade\Contracts\ConsultarEquipeEbi;
use App\Domain\Identidade\Contracts\ContextoDecisao;
use App\Support\ProblemException;

/**
 * Quem pode mexer na equipe de uma coordenadora. A equipe e dela: so a dona
 * cria a propria equipe e muda o proprio quadro. A chefe e o adm_igreja
 * (*supervisao* de qualquer escala) criam a equipe de qualquer coordenadora,
 * mas nao mexem nos membros de uma equipe existente.
 *
 * A conducao da equipe (ADR-0037) tem regra propria: dona, supervisao que
 * alcanca o territorio ou qualquer coordenadora vigente hoje no EBI — esta so
 * assume para si.
 */
class PoliticaEquipe
{
    private const SUPERVISAO = ['coordenadora_chefe', 'adm_igreja'];

    /** Papeis de coordenacao que podem conduzir uma equipe. */
    private const PAPEIS_DONA = ['coordenadora', 'coordenadora_chefe'];

    public function __construct(private readonly ConsultarEquipeEbi $vinculos) {}

    public function podeCriarPara(ContextoDecisao $contexto, string $coordenadoraAlvo): bool
    {
        return $contexto->usuarioId === $coordenadoraAlvo
            || in_array($contexto->papelCodigo, self::SUPERVISAO, true);
    }

    public function ehDona(ContextoDecisao $contexto, EquipeRef $equipe): bool
    {
        return $contexto->usuarioId === $equipe->coordenadoraId;
    }

    /**
     * Supervisao que alcanca o territorio da equipe (o alcance vem do
     * controller, nunca de um padrao permissivo).
     */
    public function ehSupervisao(ContextoDecisao $contexto, bool $alcanca): bool
    {
        return $alcanca && in_array($contexto->papelCodigo, self::SUPERVISAO, true);
    }

    public function garantirPodeCriar(ContextoDecisao $contexto, string $coordenadoraAlvo): void
    {
        if (! $this->podeCriarPara($contexto, $coordenadoraAlvo)) {
            throw new ProblemException(
                'nao_e_dona_da_equipe',
                'Equipe de outra coordenadora',
                403,
                'Somente a propria coordenadora cria a sua equipe.',
            );
        }
    }

    public function garantirDona(ContextoDecisao $contexto, EquipeRef $equipe): void
    {
        if (! $this->ehDona($contexto, $equipe)) {
            throw new ProblemException(
                'nao_e_dona_da_equipe',
                'Equipe de outra coordenadora',
                403,
                'Somente a dona da equipe inclui e retira membros.',
            );
        }
    }

    /**
     * Caminho pelo qual o autor pode transferir a conducao da equipe (spec §5):
     * (a) a dona atuando como coordenadora com vinculo vigente hoje; (b) a
     * supervisao que alcanca o territorio; (c) qualquer coordenadora vigente
     * hoje no EBI — esta so assume para si.
     *
     * @return 'dona'|'supervisao'|'coordenadora'|null
     */
    public function caminhoDeTransferencia(ContextoDecisao $contexto, EquipeRef $equipe, bool $alcanca): ?string
    {
        if ($this->ehSupervisao($contexto, $alcanca)) {
            return 'supervisao';
        }

        if (! in_array($contexto->papelCodigo, self::PAPEIS_DONA, true) || $contexto->usuarioId === '') {
            return null;
        }

        if (! $this->ehCoordenadoraVigenteHoje($contexto->usuarioId, $equipe)) {
            return null;
        }

        return $this->ehDona($contexto, $equipe) ? 'dona' : 'coordenadora';
    }

    /** Destino livre: a dona atual ou a supervisao que alcanca o territorio. */
    public function podeTransferir(ContextoDecisao $contexto, EquipeRef $equipe, bool $alcanca): bool
    {
        $caminho = $this->caminhoDeTransferencia($contexto, $equipe, $alcanca);

        return $caminho === 'dona' || $caminho === 'supervisao';
    }

    /**
     * Assumir: coordenadora vigente hoje no EBI, que ainda nao e a dona e ainda
     * nao tem equipe nele (senao o pedido responde `409 equipe_existente`).
     */
    public function podeAssumir(ContextoDecisao $contexto, EquipeRef $equipe, bool $alcanca, bool $jaTemEquipe): bool
    {
        if ($jaTemEquipe || $this->ehDona($contexto, $equipe)) {
            return false;
        }

        return $this->caminhoDeTransferencia($contexto, $equipe, $alcanca) !== null;
    }

    /**
     * Autoriza a transferencia e devolve o `papel_executor` da auditoria.
     */
    public function garantirPodeTransferir(ContextoDecisao $contexto, EquipeRef $equipe, string $novaDonaId, bool $alcanca): string
    {
        $caminho = $this->caminhoDeTransferencia($contexto, $equipe, $alcanca);

        if ($caminho === null) {
            throw new ProblemException(
                'nao_e_coordenadora_do_ebi',
                'Coordenação de outro EBI',
                403,
                'Só uma coordenadora vigente deste EBI (ou a supervisão que o alcança) transfere a condução.',
            );
        }

        if ($caminho === 'coordenadora' && $novaDonaId !== $contexto->usuarioId) {
            throw new ProblemException(
                'so_pode_assumir_para_si',
                'Assumir apenas para si',
                403,
                'Como coordenadora deste EBI, você só pode assumir a condução para você mesma.',
            );
        }

        return $caminho;
    }

    /** Papel de coordenacao vigente hoje do usuario no EBI da equipe. */
    public function ehCoordenadoraVigenteHoje(string $usuarioId, EquipeRef $equipe): bool
    {
        $papeis = $this->vinculos->papeisVigentesHoje([$usuarioId], $equipe->ebiId, $equipe->igrejaId)[$usuarioId] ?? [];

        return array_intersect($papeis, self::PAPEIS_DONA) !== [];
    }
}
