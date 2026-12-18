<?php

use App\Domain\Auditoria\Models\EventoAuditoria;
use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use App\Domain\Escalas\Models\OfertaVagaEscala;
use App\Domain\Escalas\Models\VagaEscala;
use App\Domain\Identidade\Models\Usuario;
use Database\Seeders\PapelSeeder;
use Illuminate\Support\Str;

/**
 * Continuidade da escala (ADR-0037): transferencia da conducao de uma escala.
 * Helpers proprios (prefixo `td`); `cenarioEscala()`, `membroEscala()` e
 * `authEscala()` vem de Helpers.php.
 */
beforeEach(fn () => $this->seed(PapelSeeder::class));

function tdEscala(array $c, array $extra = []): Escala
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
    EscalaMembro::factory()->for($escala)->create(['usuario_id' => $c['auxi']->id]);

    return $escala;
}

function tdTransferir($teste, Escala $escala, Usuario $quem, ?string $para, array $corpo = [], array $cabecalho = [])
{
    app('auth')->forgetGuards();

    return $teste->postJson(
        "/api/v1/schedules/{$escala->id}/transfer-owner",
        ($para === null ? [] : ['coordenadora_id' => $para]) + $corpo,
        authEscala($quem) + ['Idempotency-Key' => (string) Str::uuid()] + $cabecalho,
    );
}

function tdOutraCoordenadora(array $c): Usuario
{
    return membroEscala('coordenadora', 'ebi', $c['ebi']->id);
}

it('A1 a coordenadora do EBI assume a conducao para si: nova coordenadora entra e a antiga fica substituida', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $nova = tdOutraCoordenadora($c);

    tdTransferir($this, $escala, $nova, $nova->id, ['motivo' => 'falta_na_sessao'])
        ->assertOk()
        ->assertJsonPath('escala.dona_id', $nova->id)
        ->assertJsonPath('escala.dona_nome', $nova->nome);

    expect($escala->fresh()->dona_id)->toBe($nova->id);
    $antigo = EscalaMembro::query()->where('escala_id', $escala->id)->where('usuario_id', $c['coord']->id)->first();
    $novo = EscalaMembro::query()->where('escala_id', $escala->id)->where('usuario_id', $nova->id)->first();
    expect($antigo->status)->toBe(EscalaMembro::STATUS_SUBSTITUIDO)
        ->and($novo->funcao)->toBe(EscalaMembro::FUNCAO_COORDENADORA)
        ->and($novo->status)->toBe(EscalaMembro::STATUS_CONFIRMADO)
        ->and($novo->substitui_membro_id)->toBe($antigo->id);
});

it('A2 a dona passa a conducao a outra coordenadora do EBI', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $nova = tdOutraCoordenadora($c);

    tdTransferir($this, $escala, $c['coord'], $nova->id, ['motivo' => 'afastamento'])->assertOk();

    expect($escala->fresh()->dona_id)->toBe($nova->id);
});

it('A3 a chefe transfere a conducao para qualquer coordenadora', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $nova = tdOutraCoordenadora($c);

    tdTransferir($this, $escala, $c['chefe'], $nova->id)->assertOk();

    expect($escala->fresh()->dona_id)->toBe($nova->id);
});

