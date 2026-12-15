<?php

use App\Domain\Auditoria\Contracts\RegistrarEvento;
use App\Domain\Auditoria\Models\EventoAuditoria;
use App\Domain\Escalas\Models\Equipe;
use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use App\Domain\Escalas\Models\OfertaVagaEscala;
use App\Domain\Escalas\Models\SolicitacaoTrocaEscala;
use App\Domain\Escalas\Models\VagaEscala;
use App\Domain\Organizacao\Models\Ebi;
use App\Domain\Organizacao\Models\Igreja;
use App\Domain\Sessoes\Models\Sessao;
use Database\Seeders\PapelSeeder;
use Illuminate\Support\Str;

/**
 * Desfazer a escala (RF-07): a dona, a chefe ou o `adm_igreja` do territorio
 * removem a escala e tudo o que pende dela enquanto a sessao esta prevista ou
 * aberta. Sessao encerrada/cancelada responde 409 e nada e apagado.
 *
 * `cenarioEscala()`, `membroEscala()` e `authEscala()` vem de Helpers.php.
 */
beforeEach(fn () => $this->seed(PapelSeeder::class));

/**
 * Escala da sessao do cenario com tudo o que o desfazer remove: a dona como
 * coordenadora, uma auxiliar, uma troca pendente, uma vaga aberta e uma oferta
 * pendente. Estimativa zero para a aprovacao (A2) nao esbarrar no minimo.
 *
 * @param  array<string, mixed>  $sessao  atributos extras da sessao
 * @return array<string, mixed>
 */
function cenarioDesfazer(array $sessao = []): array
{
    $c = cenarioEscala($sessao);

    $escala = Escala::factory()->create([
        'sessao_id' => $c['sessao']->id,
        'equipe_id' => $c['equipe']->id,
        'ebi_id' => $c['ebi']->id,
        'igreja_id' => $c['igreja']->id,
        'estimativa_participantes' => 0,
        'participantes_por_auxiliar' => 4,
        'status' => Escala::STATUS_PREVISTA,
    ]);

    $coordMembro = EscalaMembro::factory()->for($escala)->create([
        'usuario_id' => $c['coord']->id,
        'funcao' => EscalaMembro::FUNCAO_COORDENADORA,
    ]);
    EscalaMembro::factory()->for($escala)->create([
        'usuario_id' => $c['auxi']->id,
        'funcao' => EscalaMembro::FUNCAO_AUXILIAR,
    ]);

    $troca = SolicitacaoTrocaEscala::factory()->create(['escala_membro_id' => $coordMembro->id]);
    $vaga = VagaEscala::factory()->create(['escala_id' => $escala->id, 'aberta_por' => $c['coord']->id]);
    $oferta = OfertaVagaEscala::factory()->create(['vaga_id' => $vaga->id]);

    return $c + compact('escala', 'troca', 'vaga', 'oferta');
}

/**
 * Contagens das linhas que o desfazer remove, para provar que nada sobrou.
 *
 * @return array{escalas: int, membros: int, trocas: int, vagas: int, ofertas: int}
 */
function linhasDaEscala(string $escalaId): array
{
    $membros = EscalaMembro::query()->where('escala_id', $escalaId)->pluck('id')->all();
    $vagas = VagaEscala::query()->where('escala_id', $escalaId)->pluck('id')->all();

    return [
        'escalas' => Escala::query()->whereKey($escalaId)->count(),
        'membros' => count($membros),
        'trocas' => SolicitacaoTrocaEscala::query()->whereIn('escala_membro_id', $membros)->count(),
        'vagas' => count($vagas),
        'ofertas' => OfertaVagaEscala::query()->whereIn('vaga_id', $vagas)->count(),
    ];
}

it('a dona desfaz a escala prevista e remove todos os dependentes', function () {
    $c = cenarioDesfazer();

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']) + [
        'Idempotency-Key' => 'desfazer-'.$c['escala']->id,
    ])->assertStatus(204);

    expect(linhasDaEscala($c['escala']->id))->toBe([
        'escalas' => 0, 'membros' => 0, 'trocas' => 0, 'vagas' => 0, 'ofertas' => 0,
    ]);
});

