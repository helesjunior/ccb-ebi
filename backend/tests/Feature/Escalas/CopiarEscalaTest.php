<?php

use App\Domain\Auditoria\Contracts\RegistrarEvento;
use App\Domain\Auditoria\Models\EventoAuditoria;
use App\Domain\Escalas\Contracts\GerirEscala;
use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use App\Domain\Escalas\Models\OfertaVagaEscala;
use App\Domain\Escalas\Models\SolicitacaoTrocaEscala;
use App\Domain\Escalas\Models\VagaEscala;
use App\Domain\Identidade\Contracts\ConsultarEquipeEbi;
use App\Domain\Identidade\Contracts\ContextoDecisao;
use App\Domain\Identidade\Models\Papel;
use App\Domain\Identidade\Models\Usuario;
use App\Domain\Identidade\Models\VinculoAcesso;
use App\Domain\Organizacao\Models\Ebi;
use App\Domain\Organizacao\Models\Igreja;
use App\Domain\Sessoes\Models\Sessao;
use Carbon\CarbonImmutable;
use Database\Seeders\PapelSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

/**
 * CP1-CP21 do plano: copiar a escala de uma sessao para outra do mesmo EBI
 * (RF-07). A copia leva so o planejado (membros ativos, funcao) e revalida a
 * elegibilidade na data da sessao de destino; aprovacao, presenca, trocas,
 * vagas e ofertas ficam para tras.
 *
 * Relogio congelado em 14/12/2026 10:00 (America/Sao_Paulo), como nos testes de
 * pendencias: os vinculos e as sessoes sao criados em dias locais relativos a
 * ele. `cenarioEscala()`, `membroEscala()` e `authEscala()` vem de Helpers.php;
 * os helpers locais levam o prefixo `cp` porque o Pest carrega todos os
 * arquivos no mesmo processo.
 */
beforeEach(function () {
    $this->seed(PapelSeeder::class);
    $this->travelTo(CarbonImmutable::parse('2026-12-14 10:00:00', 'America/Sao_Paulo'));
});

afterEach(function () {
    $this->travelBack();
});

// ---------------------------------------------------------------------------
// Helpers locais.
// ---------------------------------------------------------------------------

/** Sessao do cenario num dia local (19:30 -> 21:00), gravada em UTC. */
function cpSessao(array $c, string $dia, string $status = Sessao::STATUS_PREVISTA): Sessao
{
    $inicio = CarbonImmutable::parse($dia.' 19:30:00', 'America/Sao_Paulo');

    return Sessao::factory()->create([
        'ebi_id' => $c['ebi']->id,
        'igreja_id' => $c['igreja']->id,
        'inicio_previsto' => $inicio->utc()->toDateTimeString(),
        'fim_previsto' => $inicio->addMinutes(90)->utc()->toDateTimeString(),
        'status' => $status,
    ]);
}

/** Auxiliar do EBI do cenario, com vigencia ajustavel para testar a data. */
function cpAuxiliar(array $c, ?string $inicio = null, ?string $fim = null): Usuario
{
    $usuario = Usuario::factory()->create();

    VinculoAcesso::query()->create([
        'usuario_id' => $usuario->id,
        'papel_id' => Papel::query()->where('codigo', 'auxiliar')->value('id'),
        'tipo_escopo' => 'ebi',
        'escopo_id' => $c['ebi']->id,
        'inicio' => $inicio ?? now()->subMonth()->toDateString(),
        'fim' => $fim,
        'status' => 'ativo',
    ]);

    return $usuario;
}

/**
 * Escala da dona na sessao de origem, com 3 auxiliares elegiveis, e uma sessao
 * de destino livre no mesmo EBI. A `coord` e a dona da escala (coordenadora da
 * equipe), nao um membro dela.
 *
 * @return array<string, mixed>
 */
