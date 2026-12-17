<?php

namespace App\Domain\Escalas\Services;

use App\Domain\Escalas\Contracts\ConsultarEscala;
use App\Domain\Escalas\Contracts\ConsultarPendenciasEscala;
use App\Domain\Escalas\Contracts\ConsultarVagaEscala;
use App\Domain\Escalas\Contracts\ProjecaoVaga;
use App\Domain\Escalas\Models\Equipe;
use App\Domain\Escalas\Models\Escala;
use App\Domain\Escalas\Models\EscalaMembro;
use App\Domain\Escalas\Models\SolicitacaoTrocaEscala;
use App\Domain\Escalas\Models\VagaEscala;
use App\Domain\Identidade\Contracts\ConsultarEquipeEbi;
use App\Domain\Identidade\Contracts\ContextoDecisao;
use App\Domain\Organizacao\Contracts\ConsultarEbi;
use App\Domain\Sessoes\Contracts\ConsultarSessao;
use App\Domain\Sessoes\Contracts\IntervaloSessao;
use App\Domain\Sessoes\Contracts\SessaoEbi;
use Carbon\CarbonImmutable;

/**
 * Contadores de pendencias de escala (RF-07). Cada contador responde a mesma
 * pergunta que a acao correspondente responderia: so conta o que a pessoa
 * realmente poderia aprovar, decidir, escolher, ver ou confirmar.
 *
 * A janela e de dias locais de cada EBI (fuso da igreja da EBI): o mesmo dia
 * local pode cair em outro dia UTC. Os contadores de gestao so olham as EBIs
 * que o chamador entregou (ja filtradas por papel e territorio); sem elas,
 * ficam em zero — o servico nunca varre EBIs por conta propria. Tudo vive em
 * variaveis locais: nada de estado mutavel entre requisicoes (Octane).
 */
class ConsultaPendenciasEscala implements ConsultarPendenciasEscala
{
    /** Sessoes em que ainda da para agir. */
    private const STATUS_SESSAO_ATIVOS = ['prevista', 'aberta'];

    /** Papeis que veem todas as sessoes sem escala do EBI. */
    private const PAPEIS_SUPERVISAO = ['coordenadora_chefe', 'adm_igreja'];

    public function __construct(
        private readonly ConsultarSessao $sessoes,
        private readonly ConsultarEscala $escalas,
        private readonly ConsultarVagaEscala $vagas,
        private readonly AvaliadorEquipe $avaliador,
        private readonly QuemAprova $quemAprova,
        private readonly DonaDaEscala $dona,
        private readonly ConsultarEquipeEbi $equipe,
        private readonly ConsultarEbi $ebis,
    ) {}

