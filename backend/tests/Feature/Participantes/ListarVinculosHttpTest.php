<?php

use App\Domain\Auditoria\Models\EventoAuditoria;
use App\Domain\Participantes\Models\Participante;
use App\Domain\Participantes\Models\ResponsavelParticipante;
use App\Domain\Sessoes\Models\Presenca;
use App\Domain\Sessoes\Models\Sessao;

beforeEach(function () {
    ['igreja' => $this->igreja, 'ebi' => $this->ebi] = igrejaComEbi();
    $this->coordenadora = criarUsuarioComPapel('coordenadora', 'ebi', $this->ebi->id);
    $this->auth = [
        'Authorization' => 'Bearer '.$this->coordenadora->createToken('t')->plainTextToken,
        'X-Acting-Scope' => "papel=coordenadora;escopo=ebi:{$this->ebi->id}",
    ];
    $this->responsavel = criarUsuarioComPapel('responsavel', 'central', 'c1');
    $this->authResp = ['Authorization' => 'Bearer '.$this->responsavel->createToken('t')->plainTextToken];
});

it('devolve os pedidos do territorio com nome e matricula do participante', function () {
    $p = participanteNaIgreja($this->igreja, ['nome' => 'Ana Clara']);
    $vinculo = ResponsavelParticipante::factory()->create([
        'participante_id' => $p->id, 'nome' => 'Mae da Ana', 'validacao' => 'pendente',
    ]);

    $this->getJson('/api/v1/guardian-requests?finalidade=triage', $this->auth)
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $vinculo->id)
        ->assertJsonPath('data.0.participante.nome', 'Ana Clara')
        ->assertJsonPath('data.0.participante.matricula', $p->matricula);
});

it('exige finalidade declarada', function () {
    $this->getJson('/api/v1/guardian-requests', $this->auth)->assertStatus(422);
});

it('responsavel ve apenas os proprios pedidos', function () {
    $p = participanteNaIgreja($this->igreja);
    $meu = ResponsavelParticipante::factory()->create([
        'participante_id' => $p->id, 'usuario_id' => $this->responsavel->id,
    ]);
    ResponsavelParticipante::factory()->create(['participante_id' => $p->id]);

    $this->getJson('/api/v1/guardian-requests?validacao=todos&finalidade=acompanhar', $this->authResp)
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $meu->id);
});

it('aceita o filtro de validacao', function () {
    $p = participanteNaIgreja($this->igreja);
    ResponsavelParticipante::factory()->create(['participante_id' => $p->id, 'validacao' => 'pendente']);
    $aprovado = ResponsavelParticipante::factory()->aprovado()->create(['participante_id' => $p->id]);

    $this->getJson('/api/v1/guardian-requests?validacao=aprovada&finalidade=triage', $this->auth)
        ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $aprovado->id);
});

it('rejeita validacao desconhecida', function () {
    $this->getJson('/api/v1/guardian-requests?validacao=xpto&finalidade=triage', $this->auth)
        ->assertStatus(422);
});

it('registra na auditoria a finalidade da listagem', function () {
    $this->getJson('/api/v1/guardian-requests?finalidade=triagem_vinculo', $this->auth)->assertOk();

    $evento = EventoAuditoria::query()->where('acao', 'vinculo.listado')->first();

    expect($evento)->not->toBeNull()
        ->and($evento->motivo)->toBe('triagem_vinculo')
        ->and($evento->ator_id)->toBe($this->coordenadora->id);
});

it('devolve colecao vazia quando nao ha vinculos visiveis', function () {
    $this->getJson('/api/v1/guardian-requests?finalidade=triagem_vinculo', $this->auth)
        ->assertOk()
        ->assertExactJson(['data' => []]);
});

