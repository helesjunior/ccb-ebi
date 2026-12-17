<?php

namespace App\Domain\Escalas\Services;

use App\Domain\Auditoria\Contracts\RegistrarEvento;
use App\Domain\Escalas\Contracts\GerirEscala;
use App\Domain\Escalas\Models\Equipe;
use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use App\Domain\Escalas\Models\OfertaVagaEscala;
use App\Domain\Escalas\Models\SolicitacaoTrocaEscala;
use App\Domain\Escalas\Models\VagaEscala;
use App\Domain\Identidade\Contracts\ConsultarEquipeEbi;
use App\Domain\Identidade\Contracts\ContextoDecisao;
use App\Domain\Organizacao\Contracts\ConsultarEbi;
use App\Domain\Organizacao\Contracts\EbiDados;
use App\Domain\Sessoes\Contracts\ConsultarSessao;
use App\Domain\Sessoes\Contracts\IntervaloSessao;
use App\Support\ProblemException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/**
 * Escrita da escala (RF-07): criar, mudar a estimativa, incluir, retirar e
 * mudar funcao. Toda regra que depende do estado da escala roda dentro da
 * `TravaEscala`; a criacao e uma transacao propria porque a escala ainda nao
 * existe para ser travada.
 *
 * Qualquer alteracao desfaz a aprovacao: a escala volta a `prevista`, o aviso
 * de equipe minima deixa de valer e as trocas pendentes sao canceladas (o
 * membro volta ao status anterior).
 */
class GerenciadorEscala implements GerirEscala
{
    private const STATUS_SESSAO_ACEITOS = ['prevista', 'aberta'];

    public function __construct(
        private readonly ConsultarSessao $sessoes,
        private readonly ConsultarEbi $ebis,
        private readonly ConsultarEquipeEbi $equipe,
        private readonly TravaEscala $trava,
        private readonly RegistrarEvento $auditoria,
        private readonly QuemAprova $quemAprova,
        private readonly AvaliadorEquipe $avaliador,
        private readonly CancelamentoTroca $trocas,
        private readonly EncerradorVaga $vagas,
        private readonly DonaDaEscala $dona,
    ) {}

    public function criar(string $sessaoId, int $estimativa, array $membros, ContextoDecisao $contexto, ?string $autorId, string $equipeId): Escala
    {
        $sessao = $this->sessaoEditavel($sessaoId);
        $ebi = $this->ebi($sessao->ebiId);
        $equipe = $this->equipeValida($sessao, $equipeId, $contexto);
        $funcoes = $this->validarMembros($sessao, $membros, []);

        try {
            return DB::transaction(function () use ($sessao, $ebi, $estimativa, $membros, $funcoes, $autorId, $equipe): Escala {
                $escala = Escala::query()->create([
                    'sessao_id' => $sessao->id,
                    'equipe_id' => (string) $equipe->id,
                    'ebi_id' => $sessao->ebiId,
                    'igreja_id' => $sessao->igrejaId,
                    'estimativa_participantes' => $estimativa,
                    'participantes_por_auxiliar' => $ebi->participantesPorAuxiliar,
                    'status' => Escala::STATUS_PREVISTA,
                    'criado_por' => $autorId,
                ]);

                foreach ($membros as $indice => $membro) {
                    EscalaMembro::query()->create([
                        'escala_id' => $escala->id,
                        'usuario_id' => $membro['usuario_id'],
                        'funcao' => $funcoes[$indice],
                        'status' => EscalaMembro::STATUS_ESCALADO,
                    ]);
                }

                $this->auditoria->registrar([
                    'acao' => 'escala.criada',
                    'recurso' => 'escala',
                    'ator_id' => $autorId,
                    'origem' => 'api',
                    'escopo' => 'ebi:'.$sessao->ebiId,
                    'metadados_minimizados' => [
                        'escala_id' => (string) $escala->id,
                        'sessao_id' => $sessao->id,
                        'equipe_id' => (string) $equipe->id,
                        'estimativa_participantes' => $estimativa,
                        'membros' => count($membros),
                        'status' => Escala::STATUS_PREVISTA,
                    ],
                ]);

                return $escala;
            });
        } catch (UniqueConstraintViolationException $e) {
            // Casa com a restricao da sessao, nunca com `sessao_id` solto: o SQL
            // do evento de auditoria gravado na mesma transacao carrega o
            // `sessao_id` nos metadados e mascararia qualquer outra violacao
            // como 409 escala_existente.
            $mensagem = $e->getMessage();

            if (! str_contains($mensagem, 'escala_sessao_id_unique') && ! str_contains($mensagem, 'escala.sessao_id')) {
                throw $e;
            }

            throw new ProblemException('escala_existente', 'Escala já existe', 409, 'Esta sessão já possui uma escala.');
        }
    }

