<?php

use App\Domain\Escalas\Models\Equipe;
use App\Domain\Identidade\Models\Papel;
use App\Domain\Identidade\Models\Usuario;
use App\Domain\Identidade\Models\VinculoAcesso;
use App\Domain\Organizacao\Models\Ebi;
use App\Domain\Organizacao\Models\Igreja;
use App\Domain\Sessoes\Models\Sessao;

/**
 * Helpers compartilhados pelos testes de escala. Ficam fora dos arquivos
 * `*Test.php` para valerem em qualquer execução (arquivo isolado, `--filter`
 * ou diretório); o `tests/Pest.php` faz o `require_once`.
 */

/**
 * Cenario E07: igreja com EBI, coordenadora (gere a escala), auxiliar,
 * ministro local e uma sessao prevista. Um ator por requisicao em cada teste:
 * o harness reaproveita o usuario autenticado entre chamadas.
 *
 * @return array<string, mixed>
 */
function cenarioEscala(array $sessao = []): array
{
    $igreja = Igreja::factory()->create(['timezone' => 'America/Sao_Paulo']);
    $ebi = Ebi::factory()->create(['igreja_id' => $igreja->id, 'participantes_por_auxiliar' => 4]);

    $sessaoModel = Sessao::factory()->create($sessao + [
        'ebi_id' => $ebi->id, 'igreja_id' => $igreja->id,
        'inicio_previsto' => '2026-12-05 23:00:00', 'fim_previsto' => '2026-12-06 01:00:00',
        'status' => Sessao::STATUS_PREVISTA,
    ]);

    $coord = membroEscala('coordenadora', 'ebi', $ebi->id);

    return [
        'igreja' => $igreja,
        'ebi' => $ebi,
        'sessao' => $sessaoModel,
        'coord' => $coord,
        'auxi' => membroEscala('auxiliar', 'ebi', $ebi->id),
        'chefe' => membroEscala('coordenadora_chefe', 'ebi', $ebi->id),
        'ministro' => membroEscala('ministerio_local', 'ebi', $ebi->id),
        // A equipe da coordenadora do cenario (dona da escala criada na API).
        'equipe' => Equipe::query()->create([
            'ebi_id' => $ebi->id, 'igreja_id' => $igreja->id,
            'coordenadora_id' => $coord->id, 'criado_por' => $coord->id,
        ]),
    ];
}

/** Usuario com papel e escopo explicitos. */
function membroEscala(string $papel, string $tipo, string $escopoId): Usuario
{
    $u = Usuario::factory()->create();
    VinculoAcesso::query()->create([
        'usuario_id' => $u->id,
        'papel_id' => Papel::query()->where('codigo', $papel)->value('id'),
        'tipo_escopo' => $tipo,
        'escopo_id' => $escopoId,
        'inicio' => now()->subMonth()->toDateString(),
        'fim' => null,
        'status' => 'ativo',
    ]);

    return $u;
}

/** Cabecalho de autenticacao de um usuario. */
function authEscala(Usuario $u): array
{
    return ['Authorization' => 'Bearer '.$u->createToken('t')->plainTextToken];
}
