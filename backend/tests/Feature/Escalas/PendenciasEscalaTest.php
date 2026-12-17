<?php

use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use App\Domain\Escalas\Models\OfertaVagaEscala;
use App\Domain\Escalas\Models\SolicitacaoTrocaEscala;
use App\Domain\Escalas\Models\VagaEscala;
use App\Domain\Identidade\Models\Papel;
use App\Domain\Identidade\Models\Usuario;
use App\Domain\Identidade\Models\VinculoAcesso;
use App\Domain\Sessoes\Models\Sessao;
use Carbon\CarbonImmutable;
use Database\Seeders\PapelSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

/**
 * B1-B19 do plano: contadores de pendencias de escala (RF-07).
 *
 * O relogio fica congelado em 14/12/2026 10:00 (America/Sao_Paulo) e toda sessao
 * e criada em dias locais relativos a ele — a licao do PR 57: nada de
 * `now()`/datas absolutas distantes do relogio do teste.
 */
beforeEach(function () {
    $this->seed(PapelSeeder::class);
    $this->travelTo(CarbonImmutable::parse('2026-12-14 10:00:00', 'America/Sao_Paulo'));
});

afterEach(function () {
    $this->travelBack();
});

// ---------------------------------------------------------------------------
// Helpers locais (prefixo `pend` para nao colidir com os helpers de outros
// arquivos: o Pest carrega todos no mesmo processo).
// ---------------------------------------------------------------------------

function pendUrl(): string
{
    return '/api/v1/me/schedule-pendencies';
}

/** @return array<string, string> */
function pendCabecalho(string $papel, string $tipo, string $escopoId): array
{
    return ['X-Acting-Scope' => "papel={$papel};escopo={$tipo}:{$escopoId}"];
}

/** @param array<string, string> $cabecalho */
function pendGet(Usuario $usuario, array $cabecalho = []): TestResponse
{
    app('auth')->forgetGuards();

    return test()->getJson(pendUrl(), array_merge(authEscala($usuario), $cabecalho));
}

/** @return array<string, mixed> */
function pendDados(TestResponse $resposta): array
{
    return (array) $resposta->json('data');
}

/** Sessao em dia local de Sao Paulo, dentro da janela padrao do relogio. */
function pendSessao(array $cenario, string $dia, string $status = Sessao::STATUS_PREVISTA): Sessao
{
    $inicio = CarbonImmutable::parse("{$dia} 19:30:00", 'America/Sao_Paulo');

    return Sessao::factory()->create([
        'ebi_id' => $cenario['ebi']->id,
        'igreja_id' => $cenario['igreja']->id,
        'inicio_previsto' => $inicio->utc()->toDateTimeString(),
        'fim_previsto' => $inicio->addMinutes(90)->utc()->toDateTimeString(),
        'status' => $status,
    ]);
}

/** @param array<string, mixed> $atributos */
function pendEscala(array $cenario, Sessao $sessao, array $atributos = []): Escala
{
    return Escala::factory()->create($atributos + [
        'sessao_id' => $sessao->id,
        'equipe_id' => $cenario['equipe']->id,
        'ebi_id' => $cenario['ebi']->id,
        'igreja_id' => $cenario['igreja']->id,
        'estimativa_participantes' => 5,
        'participantes_por_auxiliar' => 4,
        'status' => Escala::STATUS_PREVISTA,
        'criado_por' => $cenario['coord']->id,
    ]);
}

function pendMembro(
    Escala $escala,
    string $usuarioId,
    string $funcao = EscalaMembro::FUNCAO_AUXILIAR,
    string $status = EscalaMembro::STATUS_ESCALADO,
): EscalaMembro {
    return EscalaMembro::factory()->for($escala)->create([
        'usuario_id' => $usuarioId,
        'funcao' => $funcao,
        'status' => $status,
    ]);
}

/**
 * Equipe minima para estimativa 5 e ppx 4: 1 coordenadora + 2 auxiliares.
 * A coordenadora entra como `confirmado` para nao virar confirmacao pendente.
 */