    public function alterarEstimativa(string $escalaId, int $estimativa, ContextoDecisao $contexto, ?string $autorId): Escala
    {
        return $this->trava->executar($escalaId, function (Escala $escala) use ($escalaId, $estimativa, $contexto, $autorId): Escala {
            $this->dona->garantirGerir($escalaId, $contexto);
            $sessao = $this->sessaoEditavel((string) $escala->sessao_id);
            $escala->forceFill(['estimativa_participantes' => $estimativa]);

            return $this->salvarAlteracao($escala, $sessao, $autorId);
        });
    }

    public function incluirMembro(string $escalaId, string $usuarioId, string $funcao, ContextoDecisao $contexto, ?string $autorId): Escala
    {
        return $this->trava->executar($escalaId, function (Escala $escala) use ($escalaId, $usuarioId, $funcao, $contexto, $autorId): Escala {
            $this->dona->garantirGerir($escalaId, $contexto);
            $sessao = $this->sessaoEditavel((string) $escala->sessao_id);
            $this->validarMembros($sessao, [['usuario_id' => $usuarioId, 'funcao' => $funcao]], $this->usuariosAtivos($escala));

            EscalaMembro::query()->create([
                'escala_id' => $escala->id,
                'usuario_id' => $usuarioId,
                'funcao' => $funcao,
                'status' => EscalaMembro::STATUS_ESCALADO,
            ]);

            return $this->salvarAlteracao($escala, $sessao, $autorId, acrescimo: true);
        });
    }

    public function retirarMembro(string $membroId, ContextoDecisao $contexto, ?string $autorId): Escala
    {
        $escalaId = (string) EscalaMembro::query()->whereKey($membroId)->value('escala_id');

        return $this->trava->executar($escalaId, function (Escala $escala) use ($membroId, $contexto, $autorId): Escala {
            $this->dona->garantirGerir((string) $escala->id, $contexto);
            $sessao = $this->sessaoEditavel((string) $escala->sessao_id);
            $membro = $escala->membros()->whereKey($membroId)->first()
                ?? throw new ProblemException('not_found', 'Recurso não encontrado', 404, 'Membro não encontrado.');

            if ($membro->status === EscalaMembro::STATUS_SUBSTITUIDO) {
                throw new ProblemException('membro_em_estado_invalido', 'Membro em estado inválido', 409, 'Este membro já foi substituído.');
            }

            // A vaga aberta para este membro deixa de existir com ele.
            $this->vagas->cancelarAbertasDoMembro((string) $membro->id, VagaEscala::MOTIVO_RETIRADO, $autorId);

            $membro->delete();

            return $this->salvarAlteracao($escala, $sessao, $autorId);
        });
    }

    public function mudarFuncao(string $membroId, string $funcao, ContextoDecisao $contexto, ?string $autorId): Escala
    {
        $escalaId = (string) EscalaMembro::query()->whereKey($membroId)->value('escala_id');

        return $this->trava->executar($escalaId, function (Escala $escala) use ($membroId, $funcao, $contexto, $autorId): Escala {
            $this->dona->garantirGerir((string) $escala->id, $contexto);
            $sessao = $this->sessaoEditavel((string) $escala->sessao_id);
            $membro = $escala->membros()->whereKey($membroId)->first()
                ?? throw new ProblemException('not_found', 'Recurso não encontrado', 404, 'Membro não encontrado.');

            if ($membro->status === EscalaMembro::STATUS_SUBSTITUIDO) {
                throw new ProblemException('membro_em_estado_invalido', 'Membro em estado inválido', 409, 'Este membro já foi substituído.');
            }

            $this->validarMembros(
                $sessao,
                [['usuario_id' => (string) $membro->usuario_id, 'funcao' => $funcao]],
                array_diff($this->usuariosAtivos($escala), [(string) $membro->usuario_id]),
            );

            if ($membro->funcao !== $funcao) {
                // Mudar para `coordenadora` tira o membro da funcao da vaga: a
                // vaga so substitui auxiliar.
                if ($funcao !== EscalaMembro::FUNCAO_AUXILIAR) {
                    $this->vagas->cancelarAbertasDoMembro((string) $membro->id, VagaEscala::MOTIVO_FUNCAO, $autorId);
                }
                $membro->forceFill(['funcao' => $funcao])->save();
            }

            return $this->salvarAlteracao($escala, $sessao, $autorId);
        });
    }

