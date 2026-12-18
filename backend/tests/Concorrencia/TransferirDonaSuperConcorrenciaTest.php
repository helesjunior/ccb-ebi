<?php

use App\Domain\Escalas\Models\Equipe;
use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use App\Domain\Escalas\Models\OfertaVagaEscala;
use App\Domain\Sessoes\Models\Sessao;
use Tests\Concorrencia\Suporte;

/**
 * Super-testador (ADR-0037): corridas adicionais da transferencia de conducao
 * da EQUIPE contra as demais operacoes de escala, no PostgreSQL real. A
 * ordem de travas e equipe -> escalas -> vaga; nenhuma corrida pode gerar
 * erro de banco (deadlock/500), e ao fim toda escala aberta da equipe tem a
 * dona coerente com uma unica coordenadora ativa. Roda so com TESTE_PGSQL=1.
 */
beforeEach(function () {
    $this->c = Suporte::cenario();
    $ebiId = substr((string) $this->c['escopo'], 4);
    $this->nova = Suporte::pessoa('coordenadora', 'ebi', $ebiId);
    $this->outra = Suporte::pessoa('coordenadora', 'ebi', $ebiId);
    $this->equipeId = (string) $this->c['escala']->equipe_id;
    $this->sessao2 = Sessao::factory()->create([
        'ebi_id' => $this->c['escala']->ebi_id, 'igreja_id' => $this->c['escala']->igreja_id,
        'inicio_previsto' => '2027-01-16 23:00:00', 'fim_previsto' => '2027-01-17 01:00:00',
        'status' => Sessao::STATUS_PREVISTA,
    ]);
});

/**
 * @param  array<string, mixed>  $c
 * @return array<int, string>
 */
function stAcao(array $c, string $acao, string $id, string $alvo = '', ?string $atorId = null, string $papel = 'coordenadora'): array
{
    return [$acao, $id, $alvo, $atorId ?? (string) $c['dona']->id, $papel, (string) $c['escopo']];
}

function stCoordAtivas(string $escalaId): int
{
    return EscalaMembro::query()
        ->where('escala_id', $escalaId)
        ->where('funcao', EscalaMembro::FUNCAO_COORDENADORA)
        ->where('status', '!=', EscalaMembro::STATUS_SUBSTITUIDO)
        ->count();
}

/**
 * Invariante: toda escala da equipe tem uma unica coordenadora ativa, e ela
 * e a dona gravada em `dona_id`; a dona aparece uma unica vez na escala.
 */
function stEscalasCoerentes(string $equipeId): void
{
    foreach (Escala::query()->where('equipe_id', $equipeId)->get() as $escala) {
        $coordenadora = EscalaMembro::query()
            ->where('escala_id', (string) $escala->id)
            ->where('funcao', EscalaMembro::FUNCAO_COORDENADORA)
            ->where('status', '!=', EscalaMembro::STATUS_SUBSTITUIDO)
            ->pluck('usuario_id')
            ->map(fn ($id): string => (string) $id)
            ->all();

        expect($coordenadora)->toBe([(string) $escala->dona_id]);
        expect(Suporte::membrosAtivos((string) $escala->id, (string) $escala->dona_id))->toBe(1);
    }
}

it('transferir equipe x desfazer a escala da equipe', function () {
    $c = $this->c;

    [$a, $b] = Suporte::correr(
        stAcao($c, 'transferir_equipe', $this->equipeId, (string) $this->nova->id),
        stAcao($c, 'desfazer', (string) $c['escala']->id),
    );

    Suporte::semErro($a, $b);

    expect($a)->toBe('ok');
    expect($b)->toBeIn(['ok', 'code:nao_e_dona_da_escala']);
    expect((string) Equipe::query()->whereKey($this->equipeId)->value('coordenadora_id'))->toBe((string) $this->nova->id);
    expect(Escala::query()->whereKey($c['escala']->id)->exists())->toBe($b !== 'ok');
    expect(Suporte::eventos('equipe.dona_transferida'))->toBe(1);
    stEscalasCoerentes($this->equipeId);
    Suporte::semOrfaos();
})->repeat(3);

