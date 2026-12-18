<?php

namespace App\Domain\Escalas\Contracts;

use App\Domain\Escalas\Models\Escala;
use App\Domain\Identidade\Contracts\ContextoDecisao;

interface GerirEscala
{
    /**
     * Cria a escala de uma sessao a partir da equipe de uma coordenadora.
     * `$membros` e `array<int, array{usuario_id: string, funcao: string}>`.
     *
     * @param  array<int, array{usuario_id: string, funcao: string}>  $membros
     */
    public function criar(string $sessaoId, int $estimativa, array $membros, ContextoDecisao $contexto, ?string $autorId, string $equipeId): Escala;

    /** Escritas: so a dona da escala (ou a chefia) passa; ver `DonaDaEscala`. */
    public function alterarEstimativa(string $escalaId, int $estimativa, ContextoDecisao $contexto, ?string $autorId): Escala;

    public function incluirMembro(string $escalaId, string $usuarioId, string $funcao, ContextoDecisao $contexto, ?string $autorId): Escala;

    public function retirarMembro(string $membroId, ContextoDecisao $contexto, ?string $autorId): Escala;

    public function mudarFuncao(string $membroId, string $funcao, ContextoDecisao $contexto, ?string $autorId): Escala;

    /**
     * Copia a escala de uma sessao para outra do mesmo EBI: a nova nasce
     * `prevista`, com a mesma equipe e estimativa, e so com os membros ativos
     * elegiveis na data da sessao de destino. A conducao e da equipe de origem
     * (dona da equipe ou supervisao que alcanca o EBI, `$alcanca`); a dona da
     * equipe entra uma vez, como coordenadora. Quem nao passa na elegibilidade
     * nao derruba a copia: volta em `ignorados` com o codigo do motivo
     * (`membro_inelegivel`), nunca com texto livre. Nao copia aprovacao,
     * confirmacoes, trocas, vagas, ofertas nem presenca; a origem nao muda.
     *
     * @return array{escala: Escala, ignorados: list<array{usuario_id: string, motivo: string}>}
     */
    public function copiar(string $escalaOrigemId, string $sessaoDestinoId, ContextoDecisao $contexto, ?string $autorId, bool $alcanca): array;

    /**
     * Desfaz a escala de uma sessao prevista ou aberta: remove a escala e os
     * dependentes (ofertas, trocas, vagas, membros) e audita `escala.desfeita`
     * com as contagens do que foi removido. Sessao encerrada ou cancelada
     * responde 409; a guarda de dona vale como nas demais escritas.
     */
    public function desfazer(string $escalaId, ContextoDecisao $contexto, ?string $autorId): void;

    /**
     * Aprova a escala. Quem pode aprovar e decidido pelo `QuemAprova`; as
     * demais guardas (estado da escala e da sessao, vinculos e equipe minima)
     * rodam na ordem do plano.
     */
    public function aprovar(string $escalaId, ContextoDecisao $contexto, ?string $autorId): Escala;

    /**
     * Presenca da equipe (planejado x cumprido). `$membros` e
     * `array<int, array{id: string, presente: bool}>`; grava so o que muda e
     * audita uma vez quando algo mudou.
     *
     * @param  array<int, array{id: string, presente: bool}>  $membros
     */
    public function registrarPresencaEquipe(string $escalaId, array $membros, ContextoDecisao $contexto, ?string $autorId): Escala;
}
