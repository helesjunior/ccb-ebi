<?php

use App\Domain\Auditoria\Models\EventoAuditoria;
use App\Domain\Escalas\Contracts\GerirDonaEscala;
use App\Domain\Escalas\Models\Equipe;
use App\Domain\Escalas\Models\EquipeMembro;
use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use App\Domain\Identidade\Contracts\ContextoDecisao;
use App\Domain\Identidade\Models\Papel;
use App\Domain\Identidade\Models\Usuario;
use App\Domain\Identidade\Models\VinculoAcesso;
use App\Domain\Sessoes\Models\Sessao;
use App\Support\ProblemException;
use Database\Seeders\PapelSeeder;
use Illuminate\Support\Str;

/**
 * Super-testador (ADR-0037): casos adversariais da continuidade da escala.
 * Isolamento entre EBIs, escopo de atuacao, `alcanca` falso no servico,
 * reuso de Idempotency-Key, privacidade da auditoria e equipe com escalas em
 * estados mistos. Helpers proprios (prefixo `adv`).
 */
beforeEach(fn () => $this->seed(PapelSeeder::class));

function advSessao(array $c, string $dia, string $status = Sessao::STATUS_PREVISTA): Sessao
{
    return Sessao::factory()->create([
        'ebi_id' => $c['ebi']->id, 'igreja_id' => $c['igreja']->id,
        'inicio_previsto' => "{$dia} 23:00:00",
        'fim_previsto' => date('Y-m-d', strtotime("{$dia} +1 day")).' 01:00:00',
        'status' => $status,
    ]);
}

function advEscala(array $c, ?Sessao $sessao = null): Escala
{
    $escala = Escala::factory()->create([
        'sessao_id' => ($sessao ?? $c['sessao'])->id,
        'equipe_id' => $c['equipe']->id,
        'ebi_id' => $c['ebi']->id,
        'igreja_id' => $c['igreja']->id,
        'dona_id' => $c['coord']->id,
        'estimativa_participantes' => 8,
        'participantes_por_auxiliar' => 4,
        'status' => Escala::STATUS_PREVISTA,
    ]);
    EscalaMembro::factory()->for($escala)->create(['usuario_id' => $c['coord']->id, 'funcao' => EscalaMembro::FUNCAO_COORDENADORA]);

    return $escala;
}

function advPost($teste, string $url, Usuario $quem, array $corpo, array $cabecalhos = [], ?string $chave = null)
{
    app('auth')->forgetGuards();

    return $teste->postJson($url, $corpo, authEscala($quem) + $cabecalhos + ['Idempotency-Key' => $chave ?? (string) Str::uuid()]);
}

function advEscopo(string $papel, string $ebiId): array
{
    return ['X-Acting-Scope' => "papel={$papel};escopo=ebi:{$ebiId}"];
}

function advVinculo(Usuario $u, string $papel, string $ebiId, array $extra = []): void
{
    VinculoAcesso::query()->create($extra + [
        'usuario_id' => $u->id,
        'papel_id' => Papel::query()->where('codigo', $papel)->value('id'),
        'tipo_escopo' => 'ebi',
        'escopo_id' => $ebiId,
        'inicio' => now()->subMonth()->toDateString(),
        'fim' => null,
        'status' => 'ativo',
    ]);
}

function advEventos(): int
{
    return EventoAuditoria::query()->where('acao', 'like', '%.dona_transferida')->count();
}

function advCodigo(Closure $acao): string
{
    try {
        $acao();
    } catch (ProblemException $e) {
        return $e->problemCode;
    }

    return 'sem_excecao';
}