    /**
     * Copia a escala de uma sessao para outra do mesmo EBI. A origem e lida
     * antes de autorizar: se ela sumir no meio (desfazer concorrente), o
     * resultado e 404, nunca 500, e a copia segue com os membros ja lidos. A
     * equipe do destino e carregada uma vez para o pre-filtro; a criacao ainda
     * revalida cada membro na data do destino.
     *
     * Se um membro perder a vigencia entre o pre-filtro e a revalidacao (corrida
     * com o encerramento do vinculo), ele entra em `ignorados` e a copia segue
     * com os demais — nao derruba a copia inteira com 422.
     *
     * @return array{escala: Escala, ignorados: list<array{usuario_id: string, motivo: string}>}
     */
    public function copiar(string $escalaOrigemId, string $sessaoDestinoId, ContextoDecisao $contexto, ?string $autorId): array
    {
        $origem = Escala::query()->findOrFail($escalaOrigemId);
        $membros = $origem->membros()->ativos()->get();
        $this->dona->garantirGerir($escalaOrigemId, $contexto);

        $destino = $this->sessao($sessaoDestinoId);

        if ($destino->ebiId !== (string) $origem->ebi_id) {
            throw new ProblemException(
                'sessao_fora_do_ebi',
                'Sessão fora do EBI',
                422,
                'A sessão de destino precisa ser do mesmo EBI da escala de origem.',
            );
        }

        $equipe = $this->equipe->equipe($destino->ebiId, $destino->igrejaId);
        $elegiveis = [];
        $ignorados = [];

        foreach ($membros as $membro) {
            $funcao = (string) $membro->funcao;

            if ($this->elegivelOuMotivo($destino, $equipe, (string) $membro->usuario_id, $funcao) !== null) {
                $ignorados[] = ['usuario_id' => (string) $membro->usuario_id, 'motivo' => 'membro_inelegivel'];

                continue;
            }

            $elegiveis[] = ['usuario_id' => (string) $membro->usuario_id, 'funcao' => $funcao];
        }

        [$escala, $ignorados] = DB::transaction(function () use ($origem, $destino, $sessaoDestinoId, $elegiveis, $contexto, $autorId, $ignorados): array {
            $restantes = $elegiveis;
            $escala = null;

            while (! $escala instanceof Escala) {
                try {
                    $escala = $this->criar(
                        $sessaoDestinoId,
                        (int) $origem->estimativa_participantes,
                        $restantes,
                        $contexto,
                        $autorId,
                        (string) $origem->equipe_id,
                    );
                } catch (ProblemException $e) {
                    if ($e->problemCode !== 'membro_inelegivel') {
                        throw $e;
                    }

                    // Reavalia com a equipe relida: quem perdeu a vigencia sai
                    // da copia e vira ignorado; os demais seguem para a nova
                    // tentativa. Sem ninguem para tirar, a corrida nao explica o
                    // erro e ele sobe.
                    [$restantes, $perdidos] = $this->separarInelegiveis($destino, $restantes);

                    if ($perdidos === []) {
                        throw $e;
                    }

                    $ignorados = array_merge($ignorados, $perdidos);
                }
            }

            $this->auditoria->registrar([
                'acao' => 'escala.copiada',
                'recurso' => 'escala',
                'ator_id' => $autorId,
                'origem' => 'api',
                'escopo' => 'ebi:'.$escala->ebi_id,
                'metadados_minimizados' => [
                    'escala_id' => (string) $escala->id,
                    'escala_origem_id' => (string) $origem->id,
                    'sessao_id' => $sessaoDestinoId,
                    'sessao_origem_id' => (string) $origem->sessao_id,
                    'copiados' => count($restantes),
                    'ignorados' => count($ignorados),
                ],
            ]);

            return [$escala, $ignorados];
        });

        return ['escala' => $escala, 'ignorados' => $ignorados];
    }