    public function pendencias(
        ContextoDecisao $contexto,
        string $usuarioId,
        array $ebisDeGestao,
        string $inicio,
        string $fim,
    ): array {
        $contadores = [
            'escalas_a_aprovar' => 0,
            'trocas_a_decidir' => 0,
            'ofertas_a_escolher' => 0,
            'sessoes_sem_escala' => 0,
        ];

        foreach ($ebisDeGestao as $ebiId) {
            // As sessoes do EBI sao carregadas uma unica vez e reaproveitadas
            // pelos dois contadores que dependem delas.
            $sessoes = $this->sessoes->listar($ebiId, $inicio, $fim);

            if ($sessoes === []) {
                continue;
            }

            // O dia local e o da EBI, nao um fuso fixo: em Manaus uma sessao
            // das 23:30 termina as 03:30Z do dia seguinte e ainda pertence a
            // janela.
            $fuso = $sessoes[0]->timezone;
            $deUtc = CarbonImmutable::parse($inicio, $fuso)->startOfDay()->utc()->toDateTimeString();
            $ateUtc = CarbonImmutable::parse($fim, $fuso)->endOfDay()->addSecond()->utc()->toDateTimeString();

            $ids = array_map(fn (SessaoEbi $sessao): string => $sessao->id, $sessoes);

            /** @var array<string, Escala> $escalas escala por sessao */
            $escalas = Escala::query()
                ->whereIn('sessao_id', $ids)
                ->with('membros')
                ->get()
                ->keyBy('sessao_id')
                ->all();

            // So as escalas que podem ser aprovadas precisam do intervalo (e do
            // fuso da EBI): sessao sem escala nao custa consulta nenhuma.
            $intervalos = $this->sessoes->intervalos($this->sessoesAAprovar($sessoes, $escalas));

            $contadores['escalas_a_aprovar'] += $this->escalasAAprovar($contexto, $ebiId, $sessoes, $intervalos, $escalas);
            $contadores['trocas_a_decidir'] += $this->trocasADecidir($contexto, $ebiId, $deUtc, $ateUtc);
            $contadores['ofertas_a_escolher'] += $this->ofertasAEscolher($contexto, $ebiId, $deUtc, $ateUtc);
            $contadores['sessoes_sem_escala'] += $this->sessoesSemEscala($contexto, $ebiId, $sessoes, array_keys($escalas));
        }

        // Os contadores pessoais nao sao de uma EBI so: usam o fuso da EBI do
        // contexto em que a pessoa esta atuando.
        $escoposDeEquipe = $this->dona->escoposDeEquipe($usuarioId);
        $fuso = $this->fusoDoContexto($contexto, $ebisDeGestao, $escoposDeEquipe);
        $deUtc = CarbonImmutable::parse($inicio, $fuso)->startOfDay()->utc()->toDateTimeString();
        $ateUtc = CarbonImmutable::parse($fim, $fuso)->endOfDay()->addSecond()->utc()->toDateTimeString();

        return [
            'inicio' => $inicio,
            'fim' => $fim,
            'escalas_a_aprovar' => $contadores['escalas_a_aprovar'],
            'trocas_a_decidir' => $contadores['trocas_a_decidir'],
            'ofertas_a_escolher' => $contadores['ofertas_a_escolher'],
            'sessoes_sem_escala' => $contadores['sessoes_sem_escala'],
            'confirmacoes_pendentes' => $this->confirmacoesPendentes($usuarioId, $deUtc, $ateUtc),
            'vagas_abertas_para_mim' => count($this->vagas->paraMim(
                $usuarioId,
                $escoposDeEquipe,
                $inicio,
                $fim,
                $fuso,
            )),
        ];
    }

    /**
     * Fuso da EBI em que a pessoa atua. O escopo `ebi` e o caso direto; no
     * escopo `igreja` vale o fuso da igreja (todas as EBIs dela compartilham),
     * obtido pela primeira EBI da igreja. Sem contexto resolvivel, cai para a
     * primeira EBI de gestao/equipe e, por fim, para o fuso da aplicacao.
     *
     * @param  array<int, string>  $ebisDeGestao
     * @param  array<int, array{ebi_id: ?string, igreja_id: string}>  $escoposDeEquipe
     */
    private function fusoDoContexto(ContextoDecisao $contexto, array $ebisDeGestao, array $escoposDeEquipe): string
    {
        $ebiId = null;

        if ($contexto->tipoEscopo === 'ebi' && $contexto->escopoId !== '') {
            $ebiId = $contexto->escopoId;
        } elseif ($contexto->tipoEscopo === 'igreja' && $contexto->escopoId !== '') {
            $ebis = $this->ebis->listarPorEscopo('igreja', $contexto->escopoId);
            $ebiId = $ebis[0]->id ?? null;
        }

        if ($ebiId === null) {
            $ebiId = $ebisDeGestao[0] ?? null;
        }

        if ($ebiId === null) {
            foreach ($escoposDeEquipe as $escopo) {
                if ($escopo['ebi_id'] !== null) {
                    $ebiId = $escopo['ebi_id'];

                    break;
                }

                $ebis = $this->ebis->listarPorEscopo('igreja', $escopo['igreja_id']);
                $ebiId = $ebis[0]->id ?? null;

                if ($ebiId !== null) {
                    break;
                }
            }
        }

        if ($ebiId === null) {
            return (string) config('app.timezone');
        }

        $dados = $this->ebis->dados($ebiId);

        return $dados === null ? (string) config('app.timezone') : $dados->timezone;
    }

