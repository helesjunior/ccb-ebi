<?php

use App\Domain\Identidade\Models\Papel;
use App\Domain\Identidade\Models\Usuario;
use App\Domain\Identidade\Models\VinculoAcesso;
use App\Domain\Participantes\Models\Participante;
use App\Domain\Participantes\Models\ResponsavelParticipante;
use App\Domain\Participantes\Services\GeradorMatricula;
use App\Domain\Sessoes\Models\Presenca;
use App\Domain\Sessoes\Models\Sessao;

/**
 * Super-testes do vinculo pedido pelo responsavel: enumeracao, limites,
 * territorio, contexto e escalada pela aprovacao com assumir_vinculo_id.
 */
beforeEach(function () {
    ['igreja' => $this->igreja, 'ebi' => $this->ebi] = igrejaComEbi();
    $this->responsavel = criarUsuarioComPapel('responsavel', 'central', 'c1');
    $this->coordenadora = criarUsuarioComPapel('coordenadora', 'ebi', $this->ebi->id);
    $this->crianca = participanteNaIgreja($this->igreja, [
        'matricula' => app(GeradorMatricula::class)->gerar(), 'data_nascimento' => '2016-05-10',
    ]);
});

function supAuth($usuario, string $escopo = 'papel=responsavel;escopo=central:c1'): array
{
    app('auth')->forgetGuards();

    return ['Authorization' => 'Bearer '.$usuario->createToken('t')->plainTextToken, 'X-Acting-Scope' => $escopo];
}

function supCoord(): array
{
    return supAuth(test()->coordenadora, 'papel=coordenadora;escopo=ebi:'.test()->ebi->id);
}

function supPedir(array $corpo = [], ?array $auth = null)
{
    return test()->postJson('/api/v1/me/guardian-requests', [
        'matricula' => test()->crianca->matricula,
        'data_nascimento' => '2016-05-10',
        'responsavel_nome' => 'Marta Souza',
        'tipo_relacao' => 'mae',
        ...$corpo,
    ], $auth ?? supAuth(test()->responsavel));
}

it('enumeracao: status, corpo e cabecalhos iguais com e sem correspondencia', function () {
    $semMatricula = supPedir(['matricula' => '7K2M9QXAT']);
    $dataErrada = supPedir(['data_nascimento' => '2016-05-11']);
    $acerto = supPedir();

    $forma = fn ($r) => [
        $r->status(), $r->getContent(),
        collect($r->headers->all())->except(['date', 'x-ratelimit-remaining'])->keys()->sort()->values()->all(),
    ];
    expect($forma($semMatricula))->toBe($forma($acerto))
        ->and($forma($dataErrada))->toBe($forma($acerto));
});

it('limite por matricula: variacoes com tab e quebra de linha caem na mesma chave', function () {
    $m = test()->crianca->matricula;
    foreach (["{$m}", substr($m, 0, 3)."\t".substr($m, 3), substr($m, 0, 5)."\n".substr($m, 5), ' '.strtolower($m), "{$m}-"] as $g) {
        supPedir(['matricula' => $g, 'data_nascimento' => '2015-01-01'], supAuth(criarUsuarioComPapel('responsavel', 'central', 'c1')))
            ->assertStatus(202);
    }
    supPedir([], supAuth(criarUsuarioComPapel('responsavel', 'central', 'c1')))->assertStatus(429);
    expect(ResponsavelParticipante::query()->count())->toBe(0);
});

it('limite por matricula: NBSP nao e normalizado e recebe 422, sem gastar a cota da matricula real', function () {
    $m = test()->crianca->matricula;
    for ($i = 0; $i < 6; $i++) {
        supPedir(['matricula' => substr($m, 0, 4)."\u{00A0}".substr($m, 4)], supAuth(criarUsuarioComPapel('responsavel', 'central', 'c1')))
            ->assertStatus($i < 5 ? 422 : 429);
    }
    supPedir()->assertStatus(202);
});