it('SA1 coordenadora e chefe de outro EBI recebem 404 na equipe e na escala, sem efeito', function () {
    $c = cenarioEscala();
    $escala = advEscala($c);
    $o = cenarioEscala();

    advPost($this, "/api/v1/equipes/{$c['equipe']->id}/transfer-owner", $o['coord'], ['coordenadora_id' => $o['coord']->id])->assertNotFound();
    advPost($this, "/api/v1/equipes/{$c['equipe']->id}/transfer-owner", $o['chefe'], ['coordenadora_id' => $o['coord']->id])->assertNotFound();
    advPost($this, "/api/v1/schedules/{$escala->id}/transfer-owner", $o['coord'], ['coordenadora_id' => $o['coord']->id])->assertNotFound();
    advPost($this, "/api/v1/schedules/{$escala->id}/transfer-owner", $o['chefe'], ['coordenadora_id' => $o['coord']->id])->assertNotFound();

    expect($c['equipe']->fresh()->coordenadora_id)->toBe($c['coord']->id)
        ->and($escala->fresh()->dona_id)->toBe($c['coord']->id)
        ->and(advEventos())->toBe(0);
});

it('SA2 a chefe do EBI nao entrega a conducao a coordenadora de outro EBI nem a vinculo encerrado', function () {
    $c = cenarioEscala();
    $escala = advEscala($c);
    $o = cenarioEscala();
    $encerrada = Usuario::factory()->create();
    advVinculo($encerrada, 'coordenadora', $c['ebi']->id, ['inicio' => now()->subYear()->toDateString(), 'fim' => now()->subDay()->toDateString()]);

    foreach ([$o['coord']->id, $encerrada->id, '01HZZZZZZZZZZZZZZZZZZZZZZZ', "' OR 1=1 --"] as $destino) {
        advPost($this, "/api/v1/equipes/{$c['equipe']->id}/transfer-owner", $c['chefe'], ['coordenadora_id' => $destino])
            ->assertStatus(422)->assertJsonPath('code', 'coordenadora_invalida');
        advPost($this, "/api/v1/schedules/{$escala->id}/transfer-owner", $c['chefe'], ['coordenadora_id' => $destino])
            ->assertStatus(422)->assertJsonPath('code', 'coordenadora_invalida');
    }

    expect($c['equipe']->fresh()->coordenadora_id)->toBe($c['coord']->id)
        ->and($escala->fresh()->dona_id)->toBe($c['coord']->id)
        ->and(advEventos())->toBe(0);
});

it('SA3 coordenadora em dois EBIs atuando pelo EBI B nao assume a equipe do EBI A', function () {
    $c = cenarioEscala();
    $escala = advEscala($c);
    $o = cenarioEscala();
    $dupla = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    advVinculo($dupla, 'coordenadora', $o['ebi']->id);

    advPost($this, "/api/v1/equipes/{$c['equipe']->id}/transfer-owner", $dupla, ['coordenadora_id' => $dupla->id], advEscopo('coordenadora', $o['ebi']->id))
        ->assertNotFound();
    advPost($this, "/api/v1/schedules/{$escala->id}/transfer-owner", $dupla, ['coordenadora_id' => $dupla->id], advEscopo('coordenadora', $o['ebi']->id))
        ->assertNotFound();
    expect($c['equipe']->fresh()->coordenadora_id)->toBe($c['coord']->id)
        ->and($escala->fresh()->dona_id)->toBe($c['coord']->id)
        ->and(advEventos())->toBe(0);

    // Controle: o mesmo pedido atuando pelo EBI A passa.
    advPost($this, "/api/v1/schedules/{$escala->id}/transfer-owner", $dupla, ['coordenadora_id' => $dupla->id], advEscopo('coordenadora', $c['ebi']->id))
        ->assertOk();
    expect($escala->fresh()->dona_id)->toBe($dupla->id);
});

it('SA4 cabecalho de escopo forjado (papel que a pessoa nao tem) e token de desafio MFA sao barrados', function () {
    $c = cenarioEscala();
    $escala = advEscala($c);
    $nova = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    // Coordenadora comum alegando ser chefe para entregar a outra pessoa.
    advPost($this, "/api/v1/equipes/{$c['equipe']->id}/transfer-owner", $nova, ['coordenadora_id' => $c['chefe']->id], advEscopo('coordenadora_chefe', $c['ebi']->id))
        ->assertForbidden();
    advPost($this, "/api/v1/schedules/{$escala->id}/transfer-owner", $nova, ['coordenadora_id' => $c['chefe']->id], advEscopo('coordenadora_chefe', $c['ebi']->id))
        ->assertForbidden();

    app('auth')->forgetGuards();
    $desafio = $c['chefe']->createToken('desafio', ['mfa:pendente'])->plainTextToken;
    $this->postJson("/api/v1/equipes/{$c['equipe']->id}/transfer-owner", ['coordenadora_id' => $nova->id], [
        'Authorization' => "Bearer {$desafio}", 'Idempotency-Key' => (string) Str::uuid(),
    ])->assertForbidden()->assertJsonPath('code', 'mfa_pendente');

    expect($c['equipe']->fresh()->coordenadora_id)->toBe($c['coord']->id)
        ->and($escala->fresh()->dona_id)->toBe($c['coord']->id)
        ->and(advEventos())->toBe(0);
});