    /**
     * Sessoes que ainda podem receber aprovacao: sessao ativa com escala
     * `prevista`. Sao as unicas cujo intervalo (fuso da EBI) e necessario.
     *
     * @param  array<int, SessaoEbi>  $sessoes
     * @param  array<string, Escala>  $escalas  escala por sessao
     * @return array<int, string>
     */
    private function sessoesAAprovar(array $sessoes, array $escalas): array
    {
        $ids = [];

        foreach ($sessoes as $sessao) {
            $escala = $escalas[$sessao->id] ?? null;

            if ($escala instanceof Escala
                && $escala->status === Escala::STATUS_PREVISTA
                && in_array($sessao->status, self::STATUS_SESSAO_ATIVOS, true)) {
                $ids[] = $sessao->id;
            }
        }

        return $ids;
    }

    /**
     * Escalas `prevista` que a pessoa aprovaria agora: ela aprova, todos os
     * membros tem vinculo vigente na data e a equipe minima esta atingida.
     *
     * @param  array<int, SessaoEbi>  $sessoes
     * @param  array<string, IntervaloSessao>  $intervalos
     * @param  array<string, Escala>  $escalas  escala por sessao
     */
    private function escalasAAprovar(
        ContextoDecisao $contexto,
        string $ebiId,
        array $sessoes,
        array $intervalos,
        array $escalas,
    ): int {
        $total = 0;

        foreach ($sessoes as $sessao) {
            $escala = $escalas[$sessao->id] ?? null;
            $intervalo = $intervalos[$sessao->id] ?? null;

            if (! $escala instanceof Escala
                || $escala->status !== Escala::STATUS_PREVISTA
                || $intervalo === null
                || ! in_array($sessao->status, self::STATUS_SESSAO_ATIVOS, true)) {
                continue;
            }

            // A autorizacao vem primeiro: para quem nao aprova, nada mais e consultado.
            if (! $this->quemAprova->podeAprovarEscala($contexto, $ebiId, $sessao->igrejaId)) {
                continue;
            }

            if ($this->avaliador->semVinculo($escala, $intervalo) !== []) {
                continue;
            }

            if (! $this->avaliador->equipeMinima($escala, $intervalo)['atingida']) {
                continue;
            }

            $total += 1;
        }

        return $total;
    }

    /**
     * Trocas pendentes que a pessoa decidiria: sessao `prevista`, escala
     * `aprovada` e ela no papel de decisao (quem pediu nao decide).
     */
    private function trocasADecidir(ContextoDecisao $contexto, string $ebiId, string $de, string $ate): int
    {
        /**
         * A linha carrega a igreja da escala (coluna do join), que nao existe no
         * modelo de troca; o formato fica declarado para o analisador estatico.
         *
         * @var array<int, SolicitacaoTrocaEscala&object{solicitante_id: string, igreja_id: string}> $trocas
         */
        $trocas = SolicitacaoTrocaEscala::query()
            ->join('escala_membro', 'escala_membro.id', '=', 'solicitacao_troca_escala.escala_membro_id')
            ->join('escala', 'escala.id', '=', 'escala_membro.escala_id')
            ->join('sessao', 'sessao.id', '=', 'escala.sessao_id')
            ->where('escala.ebi_id', $ebiId)
            ->where('solicitacao_troca_escala.status', SolicitacaoTrocaEscala::STATUS_PENDENTE)
            ->where('sessao.status', 'prevista')
            ->where('escala.status', Escala::STATUS_APROVADA)
            ->where('sessao.inicio_previsto', '>=', $de)
            ->where('sessao.inicio_previsto', '<', $ate)
            ->get(['solicitacao_troca_escala.solicitante_id', 'escala.igreja_id'])
            ->all();

        $total = 0;

        foreach ($trocas as $troca) {
            if ($this->quemAprova->podeDecidirTroca(
                $contexto,
                $ebiId,
                $troca->igreja_id,
                $troca->solicitante_id,
            )) {
                $total += 1;
            }
        }

        return $total;
    }