it('R9: chamadas recusadas (403 de contexto e 422 de corpo) consomem a cota da matricula', function () {
    $coordAuth = supCoord();
    for ($i = 0; $i < 3; $i++) {
        supPedir([], $coordAuth)->assertStatus(403);
    }
    for ($i = 0; $i < 2; $i++) {
        supPedir(['responsavel_nome' => null], supAuth(criarUsuarioComPapel('responsavel', 'central', 'c1')))->assertStatus(422);
    }

    supPedir()->assertStatus(429);
    expect(ResponsavelParticipante::query()->count())->toBe(0);
});

it('contexto: conta sem vinculo de acesso e Super Admin recebem 403 nas duas rotas', function () {
    $semPapel = Usuario::factory()->create(['email_verificado_em' => now()]);
    $admin = criarUsuarioComPapel('super_admin', 'central', 'c1');

    foreach ([supAuth($semPapel, ''), supAuth($admin, 'papel=super_admin;escopo=central:c1')] as $auth) {
        supPedir([], $auth)->assertStatus(403);
        $this->postJson('/api/v1/me/participants', [], $auth)->assertStatus(403);
    }
    expect(ResponsavelParticipante::query()->count())->toBe(0);
});

it('contexto: cabecalho de responsavel forjado por quem nao tem o papel da 403', function () {
    supPedir([], supAuth($this->coordenadora, 'papel=responsavel;escopo=central:c1'))
        ->assertStatus(403)->assertJsonPath('code', 'acting_scope_invalido');
});

it('B32+: o pedido pendente nao abre o historico de presenca nem a lista de dependentes', function () {
    supPedir()->assertStatus(202);

    $this->getJson("/api/v1/me/participants/{$this->crianca->id}/attendance", supAuth($this->responsavel))->assertForbidden();
    $this->getJson('/api/v1/me/participants', supAuth($this->responsavel))->assertExactJson(['data' => []]);
});

it('escalada: o responsavel nao decide o proprio pedido', function () {
    supPedir()->assertStatus(202);
    $p = ResponsavelParticipante::query()->sole();

    $this->patchJson("/api/v1/guardian-requests/{$p->id}", ['decisao' => 'aprovar'], supAuth($this->responsavel))
        ->assertForbidden();
    expect($p->fresh()->validacao)->toBe('pendente');
});

it('escalada: quem acumula papeis pede como responsavel e nao aprova como coordenadora, nem assumindo V0', function () {
    VinculoAcesso::query()->create([
        'usuario_id' => $this->coordenadora->id, 'papel_id' => Papel::query()->where('codigo', 'responsavel')->value('id'),
        'tipo_escopo' => 'central', 'escopo_id' => 'c1', 'inicio' => now()->toDateString(), 'fim' => null, 'status' => 'ativo',
    ]);
    $v0 = ResponsavelParticipante::factory()->aprovado()->create(['participante_id' => $this->crianca->id]);

    supPedir([], supAuth($this->coordenadora))->assertStatus(202);
    $p = ResponsavelParticipante::query()->where('usuario_id', $this->coordenadora->id)->sole();

    $this->patchJson("/api/v1/guardian-requests/{$p->id}", ['decisao' => 'aprovar', 'assumir_vinculo_id' => $v0->id], supCoord())
        ->assertForbidden()->assertJsonPath('code', 'acesso_negado');
    expect($p->fresh()->validacao)->toBe('pendente')->and($v0->fresh()->fim)->toBeNull();
});

