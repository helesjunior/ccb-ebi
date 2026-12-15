<?php

use App\Domain\Escalas\Models\Escala;
use App\Domain\Sessoes\Models\Sessao;
use Tests\Concorrencia\Suporte;

/**
 * Concorrencia da copia de escala: dois processos com conexoes proprias ao
 * PostgreSQL copiam para a mesma sessao de destino, e a copia corre contra o
 * desfazer da origem. O indice unico de `sessao_id` decide a copia dupla; a
 * copia nunca termina em 500 nem deixa escala de destino com membros
 * incoerentes. Roda so com TESTE_PGSQL=1 (tests/Pest.php pula sem ele).
 */
beforeEach(function () {
    $this->c = Suporte::cenario();

    // Destino no mesmo EBI, num horario livre: o cenario ja usa 09/01 e uma
    // segunda sessao no mesmo horario cairia em conflito de agenda.
    $this->destino = Sessao::factory()->create([
        'ebi_id' => $this->c['escala']->ebi_id,
        'igreja_id' => $this->c['escala']->igreja_id,
        'inicio_previsto' => '2027-02-06 23:00:00',
        'fim_previsto' => '2027-02-07 01:00:00',
        'status' => Sessao::STATUS_PREVISTA,
    ]);
});

/** @param  array<string, mixed>  $c */
function copiarComoDona(array $c, string $sessaoDestinoId): array
{
    return ['copiar', (string) $c['escala']->id, $sessaoDestinoId, (string) $c['dona']->id, 'coordenadora', (string) $c['escopo']];
}

/** @param  array<string, mixed>  $c */
function desfazerDaOrigem(array $c): array
{
    return ['desfazer', (string) $c['escala']->id, '', (string) $c['dona']->id, 'coordenadora', (string) $c['escopo']];
}

it('duas copias da mesma origem para a mesma sessao de destino', function () {
    $c = $this->c;
    $destino = (string) $this->destino->id;

    [$a, $b] = Suporte::correr(
        copiarComoDona($c, $destino),
        copiarComoDona($c, $destino),
    );

    Suporte::semErro($a, $b);

    // Exatamente uma copia entra; a outra bate no unico de `sessao_id` e
    // recebe o 409 ja mapeado, nunca um 500.
    $saidas = [$a, $b];
    sort($saidas);

    expect($saidas)->toBe(['code:escala_existente', 'ok']);

    $escalas = Escala::query()->where('sessao_id', $destino)->get();

    expect($escalas->count())->toBe(1);

    $nova = $escalas->first();

    expect($nova->status)->toBe(Escala::STATUS_PREVISTA);
    expect(Suporte::membrosAtivos((string) $nova->id, (string) $c['dona']->id))->toBe(1);
    expect(Suporte::membrosAtivos((string) $nova->id, (string) $c['originalUsuario']->id))->toBe(1);
    expect(Suporte::eventos('escala.copiada'))->toBe(1);

    // Copiar nao move nem apaga nada da origem.
    expect(Suporte::membrosAtivos((string) $c['escala']->id, (string) $c['originalUsuario']->id))->toBe(1);
    expect(Suporte::statusDaVaga((string) $c['vagaOriginal']->id))->toBe('aberta');
    expect(Suporte::statusDaOferta((string) $c['ofertaOriginal']->id))->toBe('pendente');
    expect(Suporte::statusDaTroca((string) $c['trocaDoOriginal']->id))->toBe('pendente');
    Suporte::semOrfaos();
});

it('copiar x desfazer a escala de origem', function () {
    $c = $this->c;
    $destino = (string) $this->destino->id;

    [$a, $b] = Suporte::correr(
        copiarComoDona($c, $destino),
        desfazerDaOrigem($c),
    );

    Suporte::semErro($a, $b);

    // A copia le a origem antes de autorizar: se o desfazer vencer, ela termina
    // 404 (escala sumiu) ou 403 (a guarda de dona nao acha mais a escala); o
    // desfazer, que so depende da propria escala, sempre confirma.
    expect($b)->toBe('ok');
    expect($a)->toBeIn(['ok', 'code:not_found', 'code:nao_e_dona_da_escala']);
    expect(Suporte::eventos('escala.desfeita'))->toBe(1);

    expect(Escala::query()->whereKey($c['escala']->id)->exists())->toBeFalse();

    $escalas = Escala::query()->where('sessao_id', $destino)->get();

    expect($escalas->count())->toBe($a === 'ok' ? 1 : 0);

    if ($a === 'ok') {
        $nova = $escalas->first();

        // A copia usa os membros que leu antes da corrida: os dois entram,
        // mesmo que o desfazer ja tenha apagado os membros da origem.
        expect(Suporte::membrosAtivos((string) $nova->id, (string) $c['dona']->id))->toBe(1);
        expect(Suporte::membrosAtivos((string) $nova->id, (string) $c['originalUsuario']->id))->toBe(1);
        expect(Suporte::eventos('escala.copiada'))->toBe(1);
    }

    Suporte::semOrfaos();
});