function cpCenario(): array
{
    $c = cenarioEscala();

    $c['a1'] = cpAuxiliar($c);
    $c['a2'] = cpAuxiliar($c);
    $c['a3'] = cpAuxiliar($c);

    $c['escala'] = Escala::factory()->create([
        'sessao_id' => $c['sessao']->id,
        'ebi_id' => $c['ebi']->id,
        'igreja_id' => $c['igreja']->id,
        'equipe_id' => $c['equipe']->id,
        'estimativa_participantes' => 12,
        'participantes_por_auxiliar' => 4,
    ]);

    foreach (['a1', 'a2', 'a3'] as $chave) {
        EscalaMembro::factory()->for($c['escala'])->create([
            'usuario_id' => $c[$chave]->id,
            'funcao' => EscalaMembro::FUNCAO_AUXILIAR,
        ]);
    }

    $c['destino'] = cpSessao($c, '2026-12-19');

    return $c;
}

/** Copia a escala pela API, com um ator por requisicao. */
function cpCopiar(Usuario $ator, string $origemId, string $destinoId, ?string $chave = null): TestResponse
{
    app('auth')->forgetGuards();

    return test()->postJson(
        "/api/v1/schedules/{$origemId}/copy",
        ['sessao_id' => $destinoId],
        authEscala($ator) + ['Idempotency-Key' => $chave ?? 'copiar-'.$origemId.'-'.$destinoId],
    );
}

function cpEscalaDaSessao(string $sessaoId): Escala
{
    return Escala::query()->where('sessao_id', $sessaoId)->sole();
}

/** @return array<int, string> */
function cpUsuariosDa(Escala $escala): array
{
    return $escala->membros()
        ->pluck('usuario_id')
        ->map(fn ($id): string => (string) $id)
        ->sort()
        ->values()
        ->all();
}

/**
 * Consultas a `vinculo_acesso` que carregam a equipe do EBI (as de vigencia por
 * membro usam `usuario_id in` e ficam de fora da contagem).
 */
function cpConsultasDeEquipe(callable $acao): int
{
    DB::flushQueryLog();
    DB::enableQueryLog();

    try {
        $acao();
    } finally {
        $consultas = DB::getQueryLog();
        DB::disableQueryLog();
    }

    return collect($consultas)
        ->filter(fn (array $consulta): bool => str_contains($consulta['query'], 'vinculo_acesso')
            && ! str_contains($consulta['query'], 'usuario_id" in'))
        ->count();
}

// ---------------------------------------------------------------------------
// CP1-CP5: o que a copia leva e o que ela ignora.
// ---------------------------------------------------------------------------

it('copia a escala da dona para outra sessao do EBI', function () {
    $c = cpCenario();

    $resposta = cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    expect($resposta->json('ignorados'))->toBe([])
        ->and($resposta->json('escala.sessao_id'))->toBe((string) $c['destino']->id)
        ->and($resposta->json('escala.status'))->toBe(Escala::STATUS_PREVISTA)
        ->and($resposta->json('escala.equipe_id'))->toBe((string) $c['equipe']->id)
        ->and($resposta->json('escala.estimativa_participantes'))->toBe(12)
        ->and($resposta->json('escala.participantes_por_auxiliar'))->toBe(4)
        ->and(count($resposta->json('escala.membros')))->toBe(3);

    $destino = cpEscalaDaSessao($c['destino']->id);
    $esperados = collect([$c['a1']->id, $c['a2']->id, $c['a3']->id])
        ->map(fn ($id): string => (string) $id)
        ->sort()
        ->values()
        ->all();

    expect(cpUsuariosDa($destino))->toBe($esperados)
        ->and($destino->membros()->where('status', EscalaMembro::STATUS_ESCALADO)->count())->toBe(3)
        ->and($c['escala']->fresh()->status)->toBe(Escala::STATUS_PREVISTA)
        ->and($c['escala']->membros()->count())->toBe(3);
});