it('escalada: coordenadora de outro EBI nao usa assumir_vinculo_id para encerrar V0 fora do territorio', function () {
    ['ebi' => $ebiB] = igrejaComEbi();
    $coordB = criarUsuarioComPapel('coordenadora', 'ebi', $ebiB->id);
    $v0 = ResponsavelParticipante::factory()->aprovado()->create(['participante_id' => $this->crianca->id]);
    supPedir()->assertStatus(202);
    $p = ResponsavelParticipante::query()->where('usuario_id', $this->responsavel->id)->sole();

    $this->patchJson("/api/v1/guardian-requests/{$p->id}", ['decisao' => 'aprovar', 'assumir_vinculo_id' => $v0->id],
        supAuth($coordB, "papel=coordenadora;escopo=ebi:{$ebiB->id}"))->assertStatus(404);
    expect($v0->fresh()->fim)->toBeNull();
});

it('assumir: o mesmo V0 nao e assumido por dois pedidos', function () {
    $v0 = ResponsavelParticipante::factory()->aprovado()->create(['participante_id' => $this->crianca->id]);
    $outro = criarUsuarioComPapel('responsavel', 'central', 'c1');
    supPedir()->assertStatus(202);
    supPedir([], supAuth($outro))->assertStatus(202);
    [$p1, $p2] = [
        ResponsavelParticipante::query()->where('usuario_id', $this->responsavel->id)->sole(),
        ResponsavelParticipante::query()->where('usuario_id', $outro->id)->sole(),
    ];

    $this->patchJson("/api/v1/guardian-requests/{$p1->id}", ['decisao' => 'aprovar', 'assumir_vinculo_id' => $v0->id], supCoord())->assertOk();
    $this->patchJson("/api/v1/guardian-requests/{$p2->id}", ['decisao' => 'aprovar', 'assumir_vinculo_id' => $v0->id], supCoord())
        ->assertStatus(422)->assertJsonPath('code', 'vinculo_assumido_invalido');
    expect($p2->fresh()->validacao)->toBe('pendente');
});

it('assumir: decidir nao confere o estado do pedido; reaprovar um vinculo ja aprovado ainda encerra V0', function () {
    $v0 = ResponsavelParticipante::factory()->aprovado()->create(['participante_id' => $this->crianca->id]);
    supPedir()->assertStatus(202);
    $p = ResponsavelParticipante::query()->where('usuario_id', $this->responsavel->id)->sole();
    $this->patchJson("/api/v1/guardian-requests/{$p->id}", ['decisao' => 'aprovar'], supCoord())->assertOk();

    $r = $this->patchJson("/api/v1/guardian-requests/{$p->id}", ['decisao' => 'aprovar', 'assumir_vinculo_id' => $v0->id], supCoord());

    expect($r->status())->toBe(200)->and($v0->fresh()->fim)->not->toBeNull();
});

it('assumir: pedido recusado volta a aprovado quando aprovado com assumir_vinculo_id', function () {
    $v0 = ResponsavelParticipante::factory()->aprovado()->create(['participante_id' => $this->crianca->id]);
    supPedir()->assertStatus(202);
    $p = ResponsavelParticipante::query()->where('usuario_id', $this->responsavel->id)->sole();
    $this->patchJson("/api/v1/guardian-requests/{$p->id}", ['decisao' => 'recusar'], supCoord())->assertOk();

    $r = $this->patchJson("/api/v1/guardian-requests/{$p->id}", ['decisao' => 'aprovar', 'assumir_vinculo_id' => $v0->id], supCoord());

    expect($r->status())->toBe(200)->and($p->fresh()->validacao)->toBe('aprovada')->and($v0->fresh()->fim)->not->toBeNull();
});

it('territorio: presenca estornada nao liga a crianca sem igreja', function () {
    $crianca = Participante::factory()->create(['igreja_referencia_id' => null]);
    $sessao = Sessao::factory()->create(['ebi_id' => $this->ebi->id, 'igreja_id' => $this->igreja->id]);
    Presenca::factory()->create([
        'sessao_id' => $sessao->id, 'participante_id' => $crianca->id,
        'registrado_por' => $this->coordenadora->id, 'status' => Presenca::STATUS_ESTORNADA,
    ]);
    $pedido = ResponsavelParticipante::factory()->create(['participante_id' => $crianca->id]);

    $ids = collect($this->getJson('/api/v1/guardian-requests?finalidade=t', supCoord())->assertOk()->json('data'))->pluck('id');
    expect($ids)->not->toContain($pedido->id);
    $this->patchJson("/api/v1/guardian-requests/{$pedido->id}", ['decisao' => 'aprovar'], supCoord())->assertStatus(404);
});