    /**
     * Relê a equipe do destino e separa quem deixou de ser elegivel.
     *
     * @param  array<int, array{usuario_id: string, funcao: string}>  $membros
     * @return array{0: array<int, array{usuario_id: string, funcao: string}>, 1: list<array{usuario_id: string, motivo: string}>}
     */
    private function separarInelegiveis(IntervaloSessao $destino, array $membros): array
    {
        $equipe = $this->equipe->equipe($destino->ebiId, $destino->igrejaId);
        $restantes = [];
        $perdidos = [];

        foreach ($membros as $membro) {
            if ($this->elegivelOuMotivo($destino, $equipe, $membro['usuario_id'], $membro['funcao']) !== null) {
                $perdidos[] = ['usuario_id' => $membro['usuario_id'], 'motivo' => 'membro_inelegivel'];

                continue;
            }

            $restantes[] = $membro;
        }

        return [$restantes, $perdidos];
    }

    /**
     * Desfaz a escala de uma sessao prevista ou aberta. Remove fisicamente, na
     * ordem: ofertas, trocas, vagas, membros e a escala. Audita `escala.desfeita`
     * antes dos deletes, na mesma transacao, com as contagens do que sai.
     */
    public function desfazer(string $escalaId, ContextoDecisao $contexto, ?string $autorId): void
    {
        $this->trava->executar($escalaId, function (Escala $escala) use ($escalaId, $contexto, $autorId): void {
            $this->dona->garantirGerir($escalaId, $contexto);
            $this->sessaoEditavel((string) $escala->sessao_id);

            $membroIds = $escala->membros()->ativos()->pluck('id')->all();
            $vagaIds = $escala->vagas()->pluck('id')->all();

            $this->auditoria->registrar([
                'acao' => 'escala.desfeita',
                'recurso' => 'escala',
                'ator_id' => $autorId,
                'origem' => 'api',
                'escopo' => 'ebi:'.$escala->ebi_id,
                'metadados_minimizados' => [
                    'escala_id' => (string) $escala->id,
                    'sessao_id' => (string) $escala->sessao_id,
                    'equipe_id' => (string) $escala->equipe_id,
                    'status_anterior' => (string) $escala->status,
                    'membros' => count($membroIds),
                    'trocas_pendentes' => SolicitacaoTrocaEscala::query()
                        ->whereIn('escala_membro_id', $membroIds)
                        ->where('status', SolicitacaoTrocaEscala::STATUS_PENDENTE)
                        ->count(),
                    'vagas_abertas' => $escala->vagas()->where('status', VagaEscala::STATUS_ABERTA)->count(),
                    'ofertas_pendentes' => OfertaVagaEscala::query()
                        ->whereIn('vaga_id', $vagaIds)
                        ->where('status', OfertaVagaEscala::STATUS_PENDENTE)
                        ->count(),
                ],
            ]);

            OfertaVagaEscala::query()->whereIn('vaga_id', $vagaIds)->delete();
            SolicitacaoTrocaEscala::query()->whereIn('escala_membro_id', $membroIds)->delete();
            VagaEscala::query()->where('escala_id', $escala->id)->delete();
            EscalaMembro::query()->where('escala_id', $escala->id)->delete();
            $escala->delete();
        });
    }