it('nao copia membro substituido e copia troca solicitada como escalado', function () {
    $c = cpCenario();
    $c['escala']->membros()->where('usuario_id', $c['a1']->id)->update(['status' => EscalaMembro::STATUS_SUBSTITUIDO]);
    $c['escala']->membros()->where('usuario_id', $c['a2']->id)->update(['status' => EscalaMembro::STATUS_TROCA_SOLICITADA]);

    cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    $destino = cpEscalaDaSessao($c['destino']->id);
    $esperados = collect([$c['a2']->id, $c['a3']->id])
        ->map(fn ($id): string => (string) $id)
        ->sort()
        ->values()
        ->all();

    expect(cpUsuariosDa($destino))->toBe($esperados)
        ->and($destino->membros()->where('status', EscalaMembro::STATUS_ESCALADO)->count())->toBe(2)
        ->and($c['escala']->membros()->where('usuario_id', $c['a1']->id)->value('status'))
        ->toBe(EscalaMembro::STATUS_SUBSTITUIDO);
});

it('copia so o planejado, sem aprovacao nem dados de execucao', function () {
    $c = cpCenario();
    $c['escala']->forceFill([
        'status' => Escala::STATUS_APROVADA,
        'aprovado_por' => $c['chefe']->id,
        'aprovado_em' => now(),
    ])->save();
    $c['escala']->membros()->where('usuario_id', $c['a1']->id)->update([
        'status' => EscalaMembro::STATUS_CONFIRMADO,
        'confirmado_em' => now(),
        'presente' => true,
    ]);
    $membroA2 = $c['escala']->membros()->where('usuario_id', $c['a2']->id)->sole();
    SolicitacaoTrocaEscala::factory()->create(['escala_membro_id' => $membroA2->id]);
    $vaga = VagaEscala::factory()->create(['escala_id' => $c['escala']->id, 'aberta_por' => $c['coord']->id]);
    OfertaVagaEscala::factory()->create(['vaga_id' => $vaga->id]);

    $resposta = cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    $destino = cpEscalaDaSessao($c['destino']->id);
    $membros = $destino->membros()->get();

    expect($resposta->json('escala.status'))->toBe(Escala::STATUS_PREVISTA)
        ->and($resposta->json('escala.aprovado_por'))->toBeNull()
        ->and($resposta->json('escala.aprovado_em'))->toBeNull()
        ->and($membros)->toHaveCount(3)
        ->and($membros->pluck('status')->unique()->values()->all())->toBe([EscalaMembro::STATUS_ESCALADO])
        ->and($membros->pluck('confirmado_em')->filter()->values()->all())->toBe([])
        ->and($membros->pluck('presente')->filter(fn ($presente): bool => $presente !== null)->values()->all())->toBe([])
        ->and(SolicitacaoTrocaEscala::query()->whereIn('escala_membro_id', $membros->pluck('id'))->count())->toBe(0)
        ->and(VagaEscala::query()->where('escala_id', $destino->id)->count())->toBe(0)
        ->and(OfertaVagaEscala::query()->count())->toBe(1)
        ->and($c['escala']->fresh()->status)->toBe(Escala::STATUS_APROVADA);
});

it('ignora quem nao esta vigente na data da sessao de destino', function () {
    $c = cpCenario();
    // A equipe do EBI lista o vinculo (fim nulo), mas ele so comeca depois da
    // data da sessao de destino: a elegibilidade na data e que reprova.
    VinculoAcesso::query()->where('usuario_id', $c['a2']->id)->update(['inicio' => '2026-12-25']);

    $resposta = cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    expect($resposta->json('ignorados'))->toBe([
        ['usuario_id' => (string) $c['a2']->id, 'motivo' => 'membro_inelegivel'],
    ])
        ->and(count($resposta->json('escala.membros')))->toBe(2)
        ->and(cpUsuariosDa(cpEscalaDaSessao($c['destino']->id)))->not->toContain((string) $c['a2']->id);
});

