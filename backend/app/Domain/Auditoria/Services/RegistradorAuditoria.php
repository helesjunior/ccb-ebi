<?php

namespace App\Domain\Auditoria\Services;

use App\Domain\Auditoria\Contracts\RegistrarEvento;
use App\Domain\Auditoria\Models\EventoAuditoria;
use App\Domain\Auditoria\Support\SerializacaoCanonica;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class RegistradorAuditoria implements RegistrarEvento
{
    /** Chave arbitraria e estavel da trava que serializa a cadeia. */
    private const TRAVA_CADEIA = 4820371;

    public function registrar(array $evento): EventoAuditoria
    {
        return DB::transaction(function () use ($evento): EventoAuditoria {
            $this->travarCadeia();

            $ultimo = EventoAuditoria::query()
                ->orderByDesc('sequencia')
                ->first();

            $sequencia = ($ultimo->sequencia ?? 0) + 1;
            $hashAnterior = $ultimo?->hash_encadeado;

            $payload = [
                'sequencia' => $sequencia,
                'hash_anterior' => $hashAnterior,
                'ator_id' => $evento['ator_id'] ?? null,
                'acao' => $evento['acao'],
                'recurso' => $evento['recurso'],
                'escopo' => $evento['escopo'] ?? null,
                'origem' => $evento['origem'],
                'motivo' => $evento['motivo'] ?? null,
                'metadados_minimizados' => $evento['metadados_minimizados'] ?? null,
                'ocorrido_em' => $evento['ocorrido_em'] ?? now(),
            ];

            $hash = $this->calcularHash($hashAnterior, $sequencia, $payload);

            return EventoAuditoria::query()->create([...$payload, 'hash_encadeado' => $hash]);
        });
    }

    public function verificarIntegridade(): void
    {
        $anterior = null;

        foreach (EventoAuditoria::query()->orderBy('sequencia')->cursor() as $evento) {
            $payload = [
                'sequencia' => $evento->sequencia,
                'hash_anterior' => $anterior,
                'ator_id' => $evento->ator_id,
                'acao' => $evento->acao,
                'recurso' => $evento->recurso,
                'escopo' => $evento->escopo,
                'origem' => $evento->origem,
                'motivo' => $evento->motivo,
                'metadados_minimizados' => $evento->metadados_minimizados,
                'ocorrido_em' => $evento->ocorrido_em,
            ];

            $esperado = $this->calcularHash($anterior, $evento->sequencia, $payload);

            if (! hash_equals($esperado, $evento->hash_encadeado)) {
                throw new RuntimeException("Cadeia de auditoria violada no evento {$evento->id}.");
            }

            $anterior = $evento->hash_encadeado;
        }
    }

    /**
     * Serializa a leitura do maior `sequencia` com a insercao do proximo evento.
     * O `lockForUpdate` sozinho nao bastava: nao trava tabela vazia e, sob READ
     * COMMITTED, nao obriga a releitura do maior valor depois do commit alheio,
     * entao o primeiro par de eventos concorrentes colidia em `sequencia`
     * (unique). O advisory lock de transacao cobre os dois casos sem abrir fork
     * da cadeia. No SQLite (suite padrao) nao existe e as escritas ja sao
     * serializadas pelo proprio banco.
     */
    private function travarCadeia(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return;
        }

        DB::statement('select pg_advisory_xact_lock('.self::TRAVA_CADEIA.')');
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function calcularHash(?string $hashAnterior, int $sequencia, array $payload): string
    {
        return hash('sha256', $hashAnterior.'|'.$sequencia.'|'.SerializacaoCanonica::normalizar($payload));
    }
}