    /**
     * Aprova a escala, na ordem: quem aprova, estado da escala, estado da
     * sessao, vinculos dos membros e equipe minima. A primeira guarda que
     * recusa deixa a escala como estava.
     */
    public function aprovar(string $escalaId, ContextoDecisao $contexto, ?string $autorId): Escala
    {
        return $this->trava->executar($escalaId, function (Escala $escala) use ($contexto, $autorId): Escala {
            $sessao = $this->sessao((string) $escala->sessao_id);

            if (! $this->quemAprova->podeAprovarEscala($contexto, $sessao->ebiId, $sessao->igrejaId)) {
                throw new ProblemException('aprovador_invalido', 'Aprovador inválido', 403, 'Você não pode aprovar a escala deste EBI.');
            }

            if ($escala->status === Escala::STATUS_APROVADA) {
                throw new ProblemException('escala_em_estado_invalido', 'Escala em estado inválido', 409, 'Esta escala já está aprovada.');
            }

            if (! in_array($sessao->status, self::STATUS_SESSAO_ACEITOS, true)) {
                throw new ProblemException('sessao_em_estado_invalido', 'Sessão em estado inválido', 409, 'Só é possível aprovar a escala de uma sessão prevista ou aberta.');
            }

            if ($this->avaliador->semVinculo($escala, $sessao) !== []) {
                throw new ProblemException('membro_sem_vinculo', 'Membro sem vínculo', 422, 'Há membro escalado sem vínculo vigente na data da sessão.');
            }

            if (! $this->avaliador->equipeMinima($escala, $sessao)['atingida']) {
                throw new ProblemException('equipe_minima_nao_atingida', 'Equipe mínima não atingida', 422, 'A escala ainda não atinge a equipe mínima desta sessão.');
            }

            $escala->forceFill([
                'status' => Escala::STATUS_APROVADA,
                'aprovado_por' => $autorId,
                'aprovado_em' => now(),
            ])->save();

            $this->auditoria->registrar([
                'acao' => 'escala.aprovada',
                'recurso' => 'escala',
                'ator_id' => $autorId,
                'origem' => 'api',
                'escopo' => 'ebi:'.$sessao->ebiId,
                'metadados_minimizados' => [
                    'escala_id' => (string) $escala->id,
                    'sessao_id' => $sessao->id,
                    'status' => Escala::STATUS_APROVADA,
                ],
            ]);

            return $escala->refresh();
        });
    }

    /**
     * Presenca da equipe: so com a sessao encerrada. Valida todas as vagas
     * antes de gravar qualquer coisa; grava so o que muda e audita uma vez
     * quando algo mudou (reenviar o mesmo corpo nao gera evento).
     *
     * @param  array<int, array{id: string, presente: bool}>  $membros
     */
    public function registrarPresencaEquipe(string $escalaId, array $membros, ContextoDecisao $contexto, ?string $autorId): Escala
    {
        return $this->trava->executar($escalaId, function (Escala $escala) use ($escalaId, $membros, $contexto, $autorId): Escala {
            $this->dona->garantirGerir($escalaId, $contexto);
            $sessao = $this->sessao((string) $escala->sessao_id);

            if ($sessao->status !== 'encerrada') {
                throw new ProblemException('sessao_em_estado_invalido', 'Sessão em estado inválido', 409, 'Só é possível registrar a presença da equipe depois de encerrar a sessão.');
            }

            /** @var array<string, EscalaMembro> $vagas */
            $vagas = $escala->membros()->ativos()->get()
                ->keyBy(fn (EscalaMembro $membro): string => (string) $membro->id)
                ->all();

            $antes = [];
            $depois = [];

            foreach ($membros as $item) {
                $membro = $vagas[(string) $item['id']] ?? null;

                if ($membro === null) {
                    throw new ProblemException('membro_invalido', 'Membro inválido', 422, 'Há membro informado que não pertence a esta escala.');
                }

                $valor = (bool) $item['presente'];

                if ($membro->presente !== $valor) {
                    $antes[(string) $membro->id] = $membro->presente;
                    $depois[(string) $membro->id] = $valor;
                    $membro->forceFill([
                        'presente' => $valor,
                        'presenca_registrada_por' => $autorId,
                        'presenca_registrada_em' => now(),
                    ])->save();
                }
            }

            if ($depois !== []) {
                $this->auditoria->registrar([
                    'acao' => 'escala.presenca_equipe',
                    'recurso' => 'escala',
                    'ator_id' => $autorId,
                    'origem' => 'api',
                    'escopo' => 'ebi:'.$sessao->ebiId,
                    'metadados_minimizados' => [
                        'escala_id' => (string) $escala->id,
                        'sessao_id' => $sessao->id,
                        'antes' => $antes,
                        'depois' => $depois,
                    ],
                ]);
            }

            return $escala->refresh();
        });
    }