it('desfaz a escala aprovada e a sessao continua prevista', function () {
    $c = cenarioDesfazer();

    $this->postJson("/api/v1/schedules/{$c['escala']->id}/approve", [], authEscala($c['chefe']))->assertStatus(200);
    $this->app['auth']->forgetGuards();

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']))->assertStatus(204);

    expect(linhasDaEscala($c['escala']->id)['escalas'])->toBe(0)
        ->and($c['sessao']->refresh()->status)->toBe(Sessao::STATUS_PREVISTA);

    expect(EventoAuditoria::query()->where('acao', 'escala.desfeita')->value('metadados_minimizados')['status_anterior'] ?? null)
        ->toBe(Escala::STATUS_APROVADA);
});

it('desfaz a escala de uma sessao aberta', function () {
    $c = cenarioDesfazer(['status' => Sessao::STATUS_ABERTA]);

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']))->assertStatus(204);

    expect(linhasDaEscala($c['escala']->id)['escalas'])->toBe(0);
});

it('a sessao volta a aparecer sem escala no painel do EBI e no detalhe', function () {
    $c = cenarioDesfazer();

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']))->assertStatus(204);
    $this->app['auth']->forgetGuards();

    $resposta = $this->getJson(
        "/api/v1/ebis/{$c['ebi']->id}/schedules?inicio=2026-12-01&fim=2026-12-10",
        authEscala($c['coord']),
    )->assertOk();

    $linha = collect($resposta->json('data'))->firstWhere('sessao_id', $c['sessao']->id);

    expect($linha)->not->toBeNull()
        ->and($linha['situacao'])->toBe('sem_escala')
        ->and($linha['escala_id'])->toBeNull();

    $this->app['auth']->forgetGuards();
    $this->getJson("/api/v1/sessions/{$c['sessao']->id}", authEscala($c['coord']))
        ->assertOk()
        ->assertJsonPath('data.escala_id', null);
});

it('recria a escala com a mesma equipe depois de desfazer', function () {
    $c = cenarioDesfazer();

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']))->assertStatus(204);
    $this->app['auth']->forgetGuards();

    $this->postJson("/api/v1/sessions/{$c['sessao']->id}/schedules", [
        'equipe_id' => $c['equipe']->id,
        'estimativa_participantes' => 5,
        'membros' => [
            ['usuario_id' => $c['coord']->id, 'funcao' => 'coordenadora'],
            ['usuario_id' => $c['auxi']->id, 'funcao' => 'auxiliar'],
        ],
    ], authEscala($c['coord']))->assertStatus(201);
});

it('outra coordenadora recria a escala com a propria equipe', function () {
    $c = cenarioDesfazer();
    $coord2 = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    $equipe2 = Equipe::query()->create([
        'ebi_id' => $c['ebi']->id,
        'igreja_id' => $c['igreja']->id,
        'coordenadora_id' => $coord2->id,
        'criado_por' => $coord2->id,
    ]);

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']))->assertStatus(204);
    $this->app['auth']->forgetGuards();

    $this->postJson("/api/v1/sessions/{$c['sessao']->id}/schedules", [
        'equipe_id' => $equipe2->id,
        'estimativa_participantes' => 5,
        'membros' => [
            ['usuario_id' => $coord2->id, 'funcao' => 'coordenadora'],
            ['usuario_id' => $c['auxi']->id, 'funcao' => 'auxiliar'],
        ],
    ], authEscala($coord2))->assertStatus(201);
});

it('sessao encerrada responde 409 e nada e apagado', function () {
    $c = cenarioDesfazer(['status' => Sessao::STATUS_ENCERRADA]);
    $antes = linhasDaEscala($c['escala']->id);

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']))
        ->assertStatus(409)
        ->assertJsonPath('code', 'sessao_em_estado_invalido');

    expect(linhasDaEscala($c['escala']->id))->toBe($antes);
});