it('SA5 alcanca falso no servico tira o poder de supervisao da chefe e do adm_igreja', function () {
    $c = cenarioEscala();
    $escala = advEscala($c);
    $nova = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    $o = cenarioEscala();
    $admIgreja = Usuario::factory()->create();
    VinculoAcesso::query()->create([
        'usuario_id' => $admIgreja->id,
        'papel_id' => Papel::query()->where('codigo', 'adm_igreja')->value('id'),
        'tipo_escopo' => 'igreja', 'escopo_id' => $c['igreja']->id,
        'inicio' => now()->subMonth()->toDateString(), 'fim' => null, 'status' => 'ativo',
    ]);
    $servico = app(GerirDonaEscala::class);
    $ebi = $c['ebi']->id;

    $chefe = new ContextoDecisao($c['chefe']->id, 'coordenadora_chefe', 'ebi', $ebi);
    $adm = new ContextoDecisao($admIgreja->id, 'adm_igreja', 'igreja', $c['igreja']->id);
    $chefeAlheia = new ContextoDecisao($o['chefe']->id, 'coordenadora_chefe', 'ebi', $ebi);

    // A chefe do proprio EBI cai no caminho de coordenadora: so para si.
    expect(advCodigo(fn () => $servico->transferirEquipe($c['equipe']->id, $nova->id, $chefe, $c['chefe']->id, false)))->toBe('so_pode_assumir_para_si')
        ->and(advCodigo(fn () => $servico->transferirEscala($escala->id, $nova->id, $chefe, $c['chefe']->id, false)))->toBe('so_pode_assumir_para_si')
        ->and(advCodigo(fn () => $servico->transferirEquipe($c['equipe']->id, $nova->id, $adm, $admIgreja->id, false)))->toBe('nao_e_coordenadora_do_ebi')
        ->and(advCodigo(fn () => $servico->transferirEscala($escala->id, $nova->id, $adm, $admIgreja->id, false)))->toBe('nao_e_coordenadora_do_ebi')
        // Chefe de outro EBI com contexto forjado apontando para este EBI.
        ->and(advCodigo(fn () => $servico->transferirEquipe($c['equipe']->id, $o['chefe']->id, $chefeAlheia, $o['chefe']->id, false)))->toBe('nao_e_coordenadora_do_ebi')
        ->and(advCodigo(fn () => $servico->transferirEscala($escala->id, $o['chefe']->id, $chefeAlheia, $o['chefe']->id, false)))->toBe('nao_e_coordenadora_do_ebi');

    expect($c['equipe']->fresh()->coordenadora_id)->toBe($c['coord']->id)
        ->and($escala->fresh()->dona_id)->toBe($c['coord']->id)
        ->and(advEventos())->toBe(0);
});

it('SA6 Idempotency-Key reaproveitada com outro corpo devolve a primeira resposta sem reexecutar', function () {
    $c = cenarioEscala();
    $nova = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    $outra = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    $chave = (string) Str::uuid();
    $url = "/api/v1/equipes/{$c['equipe']->id}/transfer-owner";

    advPost($this, $url, $c['chefe'], ['coordenadora_id' => $nova->id], [], $chave)->assertOk();
    $replay = advPost($this, $url, $c['chefe'], ['coordenadora_id' => $outra->id], [], $chave)->assertOk();

    // Comportamento atual (minor, global): replay silencioso da 1a resposta.
    expect($replay->json('equipe.coordenadora_id'))->toBe($nova->id)
        ->and($c['equipe']->fresh()->coordenadora_id)->toBe($nova->id)
        ->and(EventoAuditoria::query()->where('acao', 'equipe.dona_transferida')->count())->toBe(1);
});