it('A4 a nova dona passa a escolher a oferta e a antiga deixa de poder', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $nova = tdOutraCoordenadora($c);
    $vaga = VagaEscala::query()->create([
        'escala_id' => $escala->id, 'funcao' => EscalaMembro::FUNCAO_AUXILIAR,
        'status' => VagaEscala::STATUS_ABERTA, 'aberta_por' => $c['coord']->id,
    ]);
    $quem = membroEscala('auxiliar', 'ebi', $c['ebi']->id);
    $this->postJson("/api/v1/schedule-vacancies/{$vaga->id}/offers", [], authEscala($quem))->assertStatus(201);
    $oferta = OfertaVagaEscala::query()->where('usuario_id', $quem->id)->firstOrFail();

    tdTransferir($this, $escala, $c['coord'], $nova->id)->assertOk();

    $this->app['auth']->forgetGuards();
    $this->postJson("/api/v1/schedule-vacancies/{$vaga->id}/choose", ['oferta_id' => $oferta->id], authEscala($c['coord']))
        ->assertStatus(403)->assertJsonPath('code', 'nao_e_dona_da_escala');

    $this->app['auth']->forgetGuards();
    $this->postJson("/api/v1/schedule-vacancies/{$vaga->id}/choose", ['oferta_id' => $oferta->id], authEscala($nova))
        ->assertOk()->assertJsonPath('data.status', 'preenchida');
});

it('A5 a oferta pendente da nova dona e descartada', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $nova = tdOutraCoordenadora($c);
    $vaga = VagaEscala::query()->create([
        'escala_id' => $escala->id, 'funcao' => EscalaMembro::FUNCAO_AUXILIAR,
        'status' => VagaEscala::STATUS_ABERTA, 'aberta_por' => $c['coord']->id,
    ]);
    $this->postJson("/api/v1/schedule-vacancies/{$vaga->id}/offers", [], authEscala($nova))->assertStatus(201);

    tdTransferir($this, $escala, $c['coord'], $nova->id)->assertOk();

    expect(OfertaVagaEscala::query()->where('usuario_id', $nova->id)->value('status'))->toBe(OfertaVagaEscala::STATUS_DESCARTADA);
});

it('A6 transferir para a propria dona e nada_a_transferir', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);

    tdTransferir($this, $escala, $c['coord'], $c['coord']->id)
        ->assertStatus(422)->assertJsonPath('code', 'nada_a_transferir');
});

it('A7 destino sem vinculo de coordenadora e coordenadora_invalida', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);

    tdTransferir($this, $escala, $c['coord'], $c['ministro']->id)
        ->assertStatus(422)->assertJsonPath('code', 'coordenadora_invalida');
    expect($escala->fresh()->dona_id)->toBe($c['coord']->id);
});

it('A8 destino que e auxiliar da escala e membro_ja_escalado', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $dupla = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    EscalaMembro::factory()->for($escala)->create(['usuario_id' => $dupla->id, 'funcao' => EscalaMembro::FUNCAO_AUXILIAR]);

    tdTransferir($this, $escala, $c['chefe'], $dupla->id)
        ->assertStatus(422)->assertJsonPath('code', 'membro_ja_escalado');
    expect($escala->fresh()->dona_id)->toBe($c['coord']->id);
});

it('A9 destino que ja e coordenadora ativa da escala so muda a dona', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $outra = tdOutraCoordenadora($c);
    EscalaMembro::factory()->for($escala)->create(['usuario_id' => $outra->id, 'funcao' => EscalaMembro::FUNCAO_COORDENADORA]);
    $antes = EscalaMembro::query()->where('escala_id', $escala->id)->count();

    tdTransferir($this, $escala, $c['chefe'], $outra->id)->assertOk();

    expect($escala->fresh()->dona_id)->toBe($outra->id)
        ->and(EscalaMembro::query()->where('escala_id', $escala->id)->count())->toBe($antes);
});

it('A10 sessao fora de estado editavel e sessao_em_estado_invalido', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $nova = tdOutraCoordenadora($c);
    $c['sessao']->update(['status' => 'encerrada']);

    tdTransferir($this, $escala, $c['chefe'], $nova->id)
        ->assertStatus(409)->assertJsonPath('code', 'sessao_em_estado_invalido');
    expect($escala->fresh()->dona_id)->toBe($c['coord']->id);
});

it('A11 auxiliar e ministerio local nao transferem nem assumem', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $nova = tdOutraCoordenadora($c);

    tdTransferir($this, $escala, $c['auxi'], $nova->id)->assertStatus(403);
    tdTransferir($this, $escala, $c['ministro'], $nova->id)->assertStatus(403);
    expect($escala->fresh()->dona_id)->toBe($c['coord']->id);
});