it('territorio: o filtro participante_id nao abre vinculos fora do territorio', function () {
    ['igreja' => $igrejaB] = igrejaComEbi();
    $alheia = participanteNaIgreja($igrejaB);
    ResponsavelParticipante::factory()->aprovado()->create(['participante_id' => $alheia->id]);

    $this->getJson("/api/v1/guardian-requests?validacao=todos&participante_id={$alheia->id}&finalidade=t", supCoord())
        ->assertOk()->assertExactJson(['data' => []]);
    $this->getJson("/api/v1/guardian-requests?validacao=todos&participante_id={$alheia->id}&finalidade=t", supAuth($this->responsavel))
        ->assertOk()->assertExactJson(['data' => []]);
});

it('R1: duas linhas pendentes da mesma conta (resultado da corrida) aprovadas viram dependente repetido', function () {
    $dados = ['participante_id' => $this->crianca->id, 'usuario_id' => $this->responsavel->id, 'solicitado_como' => 'responsavel'];
    $p1 = ResponsavelParticipante::factory()->create($dados);
    $p2 = ResponsavelParticipante::factory()->create($dados);

    $this->patchJson("/api/v1/guardian-requests/{$p1->id}", ['decisao' => 'aprovar'], supCoord())->assertOk();
    $this->patchJson("/api/v1/guardian-requests/{$p2->id}", ['decisao' => 'aprovar'], supCoord())->assertOk();

    $ids = collect($this->getJson('/api/v1/me/participants', supAuth($this->responsavel))->assertOk()->json('data'))->pluck('id');
    expect($ids->all())->toBe([$this->crianca->id, $this->crianca->id]);

    $this->patchJson("/api/v1/guardian-requests/{$p1->id}", ['decisao' => 'revogar'], supCoord())->assertOk();
    $ids = collect($this->getJson('/api/v1/me/participants', supAuth($this->responsavel))->assertOk()->json('data'))->pluck('id');
    expect($ids->all())->toBe([$this->crianca->id]);
});

it('idempotencia: repetir a mesma chave com outra matricula devolve a resposta gravada e nao cria nada', function () {
    $auth = [...supAuth($this->responsavel), 'Idempotency-Key' => 'k-super-1'];
    $primeira = supPedir(['matricula' => '7K2M9QXAT'], $auth)->assertStatus(202);
    for ($i = 0; $i < 12; $i++) {
        $r = supPedir([], $auth);
        expect($r->status())->toBeIn([202, 429]);
        if ($r->status() === 202) {
            expect($r->getContent())->toBe($primeira->getContent());
        }
    }
    expect(ResponsavelParticipante::query()->count())->toBe(0);
});

it('legado: quem registrou a crianca como coordenadora recebe 409 ao pedir como responsavel', function () {
    VinculoAcesso::query()->create([
        'usuario_id' => $this->coordenadora->id, 'papel_id' => Papel::query()->where('codigo', 'responsavel')->value('id'),
        'tipo_escopo' => 'central', 'escopo_id' => 'c1', 'inicio' => now()->toDateString(), 'fim' => null, 'status' => 'ativo',
    ]);
    ResponsavelParticipante::factory()->create([
        'participante_id' => $this->crianca->id, 'usuario_id' => $this->coordenadora->id, 'solicitado_como' => 'coordenadora',
    ]);

    supPedir([], supAuth($this->coordenadora))->assertStatus(409)->assertJsonPath('code', 'pedido_em_aberto');
});