it('SA7 motivo com texto livre e 422 sem efeito; ausente vira outro; servico normaliza valor desconhecido', function () {
    $c = cenarioEscala();
    $escala = advEscala($c);
    $nova = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    advPost($this, "/api/v1/equipes/{$c['equipe']->id}/transfer-owner", $c['chefe'], ['coordenadora_id' => $nova->id, 'motivo' => 'Ficou doente, internada no hospital'])
        ->assertStatus(422)->assertJsonValidationErrors('motivo');
    advPost($this, "/api/v1/schedules/{$escala->id}/transfer-owner", $c['chefe'], ['coordenadora_id' => $nova->id, 'motivo' => ['afastamento']])
        ->assertStatus(422)->assertJsonValidationErrors('motivo');
    expect(advEventos())->toBe(0)->and($escala->fresh()->dona_id)->toBe($c['coord']->id);

    advPost($this, "/api/v1/schedules/{$escala->id}/transfer-owner", $c['chefe'], ['coordenadora_id' => $nova->id])->assertOk();
    expect(EventoAuditoria::query()->where('acao', 'escala.dona_transferida')->sole()->metadados_minimizados['motivo'])->toBe('outro');

    app(GerirDonaEscala::class)->transferirEquipe(
        $c['equipe']->id,
        $nova->id,
        new ContextoDecisao($c['chefe']->id, 'coordenadora_chefe', 'ebi', $c['ebi']->id),
        $c['chefe']->id,
        true,
        'texto livre com dado sensivel',
    );
    expect(EventoAuditoria::query()->where('acao', 'equipe.dona_transferida')->sole()->metadados_minimizados['motivo'])->toBe('outro');
});

it('SA8 metadados minimizados: chaves fechadas, sem nome nem e-mail, e chaves forjadas no corpo sao ignoradas', function () {
    $c = cenarioEscala();
    $escala = advEscala($c);
    $nova = membroEscala('coordenadora', 'ebi', $c['ebi']->id);
    $intrusa = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    advPost($this, "/api/v1/equipes/{$c['equipe']->id}/transfer-owner", $c['chefe'], [
        'coordenadora_id' => $nova->id,
        'motivo' => 'afastamento',
        'dona_id' => $intrusa->id,
        'executada_por_id' => $intrusa->id,
        'ator_id' => $intrusa->id,
        'papel_executor' => 'adm_igreja',
        'autoatribuicao' => true,
    ])->assertOk();

    $equipe = EventoAuditoria::query()->where('acao', 'equipe.dona_transferida')->sole();
    $escalaEv = EventoAuditoria::query()->where('acao', 'escala.dona_transferida')->sole();

    expect(array_keys($equipe->metadados_minimizados))->toEqualCanonicalizing([
        'equipe_id', 'de_usuario_id', 'para_usuario_id', 'executada_por_id', 'papel_executor',
        'autoatribuicao', 'motivo', 'escalas_atualizadas', 'escalas_ignoradas', 'removeu_membro',
    ])->and(array_keys($escalaEv->metadados_minimizados))->toEqualCanonicalizing([
        'escala_id', 'de_usuario_id', 'para_usuario_id', 'executada_por_id', 'papel_executor',
        'autoatribuicao', 'membro_anterior_id', 'membro_criado_id', 'dona_antiga_funcao', 'motivo',
        'status_antes', 'status_depois',
    ])->and($equipe->metadados_minimizados['executada_por_id'])->toBe($c['chefe']->id)
        ->and($equipe->metadados_minimizados['papel_executor'])->toBe('supervisao')
        ->and($equipe->metadados_minimizados['autoatribuicao'])->toBeFalse()
        ->and($equipe->ator_id)->toBe($c['chefe']->id)
        ->and($escalaEv->ator_id)->toBe($c['chefe']->id)
        ->and($escala->fresh()->dona_id)->toBe($nova->id);

    $json = json_encode([$equipe->metadados_minimizados, $escalaEv->metadados_minimizados]);
    foreach ([$c['coord'], $nova, $c['chefe'], $intrusa] as $pessoa) {
        expect($json)->not->toContain($pessoa->nome)
            ->and($json)->not->toContain((string) $pessoa->email_normalizado);
    }
    expect($json)->not->toContain($intrusa->id);
});