    /**
     * Escalas com vaga aberta e ao menos uma oferta pendente em que a pessoa e
     * a dona que escolhe (uma por escala, mesmo com varias vagas).
     */
    private function ofertasAEscolher(ContextoDecisao $contexto, string $ebiId, string $de, string $ate): int
    {
        $vagas = $this->vagas->doEbi($ebiId, $de, $ate, VagaEscala::STATUS_ABERTA, ProjecaoVaga::Gestao);

        // Uma escala com varias vagas a escolher conta uma vez so: o cartao
        // leva a pessoa para a tela da escala, nao para a vaga.
        /** @var array<string, true> $escalas escala_id => tem vaga a escolher */
        $escalas = [];

        foreach ($vagas as $vaga) {
            if ($vaga['expirada'] || (int) $vaga['ofertas_pendentes'] < 1) {
                continue;
            }

            $escalas[(string) $vaga['escala_id']] = true;
        }

        $total = 0;

        foreach (array_keys($escalas) as $escalaId) {
            if ($this->dona->podeEscolherOferta($escalaId, $contexto)) {
                $total += 1;
            }
        }

        return $total;
    }

    /**
     * Sessoes `prevista` ainda sem escala que a pessoa enxerga: a supervisao ve
     * todas; a coordenadora so quando e a dona vigente hoje de uma equipe do
     * EBI — a mesma condicao que `equipeValida` exige para montar a escala.
     *
     * @param  array<int, SessaoEbi>  $sessoes
     * @param  array<int, string>  $comEscala  sessoes que ja tem escala
     */
    private function sessoesSemEscala(ContextoDecisao $contexto, string $ebiId, array $sessoes, array $comEscala): int
    {
        $candidatas = array_values(array_filter(
            $sessoes,
            fn (SessaoEbi $sessao): bool => $sessao->status === 'prevista' && ! in_array($sessao->id, $comEscala, true),
        ));

        if ($candidatas === []) {
            return 0;
        }

        if (in_array($contexto->papelCodigo, self::PAPEIS_SUPERVISAO, true)) {
            return count($candidatas);
        }

        if ($contexto->papelCodigo !== 'coordenadora' || $contexto->usuarioId === '') {
            return 0;
        }

        // Todas as sessoes de uma EBI sao da igreja dela; a vigencia e checada
        // nesse recorte, como em `GerenciadorEscala::equipeValida`.
        return $this->coordenaEquipeVigenteHoje($contexto->usuarioId, $ebiId, $candidatas[0]->igrejaId)
            ? count($candidatas)
            : 0;
    }

    /**
     * A pessoa e a coordenadora apontada por uma equipe do EBI e tem papel de
     * coordenacao vigente hoje no recorte do EBI/igreja.
     */
    private function coordenaEquipeVigenteHoje(string $usuarioId, string $ebiId, string $igrejaId): bool
    {
        $coordena = Equipe::query()
            ->where('ebi_id', $ebiId)
            ->where('coordenadora_id', $usuarioId)
            ->exists();

        if (! $coordena) {
            return false;
        }

        $papeis = $this->equipe->papeisVigentesHoje([$usuarioId], $ebiId, $igrejaId);

        return array_intersect($papeis[$usuarioId] ?? [], ['coordenadora', 'coordenadora_chefe']) !== [];
    }

    /**
     * Escalas aprovadas em que a pessoa esta escalada e ainda nao confirmou.
     */
    private function confirmacoesPendentes(string $usuarioId, string $de, string $ate): int
    {
        $linhas = $this->escalas->minhas($usuarioId, $de, $ate);

        $total = 0;

        foreach ($linhas as $linha) {
            if ($linha['status'] === EscalaMembro::STATUS_ESCALADO
                && $linha['escala_status'] === Escala::STATUS_APROVADA
                && in_array($linha['sessao_status'], self::STATUS_SESSAO_ATIVOS, true)) {
                $total += 1;
            }
        }

        return $total;
    }
}
