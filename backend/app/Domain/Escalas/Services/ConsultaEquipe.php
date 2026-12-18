<?php

namespace App\Domain\Escalas\Services;

use App\Domain\Escalas\Contracts\ConsultarEquipe;
use App\Domain\Escalas\Contracts\EquipeRef;
use App\Domain\Escalas\Models\Equipe;
use App\Domain\Escalas\Models\EquipeMembro;
use App\Domain\Identidade\Contracts\ConsultarEquipeEbi;
use App\Domain\Identidade\Contracts\ContextoDecisao;

/**
 * Leitura das equipes (E07, evolucao). A vigencia dos vinculos e lida do
 * Identidade na hora: quem perdeu o vinculo continua no quadro, mas aparece
 * com `sem_vinculo`.
 *
 * As flags `pode_transferir`/`pode_assumir` seguem a conducao da equipe
 * (ADR-0037) e so aparecem quando o contexto e o alcance de `equipe.gerenciar`
 * chegam do controller.
 */
class ConsultaEquipe implements ConsultarEquipe
{
    /** Papeis de coordenacao que conduzem uma equipe. */
    private const PAPEIS_DONA = ['coordenadora', 'coordenadora_chefe'];

    public function __construct(
        private readonly ConsultarEquipeEbi $vinculos,
        private readonly PoliticaEquipe $politica,
    ) {}

    public function referencia(string $equipeId): ?EquipeRef
    {
        $equipe = Equipe::query()->find($equipeId);

        return $equipe === null ? null : new EquipeRef(
            (string) $equipe->id,
            (string) $equipe->ebi_id,
            (string) $equipe->igreja_id,
            (string) $equipe->coordenadora_id,
        );
    }

    public function resumosDoEbi(string $ebiId, string $igrejaId, ?ContextoDecisao $contexto = null, bool $alcanca = false): array
    {
        $equipes = Equipe::query()
            ->where('ebi_id', $ebiId)
            ->withCount('membros')
            ->get();

        if ($equipes->isEmpty()) {
            return [];
        }

        $ids = $equipes->map(fn (Equipe $e): string => (string) $e->coordenadora_id)->all();
        $nomes = $this->vinculos->nomes($ids);
        $vigentes = $this->vinculos->papeisVigentesHoje($ids, $ebiId, $igrejaId);
        // Quem ja conduz uma equipe neste EBI nao assume outra (409 no pedido).
        $jaTemEquipe = $this->conduzEquipeNoEbi($ebiId, $contexto);

        $resumos = $equipes->map(function (Equipe $e) use ($nomes, $vigentes, $contexto, $alcanca, $jaTemEquipe): array {
            $coordenadoraId = (string) $e->coordenadora_id;
            $ref = new EquipeRef((string) $e->id, (string) $e->ebi_id, (string) $e->igreja_id, $coordenadoraId);

            return [
                'id' => (string) $e->id,
                'ebi_id' => (string) $e->ebi_id,
                'coordenadora_id' => $coordenadoraId,
                'coordenadora_nome' => $nomes[$coordenadoraId] ?? '',
                'coordenadora_sem_vinculo' => ! $this->ehCoordenacao($vigentes[$coordenadoraId] ?? []),
                'quantidade_membros' => (int) $e->membros_count,
                'pode_transferir' => $contexto !== null && $this->politica->podeTransferir($contexto, $ref, $alcanca),
                'pode_assumir' => $contexto !== null && $this->politica->podeAssumir($contexto, $ref, $alcanca, $jaTemEquipe),
            ];
        })->all();

        usort($resumos, fn (array $a, array $b): int => [$a['coordenadora_nome'], $a['id']] <=> [$b['coordenadora_nome'], $b['id']]);

        return $resumos;
    }

    public function detalhe(string $equipeId, ?ContextoDecisao $contexto = null, bool $alcanca = false): ?array
    {
        $equipe = Equipe::query()->with('membros')->find($equipeId);
        if ($equipe === null) {
            return null;
        }

        $ebiId = (string) $equipe->ebi_id;
        $igrejaId = (string) $equipe->igreja_id;
        $coordenadoraId = (string) $equipe->coordenadora_id;

        /** @var array<int, EquipeMembro> $membros */
        $membros = $equipe->membros->sortBy(fn (EquipeMembro $m): string => (string) $m->usuario_id)->values()->all();
        $ids = array_merge([$coordenadoraId], array_map(fn (EquipeMembro $m): string => (string) $m->usuario_id, $membros));

        $nomes = $this->vinculos->nomes($ids);
        $vigentes = $this->vinculos->papeisVigentesHoje($ids, $ebiId, $igrejaId);

        $lista = array_map(fn (EquipeMembro $m): array => [
            'usuario_id' => (string) $m->usuario_id,
            'nome' => $nomes[(string) $m->usuario_id] ?? '',
            'sem_vinculo' => ($vigentes[(string) $m->usuario_id] ?? []) === [],
        ], $membros);

        usort($lista, fn (array $a, array $b): int => [$a['nome'], $a['usuario_id']] <=> [$b['nome'], $b['usuario_id']]);

        $ref = new EquipeRef((string) $equipe->id, $ebiId, $igrejaId, $coordenadoraId);

        return [
            'id' => (string) $equipe->id,
            'ebi_id' => $ebiId,
            'igreja_id' => $igrejaId,
            'coordenadora_id' => $coordenadoraId,
            'coordenadora_nome' => $nomes[$coordenadoraId] ?? '',
            'coordenadora_sem_vinculo' => ! $this->ehCoordenacao($vigentes[$coordenadoraId] ?? []),
            'membros' => $lista,
            'pode_transferir' => $contexto !== null && $this->politica->podeTransferir($contexto, $ref, $alcanca),
            'pode_assumir' => $contexto !== null
                && $this->politica->podeAssumir($contexto, $ref, $alcanca, $this->conduzEquipeNoEbi($ebiId, $contexto)),
        ];
    }

    /**
     * @param  array<int, string>  $papeis
     */
    private function ehCoordenacao(array $papeis): bool
    {
        return array_intersect($papeis, self::PAPEIS_DONA) !== [];
    }

    private function conduzEquipeNoEbi(string $ebiId, ?ContextoDecisao $contexto): bool
    {
        if ($contexto === null || $contexto->usuarioId === '') {
            return false;
        }

        return Equipe::query()
            ->where('ebi_id', $ebiId)
            ->where('coordenadora_id', $contexto->usuarioId)
            ->exists();
    }
}