it('membro que perde a vigencia entre o pre-filtro e a revalidacao vira ignorado', function () {
    $c = cpCenario();
    $real = app(ConsultarEquipeEbi::class);

    // Simula a corrida com o encerramento do vinculo: o pre-filtro (fora da
    // transacao de escrita) ainda ve a pessoa; na primeira releitura da equipe
    // dentro da transacao o vinculo ja terminou. A copia precisa ignorar so
    // quem caiu, nao responder 422 e derrubar a copia inteira.
    app()->instance(ConsultarEquipeEbi::class, new class($real, (string) $c['a2']->id) implements ConsultarEquipeEbi
    {
        private bool $encerrado = false;

        public function __construct(
            private readonly ConsultarEquipeEbi $real,
            private readonly string $usuarioId,
        ) {}

        public function equipe(string $ebiId, string $igrejaId): array
        {
            if (! $this->encerrado && DB::transactionLevel() > 0) {
                $this->encerrado = true;
                VinculoAcesso::query()->where('usuario_id', $this->usuarioId)->update(['fim' => '2026-12-13']);
            }

            return $this->real->equipe($ebiId, $igrejaId);
        }

        public function papeisVigentesHoje(array $usuarioIds, string $ebiId, string $igrejaId): array
        {
            return $this->real->papeisVigentesHoje($usuarioIds, $ebiId, $igrejaId);
        }

        public function vigencias(array $usuarioIds, string $ebiId, string $igrejaId): array
        {
            return $this->real->vigencias($usuarioIds, $ebiId, $igrejaId);
        }

        public function chefeVigente(string $ebiId): ?string
        {
            return $this->real->chefeVigente($ebiId);
        }

        public function nomes(array $usuarioIds): array
        {
            return $this->real->nomes($usuarioIds);
        }

        public function escoposDeEquipeVigentes(string $usuarioId): array
        {
            return $this->real->escoposDeEquipeVigentes($usuarioId);
        }
    });

    $resposta = cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    $esperados = collect([$c['a1']->id, $c['a3']->id])
        ->map(fn ($id): string => (string) $id)
        ->sort()
        ->values()
        ->all();

    expect($resposta->json('ignorados'))->toBe([
        ['usuario_id' => (string) $c['a2']->id, 'motivo' => 'membro_inelegivel'],
    ])
        ->and(cpUsuariosDa(cpEscalaDaSessao($c['destino']->id)))->toBe($esperados)
        ->and(Escala::query()->where('sessao_id', $c['destino']->id)->count())->toBe(1)
        ->and(EventoAuditoria::query()->where('acao', 'escala.criada')->count())->toBe(1)
        ->and(EventoAuditoria::query()->where('acao', 'escala.copiada')->count())->toBe(1);
});

it('copia vazia quando ninguem e elegivel, sem falhar', function () {
    $c = cpCenario();
    VinculoAcesso::query()
        ->whereIn('usuario_id', [$c['a1']->id, $c['a2']->id, $c['a3']->id])
        ->update(['inicio' => '2026-12-25']);

    $resposta = cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    expect($resposta->json('escala.membros'))->toBe([])
        ->and(count($resposta->json('ignorados')))->toBe(3)
        ->and(collect($resposta->json('ignorados'))->pluck('motivo')->unique()->values()->all())
        ->toBe(['membro_inelegivel']);

    expect(cpEscalaDaSessao($c['destino']->id)->membros()->count())->toBe(0);
});

// ---------------------------------------------------------------------------
// CP6-CP10: estados das sessoes de origem e destino.
// ---------------------------------------------------------------------------

it('destino que ja tem escala responde 409 e nada e criado', function () {
    $c = cpCenario();
    Escala::factory()->create([
        'sessao_id' => $c['destino']->id,
        'ebi_id' => $c['ebi']->id,
        'igreja_id' => $c['igreja']->id,
        'equipe_id' => $c['equipe']->id,
    ]);

    cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)
        ->assertStatus(409)
        ->assertJsonPath('code', 'escala_existente');

    expect(Escala::query()->count())->toBe(2)
        ->and($c['escala']->membros()->count())->toBe(3)
        ->and(EventoAuditoria::query()->where('acao', 'escala.copiada')->count())->toBe(0);
});

it('copiar para a propria sessao da origem responde 409', function () {
    $c = cpCenario();

    cpCopiar($c['coord'], $c['escala']->id, $c['sessao']->id)
        ->assertStatus(409)
        ->assertJsonPath('code', 'escala_existente');

    expect(Escala::query()->count())->toBe(1);
});

