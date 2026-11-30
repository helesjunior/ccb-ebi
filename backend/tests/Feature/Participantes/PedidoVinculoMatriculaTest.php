<?php

use App\Domain\Auditoria\Models\EventoAuditoria;
use App\Domain\Identidade\Models\Papel;
use App\Domain\Identidade\Models\VinculoAcesso;
use App\Domain\Organizacao\Models\Ebi;
use App\Domain\Participantes\Models\Participante;
use App\Domain\Participantes\Models\ResponsavelParticipante;
use App\Domain\Participantes\Services\GeradorMatricula;

/** RF-03: `POST /me/guardian-requests` (pedido pela matricula e data). */
beforeEach(function () {
    ['igreja' => $this->igreja, 'ebi' => $this->ebi] = igrejaComEbi();
    $this->responsavel = criarUsuarioComPapel('responsavel', 'central', 'c1');
    $this->crianca = participanteNaIgreja($this->igreja, [
        'matricula' => app(GeradorMatricula::class)->gerar(), 'data_nascimento' => '2016-05-10',
    ]);
});

function pedidoAuth($usuario, string $escopo = 'papel=responsavel;escopo=central:c1'): array
{
    app('auth')->forgetGuards();

    return ['Authorization' => 'Bearer '.$usuario->createToken('t')->plainTextToken, 'X-Acting-Scope' => $escopo];
}

function pedirVinculo(array $corpo = [], $usuario = null)
{
    return test()->postJson('/api/v1/me/guardian-requests', [
        'matricula' => test()->crianca->matricula,
        'data_nascimento' => '2016-05-10',
        'responsavel_nome' => 'Marta Souza',
        'tipo_relacao' => 'mae',
        ...$corpo,
    ], pedidoAuth($usuario ?? test()->responsavel));
}

function vinculosDaCrianca(): int
{
    return ResponsavelParticipante::query()->where('participante_id', test()->crianca->id)->count();
}

it('B1: com correspondencia cria pedido pendente e responde 202', function () {
    pedirVinculo()->assertStatus(202)->assertExactJson(['status' => 'enviado']);

    $vinculo = ResponsavelParticipante::query()->where('participante_id', $this->crianca->id)->sole();
    expect($vinculo->usuario_id)->toBe($this->responsavel->id)
        ->and($vinculo->validacao)->toBe('pendente')
        ->and($vinculo->solicitado_como)->toBe('responsavel')
        ->and($vinculo->tipo_relacao)->toBe('mae');
    expect(EventoAuditoria::query()->where('acao', 'vinculo.solicitado')->sole()->escopo)->toBe("ebi:{$this->ebi->id}");

    $this->getJson('/api/v1/me/participants', pedidoAuth($this->responsavel))->assertOk()->assertExactJson(['data' => []]);
});

it('B2: o pedido aparece para o responsavel com nome e matricula', function () {
    pedirVinculo()->assertStatus(202);

    $this->getJson('/api/v1/guardian-requests?finalidade=x', pedidoAuth($this->responsavel))
        ->assertOk()
        ->assertJsonPath('data.0.participante.nome', $this->crianca->nome)
        ->assertJsonPath('data.0.participante.matricula', $this->crianca->matricula);
});

it('B3: sem correspondencia a resposta e identica e a auditoria nao guarda o alvo', function () {
    $outra = participanteNaIgreja($this->igreja, ['matricula' => app(GeradorMatricula::class)->gerar(), 'data_nascimento' => '2016-05-10']);
    $com = pedirVinculo(['matricula' => $outra->matricula])->assertStatus(202)->getContent();

    $semMatricula = pedirVinculo(['matricula' => '7K2M9QXAT'])->assertStatus(202)->getContent();
    $dataErrada = pedirVinculo(['data_nascimento' => '2016-05-11'])->assertStatus(202)->getContent();

    expect($semMatricula)->toBe($com)->and($dataErrada)->toBe($com)
        ->and(ResponsavelParticipante::query()->count())->toBe(1)
        ->and(vinculosDaCrianca())->toBe(0);

    $eventos = EventoAuditoria::query()->where('acao', 'vinculo.pedido_sem_correspondencia')->get();
    expect($eventos)->toHaveCount(2);
    foreach ($eventos as $evento) {
        expect($evento->metadados_minimizados)->toBe([])
            ->and(json_encode($evento->toArray()))->not->toContain($this->crianca->matricula)
            ->and(json_encode($evento->toArray()))->not->toContain('7K2M9QXAT');
    }
});

