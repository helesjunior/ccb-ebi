<?php

use App\Domain\Auditoria\Models\EventoAuditoria;
use App\Domain\Escalas\Models\Equipe;
use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use App\Domain\Identidade\Models\Usuario;
use App\Domain\Sessoes\Models\Sessao;
use Database\Seeders\PapelSeeder;
use Illuminate\Support\Str;

/**
 * Continuidade da escala (ADR-0037): transferencia da equipe da coordenadora.
 * Helpers proprios (prefixo `te`); `cenarioEscala()`, `membroEscala()` e
 * `authEscala()` vem de Helpers.php.
 */
beforeEach(fn () => $this->seed(PapelSeeder::class));

function teEscala(array $c, array $extra = []): Escala
{
    $escala = Escala::factory()->create($extra + [
        'sessao_id' => $c['sessao']->id,
        'equipe_id' => $c['equipe']->id,
        'ebi_id' => $c['ebi']->id,
        'igreja_id' => $c['igreja']->id,
        'dona_id' => $c['coord']->id,
        'estimativa_participantes' => 8,
        'participantes_por_auxiliar' => 4,
        'status' => Escala::STATUS_PREVISTA,
    ]);
    EscalaMembro::factory()->for($escala)->create(['usuario_id' => $c['coord']->id, 'funcao' => EscalaMembro::FUNCAO_COORDENADORA]);

    return $escala;
}

function teTransferir($teste, string $equipeId, Usuario $quem, ?string $para, array $corpo = [])
{
    app('auth')->forgetGuards();

    return $teste->postJson(
        "/api/v1/equipes/{$equipeId}/transfer-owner",
        ($para === null ? [] : ['coordenadora_id' => $para]) + $corpo,
        authEscala($quem) + ['Idempotency-Key' => (string) Str::uuid()],
    );
}

it('B1 coordenadora assume a equipe e as escalas editaveis vao junto', function () {
    $c = cenarioEscala();
    $escala = teEscala($c);
    $nova = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    $r = teTransferir($this, $c['equipe']->id, $nova, $nova->id, ['motivo' => 'afastamento'])->assertOk();

    expect($r->json('equipe.coordenadora_id'))->toBe($nova->id)
        ->and($r->json('escalas_atualizadas'))->toContain($escala->id)
        ->and($r->json('escalas_ignoradas'))->toBe([])
        ->and($escala->fresh()->dona_id)->toBe($nova->id);
    $antigo = EscalaMembro::query()->where('escala_id', $escala->id)->where('usuario_id', $c['coord']->id)->first();
    expect($antigo->status)->toBe(EscalaMembro::STATUS_SUBSTITUIDO)
        ->and(EscalaMembro::query()->where('escala_id', $escala->id)->where('usuario_id', $nova->id)->value('funcao'))->toBe(EscalaMembro::FUNCAO_COORDENADORA);
});

it('B2 a chefe transfere a equipe para qualquer coordenadora', function () {
    $c = cenarioEscala();
    $nova = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    teTransferir($this, $c['equipe']->id, $c['chefe'], $nova->id)->assertOk()
        ->assertJsonPath('equipe.coordenadora_id', $nova->id);
});

it('B3 destino que ja tem equipe no EBI e equipe_existente (409)', function () {
    $c = cenarioEscala();
    $outra = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    Equipe::query()->create([
        'ebi_id' => $c['ebi']->id, 'igreja_id' => $c['igreja']->id,
        'coordenadora_id' => $outra->id, 'criado_por' => $outra->id,
    ]);

    teTransferir($this, $c['equipe']->id, $c['chefe'], $outra->id)
        ->assertStatus(409)->assertJsonPath('code', 'equipe_existente');
    expect($c['equipe']->fresh()->coordenadora_id)->toBe($c['coord']->id);
});

it('B4 transferir para a propria coordenadora e nada_a_transferir', function () {
    $c = cenarioEscala();

    teTransferir($this, $c['equipe']->id, $c['chefe'], $c['coord']->id)
        ->assertStatus(422)->assertJsonPath('code', 'nada_a_transferir');
});