it('sessao cancelada responde 409 e nada e apagado', function () {
    $c = cenarioDesfazer(['status' => Sessao::STATUS_CANCELADA]);
    $antes = linhasDaEscala($c['escala']->id);

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']))
        ->assertStatus(409)
        ->assertJsonPath('code', 'sessao_em_estado_invalido');

    expect(linhasDaEscala($c['escala']->id))->toBe($antes);
});

it('coordenadora que nao e dona recebe 403 e nada e apagado', function () {
    $c = cenarioDesfazer();
    $coord2 = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    $antes = linhasDaEscala($c['escala']->id);

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($coord2))
        ->assertStatus(403)
        ->assertJsonPath('code', 'nao_e_dona_da_escala')
        ->assertJsonPath('dona_id', $c['coord']->id);

    expect(linhasDaEscala($c['escala']->id))->toBe($antes);
});

it('a coordenadora chefe do EBI desfaz a escala', function () {
    $c = cenarioDesfazer();

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['chefe']))->assertStatus(204);

    expect(linhasDaEscala($c['escala']->id)['escalas'])->toBe(0);
});

it('o adm_igreja do territorio desfaz a escala', function () {
    $c = cenarioDesfazer();
    $adm = membroEscala('adm_igreja', 'igreja', $c['igreja']->id);

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($adm))->assertStatus(204);

    expect(linhasDaEscala($c['escala']->id)['escalas'])->toBe(0);
});

it('papel sem escala.gerenciar recebe 403 sem_permissao', function () {
    $c = cenarioDesfazer();

    foreach ([$c['auxi'], $c['ministro']] as $ator) {
        $this->app['auth']->forgetGuards();

        $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($ator))
            ->assertStatus(403)
            ->assertJsonPath('code', 'sem_permissao');
    }

    expect(linhasDaEscala($c['escala']->id)['escalas'])->toBe(1);
});

it('chefe de outro EBI e id inexistente respondem 404', function () {
    $c = cenarioDesfazer();
    $outraIgreja = Igreja::factory()->create();
    $outroEbi = Ebi::factory()->create(['igreja_id' => $outraIgreja->id]);
    $chefeDeFora = membroEscala('coordenadora_chefe', 'ebi', $outroEbi->id);

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($chefeDeFora))
        ->assertStatus(404);

    $this->app['auth']->forgetGuards();
    $this->deleteJson('/api/v1/schedules/'.Str::ulid(), [], authEscala($c['coord']))
        ->assertStatus(404);

    expect(linhasDaEscala($c['escala']->id)['escalas'])->toBe(1);
});

it('sem autenticacao responde 401', function () {
    $c = cenarioDesfazer();

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}")->assertStatus(401);

    expect(linhasDaEscala($c['escala']->id)['escalas'])->toBe(1);
});

it('audita escala.desfeita com as contagens e sem dados pessoais', function () {
    $c = cenarioDesfazer();

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']))->assertStatus(204);

    $evento = EventoAuditoria::query()->where('acao', 'escala.desfeita')->sole();

    expect($evento->escopo)->toBe('ebi:'.$c['ebi']->id)
        ->and($evento->ator_id)->toBe($c['coord']->id)
        ->and($evento->metadados_minimizados)->toMatchArray([
            'escala_id' => (string) $c['escala']->id,
            'sessao_id' => (string) $c['sessao']->id,
            'equipe_id' => (string) $c['equipe']->id,
            'status_anterior' => Escala::STATUS_PREVISTA,
            'membros' => 2,
            'trocas_pendentes' => 1,
            'vagas_abertas' => 1,
            'ofertas_pendentes' => 1,
        ]);

    $serializado = $evento->toJson();

    $dadosPessoais = collect(['coord', 'auxi', 'chefe', 'ministro'])
        ->flatMap(fn (string $chave): array => [$c[$chave]->nome, $c[$chave]->email_normalizado])
        ->filter()
        ->values();

    expect($dadosPessoais)->not->toBeEmpty();

    foreach ($dadosPessoais as $dado) {
        expect($serializado)->not->toContain($dado);
    }
});