function pendEquipeMinima(array $cenario, Escala $escala, ?Usuario $coordenadora = null, int $auxiliares = 2): void
{
    pendMembro(
        $escala,
        ($coordenadora ?? $cenario['coord'])->id,
        EscalaMembro::FUNCAO_COORDENADORA,
        EscalaMembro::STATUS_CONFIRMADO,
    );

    pendMembro($escala, $cenario['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR);

    for ($i = 1; $i < $auxiliares; $i++) {
        pendMembro($escala, membroEscala('auxiliar', 'ebi', $cenario['ebi']->id)->id, EscalaMembro::FUNCAO_AUXILIAR);
    }
}

/** Vaga aberta na escala com `$ofertas` ofertas pendentes de outras pessoas. */
function pendVaga(Escala $escala, int $ofertas = 1): VagaEscala
{
    $vaga = VagaEscala::factory()->create(['escala_id' => $escala->id]);

    for ($i = 0; $i < $ofertas; $i++) {
        OfertaVagaEscala::factory()->create(['vaga_id' => $vaga->id]);
    }

    return $vaga;
}

function pendTroca(
    EscalaMembro $membro,
    string $solicitanteId,
    string $status = SolicitacaoTrocaEscala::STATUS_PENDENTE,
): SolicitacaoTrocaEscala {
    return SolicitacaoTrocaEscala::factory()->create([
        'escala_membro_id' => $membro->id,
        'solicitante_id' => $solicitanteId,
        'status' => $status,
    ]);
}

function pendAdicionarVinculo(Usuario $usuario, string $papel, string $tipo, string $escopoId): VinculoAcesso
{
    return VinculoAcesso::query()->create([
        'usuario_id' => $usuario->id,
        'papel_id' => Papel::query()->where('codigo', $papel)->value('id'),
        'tipo_escopo' => $tipo,
        'escopo_id' => $escopoId,
        'inicio' => now()->subMonth()->toDateString(),
        'fim' => null,
        'status' => 'ativo',
    ]);
}

/**
 * Encerra o vinculo de chefe do EBI (o `fim` sozinho nao basta: `chefeVigente`
 * olha `chefe_de_ebi_id`, e update em massa nao dispara o hook do model).
 */
function pendRevogarChefe(string $ebiId): void
{
    VinculoAcesso::query()
        ->where('chefe_de_ebi_id', $ebiId)
        ->update(['fim' => now()->subDay()->toDateString(), 'chefe_de_ebi_id' => null]);

    VinculoAcesso::query()
        ->where('tipo_escopo', 'ebi')
        ->where('escopo_id', $ebiId)
        ->where('fim', null)
        ->whereIn('papel_id', Papel::query()->where('codigo', 'coordenadora_chefe')->select('id'))
        ->update(['fim' => now()->subDay()->toDateString(), 'chefe_de_ebi_id' => null]);
}

/** @return array<int, array<string, mixed>> */
function pendContarConsultas(callable $requisicao): array
{
    DB::flushQueryLog();
    DB::enableQueryLog();

    try {
        $requisicao();

        return DB::getQueryLog();
    } finally {
        DB::disableQueryLog();
    }
}

/** Varredura de todas as EBIs (consulta sem `where`) — o que o desenho proibe. */
function pendVarreuEbis(array $log): bool
{
    foreach ($log as $consulta) {
        $sql = strtolower((string) $consulta['query']);

        if (str_contains($sql, 'from "ebi"') && ! str_contains($sql, ' where ')) {
            return true;
        }
    }

    return false;
}

/**
 * Cenario de gestao de uma EBI, com os quatro contadores em 1 para a dona:
 * escala aprovada com troca pendente e vaga com oferta, escala prevista com
 * equipe minima completa e uma sessao prevista sem escala.
 */
function pendCenarioGestao(array $cenario, Usuario $dona): void
{
    $cenario['equipe']->update(['coordenadora_id' => $dona->id]);

    $aprovada = pendEscala($cenario, pendSessao($cenario, '2026-12-16'), ['status' => Escala::STATUS_APROVADA]);
    pendMembro($aprovada, $dona->id, EscalaMembro::FUNCAO_COORDENADORA, EscalaMembro::STATUS_CONFIRMADO);
    pendTroca(
        pendMembro($aprovada, $cenario['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR, EscalaMembro::STATUS_TROCA_SOLICITADA),
        $cenario['auxi']->id,
    );
    pendVaga($aprovada);

    pendEquipeMinima($cenario, pendEscala($cenario, pendSessao($cenario, '2026-12-17')));

    pendSessao($cenario, '2026-12-18');
}

// ---------------------------------------------------------------------------
// B1-B3: contrato e janela
// ---------------------------------------------------------------------------

it('B1 devolve a janela padrao e os seis contadores na ordem do contrato', function () {
    $c = cenarioEscala();

    $resposta = pendGet($c['chefe'], pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id));
    $resposta->assertOk();

    $dados = pendDados($resposta);

    expect(array_keys($dados))->toBe([
        'inicio',
        'fim',
        'escalas_a_aprovar',
        'trocas_a_decidir',
        'ofertas_a_escolher',
        'sessoes_sem_escala',
        'confirmacoes_pendentes',
        'vagas_abertas_para_mim',
    ])->and($dados['inicio'])->toBe('2026-12-14')
        ->and($dados['fim'])->toBe('2027-01-13');

    foreach (['escalas_a_aprovar', 'trocas_a_decidir', 'ofertas_a_escolher', 'sessoes_sem_escala', 'confirmacoes_pendentes', 'vagas_abertas_para_mim'] as $chave) {
        expect($dados[$chave])->toBeInt()->toBeGreaterThanOrEqual(0);
    }
});

it('B2 conta sessoes previstas apenas dentro da janela local', function () {
    $c = cenarioEscala();

    pendSessao($c, '2026-12-14');
    pendSessao($c, '2027-01-13');
    pendSessao($c, '2027-01-14');
    pendSessao($c, '2026-12-13');

    $dados = pendDados(pendGet($c['chefe'], pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id)));

    expect($dados['sessoes_sem_escala'])->toBe(2);
});

it('B3 sessao encerrada ou cancelada nao gera pendencia', function () {
    $c = cenarioEscala();

    $encerrada = pendSessao($c, '2026-12-16', Sessao::STATUS_ENCERRADA);
    $completa = pendEscala($c, $encerrada);
    pendEquipeMinima($c, $completa);
    pendVaga($completa);
    pendTroca(
        pendMembro($completa, $c['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR, EscalaMembro::STATUS_TROCA_SOLICITADA),
        $c['auxi']->id,
    );

    $cancelada = pendSessao($c, '2026-12-17', Sessao::STATUS_CANCELADA);
    $aprovada = pendEscala($c, $cancelada, ['status' => Escala::STATUS_APROVADA]);
    pendMembro($aprovada, $c['chefe']->id, EscalaMembro::FUNCAO_AUXILIAR);

    $dados = pendDados(pendGet($c['chefe'], pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id)));

    expect($dados['escalas_a_aprovar'])->toBe(0)
        ->and($dados['trocas_a_decidir'])->toBe(0)
        ->and($dados['ofertas_a_escolher'])->toBe(0)
        ->and($dados['sessoes_sem_escala'])->toBe(0)
        ->and($dados['confirmacoes_pendentes'])->toBe(0)
        ->and($dados['vagas_abertas_para_mim'])->toBe(0);
});

// ---------------------------------------------------------------------------
// B4-B9: contadores de gestao
// ---------------------------------------------------------------------------

it('B4 escalas_a_aprovar exige autorizacao, vinculo na data e equipe minima', function () {
    $c = cenarioEscala();

    // e1: a chefe aprovaria (equipe completa e todos com vinculo vigente).
    pendEquipeMinima($c, pendEscala($c, pendSessao($c, '2026-12-16')));

    // e2: equipe numerosa, mas um membro so tem vinculo a partir de 2027.
    $e2 = pendEscala($c, pendSessao($c, '2026-12-17'));
    pendMembro($e2, $c['coord']->id, EscalaMembro::FUNCAO_COORDENADORA);
    pendMembro($e2, $c['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR);
    $futuro = Usuario::factory()->create();
    pendAdicionarVinculoComInicio($futuro, 'auxiliar', 'ebi', $c['ebi']->id, '2027-06-01');
    pendMembro($e2, $futuro->id, EscalaMembro::FUNCAO_AUXILIAR);

    // e3: abaixo da equipe minima (1 coordenadora + 1 auxiliar para 5/4).
    $e3 = pendEscala($c, pendSessao($c, '2026-12-18'));
    pendMembro($e3, $c['coord']->id, EscalaMembro::FUNCAO_COORDENADORA);
    pendMembro($e3, $c['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR);

    // e4: ja aprovada.
    pendEquipeMinima($c, pendEscala($c, pendSessao($c, '2026-12-19'), ['status' => Escala::STATUS_APROVADA]));

    $chefe = pendDados(pendGet($c['chefe'], pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id)));
    $coord = pendDados(pendGet($c['coord'], pendCabecalho('coordenadora', 'ebi', $c['ebi']->id)));
    $auxi = pendDados(pendGet($c['auxi'], pendCabecalho('auxiliar', 'ebi', $c['ebi']->id)));

    expect($chefe['escalas_a_aprovar'])->toBe(1)
        ->and($coord['escalas_a_aprovar'])->toBe(0)
        ->and($auxi['escalas_a_aprovar'])->toBe(0);
});

it('B5 sem chefe vigente quem aprova e o adm_igreja da igreja', function () {
    $c = cenarioEscala();
    pendEquipeMinima($c, pendEscala($c, pendSessao($c, '2026-12-16')));

    $adm = membroEscala('adm_igreja', 'igreja', $c['igreja']->id);
    $cabecalho = pendCabecalho('adm_igreja', 'igreja', $c['igreja']->id);

    expect(pendDados(pendGet($adm, $cabecalho))['escalas_a_aprovar'])->toBe(0);

    pendRevogarChefe($c['ebi']->id);

    expect(pendDados(pendGet($adm, $cabecalho))['escalas_a_aprovar'])->toBe(1);
});

it('B6 trocas_a_decidir so conta pendentes que a pessoa realmente decide', function () {
    $c = cenarioEscala();

    $aprovada = pendEscala($c, pendSessao($c, '2026-12-16'), ['status' => Escala::STATUS_APROVADA]);
    pendTroca(
        pendMembro($aprovada, $c['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR, EscalaMembro::STATUS_TROCA_SOLICITADA),
        $c['auxi']->id,
    );
    // A chefe e a solicitante: ela nao decide o proprio pedido.
    pendTroca(
        pendMembro($aprovada, $c['chefe']->id, EscalaMembro::FUNCAO_AUXILIAR, EscalaMembro::STATUS_TROCA_SOLICITADA),
        $c['chefe']->id,
    );
    // Recusada: nao ha o que decidir.
    pendTroca(
        pendMembro($aprovada, $c['ministro']->id, EscalaMembro::FUNCAO_AUXILIAR),
        $c['ministro']->id,
        SolicitacaoTrocaEscala::STATUS_RECUSADA,
    );

    // Escala ainda prevista.
    $prevista = pendEscala($c, pendSessao($c, '2026-12-17'));
    pendTroca(
        pendMembro($prevista, $c['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR, EscalaMembro::STATUS_TROCA_SOLICITADA),
        $c['auxi']->id,
    );

    // Sessao aberta: a decisao so vale em sessao prevista.
    $aberta = pendEscala($c, pendSessao($c, '2026-12-18', Sessao::STATUS_ABERTA), ['status' => Escala::STATUS_APROVADA]);
    pendTroca(
        pendMembro($aberta, $c['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR, EscalaMembro::STATUS_TROCA_SOLICITADA),
        $c['auxi']->id,
    );

    $chefe = pendDados(pendGet($c['chefe'], pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id)));
    $coord = pendDados(pendGet($c['coord'], pendCabecalho('coordenadora', 'ebi', $c['ebi']->id)));
    $auxi = pendDados(pendGet($c['auxi'], pendCabecalho('auxiliar', 'ebi', $c['ebi']->id)));

    expect($chefe['trocas_a_decidir'])->toBe(1)
        ->and($coord['trocas_a_decidir'])->toBe(0)
        ->and($auxi['trocas_a_decidir'])->toBe(0);
});

it('B7 ofertas_a_escolher conta a escala uma vez e so para a dona', function () {
    $c = cenarioEscala();

    $escala = pendEscala($c, pendSessao($c, '2026-12-16'), ['status' => Escala::STATUS_APROVADA]);
    pendVaga($escala, 1);
    pendVaga($escala, 2);
    // Vaga aberta sem oferta pendente nao e "a escolher".
    pendVaga($escala, 0);

    $coord = pendDados(pendGet($c['coord'], pendCabecalho('coordenadora', 'ebi', $c['ebi']->id)));
    $chefe = pendDados(pendGet($c['chefe'], pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id)));
    $auxi = pendDados(pendGet($c['auxi'], pendCabecalho('auxiliar', 'ebi', $c['ebi']->id)));

    expect($coord['ofertas_a_escolher'])->toBe(1)
        ->and($chefe['ofertas_a_escolher'])->toBe(0)
        ->and($auxi['ofertas_a_escolher'])->toBe(0);
});

it('B8 sessoes_sem_escala respeita a supervisao e a equipe da coordenadora', function () {
    $c = cenarioEscala();

    pendEscala($c, pendSessao($c, '2026-12-16'), ['status' => Escala::STATUS_APROVADA]);
    pendSessao($c, '2026-12-17');
    pendSessao($c, '2026-12-18');
    // Sessao aberta sem escala nao entra: o contador e de sessao prevista.
    pendSessao($c, '2026-12-19', Sessao::STATUS_ABERTA);

    $coordSemEquipe = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    $coord = pendDados(pendGet($c['coord'], pendCabecalho('coordenadora', 'ebi', $c['ebi']->id)));
    $chefe = pendDados(pendGet($c['chefe'], pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id)));
    $semEquipe = pendDados(pendGet($coordSemEquipe, pendCabecalho('coordenadora', 'ebi', $c['ebi']->id)));
    $auxi = pendDados(pendGet($c['auxi'], pendCabecalho('auxiliar', 'ebi', $c['ebi']->id)));
    $ministro = pendDados(pendGet($c['ministro'], pendCabecalho('ministerio_local', 'ebi', $c['ebi']->id)));

    expect($coord['sessoes_sem_escala'])->toBe(2)
        ->and($chefe['sessoes_sem_escala'])->toBe(2)
        ->and($semEquipe['sessoes_sem_escala'])->toBe(0)
        ->and($auxi['sessoes_sem_escala'])->toBe(0)
        ->and($ministro['sessoes_sem_escala'])->toBe(0);

    // Vale a equipe, nao o papel no EBI: apontar outra coordenadora na equipe
    // tira o contador de quem nao e mais a dona vigente.
    $outra = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    $c['equipe']->forceFill(['coordenadora_id' => $outra->id])->save();

    $coordDepois = pendDados(pendGet($c['coord'], pendCabecalho('coordenadora', 'ebi', $c['ebi']->id)));

    expect($coordDepois['sessoes_sem_escala'])->toBe(0);
});

it('B9 confirmacoes_pendentes exige escala aprovada e sessao ativa', function () {
    $c = cenarioEscala();

    $e1 = pendEscala($c, pendSessao($c, '2026-12-16'), ['status' => Escala::STATUS_APROVADA]);
    pendMembro($e1, $c['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR, EscalaMembro::STATUS_ESCALADO);

    $e2 = pendEscala($c, pendSessao($c, '2026-12-17'), ['status' => Escala::STATUS_APROVADA]);
    pendMembro($e2, $c['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR, EscalaMembro::STATUS_CONFIRMADO);

    $e3 = pendEscala($c, pendSessao($c, '2026-12-18'));
    pendMembro($e3, $c['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR, EscalaMembro::STATUS_ESCALADO);

    $dados = fn (): array => pendDados(pendGet($c['auxi'], pendCabecalho('auxiliar', 'ebi', $c['ebi']->id)));

    expect($dados()['confirmacoes_pendentes'])->toBe(1);

    // Aprovar a escala pendente passa a cobrar a confirmacao (update em massa
    // nao dispara os hooks de `salvarAlteracao`, que cancelariam a pendencia).
    Escala::query()->whereKey($e3->id)->update(['status' => Escala::STATUS_APROVADA]);

    expect($dados()['confirmacoes_pendentes'])->toBe(2);
});

// ---------------------------------------------------------------------------
// B10-B14: coerencia, territorio e custo
// ---------------------------------------------------------------------------

it('B10 vagas_abertas_para_mim coincide com a lista de vagas do mesmo recorte', function () {
    $c = cenarioEscala();
    pendVaga(pendEscala($c, pendSessao($c, '2026-12-16'), ['status' => Escala::STATUS_APROVADA]), 1);

    // Outra igreja/EBI: a vaga dela nao entra no recorte da auxiliar.
    $outra = cenarioEscala();
    pendVaga(pendEscala($outra, pendSessao($outra, '2026-12-16'), ['status' => Escala::STATUS_APROVADA]), 1);

    $cabecalho = pendCabecalho('auxiliar', 'ebi', $c['ebi']->id);
    $dados = pendDados(pendGet($c['auxi'], $cabecalho));

    app('auth')->forgetGuards();
    $lista = test()->getJson(
        '/api/v1/me/schedule-vacancies?inicio=2026-12-14&fim=2027-01-13',
        array_merge(authEscala($c['auxi']), $cabecalho),
    );

    $lista->assertOk();

    expect($dados['vagas_abertas_para_mim'])->toBe(1)
        ->and($lista->json('data'))->toHaveCount(1);
});

it('B11 duas EBIs nao somam contadores: cada cabecalho enxerga so a sua', function () {
    $a = cenarioEscala();
    $b = cenarioEscala();

    pendCenarioGestao($a, $a['chefe']);
    pendCenarioGestao($b, $b['chefe']);

    $dadosA = pendDados(pendGet($a['chefe'], pendCabecalho('coordenadora_chefe', 'ebi', $a['ebi']->id)));
    $dadosB = pendDados(pendGet($b['chefe'], pendCabecalho('coordenadora_chefe', 'ebi', $b['ebi']->id)));

    foreach ([$dadosA, $dadosB] as $dados) {
        expect($dados['escalas_a_aprovar'])->toBe(1)
            ->and($dados['trocas_a_decidir'])->toBe(1)
            ->and($dados['ofertas_a_escolher'])->toBe(1)
            ->and($dados['sessoes_sem_escala'])->toBe(1)
            ->and($dados['confirmacoes_pendentes'])->toBe(0)
            ->and($dados['vagas_abertas_para_mim'])->toBe(0);
    }
});

it('B12 escopo central nao calcula contadores de gestao nem varre EBIs', function () {
    $c = cenarioEscala();
    pendCenarioGestao($c, $c['chefe']);

    $super = criarUsuarioComPapel('super_admin', 'central');
    $aprovada = pendEscala($c, pendSessao($c, '2026-12-20'), ['status' => Escala::STATUS_APROVADA]);
    pendMembro($aprovada, $super->id, EscalaMembro::FUNCAO_AUXILIAR, EscalaMembro::STATUS_ESCALADO);

    $dados = [];
    $log = pendContarConsultas(function () use ($super, &$dados): void {
        // Vinculo unico: o contexto central e resolvido sem cabecalho.
        $dados = pendDados(pendGet($super));
    });

    expect($dados['escalas_a_aprovar'])->toBe(0)
        ->and($dados['trocas_a_decidir'])->toBe(0)
        ->and($dados['ofertas_a_escolher'])->toBe(0)
        ->and($dados['sessoes_sem_escala'])->toBe(0)
        ->and($dados['confirmacoes_pendentes'])->toBe(1)
        ->and(pendVarreuEbis($log))->toBeFalse();
});

it('B13 a leitura e idempotente e nao escreve nada', function () {
    $c = cenarioEscala();
    pendCenarioGestao($c, $c['chefe']);

    $antes = pendContagens();
    $cabecalho = pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id);

    $primeira = pendDados(pendGet($c['chefe'], $cabecalho));
    $segunda = pendDados(pendGet($c['chefe'], $cabecalho));

    expect($segunda)->toBe($primeira)
        ->and(pendContagens())->toBe($antes);
});

it('B14 usuario sem vinculo recebe zeros, nao erro', function () {
    $c = cenarioEscala();
    pendCenarioGestao($c, $c['chefe']);

    $semVinculo = Usuario::factory()->create();

    $dados = [];
    $log = pendContarConsultas(function () use ($semVinculo, &$dados): void {
        $dados = pendDados(pendGet($semVinculo));
    });

    expect($dados['escalas_a_aprovar'])->toBe(0)
        ->and($dados['trocas_a_decidir'])->toBe(0)
        ->and($dados['ofertas_a_escolher'])->toBe(0)
        ->and($dados['sessoes_sem_escala'])->toBe(0)
        ->and($dados['confirmacoes_pendentes'])->toBe(0)
        ->and($dados['vagas_abertas_para_mim'])->toBe(0)
        ->and(pendVarreuEbis($log))->toBeFalse();
});

it('B15 sessao sem escala nao acrescenta consulta nenhuma', function () {
    $c = cenarioEscala();
    $cabecalho = pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id);

    pendSessao($c, '2026-12-16');

    // Aquecimento: a primeira requisicao do teste pode resolver coisas que
    // ficam em cache de processo (config, papeis).
    pendContarConsultas(fn () => pendGet($c['chefe'], $cabecalho));
    $uma = pendContarConsultas(fn () => pendGet($c['chefe'], $cabecalho));

    foreach (['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'] as $dia) {
        pendSessao($c, $dia);
    }

    $cinco = pendContarConsultas(fn () => pendGet($c['chefe'], $cabecalho));

    // Sessoes sao carregadas uma vez por EBI e o intervalo (fuso da EBI) so e
    // resolvido para escala que pode ser aprovada: 1 ou 5 sessoes sem escala
    // custam o mesmo.
    expect(count($cinco))->toBe(count($uma));
});

it('B16 a janela anda com o relogio local', function () {
    $c = cenarioEscala();
    $cabecalho = pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id);

    pendSessao($c, '2026-12-15');
    pendSessao($c, '2026-12-14');
    pendSessao($c, '2026-12-13');

    $this->travelTo(CarbonImmutable::parse('2026-12-14 23:30:00', 'America/Sao_Paulo'));
    expect(pendDados(pendGet($c['chefe'], $cabecalho))['sessoes_sem_escala'])->toBe(2);

    $this->travelTo(CarbonImmutable::parse('2026-12-15 00:30:00', 'America/Sao_Paulo'));
    expect(pendDados(pendGet($c['chefe'], $cabecalho))['sessoes_sem_escala'])->toBe(1);
});

it('B17 sem token responde 401', function () {
    test()->getJson(pendUrl())->assertStatus(401);
});

it('B20 as janelas usam o fuso da EBI, nao um fuso fixo', function () {
    $c = cenarioEscala();
    $c['igreja']->forceFill(['timezone' => 'America/Manaus'])->save();

    // 23:30 de 13/01 em Manaus (UTC-4) e 03:30Z de 14/01: o ultimo instante da
    // janela local. Com um fuso fixo de Sao Paulo ele ficaria de fora.
    $inicio = CarbonImmutable::parse('2027-01-13 23:30:00', 'America/Manaus');

    $sessao = Sessao::factory()->create([
        'ebi_id' => $c['ebi']->id,
        'igreja_id' => $c['igreja']->id,
        'inicio_previsto' => $inicio->utc()->toDateTimeString(),
        'fim_previsto' => $inicio->addMinutes(90)->utc()->toDateTimeString(),
        'status' => Sessao::STATUS_PREVISTA,
    ]);

    $escala = pendEscala($c, $sessao, ['status' => Escala::STATUS_APROVADA]);
    pendTroca(
        pendMembro($escala, $c['auxi']->id, EscalaMembro::FUNCAO_AUXILIAR, EscalaMembro::STATUS_TROCA_SOLICITADA),
        $c['auxi']->id,
    );
    pendMembro($escala, $c['coord']->id, EscalaMembro::FUNCAO_COORDENADORA, EscalaMembro::STATUS_ESCALADO);
    pendVaga($escala);

    $chefe = pendDados(pendGet($c['chefe'], pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id)));
    $coord = pendDados(pendGet($c['coord'], pendCabecalho('coordenadora', 'ebi', $c['ebi']->id)));

    expect($chefe['trocas_a_decidir'])->toBe(1)
        ->and($coord['ofertas_a_escolher'])->toBe(1)
        ->and($coord['confirmacoes_pendentes'])->toBe(1)
        // A vaga do painel pessoal segue o mesmo fuso; a chefe nao e membro da
        // escala, entao a vaga aparece para ela.
        ->and($chefe['vagas_abertas_para_mim'])->toBe(1);

    // O instante seguinte ao fim da janela local fica de fora em qualquer fuso.
    $depois = CarbonImmutable::parse('2027-01-14 00:30:00', 'America/Manaus');

    Sessao::query()->whereKey($sessao->id)->update([
        'inicio_previsto' => $depois->utc()->toDateTimeString(),
        'fim_previsto' => $depois->addMinutes(90)->utc()->toDateTimeString(),
    ]);

    $chefeDepois = pendDados(pendGet($c['chefe'], pendCabecalho('coordenadora_chefe', 'ebi', $c['ebi']->id)));
    $coordDepois = pendDados(pendGet($c['coord'], pendCabecalho('coordenadora', 'ebi', $c['ebi']->id)));

    expect($chefeDepois['trocas_a_decidir'])->toBe(0)
        ->and($coordDepois['ofertas_a_escolher'])->toBe(0)
        ->and($coordDepois['confirmacoes_pendentes'])->toBe(0)
        ->and($chefeDepois['vagas_abertas_para_mim'])->toBe(0);
});

// ---------------------------------------------------------------------------
// B18-B19: territorio
// ---------------------------------------------------------------------------

it('B18 sem cabecalho com mais de um vinculo nao ha uniao de territorios', function () {
    $a = cenarioEscala();
    $b = cenarioEscala();

    // Um unico usuario com gestao em duas EBIs de igrejas diferentes: chefe da
    // EBI A e adm_igreja da igreja B.
    pendRevogarChefe($a['ebi']->id);
    pendRevogarChefe($b['ebi']->id);

    $gestor = membroEscala('coordenadora_chefe', 'ebi', $a['ebi']->id);
    pendAdicionarVinculo($gestor, 'adm_igreja', 'igreja', $b['igreja']->id);

    pendEquipeMinima($a, pendEscala($a, pendSessao($a, '2026-12-16')));
    pendEquipeMinima($b, pendEscala($b, pendSessao($b, '2026-12-16')));

    pendGet($gestor)->assertStatus(422)->assertJsonPath('code', 'acting_scope_obrigatorio');

    // Um cabecalho explicito escolhe uma EBI e nada e somado.
    $escolhida = pendDados(pendGet($gestor, pendCabecalho('coordenadora_chefe', 'ebi', $a['ebi']->id)));
    expect($escolhida['escalas_a_aprovar'])->toBe(1);

    // Papel sem gestao de escala nao soma EBI nenhuma.
    $dados = [];
    $log = pendContarConsultas(function () use ($a, &$dados): void {
        $dados = pendDados(pendGet($a['ministro'], pendCabecalho('ministerio_local', 'ebi', $a['ebi']->id)));
    });

    expect($dados['escalas_a_aprovar'])->toBe(0)
        ->and($dados['trocas_a_decidir'])->toBe(0)
        ->and($dados['ofertas_a_escolher'])->toBe(0)
        ->and($dados['sessoes_sem_escala'])->toBe(0)
        ->and(pendVarreuEbis($log))->toBeFalse();

    // Escopo central (super_admin): idem, sem varredura de EBIs.
    $super = criarUsuarioComPapel('super_admin', 'central');
    $dados = [];
    $log = pendContarConsultas(function () use ($super, &$dados): void {
        $dados = pendDados(pendGet($super));
    });

    expect($dados['escalas_a_aprovar'])->toBe(0)
        ->and($dados['sessoes_sem_escala'])->toBe(0)
        ->and(pendVarreuEbis($log))->toBeFalse();
});

it('B19 o adm_igreja ve as EBIs da igreja, sem somar outras igrejas', function () {
    $a = cenarioEscala();
    $b = cenarioEscala();

    pendCenarioGestao($a, $a['chefe']);
    pendCenarioGestao($b, $b['chefe']);

    $cabecalhoA = pendCabecalho('coordenadora_chefe', 'ebi', $a['ebi']->id);
    $cabecalhoB = pendCabecalho('coordenadora_chefe', 'ebi', $b['ebi']->id);

    expect(pendDados(pendGet($a['chefe'], $cabecalhoA))['escalas_a_aprovar'])->toBe(1);
    expect(pendDados(pendGet($b['chefe'], $cabecalhoB))['escalas_a_aprovar'])->toBe(1);

    // Sem chefe vigente, o adm_igreja da igreja A assume as duas pendencias de
    // gestao da EBI A — e nao ve a igreja B.
    pendRevogarChefe($a['ebi']->id);
    pendRevogarChefe($b['ebi']->id);

    $adm = membroEscala('adm_igreja', 'igreja', $a['igreja']->id);
    $dados = pendDados(pendGet($adm, pendCabecalho('adm_igreja', 'igreja', $a['igreja']->id)));

    expect($dados['escalas_a_aprovar'])->toBe(1)
        ->and($dados['trocas_a_decidir'])->toBe(1)
        ->and($dados['ofertas_a_escolher'])->toBe(0)
        ->and($dados['sessoes_sem_escala'])->toBe(1);
});

// ---------------------------------------------------------------------------

/**
 * Vinculo com inicio futuro: existe, mas nao vale na data da sessao.
 */
function pendAdicionarVinculoComInicio(Usuario $usuario, string $papel, string $tipo, string $escopoId, string $inicio): VinculoAcesso
{
    return VinculoAcesso::query()->create([
        'usuario_id' => $usuario->id,
        'papel_id' => Papel::query()->where('codigo', $papel)->value('id'),
        'tipo_escopo' => $tipo,
        'escopo_id' => $escopoId,
        'inicio' => $inicio,
        'fim' => null,
        'status' => 'ativo',
    ]);
}

/** @return array<string, int> */
function pendContagens(): array
{
    $tabelas = [
        'escala',
        'escala_membro',
        'vaga_escala',
        'oferta_vaga_escala',
        'solicitacao_troca_escala',
        'sessao',
        'evento_auditoria',
    ];

    $contagens = [];

    foreach ($tabelas as $tabela) {
        $contagens[$tabela] = DB::table($tabela)->count();
    }

    return $contagens;
}