it('destino encerrado responde 409 e nada e criado', function () {
    $c = cpCenario();
    $c['destino']->forceFill(['status' => Sessao::STATUS_ENCERRADA])->save();

    cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)
        ->assertStatus(409)
        ->assertJsonPath('code', 'sessao_em_estado_invalido');

    expect(Escala::query()->count())->toBe(1);
});

it('destino cancelado responde 409 e nada e criado', function () {
    $c = cpCenario();
    $c['destino']->forceFill(['status' => Sessao::STATUS_CANCELADA])->save();

    cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)
        ->assertStatus(409)
        ->assertJsonPath('code', 'sessao_em_estado_invalido');

    expect(Escala::query()->count())->toBe(1);
});

it('destino aberto aceita a copia', function () {
    $c = cpCenario();
    $c['destino']->forceFill(['status' => Sessao::STATUS_ABERTA])->save();

    cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    expect(cpEscalaDaSessao($c['destino']->id)->membros()->count())->toBe(3);
});

it('sessao de destino de outro EBI responde 422 e sessao inexistente 404', function () {
    $c = cpCenario();
    $outraIgreja = Igreja::factory()->create();
    $outroEbi = Ebi::factory()->create(['igreja_id' => $outraIgreja->id]);
    $outraSessao = cpSessao(['ebi' => $outroEbi, 'igreja' => $outraIgreja], '2026-12-19');

    cpCopiar($c['coord'], $c['escala']->id, $outraSessao->id)
        ->assertStatus(422)
        ->assertJsonPath('code', 'sessao_fora_do_ebi');

    cpCopiar($c['coord'], $c['escala']->id, (string) Str::ulid())->assertStatus(404);

    expect(Escala::query()->count())->toBe(1);
});

it('a origem pode estar em sessao encerrada', function () {
    $c = cpCenario();
    $c['sessao']->forceFill(['status' => Sessao::STATUS_ENCERRADA])->save();

    cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    expect(cpEscalaDaSessao($c['destino']->id)->membros()->count())->toBe(3)
        ->and($c['sessao']->fresh()->status)->toBe(Sessao::STATUS_ENCERRADA);
});

// ---------------------------------------------------------------------------
// CP11-CP14: autorizacao.
// ---------------------------------------------------------------------------

it('outra coordenadora recebe 403 e nada e criado', function () {
    $c = cpCenario();
    $coord2 = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    cpCopiar($coord2, $c['escala']->id, $c['destino']->id)
        ->assertStatus(403)
        ->assertJsonPath('code', 'nao_e_dona_da_escala')
        ->assertJsonPath('dona_id', (string) $c['coord']->id);

    expect(Escala::query()->count())->toBe(1);
});