it('SA9 equipe com escalas em estados mistos: so as editaveis mudam, auxiliar vai para ignoradas, coordenadora ja presente nao duplica', function () {
    $c = cenarioEscala();
    $nova = membroEscala('coordenadora', 'ebi', $c['ebi']->id);

    $prevista = advEscala($c);
    $aberta = advEscala($c, advSessao($c, '2027-01-02', Sessao::STATUS_ABERTA));
    $encerrada = advEscala($c, advSessao($c, '2027-01-09', Sessao::STATUS_ENCERRADA));
    $cancelada = advEscala($c, advSessao($c, '2027-01-16', Sessao::STATUS_CANCELADA));
    $comoAuxiliar = advEscala($c, advSessao($c, '2027-01-23'));
    EscalaMembro::factory()->for($comoAuxiliar)->create(['usuario_id' => $nova->id, 'funcao' => EscalaMembro::FUNCAO_AUXILIAR]);
    $jaCoordenadora = advEscala($c, advSessao($c, '2027-01-30'));
    EscalaMembro::factory()->for($jaCoordenadora)->create(['usuario_id' => $nova->id, 'funcao' => EscalaMembro::FUNCAO_COORDENADORA]);
    EquipeMembro::query()->create(['equipe_id' => $c['equipe']->id, 'usuario_id' => $nova->id, 'incluido_por' => $c['coord']->id]);

    $r = advPost($this, "/api/v1/equipes/{$c['equipe']->id}/transfer-owner", $nova, ['coordenadora_id' => $nova->id, 'motivo' => 'falta_na_sessao'])
        ->assertOk();

    expect($r->json('escalas_atualizadas'))->toEqualCanonicalizing([$prevista->id, $aberta->id, $jaCoordenadora->id])
        ->and($r->json('escalas_ignoradas'))->toBe([['escala_id' => $comoAuxiliar->id, 'motivo' => 'membro_ja_escalado']]);

    foreach ([$prevista, $aberta, $jaCoordenadora] as $e) {
        expect($e->fresh()->dona_id)->toBe($nova->id)
            ->and(EscalaMembro::query()->where('escala_id', $e->id)->where('usuario_id', $nova->id)
                ->where('status', '!=', EscalaMembro::STATUS_SUBSTITUIDO)->count())->toBe(1);
    }
    foreach ([$encerrada, $cancelada, $comoAuxiliar] as $e) {
        expect($e->fresh()->dona_id)->toBe($c['coord']->id)
            ->and(EscalaMembro::query()->where('escala_id', $e->id)->where('usuario_id', $c['coord']->id)->value('status'))
            ->not->toBe(EscalaMembro::STATUS_SUBSTITUIDO);
    }

    $evJa = EventoAuditoria::query()->where('acao', 'escala.dona_transferida')->get()
        ->first(fn ($ev) => $ev->metadados_minimizados['escala_id'] === $jaCoordenadora->id);
    $evEquipe = EventoAuditoria::query()->where('acao', 'equipe.dona_transferida')->sole()->metadados_minimizados;
    expect($evJa->metadados_minimizados['membro_criado_id'])->toBeNull()
        ->and(EventoAuditoria::query()->where('acao', 'escala.dona_transferida')->count())->toBe(3)
        ->and($evEquipe['removeu_membro'])->toBeTrue()
        ->and($evEquipe['autoatribuicao'])->toBeTrue()
        ->and($evEquipe['motivo'])->toBe('falta_na_sessao')
        ->and(EquipeMembro::query()->where('equipe_id', $c['equipe']->id)->where('usuario_id', $nova->id)->exists())->toBeFalse()
        ->and(Equipe::query()->where('ebi_id', $c['ebi']->id)->where('coordenadora_id', $nova->id)->count())->toBe(1);
});