    /**
     * Persiste a alteracao. Por padrao desfaz a aprovacao: volta a prevista,
     * copia o divisor atual do EBI, mantem a confirmacao e cancela as trocas
     * pendentes. Num acrescimo (`$acrescimo`) a aprovacao fica como esta: a
     * dona so aumenta a equipe, o divisor e o da aprovacao e as trocas seguem.
     */
    private function salvarAlteracao(Escala $escala, IntervaloSessao $sessao, ?string $autorId, bool $acrescimo = false): Escala
    {
        if ($acrescimo) {
            $this->auditoria->registrar([
                'acao' => 'escala.alterada',
                'recurso' => 'escala',
                'ator_id' => $autorId,
                'origem' => 'api',
                'escopo' => 'ebi:'.$sessao->ebiId,
                'metadados_minimizados' => [
                    'escala_id' => (string) $escala->id,
                    'sessao_id' => $sessao->id,
                    'voltou_prevista' => false,
                    'estimativa_participantes' => (int) $escala->estimativa_participantes,
                    'trocas_canceladas' => 0,
                ],
            ]);

            return $escala->refresh();
        }

        $voltouPrevista = $escala->status !== Escala::STATUS_PREVISTA;
        $ebi = $this->ebi($sessao->ebiId);

        $escala->forceFill([
            'status' => Escala::STATUS_PREVISTA,
            'aprovado_por' => null,
            'aprovado_em' => null,
            'participantes_por_auxiliar' => $ebi->participantesPorAuxiliar,
        ])->save();

        $canceladas = $this->trocas->cancelarPendentes((string) $escala->id, null, 'escala alterada', $autorId);

        $this->auditoria->registrar([
            'acao' => 'escala.alterada',
            'recurso' => 'escala',
            'ator_id' => $autorId,
            'origem' => 'api',
            'escopo' => 'ebi:'.$sessao->ebiId,
            'metadados_minimizados' => [
                'escala_id' => (string) $escala->id,
                'sessao_id' => $sessao->id,
                'voltou_prevista' => $voltouPrevista,
                'estimativa_participantes' => (int) $escala->estimativa_participantes,
                'trocas_canceladas' => $canceladas,
            ],
        ]);

        return $escala->refresh();
    }

    /**
     * Intervalo da sessao pelo id; inexistente e 404 (sem olhar o status).
     */
    private function sessao(string $sessaoId): IntervaloSessao
    {
        return $this->sessoes->intervalos([$sessaoId])[$sessaoId]
            ?? throw new ProblemException('not_found', 'Recurso não encontrado', 404, 'Sessão não encontrada.');
    }

    /**
     * Sessao que aceita escala: `prevista` ou `aberta`. Inexistente e 404;
     * cancelada/encerrada e 409.
     */
    private function sessaoEditavel(string $sessaoId): IntervaloSessao
    {
        $sessao = $this->sessao($sessaoId);

        if (! in_array($sessao->status, self::STATUS_SESSAO_ACEITOS, true)) {
            throw new ProblemException(
                'sessao_em_estado_invalido',
                'Sessão em estado inválido',
                409,
                'Só é possível montar a escala de uma sessão prevista ou aberta.',
            );
        }

        return $sessao;
    }

    private function ebi(string $ebiId): EbiDados
    {
        return $this->ebis->dados($ebiId)
            ?? throw new ProblemException('not_found', 'Recurso não encontrado', 404, 'EBI não encontrada.');
    }

    /**
     * Valida funcao, elegibilidade, vigencia e duplicidade de cada membro.
     * `$jaAtivos` sao os usuarios que ja ocupam vaga (para a duplicidade).
     *
     * @param  array<int, array{usuario_id: string, funcao: string}>  $membros
     * @param  array<int, string>  $jaAtivos
     * @return array<int, string> funcao normalizada por indice
     */
    private function validarMembros(IntervaloSessao $sessao, array $membros, array $jaAtivos): array
    {
        $funcoes = [];
        $vistos = array_fill_keys($jaAtivos, true);

        foreach ($membros as $indice => $membro) {
            $funcao = $this->funcaoValida($membro['funcao']);

            if (isset($vistos[$membro['usuario_id']])) {
                throw new ProblemException('membro_ja_escalado', 'Membro já escalado', 422, 'Esta pessoa já está na escala desta sessão.');
            }
            $vistos[$membro['usuario_id']] = true;

            $this->garantirElegivel($sessao, $membro['usuario_id'], $funcao);
            $funcoes[$indice] = $funcao;
        }

        return $funcoes;
    }

