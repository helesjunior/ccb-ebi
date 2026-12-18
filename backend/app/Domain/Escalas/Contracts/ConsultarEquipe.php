<?php

namespace App\Domain\Escalas\Contracts;

use App\Domain\Identidade\Contracts\ContextoDecisao;

interface ConsultarEquipe
{
    /** Referencia minima da equipe (dona, EBI e igreja), ou null se nao existe. */
    public function referencia(string $equipeId): ?EquipeRef;

    /**
     * Equipes do EBI com a dona, se ela ainda tem vinculo de coordenacao
     * vigente, quantos membros cada uma tem e as flags de conducao
     * (ADR-0037), ordenadas pelo nome da dona. Sem contexto resolvido as flags
     * sao falsas.
     *
     * @return array<int, array{id: string, ebi_id: string, coordenadora_id: string, coordenadora_nome: string, coordenadora_sem_vinculo: bool, quantidade_membros: int, pode_transferir: bool, pode_assumir: bool}>
     */
    public function resumosDoEbi(string $ebiId, string $igrejaId, ?ContextoDecisao $contexto = null, bool $alcanca = false): array;

    /**
     * Equipe com coordenadora e membros (membro sem vinculo vigente marcado
     * com `sem_vinculo`) e as flags de conducao, ou null se nao existe.
     *
     * @return array<string, mixed>|null
     */
    public function detalhe(string $equipeId, ?ContextoDecisao $contexto = null, bool $alcanca = false): ?array;
}