it('B4: matricula invalida e tipos errados dao 422 sem auditoria', function () {
    foreach (['ABC', '7K2M9QXA0', '7K2M9QXAU'] as $m) {
        pedirVinculo(['matricula' => $m])->assertStatus(422)->assertJsonPath('code', 'matricula_invalida');
    }
    foreach ([['x'], 123, str_repeat('A', 33)] as $m) {
        pedirVinculo(['matricula' => $m])->assertStatus(422)->assertJsonPath('code', 'validation_failed');
    }

    expect(EventoAuditoria::query()->whereIn('acao', ['vinculo.solicitado', 'vinculo.pedido_sem_correspondencia'])->count())->toBe(0);
});

it('B5: normaliza minusculas e hifen', function () {
    $m = $this->crianca->matricula;
    pedirVinculo(['matricula' => strtolower(substr($m, 0, 4).'-'.substr($m, 4))])->assertStatus(202);

    expect(vinculosDaCrianca())->toBe(1);
});

it('B6: crianca nao ativa conta como sem correspondencia', function () {
    $this->crianca->update(['status' => 'mesclado']);

    pedirVinculo()->assertStatus(202);
    expect(vinculosDaCrianca())->toBe(0);
});

it('B7: pedido em aberto da 409', function (string $validacao) {
    pedirVinculo()->assertStatus(202);
    ResponsavelParticipante::query()->update(['validacao' => $validacao]);

    pedirVinculo()->assertStatus(409)->assertJsonPath('code', 'pedido_em_aberto');
    expect(vinculosDaCrianca())->toBe(1);
})->with(['pendente', 'aguardando_documento']);

it('B8: vinculo aprovado e vigente da 409', function () {
    pedirVinculo()->assertStatus(202);
    ResponsavelParticipante::query()->update(['validacao' => 'aprovada']);

    pedirVinculo()->assertStatus(409)->assertJsonPath('code', 'vinculo_ja_aprovado');
});

it('B9: depois de recusado pode pedir de novo', function () {
    pedirVinculo()->assertStatus(202);
    ResponsavelParticipante::query()->update(['validacao' => 'recusada']);

    pedirVinculo()->assertStatus(202);
    expect(ResponsavelParticipante::query()->where('validacao', 'pendente')->count())->toBe(1)
        ->and(vinculosDaCrianca())->toBe(2);
});

it('B12: a 11a chamada da conta na hora e 429 e nao cria vinculo', function () {
    $gerador = app(GeradorMatricula::class);
    for ($i = 0; $i < 10; $i++) {
        $corpo = match ($i % 3) {
            0 => ['matricula' => participanteNaIgreja($this->igreja, ['matricula' => $gerador->gerar(), 'data_nascimento' => '2016-05-10'])->matricula],
            1 => ['matricula' => $gerador->gerar()],
            default => ['matricula' => 'ABC'.$i],
        };
        expect(pedirVinculo($corpo)->status())->not->toBe(429);
    }

    $antes = ResponsavelParticipante::query()->count();
    pedirVinculo()->assertStatus(429)->assertHeader('Retry-After');
    expect(ResponsavelParticipante::query()->count())->toBe($antes)
        ->and(vinculosDaCrianca())->toBe(0);
});

it('B14: o limite e por conta', function () {
    $gerador = app(GeradorMatricula::class);
    for ($i = 0; $i < 10; $i++) {
        pedirVinculo(['matricula' => $gerador->gerar()]);
    }
    pedirVinculo(['matricula' => $gerador->gerar()])->assertStatus(429);

    pedirVinculo([], criarUsuarioComPapel('responsavel', 'central', 'c1'))->assertStatus(202);
});

