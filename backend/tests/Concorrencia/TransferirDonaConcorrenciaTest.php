<?php

use App\Domain\Escalas\Models\Equipe;
use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use Tests\Concorrencia\Suporte;

/**
 * Concorrencia da transferencia de conducao (ADR-0037): dois processos com
 * conexoes proprias ao PostgreSQL. Perder a corrida e' `ok` ou `code:...`,
 * nunca erro de banco/deadlock; a escala termina com uma unica dona
 * coerente e uma unica coordenadora ativa. Roda so com TESTE_PGSQL=1.
 */
beforeEach(function () {
    $this->c = Suporte::cenario();
    $this->nova = Suporte::pessoa('coordenadora', 'ebi', substr((string) $this->c['escopo'], 4));
    $this->outra = Suporte::pessoa('coordenadora', 'ebi', substr((string) $this->c['escopo'], 4));
});

/** @param  array<string, mixed>  $c */
function acaoDeDona(array $c, string $acao, string $id, string $alvo = ''): array
{
    return [$acao, $id, $alvo, (string) $c['dona']->id, 'coordenadora', (string) $c['escopo']];
}

function coordenadorasAtivas(string $escalaId): int
{
    return EscalaMembro::query()
        ->where('escala_id', $escalaId)
        ->where('funcao', EscalaMembro::FUNCAO_COORDENADORA)
        ->where('status', '!=', EscalaMembro::STATUS_SUBSTITUIDO)
        ->count();
}

it('dois transferir da mesma escala para donas diferentes', function () {
    $c = $this->c;

    [$a, $b] = Suporte::correr(
        acaoDeDona($c, 'transferir', (string) $c['escala']->id, (string) $this->nova->id),
        acaoDeDona($c, 'transferir', (string) $c['escala']->id, (string) $this->outra->id),
    );

    Suporte::semErro($a, $b);

    expect($a)->toBeIn(['ok', 'code:nada_a_transferir', 'code:nao_e_dona_da_escala', 'code:so_pode_assumir_para_si']);
    expect($b)->toBeIn(['ok', 'code:nada_a_transferir', 'code:nao_e_dona_da_escala', 'code:so_pode_assumir_para_si']);
    expect(in_array('ok', [$a, $b], true))->toBeTrue();

    $dona = (string) Escala::query()->whereKey($c['escala']->id)->value('dona_id');

    expect($dona)->toBeIn([(string) $this->nova->id, (string) $this->outra->id]);
    expect(coordenadorasAtivas((string) $c['escala']->id))->toBe(1);
    expect(Suporte::membrosAtivos((string) $c['escala']->id, $dona))->toBe(1);
    expect(Suporte::eventos('escala.dona_transferida'))->toBe(count(array_filter([$a, $b], fn ($s) => $s === 'ok')));
    Suporte::semOrfaos();
});

it('transferir x escolher oferta da mesma escala', function () {
    $c = $this->c;

    [$a, $b] = Suporte::correr(
        acaoDeDona($c, 'transferir', (string) $c['escala']->id, (string) $this->nova->id),
        ['escolher', (string) $c['ofertaOriginal']->id, '', (string) $c['dona']->id, 'coordenadora', (string) $c['escopo']],
    );

    Suporte::semErro($a, $b);

    expect($a)->toBe('ok');
    expect($b)->toBeIn(['ok', 'code:nao_e_dona_da_escala']);
    expect((string) Escala::query()->whereKey($c['escala']->id)->value('dona_id'))->toBe((string) $this->nova->id);
    expect(coordenadorasAtivas((string) $c['escala']->id))->toBe(1);
    Suporte::semOrfaos();
});

it('transferir x desfazer a mesma escala', function () {
    $c = $this->c;

    [$a, $b] = Suporte::correr(
        acaoDeDona($c, 'transferir', (string) $c['escala']->id, (string) $this->nova->id),
        acaoDeDona($c, 'desfazer', (string) $c['escala']->id),
    );

    Suporte::semErro($a, $b);

    expect($a)->toBeIn(['ok', 'code:not_found']);
    expect($b)->toBeIn(['ok', 'code:nao_e_dona_da_escala']);
    // Transferir antes: a antiga dona perde o desfazer (403) e a escala fica.
    // Desfazer antes: a escala some e a transferencia recebe 404.
    expect(Escala::query()->whereKey($c['escala']->id)->exists())->toBe($b !== 'ok');
    Suporte::semOrfaos();
});

it('transferir equipe x transferir escala da mesma equipe', function () {
    $c = $this->c;
    $equipeId = (string) $c['escala']->equipe_id;

    [$a, $b] = Suporte::correr(
        acaoDeDona($c, 'transferir_equipe', $equipeId, (string) $this->nova->id),
        acaoDeDona($c, 'transferir', (string) $c['escala']->id, (string) $this->outra->id),
    );

    Suporte::semErro($a, $b);

    $validos = ['ok', 'code:nada_a_transferir', 'code:nao_e_dona_da_escala', 'code:so_pode_assumir_para_si'];
    expect($a)->toBeIn($validos);
    expect($b)->toBeIn($validos);

    $dona = (string) Escala::query()->whereKey($c['escala']->id)->value('dona_id');

    expect($dona)->toBeIn([(string) $this->nova->id, (string) $this->outra->id, (string) $c['dona']->id]);
    expect(coordenadorasAtivas((string) $c['escala']->id))->toBe(1);
    expect(Suporte::membrosAtivos((string) $c['escala']->id, $dona))->toBe(1);
    expect(Equipe::query()->whereKey($equipeId)->exists())->toBeTrue();
    Suporte::semOrfaos();
});