it('B5 destino sem vinculo de coordenadora e coordenadora_invalida', function () {
    $c = cenarioEscala();

    teTransferir($this, $c['equipe']->id, $c['chefe'], $c['ministro']->id)
        ->assertStatus(422)->assertJsonPath('code', 'coordenadora_invalida');
});

it('B6 escala onde o destino e auxiliar e ignorada com membro_ja_escalado; as demais seguem', function () {
    $c = cenarioEscala();
    $boa = teEscala($c);
    $nova = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    $sessao2 = Sessao::factory()->create([
        'ebi_id' => $c['ebi']->id, 'igreja_id' => $c['igreja']->id,
        'inicio_previsto' => '2026-12-12 23:00:00', 'fim_previsto' => '2026-12-13 01:00:00',
        'status' => Sessao::STATUS_PREVISTA,
    ]);
    $conflito = teEscala($c, ['sessao_id' => $sessao2->id]);
    EscalaMembro::factory()->for($conflito)->create(['usuario_id' => $nova->id, 'funcao' => EscalaMembro::FUNCAO_AUXILIAR]);

    $r = teTransferir($this, $c['equipe']->id, $nova, $nova->id)->assertOk();

    expect($r->json('escalas_atualizadas'))->toContain($boa->id)
        ->and(collect($r->json('escalas_ignoradas'))->firstWhere('escala_id', $conflito->id)['motivo'])->toBe('membro_ja_escalado')
        ->and($conflito->fresh()->dona_id)->toBe($c['coord']->id)
        ->and($boa->fresh()->dona_id)->toBe($nova->id);
});

it('B7 coordenadora que nao e a dona da equipe so assume para si', function () {
    $c = cenarioEscala();
    $a = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    $b = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    teTransferir($this, $c['equipe']->id, $a, $b->id)
        ->assertStatus(403)->assertJsonPath('code', 'so_pode_assumir_para_si');
});

it('B8 auxiliar e ministerio local nao transferem equipe', function () {
    $c = cenarioEscala();
    $nova = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    teTransferir($this, $c['equipe']->id, $c['auxi'], $nova->id)->assertStatus(403);
    teTransferir($this, $c['equipe']->id, $c['ministro'], $nova->id)->assertStatus(403);
    expect($c['equipe']->fresh()->coordenadora_id)->toBe($c['coord']->id);
});

it('B9 auditoria equipe.dona_transferida registra escalas atualizadas e ignoradas', function () {
    $c = cenarioEscala();
    $escala = teEscala($c);
    $nova = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    teTransferir($this, $c['equipe']->id, $nova, $nova->id)->assertOk();

    $evento = EventoAuditoria::query()->where('acao', 'equipe.dona_transferida')->first();
    expect($evento)->not->toBeNull();
    $m = $evento->metadados_minimizados;
    expect($m['para_usuario_id'])->toBe($nova->id)
        ->and($m['de_usuario_id'])->toBe($c['coord']->id)
        ->and($m['escalas_atualizadas'])->toContain($escala->id);
});

it('B10 equipe inexistente e 404 e body invalido e 422', function () {
    $c = cenarioEscala();

    teTransferir($this, '01HZZZZZZZZZZZZZZZZZZZZZZZ', $c['chefe'], $c['coord']->id)->assertStatus(404);
    teTransferir($this, $c['equipe']->id, $c['chefe'], null)->assertStatus(422);
});

it('B11 flags da equipe: dona e chefe transferem, outra coordenadora assume', function () {
    $c = cenarioEscala();
    $outra = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    $this->getJson("/api/v1/equipes/{$c['equipe']->id}", authEscala($c['coord']))
        ->assertOk()->assertJsonPath('data.pode_transferir', true)->assertJsonPath('data.pode_assumir', false);

    app('auth')->forgetGuards();
    $this->getJson("/api/v1/equipes/{$c['equipe']->id}", authEscala($outra))
        ->assertOk()->assertJsonPath('data.pode_transferir', false)->assertJsonPath('data.pode_assumir', true);
});
