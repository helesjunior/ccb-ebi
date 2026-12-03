<?php

use App\Domain\Auditoria\Models\EventoAuditoria;
use App\Domain\Organizacao\Models\Ebi;
use App\Domain\Participantes\Contracts\GerirVinculoResponsavel;
use App\Domain\Participantes\Models\Participante;
use App\Domain\Participantes\Models\ResponsavelParticipante;
use App\Domain\Participantes\Services\GeradorMatricula;

/** RF-02, RF-03: `POST /me/participants` (cadastro da crianca com pedido). */
beforeEach(function () {
    ['igreja' => $this->igreja, 'ebi' => $this->ebi] = igrejaComEbi();
    $this->responsavel = criarUsuarioComPapel('responsavel', 'central', 'c1');
});

function dependenteAuth($usuario, string $escopo = 'papel=responsavel;escopo=central:c1'): array
{
    app('auth')->forgetGuards();

    return ['Authorization' => 'Bearer '.$usuario->createToken('t')->plainTextToken, 'X-Acting-Scope' => $escopo];
}

function dependenteCorpo(array $corpo = []): array
{
    return [
        'nome' => 'Ana Souza',
        'data_nascimento' => '2016-05-10',
        'ebi_id' => test()->ebi->id,
        'responsavel_nome' => 'Marta Souza',
        'tipo_relacao' => 'mae',
        ...$corpo,
    ];
}

function cadastrarDependente(array $corpo = [], ?array $auth = null)
{
    return test()->postJson('/api/v1/me/participants', dependenteCorpo($corpo), $auth ?? dependenteAuth(test()->responsavel));
}

it('B15: cadastra a crianca na igreja do EBI e abre o pedido pendente', function () {
    $r = cadastrarDependente()->assertCreated();

    expect(app(GeradorMatricula::class)->valida($r->json('participante.matricula')))->toBeTrue()
        ->and($r->json('participante.igreja_referencia_id'))->toBe($this->igreja->id)
        ->and($r->json('vinculo.validacao'))->toBe('pendente')
        ->and($r->json('vinculo.solicitado_como'))->toBe('responsavel')
        ->and($r->json('vinculo.usuario_id'))->toBe($this->responsavel->id);

    foreach (['participante.cadastrado', 'vinculo.solicitado'] as $acao) {
        expect(EventoAuditoria::query()->where('acao', $acao)->sole()->escopo)->toBe("ebi:{$this->ebi->id}");
    }
});

it('B16: dados invalidos dao 422 e nada e gravado', function (array $corpo) {
    cadastrarDependente($corpo)->assertStatus(422);

    expect(Participante::query()->count())->toBe(0)
        ->and(ResponsavelParticipante::query()->count())->toBe(0);
})->with([
    'sem nome' => [['nome' => null]],
    'sem data' => [['data_nascimento' => null]],
    'sem ebi' => [['ebi_id' => null]],
    'sem responsavel_nome' => [['responsavel_nome' => null]],
    'sem tipo_relacao' => [['tipo_relacao' => null]],
    'ebi inexistente' => [['ebi_id' => '01JD0000000000000000000000']],
    'data futura' => [['data_nascimento' => now()->addDay()->toDateString()]],
]);

it('B16: EBI inativo da 422', function () {
    $inativo = Ebi::factory()->create(['status' => 'inativo']);

    cadastrarDependente(['ebi_id' => $inativo->id])->assertStatus(422);
    expect(Participante::query()->count())->toBe(0);
});

it('B13: o contador por conta e unico nas duas rotas', function () {
    $gerador = app(GeradorMatricula::class);
    for ($i = 0; $i < 6; $i++) {
        $this->postJson('/api/v1/me/guardian-requests', [
            'matricula' => $gerador->gerar(), 'data_nascimento' => '2016-05-10',
            'responsavel_nome' => 'Marta', 'tipo_relacao' => 'mae',
        ], dependenteAuth($this->responsavel))->assertStatus(202);
    }
    for ($i = 0; $i < 4; $i++) {
        cadastrarDependente(['nome' => "Crianca {$i}"])->assertCreated();
    }

    $antes = Participante::query()->count();
    cadastrarDependente()->assertStatus(429);
    expect(Participante::query()->count())->toBe($antes);
});

it('B20: a coordenadora recebe 403 com corpo valido ou vazio', function () {
    $coord = criarUsuarioComPapel('coordenadora', 'ebi', $this->ebi->id);
    $escopo = "papel=coordenadora;escopo=ebi:{$this->ebi->id}";

    cadastrarDependente([], dependenteAuth($coord, $escopo))->assertStatus(403)->assertJsonPath('code', 'acesso_negado');
    $this->postJson('/api/v1/me/participants', [], dependenteAuth($coord, $escopo))
        ->assertStatus(403)->assertJsonPath('code', 'acesso_negado');

    expect(Participante::query()->count())->toBe(0);
});

it('B21: a coordenadora continua cadastrando por POST /participants, sem vinculo', function () {
    $coord = criarUsuarioComPapel('coordenadora', 'ebi', $this->ebi->id);

    $this->postJson('/api/v1/participants', ['nome' => 'Ana', 'data_nascimento' => '2016-05-10'],
        dependenteAuth($coord, "papel=coordenadora;escopo=ebi:{$this->ebi->id}"))->assertCreated();

    expect(ResponsavelParticipante::query()->count())->toBe(0);
});

it('B31: falha no pedido desfaz o cadastro', function () {
    $this->mock(GerirVinculoResponsavel::class, fn ($m) => $m->shouldReceive('solicitar')->andThrow(new RuntimeException('falha')));

    cadastrarDependente()->assertStatus(500);

    expect(Participante::query()->count())->toBe(0)
        ->and(ResponsavelParticipante::query()->count())->toBe(0);
});