it('nao lista vinculo encerrado como pendente', function () {
    $p = participanteNaIgreja($this->igreja);
    ResponsavelParticipante::factory()->create([
        'participante_id' => $p->id, 'validacao' => 'pendente',
    ]);
    $encerrado = ResponsavelParticipante::factory()->create([
        'participante_id' => $p->id, 'validacao' => 'pendente', 'fim' => now()->toDateString(),
    ]);

    $ids = collect($this->getJson('/api/v1/guardian-requests?finalidade=triage', $this->auth)
        ->assertOk()->json('data'))->pluck('id')->all();

    expect($ids)->not->toContain($encerrado->id)->and($ids)->toHaveCount(1);
});

/** Cabecalhos do ator, limpando o guard entre chamadas no mesmo teste. */
function vinculosComo($usuario, string $papel, string $escopo): array
{
    app('auth')->forgetGuards();

    return [
        'Authorization' => 'Bearer '.$usuario->createToken('t')->plainTextToken,
        'X-Acting-Scope' => "papel={$papel};escopo={$escopo}",
    ];
}

function vinculosPresencaValida(Participante $p, $igreja, $ebi): void
{
    $sessao = Sessao::factory()->create(['ebi_id' => $ebi->id, 'igreja_id' => $igreja->id]);
    Presenca::factory()->create([
        'sessao_id' => $sessao->id, 'participante_id' => $p->id,
        'registrado_por' => test()->coordenadora->id, 'status' => Presenca::STATUS_VALIDA,
    ]);
}

function vinculosIds(array $auth): array
{
    return collect(test()->getJson('/api/v1/guardian-requests?finalidade=triage', $auth)->assertOk()->json('data'))
        ->pluck('id')->all();
}

it('B17: sem igreja, decide a coordenacao do EBI da presenca valida', function () {
    ['igreja' => $igrejaB, 'ebi' => $ebiB] = igrejaComEbi();
    $coordB = criarUsuarioComPapel('coordenadora', 'ebi', $ebiB->id);
    $crianca = Participante::factory()->create(['igreja_referencia_id' => null]);
    vinculosPresencaValida($crianca, $this->igreja, $this->ebi);
    $pedido = ResponsavelParticipante::factory()->create(['participante_id' => $crianca->id]);

    $authB = vinculosComo($coordB, 'coordenadora', "ebi:{$ebiB->id}");
    expect(vinculosIds($authB))->not->toContain($pedido->id);
    $this->patchJson("/api/v1/guardian-requests/{$pedido->id}", ['decisao' => 'aprovar'], $authB)->assertStatus(404);

    $authA = vinculosComo($this->coordenadora, 'coordenadora', "ebi:{$this->ebi->id}");
    expect(vinculosIds($authA))->toContain($pedido->id);
    $this->patchJson("/api/v1/guardian-requests/{$pedido->id}", ['decisao' => 'aprovar'], $authA)->assertOk();
});

it('B18: com igreja, so a igreja conta, nao a presenca em outro EBI', function () {
    ['igreja' => $igrejaB, 'ebi' => $ebiB] = igrejaComEbi();
    $coordB = criarUsuarioComPapel('coordenadora', 'ebi', $ebiB->id);
    $crianca = participanteNaIgreja($this->igreja);
    vinculosPresencaValida($crianca, $igrejaB, $ebiB);
    $pedido = ResponsavelParticipante::factory()->create(['participante_id' => $crianca->id]);

    $authB = vinculosComo($coordB, 'coordenadora', "ebi:{$ebiB->id}");
    expect(vinculosIds($authB))->not->toContain($pedido->id);
    $this->patchJson("/api/v1/guardian-requests/{$pedido->id}", ['decisao' => 'aprovar'], $authB)->assertStatus(404);

    $authA = vinculosComo($this->coordenadora, 'coordenadora', "ebi:{$this->ebi->id}");
    $this->patchJson("/api/v1/guardian-requests/{$pedido->id}", ['decisao' => 'aprovar'], $authA)->assertOk();
});