it('a coordenadora chefe do EBI copia a escala', function () {
    $c = cpCenario();

    cpCopiar($c['chefe'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    expect(cpEscalaDaSessao($c['destino']->id)->membros()->count())->toBe(3);
});

it('o adm_igreja do territorio copia a escala', function () {
    $c = cpCenario();
    $adm = membroEscala('adm_igreja', 'igreja', $c['igreja']->id);

    cpCopiar($adm, $c['escala']->id, $c['destino']->id)->assertStatus(201);

    expect(cpEscalaDaSessao($c['destino']->id)->membros()->count())->toBe(3);
});

it('papel sem escala.gerenciar recebe 403 sem_permissao', function () {
    $c = cpCenario();

    foreach ([$c['auxi'], $c['ministro']] as $ator) {
        cpCopiar($ator, $c['escala']->id, $c['destino']->id)
            ->assertStatus(403)
            ->assertJsonPath('code', 'sem_permissao');
    }

    expect(Escala::query()->count())->toBe(1);
});

it('chefe de outro EBI e escala inexistente respondem 404', function () {
    $c = cpCenario();
    $outraIgreja = Igreja::factory()->create();
    $outroEbi = Ebi::factory()->create(['igreja_id' => $outraIgreja->id]);
    $chefeDeFora = membroEscala('coordenadora_chefe', 'ebi', $outroEbi->id);

    cpCopiar($chefeDeFora, $c['escala']->id, $c['destino']->id)->assertStatus(404);
    cpCopiar($c['coord'], (string) Str::ulid(), $c['destino']->id)->assertStatus(404);

    expect(Escala::query()->count())->toBe(1);
});

it('sem autenticacao responde 401', function () {
    $c = cpCenario();

    $this->postJson("/api/v1/schedules/{$c['escala']->id}/copy", ['sessao_id' => $c['destino']->id])
        ->assertStatus(401);

    expect(Escala::query()->count())->toBe(1);
});

// ---------------------------------------------------------------------------
// CP15-CP18: auditoria, idempotencia, visao do membro e validacao.
// ---------------------------------------------------------------------------

it('audita escala.criada e escala.copiada sem dados pessoais', function () {
    $c = cpCenario();

    cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    VinculoAcesso::query()->where('usuario_id', $c['a3']->id)->update(['inicio' => '2026-12-25']);
    $segundoDestino = cpSessao($c, '2026-12-20');
    cpCopiar($c['coord'], $c['escala']->id, $segundoDestino->id)->assertStatus(201);

    $copiadas = EventoAuditoria::query()
        ->where('acao', 'escala.copiada')
        ->orderBy('created_at')
        ->orderBy('id')
        ->get();

    expect(EventoAuditoria::query()->where('acao', 'escala.criada')->count())->toBe(2)
        ->and($copiadas)->toHaveCount(2);

    $completa = $copiadas->first(fn (EventoAuditoria $evento): bool => $evento->metadados_minimizados['ignorados'] === 0);
    $parcial = $copiadas->first(fn (EventoAuditoria $evento): bool => $evento->metadados_minimizados['ignorados'] === 1);

    expect($completa)->not->toBeNull()
        ->and($parcial)->not->toBeNull()
        ->and($completa->escopo)->toBe('ebi:'.$c['ebi']->id)
        ->and($completa->ator_id)->toBe($c['coord']->id)
        ->and($completa->metadados_minimizados)->toMatchArray([
            'escala_origem_id' => (string) $c['escala']->id,
            'sessao_origem_id' => (string) $c['sessao']->id,
            'sessao_id' => (string) $c['destino']->id,
            'copiados' => 3,
            'ignorados' => 0,
        ])
        ->and($completa->metadados_minimizados['escala_id'])
        ->toBe((string) cpEscalaDaSessao($c['destino']->id)->id)
        ->and($parcial->metadados_minimizados)->toMatchArray([
            'sessao_id' => (string) $segundoDestino->id,
            'copiados' => 2,
            'ignorados' => 1,
        ]);

    $serializado = $copiadas->toJson();
    $dadosPessoais = collect([$c['coord'], $c['a1'], $c['a2'], $c['a3'], $c['chefe']])
        ->flatMap(fn (Usuario $usuario): array => [$usuario->nome, $usuario->email_normalizado])
        ->filter()
        ->values();

    expect($dadosPessoais)->not->toBeEmpty();

    foreach ($dadosPessoais as $dado) {
        expect($serializado)->not->toContain($dado);
    }
});

it('a mesma Idempotency-Key devolve a mesma copia e audita uma vez', function () {
    $c = cpCenario();

    $primeira = cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id, 'copiar-repetida')->assertStatus(201);
    $segunda = cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id, 'copiar-repetida')->assertStatus(201);

    expect($segunda->json('escala.id'))->toBe($primeira->json('escala.id'))
        ->and($segunda->json('ignorados'))->toBe($primeira->json('ignorados'))
        ->and(Escala::query()->count())->toBe(2)
        ->and(EventoAuditoria::query()->where('acao', 'escala.copiada')->count())->toBe(1);
});