it('B20: a coordenadora recebe 403 com corpo valido ou vazio', function () {
    $coord = criarUsuarioComPapel('coordenadora', 'ebi', $this->ebi->id);
    $escopo = "papel=coordenadora;escopo=ebi:{$this->ebi->id}";

    $this->postJson('/api/v1/me/guardian-requests', [
        'matricula' => $this->crianca->matricula, 'data_nascimento' => '2016-05-10',
        'responsavel_nome' => 'X', 'tipo_relacao' => 'mae',
    ], pedidoAuth($coord, $escopo))->assertStatus(403)->assertJsonPath('code', 'acesso_negado');
    $this->postJson('/api/v1/me/guardian-requests', [], pedidoAuth($coord, $escopo))
        ->assertStatus(403)->assertJsonPath('code', 'acesso_negado');

    expect(vinculosDaCrianca())->toBe(0);
});

it('B27: /me/ebis do responsavel lista todas as EBIs ativas', function () {
    $inativo = Ebi::factory()->create(['status' => 'inativo']);
    ['ebi' => $outro] = igrejaComEbi();

    foreach ([[$this->responsavel, 'papel=responsavel;escopo=central:c1'],
        [criarUsuarioComPapel('responsavel', 'ebi', $this->ebi->id), "papel=responsavel;escopo=ebi:{$this->ebi->id}"]] as [$u, $escopo]) {
        $ids = collect($this->getJson('/api/v1/me/ebis', pedidoAuth($u, $escopo))->assertOk()->json('data'))->pluck('id');
        expect($ids->all())->toContain($this->ebi->id, $outro->id)->not->toContain($inativo->id);
    }
});

it('B28: quem acumula papeis pede so com o contexto de responsavel', function () {
    VinculoAcesso::query()->create([
        'usuario_id' => $this->responsavel->id,
        'papel_id' => Papel::query()->where('codigo', 'coordenadora')->value('id'),
        'tipo_escopo' => 'ebi',
        'escopo_id' => $this->ebi->id,
        'inicio' => now()->toDateString(),
        'fim' => null,
        'status' => 'ativo',
    ]);

    pedirVinculo()->assertStatus(202);

    $this->postJson('/api/v1/me/guardian-requests', [
        'matricula' => $this->crianca->matricula, 'data_nascimento' => '2016-05-10',
        'responsavel_nome' => 'X', 'tipo_relacao' => 'mae',
    ], pedidoAuth($this->responsavel, "papel=coordenadora;escopo=ebi:{$this->ebi->id}"))
        ->assertStatus(403)->assertJsonPath('code', 'acesso_negado');
});

it('B32: o pedido pendente nao abre GET /participants/{id}', function () {
    pedirVinculo()->assertStatus(202);

    $this->getJson("/api/v1/participants/{$this->crianca->id}?finalidade=atendimento", pedidoAuth($this->responsavel))
        ->assertForbidden();
});

function novaContaResponsavel()
{
    return criarUsuarioComPapel('responsavel', 'central', 'c1');
}

it('B29: a 6a tentativa na mesma matricula e 429 qualquer que seja a conta', function () {
    for ($i = 0; $i < 5; $i++) {
        pedirVinculo(['data_nascimento' => '2015-01-0'.($i + 1)], novaContaResponsavel())->assertStatus(202);
    }

    pedirVinculo([], novaContaResponsavel())->assertStatus(429);
    expect(vinculosDaCrianca())->toBe(0);

    pedirVinculo(['matricula' => app(GeradorMatricula::class)->gerar()], novaContaResponsavel())->assertStatus(202);
});

it('B30: a chave usa a matricula normalizada e array nao entra no limite', function () {
    $m = $this->crianca->matricula;
    $grafias = [$m, strtolower($m), substr($m, 0, 4).'-'.substr($m, 4), substr($m, 0, 4).' '.substr($m, 4), strtolower(substr($m, 0, 3).'-'.substr($m, 3))];
    foreach ($grafias as $g) {
        pedirVinculo(['matricula' => $g, 'data_nascimento' => '2015-01-01'], novaContaResponsavel())->assertStatus(202);
    }
    pedirVinculo([], novaContaResponsavel())->assertStatus(429);

    for ($i = 0; $i < 6; $i++) {
        pedirVinculo(['matricula' => ['x']], novaContaResponsavel())->assertStatus(422)->assertJsonPath('code', 'validation_failed');
    }
});