it('B19: quando a crianca ganha igreja, o territorio passa a ser o dela', function () {
    ['igreja' => $igrejaB, 'ebi' => $ebiB] = igrejaComEbi();
    $coordB = criarUsuarioComPapel('coordenadora', 'ebi', $ebiB->id);
    $crianca = Participante::factory()->create(['igreja_referencia_id' => null]);
    vinculosPresencaValida($crianca, $this->igreja, $this->ebi);
    $pedido = ResponsavelParticipante::factory()->create(['participante_id' => $crianca->id]);

    $crianca->update(['igreja_referencia_id' => $igrejaB->id]);

    $authA = vinculosComo($this->coordenadora, 'coordenadora', "ebi:{$this->ebi->id}");
    expect(vinculosIds($authA))->not->toContain($pedido->id);

    $authB = vinculosComo($coordB, 'coordenadora', "ebi:{$ebiB->id}");
    expect(vinculosIds($authB))->toContain($pedido->id);
    $this->patchJson("/api/v1/guardian-requests/{$pedido->id}", ['decisao' => 'aprovar'], $authB)->assertOk();
});

it('B25: filtra os vinculos por participante_id', function () {
    $crianca = participanteNaIgreja($this->igreja);
    $dela = ResponsavelParticipante::factory()->aprovado()->create(['participante_id' => $crianca->id]);
    ResponsavelParticipante::factory()->aprovado()->create(['participante_id' => participanteNaIgreja($this->igreja)->id]);

    $this->getJson("/api/v1/guardian-requests?validacao=aprovada&participante_id={$crianca->id}&finalidade=triage", $this->auth)
        ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $dela->id);
});

it('B33: sem igreja e sem presenca, so o Super Admin ve e decide', function () {
    ['ebi' => $ebiB] = igrejaComEbi();
    $coordB = criarUsuarioComPapel('coordenadora', 'ebi', $ebiB->id);
    $admin = criarUsuarioComPapel('super_admin', 'central', 'c1');
    $crianca = Participante::factory()->create(['igreja_referencia_id' => null]);
    $pedido = ResponsavelParticipante::factory()->create(['participante_id' => $crianca->id]);

    foreach ([[$this->coordenadora, $this->ebi], [$coordB, $ebiB]] as [$coord, $ebi]) {
        $auth = vinculosComo($coord, 'coordenadora', "ebi:{$ebi->id}");
        expect(vinculosIds($auth))->not->toContain($pedido->id);
        $this->patchJson("/api/v1/guardian-requests/{$pedido->id}", ['decisao' => 'aprovar'], $auth)->assertStatus(404);
    }

    $authAdmin = vinculosComo($admin, 'super_admin', 'central:c1');
    expect(vinculosIds($authAdmin))->toContain($pedido->id);
    $this->patchJson("/api/v1/guardian-requests/{$pedido->id}", ['decisao' => 'aprovar'], $authAdmin)->assertOk();
});

it('B34: sem igreja com presenca em dois EBIs, os dois veem e o primeiro decide', function () {
    ['igreja' => $igrejaB, 'ebi' => $ebiB] = igrejaComEbi();
    $coordB = criarUsuarioComPapel('coordenadora', 'ebi', $ebiB->id);
    $crianca = Participante::factory()->create(['igreja_referencia_id' => null]);
    vinculosPresencaValida($crianca, $this->igreja, $this->ebi);
    vinculosPresencaValida($crianca, $igrejaB, $ebiB);
    $pedido = ResponsavelParticipante::factory()->create(['participante_id' => $crianca->id]);

    expect(vinculosIds(vinculosComo($coordB, 'coordenadora', "ebi:{$ebiB->id}")))->toContain($pedido->id);

    $authA = vinculosComo($this->coordenadora, 'coordenadora', "ebi:{$this->ebi->id}");
    expect(vinculosIds($authA))->toContain($pedido->id);
    $this->patchJson("/api/v1/guardian-requests/{$pedido->id}", ['decisao' => 'aprovar'], $authA)->assertOk();
});