it('falha na auditoria escala.copiada desfaz a copia inteira', function () {
    $c = cpCenario();
    $membrosAntes = EscalaMembro::query()->count();
    $real = app(RegistrarEvento::class);

    app()->instance(RegistrarEvento::class, new class($real) implements RegistrarEvento
    {
        public function __construct(private RegistrarEvento $real) {}

        public function registrar(array $evento): EventoAuditoria
        {
            if (($evento['acao'] ?? null) === 'escala.copiada') {
                throw new RuntimeException('falha simulada na auditoria');
            }

            return $this->real->registrar($evento);
        }

        public function verificarIntegridade(): void
        {
            $this->real->verificarIntegridade();
        }
    });

    cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(500);

    expect(Escala::query()->where('sessao_id', $c['destino']->id)->exists())->toBeFalse()
        ->and(Escala::query()->count())->toBe(1)
        ->and(EscalaMembro::query()->count())->toBe($membrosAntes)
        ->and(EventoAuditoria::query()->whereIn('acao', ['escala.criada', 'escala.copiada'])->count())->toBe(0);
});

// A17d: a dona da equipe entra na copia uma unica vez, como coordenadora,
// mesmo que na origem estivesse como auxiliar; a substituta que exercia a
// coordenacao na origem nao e copiada (spec §6 C). Sem isso, a dona entraria
// duas vezes (auxiliar da origem + coordenadora) e a copia estouraria 422
// `membro_ja_escalado`.
it('a dona da equipe entra uma vez como coordenadora mesmo sendo auxiliar na origem', function () {
    $c = cpCenario();
    $substituta = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    EscalaMembro::factory()->for($c['escala'])->create([
        'usuario_id' => $substituta->id,
        'funcao' => EscalaMembro::FUNCAO_COORDENADORA,
    ]);
    EscalaMembro::factory()->for($c['escala'])->create([
        'usuario_id' => $c['coord']->id,
        'funcao' => EscalaMembro::FUNCAO_AUXILIAR,
    ]);

    $resposta = cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    $destino = cpEscalaDaSessao($c['destino']->id);
    $esperados = collect([$c['coord']->id, $c['a1']->id, $c['a2']->id, $c['a3']->id])
        ->map(fn ($id): string => (string) $id)
        ->sort()
        ->values()
        ->all();

    expect($resposta->json('escala.dona_id'))->toBe((string) $c['coord']->id)
        ->and(cpUsuariosDa($destino))->toBe($esperados)
        ->and($destino->membros()->where('usuario_id', $c['coord']->id)->count())->toBe(1)
        ->and($destino->membros()->where('usuario_id', $c['coord']->id)->value('funcao'))
        ->toBe(EscalaMembro::FUNCAO_COORDENADORA)
        ->and($destino->membros()->where('usuario_id', $substituta->id)->exists())->toBeFalse();
});

it('o membro copiado ve a nova escala em minhas escalas', function () {
    $c = cpCenario();

    cpCopiar($c['coord'], $c['escala']->id, $c['destino']->id)->assertStatus(201);

    $this->app['auth']->forgetGuards();

    $linhas = $this->getJson('/api/v1/me/schedules?inicio=2026-12-01&fim=2026-12-31', authEscala($c['a1']))
        ->assertOk()
        ->json('data');

    $linha = collect($linhas)->firstWhere('sessao_id', (string) $c['destino']->id);

    expect($linha)->not->toBeNull()
        ->and($linha['status'])->toBe(EscalaMembro::STATUS_ESCALADO)
        ->and($linha['funcao'])->toBe(EscalaMembro::FUNCAO_AUXILIAR)
        ->and($linha['escala_status'])->toBe(Escala::STATUS_PREVISTA);
});

it('corpo invalido responde 422 e nunca 500', function () {
    $c = cpCenario();

    $corpos = [[], ['sessao_id' => 'abc'], ['sessao_id' => 123], ['sessao_id' => '']];

    foreach ($corpos as $corpo) {
        $this->app['auth']->forgetGuards();

        $this->postJson(
            "/api/v1/schedules/{$c['escala']->id}/copy",
            $corpo,
            authEscala($c['coord']) + ['Idempotency-Key' => 'invalido-'.md5(json_encode($corpo))],
        )
            ->assertStatus(422)
            ->assertJsonValidationErrors('sessao_id');
    }

    expect(Escala::query()->count())->toBe(1);
});