it('transferir equipe x transferir equipe da mesma equipe para donas diferentes', function () {
    $c = $this->c;

    [$a, $b] = Suporte::correr(
        stAcao($c, 'transferir_equipe', $this->equipeId, (string) $this->nova->id),
        stAcao($c, 'transferir_equipe', $this->equipeId, (string) $this->outra->id),
    );

    Suporte::semErro($a, $b);

    $saidas = [$a, $b];
    sort($saidas);
    expect($saidas)->toBe(['code:so_pode_assumir_para_si', 'ok']);

    $coordenadora = (string) Equipe::query()->whereKey($this->equipeId)->value('coordenadora_id');
    expect($coordenadora)->toBe($a === 'ok' ? (string) $this->nova->id : (string) $this->outra->id);
    expect((string) Escala::query()->whereKey($c['escala']->id)->value('dona_id'))->toBe($coordenadora);
    expect(Suporte::eventos('equipe.dona_transferida'))->toBe(1);
    expect(Suporte::eventos('escala.dona_transferida'))->toBe(1);
    stEscalasCoerentes($this->equipeId);
    Suporte::semOrfaos();
})->repeat(3);

it('duas equipes transferidas ao mesmo tempo para a mesma coordenadora', function () {
    $c = $this->c;
    $dona2 = Suporte::pessoa('coordenadora', 'ebi', (string) $c['escala']->ebi_id);
    $equipe2 = Equipe::factory()->create([
        'ebi_id' => $c['escala']->ebi_id, 'igreja_id' => $c['escala']->igreja_id,
        'coordenadora_id' => $dona2->id, 'criado_por' => $dona2->id,
    ]);
    $escala2 = Escala::factory()->create([
        'sessao_id' => $this->sessao2->id, 'equipe_id' => $equipe2->id,
        'ebi_id' => $c['escala']->ebi_id, 'igreja_id' => $c['escala']->igreja_id,
        'dona_id' => $dona2->id, 'estimativa_participantes' => 8, 'participantes_por_auxiliar' => 4,
        'status' => Escala::STATUS_PREVISTA,
    ]);
    EscalaMembro::factory()->for($escala2)->create([
        'usuario_id' => $dona2->id, 'funcao' => EscalaMembro::FUNCAO_COORDENADORA,
        'status' => EscalaMembro::STATUS_CONFIRMADO,
    ]);

    [$a, $b] = Suporte::correr(
        stAcao($c, 'transferir_equipe', $this->equipeId, (string) $this->nova->id),
        stAcao($c, 'transferir_equipe', (string) $equipe2->id, (string) $this->nova->id, (string) $dona2->id),
    );

    Suporte::semErro($a, $b);

    $saidas = [$a, $b];
    sort($saidas);
    expect($saidas)->toBe(['code:equipe_existente', 'ok']);

    // So uma equipe ficou com a nova dona; a perdedora voltou inteira.
    expect(Equipe::query()->where('coordenadora_id', $this->nova->id)->count())->toBe(1);
    expect((string) Equipe::query()->whereKey($equipe2->id)->value('coordenadora_id'))
        ->toBe($b === 'ok' ? (string) $this->nova->id : (string) $dona2->id);
    expect(Suporte::eventos('equipe.dona_transferida'))->toBe(1);
    expect(Suporte::eventos('escala.dona_transferida'))->toBe(1);
    stEscalasCoerentes($this->equipeId);
    stEscalasCoerentes((string) $equipe2->id);
    Suporte::semOrfaos();
})->repeat(3);

it('transferir equipe x escolher a oferta pendente da propria nova dona', function () {
    $c = $this->c;
    $ofertaDaNova = OfertaVagaEscala::query()->create([
        'vaga_id' => $c['vagaAcrescimo']->id, 'usuario_id' => $this->nova->id,
        'status' => OfertaVagaEscala::STATUS_PENDENTE,
    ]);

    [$a, $b] = Suporte::correr(
        stAcao($c, 'transferir_equipe', $this->equipeId, (string) $this->nova->id),
        stAcao($c, 'escolher', (string) $ofertaDaNova->id),
    );

    Suporte::semErro($a, $b);

    expect($a)->toBe('ok');
    expect($b)->toBeIn(['ok', 'code:nao_e_dona_da_escala']);

    $escalaId = (string) $c['escala']->id;
    // Escolher antes: a nova dona virou auxiliar e a escala foi ignorada
    // (membro_ja_escalado). Transferir antes: a oferta dela foi descartada.
    expect(Suporte::membrosAtivos($escalaId, (string) $this->nova->id))->toBe(1);
    expect((string) Escala::query()->whereKey($escalaId)->value('dona_id'))
        ->toBe($b === 'ok' ? (string) $c['dona']->id : (string) $this->nova->id);
    expect(Suporte::statusDaOferta((string) $ofertaDaNova->id))
        ->toBe($b === 'ok' ? OfertaVagaEscala::STATUS_ACEITA : OfertaVagaEscala::STATUS_DESCARTADA);
    stEscalasCoerentes($this->equipeId);
    Suporte::semOrfaos();
})->repeat(3);

