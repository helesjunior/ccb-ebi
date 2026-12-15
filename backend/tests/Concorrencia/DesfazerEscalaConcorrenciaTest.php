<?php

use App\Domain\Escalas\Models\Escala;
use Tests\Concorrencia\Suporte;

/**
 * Concorrencia do desfazer: dois processos com conexoes proprias ao PostgreSQL
 * disputam a mesma escala. O desfazer sempre confirma (204) e quem perde a
 * corrida recebe 404 ou o 409 coerente da regra, nunca 500; nenhuma linha
 * dependente sobra sem a escala. Roda so com TESTE_PGSQL=1 (tests/Pest.php pula
 * sem ele).
 */
beforeEach(function () {
    $this->c = Suporte::cenario();
});

/** @param  array<string, mixed>  $c */
function desfazerComoDona(array $c, string $acao, string $id, string $alvo = ''): array
{
    return [$acao, $id, $alvo, (string) $c['dona']->id, 'coordenadora', (string) $c['escopo']];
}

/** @param  array<string, mixed>  $c */
function oferecerComoAuxiliar(array $c, string $vagaId): array
{
    return ['oferecer', $vagaId, '', (string) $c['outroOfertante']->id, 'auxiliar', (string) $c['escopo']];
}

it('desfazer x escolher oferta da mesma escala', function () {
    $c = $this->c;

    [$a, $b] = Suporte::correr(
        desfazerComoDona($c, 'desfazer', (string) $c['escala']->id),
        desfazerComoDona($c, 'escolher', (string) $c['ofertaOriginal']->id),
    );

    Suporte::semErro($a, $b);

    // O desfazer nao disputa nada: ele some com a escala que o escolher precisa.
    expect($a)->toBe('ok');
    expect($b)->toBeIn(['ok', 'code:not_found']);

    expect(Escala::query()->whereKey($c['escala']->id)->exists())->toBeFalse();
    expect(Escala::query()->count())->toBe(0);
    Suporte::semOrfaos();
    expect(Suporte::eventos('escala.desfeita'))->toBe(1);
});

it('desfazer x criar a escala da mesma sessao', function () {
    $c = $this->c;
    $sessaoId = (string) $c['escala']->sessao_id;

    [$a, $b] = Suporte::correr(
        desfazerComoDona($c, 'desfazer', (string) $c['escala']->id),
        desfazerComoDona($c, 'criar', $sessaoId, (string) $c['escala']->equipe_id),
    );

    Suporte::semErro($a, $b);
    expect($a)->toBe('ok');

    // Quem decide e' o indice unico de `sessao_id`: o criar espera o desfazer
    // commitar e entra, ou bate na linha antiga e recebe `escala_existente`.
    expect($b)->toBeIn(['ok', 'code:escala_existente']);

    $escalas = Escala::query()->where('sessao_id', $sessaoId)->get();

    expect($escalas->count())->toBe($b === 'ok' ? 1 : 0);

    if ($b === 'ok') {
        $nova = $escalas->first();

        expect((string) $nova->id)->not->toBe((string) $c['escala']->id);
        expect($nova->status)->toBe(Escala::STATUS_PREVISTA);
        expect((string) $nova->equipe_id)->toBe((string) $c['escala']->equipe_id);
        expect(Suporte::membrosAtivos((string) $nova->id, (string) $c['dona']->id))->toBe(1);
        expect(Suporte::membrosAtivos((string) $nova->id, (string) $c['originalUsuario']->id))->toBe(0);
    }

    // A escala antiga nunca sobrevive a corrida, e o criar nunca apaga a nova.
    expect(Escala::query()->whereKey($c['escala']->id)->exists())->toBeFalse();
    Suporte::semOrfaos();
    expect(Suporte::eventos('escala.desfeita'))->toBe(1);
});

it('dois desfazer da mesma escala', function () {
    $c = $this->c;

    [$a, $b] = Suporte::correr(
        desfazerComoDona($c, 'desfazer', (string) $c['escala']->id),
        desfazerComoDona($c, 'desfazer', (string) $c['escala']->id),
    );

    Suporte::semErro($a, $b);

    // Um 204 e um 404: o segundo encontra a escala ja removida.
    $saidas = [$a, $b];
    sort($saidas);

    expect($saidas)->toBe(['code:not_found', 'ok']);
    expect(Suporte::eventos('escala.desfeita'))->toBe(1);
    expect(Escala::query()->whereKey($c['escala']->id)->exists())->toBeFalse();
    Suporte::semOrfaos();
});

it('desfazer x oferecer-se a uma vaga da escala', function () {
    $c = $this->c;

    [$a, $b] = Suporte::correr(
        desfazerComoDona($c, 'desfazer', (string) $c['escala']->id),
        oferecerComoAuxiliar($c, (string) $c['vagaOriginal']->id),
    );

    Suporte::semErro($a, $b);

    // As duas operacoes travam a mesma escala (ordem escala -> vaga), entao a
    // oferta entra antes ou descobre a vaga removida; nunca ha deadlock.
    expect($a)->toBe('ok');
    expect($b)->toBeIn(['ok', 'code:not_found']);
    expect(Suporte::eventos('escala.vaga_oferta'))->toBe($b === 'ok' ? 1 : 0);

    expect(Escala::query()->whereKey($c['escala']->id)->exists())->toBeFalse();
    Suporte::semOrfaos();
});