    /**
     * Equipe de origem da escala: obrigatoria, do mesmo EBI da sessao, com a
     * dona com vinculo vigente hoje. A `coordenadora` so monta a propria equipe;
     * a chefia e o `adm_igreja` montam por qualquer uma do EBI.
     */
    private function equipeValida(IntervaloSessao $sessao, string $equipeId, ContextoDecisao $contexto): Equipe
    {
        if (trim($equipeId) === '') {
            throw new ProblemException('equipe_obrigatoria', 'Equipe obrigatória', 422, 'Informe a equipe da coordenadora que monta esta escala.');
        }

        $equipe = Equipe::query()->find($equipeId);

        if ($equipe !== null
            && (string) $equipe->ebi_id === $sessao->ebiId
            && ($contexto->papelCodigo !== 'coordenadora' || (string) $equipe->coordenadora_id === $contexto->usuarioId)) {
            $papeis = $this->equipe->papeisVigentesHoje([(string) $equipe->coordenadora_id], $sessao->ebiId, $sessao->igrejaId);

            if (array_intersect($papeis[(string) $equipe->coordenadora_id] ?? [], ['coordenadora', 'coordenadora_chefe']) !== []) {
                return $equipe;
            }
        }

        throw new ProblemException('equipe_invalida', 'Equipe inválida', 422, 'Esta equipe não pertence a uma coordenadora vigente deste EBI.');
    }

    private function garantirElegivel(IntervaloSessao $sessao, string $usuarioId, string $funcao): void
    {
        $motivo = $this->elegivelOuMotivo($sessao, $this->equipe->equipe($sessao->ebiId, $sessao->igrejaId), $usuarioId, $funcao);

        if ($motivo !== null) {
            throw new ProblemException($motivo, 'Membro inelegível', 422, 'Esta pessoa não é elegível para esta função na data da sessão.');
        }
    }

    /**
     * Elegibilidade de um membro na data da sessao. Recebe a equipe ja
     * carregada para a copia consultar uma vez por copia, nao por membro.
     * Devolve o codigo do motivo ou `null` quando a pessoa pode ser escalada.
     *
     * @param  array<int, array{usuario_id: string, nome: string, papeis: array<int, string>}>  $equipe
     */
    private function elegivelOuMotivo(IntervaloSessao $sessao, array $equipe, string $usuarioId, string $funcao): ?string
    {
        $papeis = null;

        foreach ($equipe as $membro) {
            if ($membro['usuario_id'] === $usuarioId) {
                $papeis = $membro['papeis'];
                break;
            }
        }

        if ($papeis === null || array_intersect($papeis, EscalaMembro::PAPEIS_POR_FUNCAO[$funcao]) === []) {
            return 'membro_inelegivel';
        }

        $vigencias = $this->equipe->vigencias([$usuarioId], $sessao->ebiId, $sessao->igrejaId)[$usuarioId] ?? [];

        return $this->vigenteNaData($vigencias, $sessao->dataLocal, $funcao) ? null : 'membro_inelegivel';
    }

    /**
     * @param  array<int, array{papel: string, inicio: string, fim: ?string}>  $vigencias
     */
    private function vigenteNaData(array $vigencias, string $dataLocal, string $funcao): bool
    {
        $aceitos = EscalaMembro::PAPEIS_POR_FUNCAO[$funcao];

        foreach ($vigencias as $vigencia) {
            if (! in_array($vigencia['papel'], $aceitos, true)) {
                continue;
            }

            $inicio = substr($vigencia['inicio'], 0, 10);
            $fim = $vigencia['fim'] === null ? null : substr($vigencia['fim'], 0, 10);

            if ($inicio <= $dataLocal && ($fim === null || $fim >= $dataLocal)) {
                return true;
            }
        }

        return false;
    }

    private function funcaoValida(string $funcao): string
    {
        if (! array_key_exists($funcao, EscalaMembro::PAPEIS_POR_FUNCAO)) {
            throw new ProblemException('membro_invalido', 'Membro inválido', 422, 'Função inválida na escala.');
        }

        return $funcao;
    }

    /** @return array<int, string> */
    private function usuariosAtivos(Escala $escala): array
    {
        return $escala->membros()->ativos()->pluck('usuario_id')->map(fn ($id): string => (string) $id)->all();
    }
}
