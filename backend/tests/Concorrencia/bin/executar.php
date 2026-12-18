<?php

/**
 * Executa UMA operacao de escala (ou de presenca) num processo proprio (concorrencia real:
 * conexao de banco independente). Chamado por tests/Concorrencia/Suporte.php.
 *
 * Uso: php executar.php <acao> <id> <alvo> <usuarioId> <papel> <escopo>
 *   - escolher: id = oferta,  alvo ignorado
 *   - cancelar: id = vaga,    alvo ignorado
 *   - oferecer: id = vaga,    alvo ignorado
 *   - retirar:  id = membro,  alvo ignorado
 *   - incluir:  id = escala,  alvo = usuario incluido (funcao auxiliar)
 *   - criar:    id = sessao,  alvo = equipe (o ator entra como coordenadora)
 *   - copiar:   id = escala de origem, alvo = sessao de destino
 *   - desfazer: id = escala,  alvo ignorado
 *   - transferir: id = escala, alvo = nova dona
 *   - transferir_equipe: id = equipe, alvo = nova coordenadora
 *   - decidir:  id = troca,   alvo = substituto
 *   - contingencia: id = sessao, alvo = participantes separados por virgula
 *   escopo = `ebi:<id>`.
 *
 * Imprime `ok` ou `code:<problema>` na primeira linha.
 */

use App\Domain\Escalas\Contracts\GerirDonaEscala;
use App\Domain\Escalas\Contracts\GerirEscala;
use App\Domain\Escalas\Contracts\GerirTrocaEscala;
use App\Domain\Escalas\Contracts\GerirVagaEscala;
use App\Domain\Identidade\Contracts\ContextoDecisao;
use App\Domain\Sessoes\Contracts\RegistrarPresenca;
use App\Support\ProblemException;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Database\Eloquent\ModelNotFoundException;

if (getenv('TESTE_PGSQL') !== '1') {
    fwrite(STDERR, "TESTE_PGSQL=1 e obrigatorio.\n");
    exit(2);
}

require __DIR__.'/../../../vendor/autoload.php';

$app = require __DIR__.'/../../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

[, $acao, $id, $alvo, $usuarioId, $papel, $escopo] = $argv;

[$tipo, $escopoId] = array_pad(explode(':', $escopo, 2), 2, '');

$contexto = new ContextoDecisao(
    usuarioId: $usuarioId,
    papelCodigo: $papel,
    tipoEscopo: $tipo,
    escopoId: $escopoId,
);

try {
    match ($acao) {
        'escolher' => $app->make(GerirVagaEscala::class)->escolher($id, $contexto, $usuarioId),
        'cancelar' => $app->make(GerirVagaEscala::class)->cancelar($id, $contexto, $usuarioId),
        'oferecer' => $app->make(GerirVagaEscala::class)->oferecer($id, $usuarioId),
        'retirar' => $app->make(GerirEscala::class)->retirarMembro($id, $contexto, $usuarioId),
        'incluir' => $app->make(GerirEscala::class)->incluirMembro($id, $alvo, 'auxiliar', $contexto, $usuarioId),
        'criar' => $app->make(GerirEscala::class)->criar(
            $id,
            8,
            [['usuario_id' => $usuarioId, 'funcao' => 'coordenadora']],
            $contexto,
            $usuarioId,
            $alvo,
        ),
        'copiar' => $app->make(GerirEscala::class)->copiar($id, $alvo, $contexto, $usuarioId, false),
        'desfazer' => $app->make(GerirEscala::class)->desfazer($id, $contexto, $usuarioId),
        'transferir' => $app->make(GerirDonaEscala::class)->transferirEscala($id, $alvo, $contexto, $usuarioId, true, 'falta_na_sessao'),
        'transferir_equipe' => $app->make(GerirDonaEscala::class)->transferirEquipe($id, $alvo, $contexto, $usuarioId, true, 'falta_na_sessao'),
        'decidir' => $app->make(GerirTrocaEscala::class)->decidir($id, 'aprovar', $alvo, null, $contexto, $usuarioId),
        'contingencia' => $app->make(RegistrarPresenca::class)->registrarContingenciaLote($id, explode(',', $alvo), 'lista em papel', $usuarioId),
        default => throw new RuntimeException("Acao desconhecida: {$acao}"),
    };

    echo "ok\n";
} catch (ProblemException $e) {
    echo 'code:'.$e->problemCode."\n";
} catch (ModelNotFoundException) {
    // O HTTP traduz o findOrFail em 404; aqui a corrida so precisa do codigo.
    echo "code:not_found\n";
}