it('a mesma Idempotency-Key devolve 204 duas vezes e audita uma vez', function () {
    $c = cenarioDesfazer();
    $cabecalhos = authEscala($c['coord']) + ['Idempotency-Key' => 'desfazer-repetido'];

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], $cabecalhos)->assertStatus(204);
    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], $cabecalhos)->assertStatus(204);

    expect(EventoAuditoria::query()->where('acao', 'escala.desfeita')->count())->toBe(1)
        ->and(linhasDaEscala($c['escala']->id)['escalas'])->toBe(0);
});

it('o membro deixa de ver a escala desfeita', function () {
    $c = cenarioDesfazer();

    $antes = $this->getJson('/api/v1/me/schedules?inicio=2026-12-01&fim=2026-12-10', authEscala($c['auxi']))
        ->assertOk()
        ->json('data');

    expect(collect($antes)->pluck('escala_id'))->toContain((string) $c['escala']->id);

    $this->app['auth']->forgetGuards();
    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']))->assertStatus(204);

    $this->app['auth']->forgetGuards();
    $depois = $this->getJson('/api/v1/me/schedules?inicio=2026-12-01&fim=2026-12-10', authEscala($c['auxi']))
        ->assertOk()
        ->json('data');

    expect($depois)->toBe([]);

    $this->app['auth']->forgetGuards();
    $this->getJson("/api/v1/schedules/{$c['escala']->id}", authEscala($c['auxi']))->assertStatus(404);
});

it('escala sem membros desfaz com as contagens zeradas', function () {
    $c = cenarioEscala();

    $this->postJson("/api/v1/sessions/{$c['sessao']->id}/schedules", [
        'equipe_id' => $c['equipe']->id,
        'estimativa_participantes' => 0,
    ], authEscala($c['coord']))->assertStatus(201);

    $escala = Escala::query()->sole();

    $this->app['auth']->forgetGuards();
    $this->deleteJson("/api/v1/schedules/{$escala->id}", [], authEscala($c['coord']))->assertStatus(204);

    $metadados = EventoAuditoria::query()->where('acao', 'escala.desfeita')->sole()->metadados_minimizados;

    expect($metadados)->toMatchArray([
        'membros' => 0,
        'trocas_pendentes' => 0,
        'vagas_abertas' => 0,
        'ofertas_pendentes' => 0,
    ]);
});

it('nao apaga as outras escalas do EBI', function () {
    $c = cenarioDesfazer();
    $outraSessao = Sessao::factory()->create([
        'ebi_id' => $c['ebi']->id,
        'igreja_id' => $c['igreja']->id,
        'inicio_previsto' => '2026-12-12 23:00:00',
        'fim_previsto' => '2026-12-13 01:00:00',
        'status' => Sessao::STATUS_PREVISTA,
    ]);
    $outraEscala = Escala::factory()->create([
        'sessao_id' => $outraSessao->id,
        'equipe_id' => $c['equipe']->id,
        'ebi_id' => $c['ebi']->id,
        'igreja_id' => $c['igreja']->id,
    ]);
    EscalaMembro::factory()->for($outraEscala)->create(['usuario_id' => $c['auxi']->id]);

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']))->assertStatus(204);

    expect(linhasDaEscala($c['escala']->id)['escalas'])->toBe(0)
        ->and($outraEscala->fresh())->not->toBeNull()
        ->and($outraEscala->membros()->count())->toBe(1);
});

it('falha na auditoria desfaz a transacao inteira', function () {
    $c = cenarioDesfazer();
    $antes = linhasDaEscala($c['escala']->id);

    $this->mock(RegistrarEvento::class, function ($mock): void {
        $mock->shouldReceive('registrar')->andThrow(new RuntimeException('falha simulada na auditoria'));
    });

    $this->deleteJson("/api/v1/schedules/{$c['escala']->id}", [], authEscala($c['coord']))
        ->assertStatus(500);

    expect(linhasDaEscala($c['escala']->id))->toBe($antes);
});