it('transferir equipe x aprovar troca com a nova dona como substituta', function () {
    $c = $this->c;
    // Trocas sao decididas pela chefe do EBI (QuemAprova), nao pela dona.
    $chefe = Suporte::pessoa('coordenadora_chefe', 'ebi', (string) $c['escala']->ebi_id);

    [$a, $b] = Suporte::correr(
        stAcao($c, 'transferir_equipe', $this->equipeId, (string) $this->nova->id),
        stAcao($c, 'decidir', (string) $c['trocaDoOriginal']->id, (string) $this->nova->id, (string) $chefe->id, 'coordenadora_chefe'),
    );

    Suporte::semErro($a, $b);

    expect($a)->toBe('ok');
    expect($b)->toBeIn(['ok', 'code:nao_e_dona_da_escala', 'code:membro_ja_escalado']);

    $escalaId = (string) $c['escala']->id;
    expect(Suporte::membrosAtivos($escalaId, (string) $this->nova->id))->toBe(1);
    stEscalasCoerentes($this->equipeId);
    Suporte::semOrfaos();
})->repeat(3);

it('transferir equipe x retirar o auxiliar original', function () {
    $c = $this->c;

    [$a, $b] = Suporte::correr(
        stAcao($c, 'transferir_equipe', $this->equipeId, (string) $this->nova->id),
        stAcao($c, 'retirar', (string) $c['original']->id),
    );

    Suporte::semErro($a, $b);

    expect($a)->toBe('ok');
    expect($b)->toBeIn(['ok', 'code:nao_e_dona_da_escala']);
    expect((string) Escala::query()->whereKey($c['escala']->id)->value('dona_id'))->toBe((string) $this->nova->id);
    stEscalasCoerentes($this->equipeId);
    Suporte::semOrfaos();
})->repeat(3);

it('transferir equipe x criar escala da equipe em outra sessao', function () {
    $c = $this->c;

    [$a, $b] = Suporte::correr(
        stAcao($c, 'transferir_equipe', $this->equipeId, (string) $this->nova->id),
        stAcao($c, 'criar', (string) $this->sessao2->id, $this->equipeId),
    );

    Suporte::semErro($a, $b);

    expect($a)->toBe('ok');
    expect($b)->toBeIn(['ok', 'code:equipe_invalida']);

    // Criar antes: a escala nova nasce da antiga dona e e levada pela
    // transferencia. Transferir antes: a antiga dona nao cria mais.
    $escalas = Escala::query()->where('equipe_id', $this->equipeId)->get();
    expect($escalas)->toHaveCount($b === 'ok' ? 2 : 1);
    expect($escalas->pluck('dona_id')->map(fn ($id): string => (string) $id)->unique()->values()->all())
        ->toBe([(string) $this->nova->id]);
    stEscalasCoerentes($this->equipeId);
    Suporte::semOrfaos();
})->repeat(3);

it('transferir equipe x copiar a escala da equipe para outra sessao', function () {
    $c = $this->c;

    [$a, $b] = Suporte::correr(
        stAcao($c, 'transferir_equipe', $this->equipeId, (string) $this->nova->id),
        stAcao($c, 'copiar', (string) $c['escala']->id, (string) $this->sessao2->id),
    );

    Suporte::semErro($a, $b);

    expect($a)->toBe('ok');
    expect($b)->toBeIn(['ok', 'code:equipe_invalida', 'code:nao_e_dona_da_escala']);

    $escalas = Escala::query()->where('equipe_id', $this->equipeId)->get();
    expect($escalas)->toHaveCount($b === 'ok' ? 2 : 1);
    expect($escalas->pluck('dona_id')->map(fn ($id): string => (string) $id)->unique()->values()->all())
        ->toBe([(string) $this->nova->id]);
    stEscalasCoerentes($this->equipeId);
    Suporte::semOrfaos();
})->repeat(3);