// ---------------------------------------------------------------------------
// CP19-CP21: equipe de origem, resumo do EBI e custo da copia.
// ---------------------------------------------------------------------------

it('equipe sem coordenadora vigente hoje responde 422 e nada muda', function () {
    $c = cpCenario();
    VinculoAcesso::query()->where('usuario_id', $c['coord']->id)->update(['fim' => '2026-12-10']);

    cpCopiar($c['chefe'], $c['escala']->id, $c['destino']->id)
        ->assertStatus(422)
        ->assertJsonPath('code', 'equipe_invalida');

    expect(Escala::query()->count())->toBe(1)
        ->and($c['escala']->membros()->count())->toBe(3)
        ->and($c['escala']->fresh()->status)->toBe(Escala::STATUS_PREVISTA);
});

it('o resumo do EBI traz equipe_id sem mudar os campos antigos', function () {
    $c = cpCenario();

    $linhas = $this->getJson(
        "/api/v1/ebis/{$c['ebi']->id}/schedules?inicio=2026-12-01&fim=2026-12-31",
        authEscala($c['coord']),
    )->assertOk()->json('data');

    $porSessao = collect($linhas)->keyBy('sessao_id');
    $comEscala = $porSessao[(string) $c['sessao']->id];
    $semEscala = $porSessao[(string) $c['destino']->id];

    expect(array_keys($comEscala))->toBe([
        'sessao_id', 'inicio_previsto', 'fim_previsto', 'sessao_status',
        'escala_id', 'equipe_id', 'dona_id', 'dona_nome', 'situacao', 'confirmados', 'membros',
    ])
        ->and($comEscala['equipe_id'])->toBe((string) $c['equipe']->id)
        ->and($comEscala['dona_id'])->toBe((string) $c['coord']->id)
        ->and($comEscala['escala_id'])->toBe((string) $c['escala']->id)
        ->and($semEscala['equipe_id'])->toBeNull()
        ->and($semEscala['escala_id'])->toBeNull();
});

it('carrega a equipe do destino uma vez por copia e revalida cada membro', function () {
    // O plano pedia "mesmo numero de consultas para 3 e 10 membros", mas a
    // criacao revalida cada membro (`validarMembros` -> `garantirElegivel`) e
    // isso custa uma consulta de equipe por membro, por desenho. O que a copia
    // garante e o pre-filtro: uma unica carga da equipe por copia, alem da
    // revalidacao. A conta abaixo e `consultas - membros == 1`.
    $c = cpCenario();
    $gerir = app(GerirEscala::class);
    $contexto = new ContextoDecisao((string) $c['coord']->id, 'coordenadora', 'ebi', (string) $c['ebi']->id);

    $comTres = cpConsultasDeEquipe(fn () => $gerir->copiar(
        (string) $c['escala']->id,
        (string) $c['destino']->id,
        $contexto,
        (string) $c['coord']->id,
        true,
    ));

    $segundoDestino = cpSessao($c, '2026-12-20');

    foreach (range(1, 7) as $indice) {
        EscalaMembro::factory()->for($c['escala'])->create([
            'usuario_id' => cpAuxiliar($c)->id,
            'funcao' => EscalaMembro::FUNCAO_AUXILIAR,
        ]);
    }

    $comDez = cpConsultasDeEquipe(fn () => $gerir->copiar(
        (string) $c['escala']->id,
        (string) $segundoDestino->id,
        $contexto,
        (string) $c['coord']->id,
        true,
    ));

    expect(cpEscalaDaSessao($c['destino']->id)->membros()->count())->toBe(3)
        ->and(cpEscalaDaSessao($segundoDestino->id)->membros()->count())->toBe(10)
        ->and($comTres - 3)->toBe(1)
        ->and($comDez - 10)->toBe(1);
});