it('A12 coordenadora que nao e dona nao passa a conducao a terceira, so assume para si', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $a = tdOutraCoordenadora($c);
    $b = tdOutraCoordenadora($c);

    tdTransferir($this, $escala, $a, $b->id)
        ->assertStatus(403)->assertJsonPath('code', 'so_pode_assumir_para_si');
    expect($escala->fresh()->dona_id)->toBe($c['coord']->id);
});

it('A13 coordenadora de outro EBI nao enxerga nem assume a conducao (404, isolamento)', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $outro = cenarioEscala();

    tdTransferir($this, $escala, $outro['coord'], $outro['coord']->id)->assertStatus(404);
    expect($escala->fresh()->dona_id)->toBe($c['coord']->id);
});

it('A14 escala inexistente e 404', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $escala->id = '01HZZZZZZZZZZZZZZZZZZZZZZZ';

    tdTransferir($this, $escala, $c['chefe'], $c['coord']->id)->assertStatus(404);
});

it('A15 body invalido: sem coordenadora_id e motivo fora do enum dao 422', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);

    tdTransferir($this, $escala, $c['chefe'], null)->assertStatus(422);
    tdTransferir($this, $escala, $c['chefe'], $c['coord']->id, ['motivo' => 'qualquer'])->assertStatus(422);
});

it('A16 auditoria escala.dona_transferida registra os metadados', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $nova = tdOutraCoordenadora($c);

    tdTransferir($this, $escala, $nova, $nova->id, ['motivo' => 'falta_na_sessao'])->assertOk();

    $evento = EventoAuditoria::query()->where('acao', 'escala.dona_transferida')->first();
    expect($evento)->not->toBeNull();
    $m = $evento->metadados_minimizados;
    expect($m['escala_id'])->toBe($escala->id)
        ->and($m['de_usuario_id'])->toBe($c['coord']->id)
        ->and($m['para_usuario_id'])->toBe($nova->id)
        ->and($m['executada_por_id'])->toBe($nova->id)
        ->and($m['autoatribuicao'])->toBeTrue()
        ->and($m['motivo'])->toBe('falta_na_sessao')
        ->and($m['dona_antiga_funcao'])->toBe('coordenadora');
});

it('A17 flags do detalhe: dona e chefe podem transferir, outra coordenadora pode assumir, auxiliar nada', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $outra = tdOutraCoordenadora($c);

    $this->getJson("/api/v1/schedules/{$escala->id}", authEscala($c['coord']))
        ->assertOk()
        ->assertJsonPath('escala.dona_id', $c['coord']->id)
        ->assertJsonPath('escala.pode_transferir_conducao', true)
        ->assertJsonPath('escala.pode_assumir_conducao', false);

    $this->app['auth']->forgetGuards();
    $this->getJson("/api/v1/schedules/{$escala->id}", authEscala($outra))
        ->assertOk()
        ->assertJsonPath('escala.pode_transferir_conducao', false)
        ->assertJsonPath('escala.pode_assumir_conducao', true);

    $this->app['auth']->forgetGuards();
    $this->getJson("/api/v1/schedules/{$escala->id}", authEscala($c['auxi']))
        ->assertOk()
        ->assertJsonPath('escala.pode_transferir_conducao', false)
        ->assertJsonPath('escala.pode_assumir_conducao', false);
});

it('A18 sessao nao editavel zera as flags de conducao no detalhe', function () {
    $c = cenarioEscala();
    $escala = tdEscala($c);
    $c['sessao']->update(['status' => 'encerrada']);

    $this->getJson("/api/v1/schedules/{$escala->id}", authEscala($c['chefe']))
        ->assertOk()
        ->assertJsonPath('escala.pode_transferir_conducao', false);
});
