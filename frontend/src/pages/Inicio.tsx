import { useEffect, useState } from 'react'
import { ArrowRightIcon, CakeIcon, ListChecksIcon, ShieldAlertIcon } from 'lucide-react'

import { api } from '../api/client'
import { minhasPendenciasEscala } from '../api/escalas'
import type { components } from '../api/schema'
import { cabecalhos, type ContextoAtuacao, type Usuario } from '../api/sessao'
import { gruposVisiveis, type IdTela } from '@/components/layout/ListaNav'
import { EmptyState } from '@/components/EmptyState'
import { SectionCard } from '@/components/SectionCard'
import { StatCard } from '@/components/StatCard'
import { IlustracaoTudoEmDia } from '@/components/ilustracoes'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  formatarData,
  iniciaisDe,
  primeiroNome,
  rotuloPapel,
  rotuloTipoEscopo,
} from '@/lib/formatos'

type AlertaDozeAnos = components['schemas']['AlertaDozeAnos']

/** Quem faz 12 anos nos próximos 30 dias na igreja do EBI (CA4, CA5). */
function FazemDozeAnos({
  escopo,
  onSelecionarTela,
  atrasoMs = 0,
}: {
  escopo: ContextoAtuacao
  onSelecionarTela: (tela: IdTela) => void
  /** Atraso da entrada escalonada dos KPIs (spec 4.3); só no primeiro carregamento. */
  atrasoMs?: number
}) {
  const [alertas, setAlertas] = useState<AlertaDozeAnos[] | null>(null)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    let ativo = true
    setAlertas(null)
    setErro(false)
    void api
      .GET('/ebis/{id}/age-alerts', {
        params: { path: { id: escopo.escopo_id ?? '' }, query: { finalidade: 'aviso_12_anos' } },
        headers: cabecalhos(undefined, escopo),
      })
      .then(({ data, error }) => {
        if (!ativo) return
        if (error || !data) setErro(true)
        else setAlertas(data.data)
      })
    return () => {
      ativo = false
    }
  }, [escopo])

  if (erro) {
    return (
      <Alert variant="destructive">
        <AlertDescription>Não foi possível carregar os aniversários.</AlertDescription>
      </Alert>
    )
  }

  const vazio = alertas !== null && alertas.length === 0

  return (
    <StatCard
      data-testid="aniversarios-12"
      rotulo="Fazem 12 anos nos próximos 30 dias"
      valor={alertas?.length}
      icone={CakeIcon}
      variante="warning"
      carregando={alertas === null}
      className="animar-entrada"
      style={{ animationDelay: `${atrasoMs}ms` }}
      ajuda={vazio ? 'Ninguém faz 12 anos nos próximos 30 dias.' : undefined}
      detalhe={
        alertas && alertas.length > 0 ? (
          <div className="flex flex-col items-start gap-3">
            <ul className="flex w-full flex-col gap-2">
              {alertas.map((a) => (
                <li
                  key={a.participante_id}
                  className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border pb-2 text-sm last:border-0 last:pb-0"
                >
                  <span className="font-medium text-foreground">{a.nome}</span>
                  <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                    {a.matricula}
                  </code>
                  <span className="text-muted-foreground tabular-nums">
                    {formatarData(a.faz_12_em)}
                  </span>
                </li>
              ))}
            </ul>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onSelecionarTela('excecao')}
            >
              Exceção inclusiva
            </Button>
          </div>
        ) : undefined
      }
    />
  )
}

/**
 * Contadores de pendências de escala: os de gestão dependem do contexto em
 * atuação e os pessoais não; só os maiores que zero viram item.
 */
const CAMPOS_PENDENCIA = [
  'escalas_a_aprovar',
  'trocas_a_decidir',
  'ofertas_a_escolher',
  'sessoes_sem_escala',
  'confirmacoes_pendentes',
  'vagas_abertas_para_mim',
] as const

type CampoPendencia = (typeof CAMPOS_PENDENCIA)[number]
type ContadoresPendencia = Record<CampoPendencia, number>

const ITENS_PENDENCIA: { campo: CampoPendencia; texto: (n: number) => string; tela: IdTela }[] = [
  {
    campo: 'escalas_a_aprovar',
    texto: (n) => (n === 1 ? '1 escala espera sua aprovação' : `${n} escalas esperam sua aprovação`),
    tela: 'escalas',
  },
  {
    campo: 'trocas_a_decidir',
    texto: (n) => (n === 1 ? '1 pedido de troca para decidir' : `${n} pedidos de troca para decidir`),
    tela: 'escalas',
  },
  {
    campo: 'ofertas_a_escolher',
    texto: (n) => (n === 1 ? '1 vaga com oferta para você escolher' : `${n} vagas com oferta para você escolher`),
    tela: 'escalas',
  },
  {
    campo: 'sessoes_sem_escala',
    texto: (n) => (n === 1 ? '1 sessão sem escala nos próximos 30 dias' : `${n} sessões sem escala nos próximos 30 dias`),
    tela: 'escalas',
  },
  {
    campo: 'confirmacoes_pendentes',
    texto: (n) => (n === 1 ? '1 escala espera sua confirmação' : `${n} escalas esperam sua confirmação`),
    tela: 'minhas-escalas',
  },
  {
    campo: 'vagas_abertas_para_mim',
    texto: (n) => (n === 1 ? '1 vaga aberta em que você pode se oferecer' : `${n} vagas abertas em que você pode se oferecer`),
    tela: 'minhas-escalas',
  },
]

/** Formato inesperado não derruba o Início: o cartão simplesmente não aparece. */
function lerContadores(corpo: unknown): ContadoresPendencia | null {
  if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) return null
  const registro = corpo as Record<string, unknown>
  const contadores = {} as ContadoresPendencia
  for (const campo of CAMPOS_PENDENCIA) {
    const valor = registro[campo]
    if (typeof valor !== 'number' || !Number.isFinite(valor)) return null
    contadores[campo] = valor
  }
  return contadores
}

/** O que espera a pessoa nas escalas do contexto em atuação (CA-18). */
function PendenciasEscala({
  escopo,
  onSelecionarTela,
  atrasoMs = 0,
}: {
  escopo: ContextoAtuacao | null
  onSelecionarTela: (tela: IdTela) => void
  atrasoMs?: number
}) {
  // A resposta vale para o contexto que a pediu: trocar de contexto não deixa
  // números antigos na tela enquanto a nova chamada não chega.
  const chave = `${escopo?.tipo_escopo ?? ''}:${escopo?.escopo_id ?? ''}:${escopo?.papel ?? ''}`
  const [resultado, setResultado] = useState<{ chave: string; contadores: ContadoresPendencia | null } | null>(null)

  useEffect(() => {
    const controle = new AbortController()
    void minhasPendenciasEscala(controle.signal).then(({ data, error }) => {
      if (controle.signal.aborted) return
      setResultado({ chave, contadores: error ? null : lerContadores(data) })
    })
    return () => controle.abort()
  }, [chave])

  const contadores = resultado?.chave === chave ? resultado.contadores : null

  if (!contadores) {
    // Falha ou resposta inesperada esconde o cartão; enquanto carrega, esqueleto
    // com a forma do conteúdo (KPI + lista de próximos passos).
    if (resultado?.chave === chave) return null
    return (
      <>
        <StatCard
          rotulo="Pendências de escalas"
          icone={ListChecksIcon}
          variante="info"
          carregando
          className="animar-entrada"
          style={{ animationDelay: `${atrasoMs}ms` }}
        />
        <SectionCard
          titulo="Próximos passos"
          icone={ListChecksIcon}
          tom="sessoes"
          className="sm:col-span-2"
        >
          <div role="status" aria-busy="true" className="flex flex-col gap-2">
            <span className="sr-only">Carregando…</span>
            {[0, 1].map((linha) => (
              <span
                key={linha}
                aria-hidden="true"
                className="block h-9 w-full animate-pulse rounded-lg bg-muted"
              />
            ))}
          </div>
        </SectionCard>
      </>
    )
  }

  const visiveis = ITENS_PENDENCIA.filter((item) => contadores[item.campo] > 0)
  const total = visiveis.reduce((soma, item) => soma + contadores[item.campo], 0)

  return (
    <>
      <StatCard
        data-testid="pendencias-escala"
        rotulo="Pendências de escalas"
        valor={total}
        icone={ListChecksIcon}
        variante="info"
        ajuda={visiveis.length === 0 ? 'Nada pendente nas escalas' : undefined}
        className="animar-entrada"
        style={{ animationDelay: `${atrasoMs}ms` }}
      />
      <SectionCard
        titulo="Próximos passos"
        descricao={
          visiveis.length > 0
            ? 'O que espera você nas escalas do contexto em atuação.'
            : undefined
        }
        icone={ListChecksIcon}
        tom="sessoes"
        className="sm:col-span-2"
      >
        {visiveis.length > 0 ? (
          <ul className="flex flex-col divide-y divide-border">
            {visiveis.map((item) => (
              <li key={item.campo}>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto w-full justify-start gap-3 py-2.5 text-left whitespace-normal"
                  onClick={() => onSelecionarTela(item.tela)}
                >
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary"
                  >
                    <ArrowRightIcon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">{item.texto(contadores[item.campo])}</span>
                  <ArrowRightIcon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            ilustracao={<IlustracaoTudoEmDia />}
            titulo="Tudo em dia"
            descricao="Nada espera por você nas escalas deste contexto."
            compacto
          />
        )}
      </SectionCard>
    </>
  )
}

/**
 * Tela inicial: saudação, papéis do usuário e atalhos para as telas que ele
 * pode usar (os mesmos itens da navegação, já filtrados por papel).
 */
export function Inicio({
  usuario,
  escopo,
  onSelecionarTela,
}: {
  usuario: Usuario
  escopo: ContextoAtuacao | null
  onSelecionarTela: (tela: IdTela) => void
}) {
  const papeis = usuario.papeis ?? []
  const grupos = gruposVisiveis(papeis)
    .map((grupo) => ({ ...grupo, itens: grupo.itens.filter((item) => item.id !== 'inicio') }))
    .filter((grupo) => grupo.itens.length > 0)
  const mostraAniversarios =
    escopo?.tipo_escopo === 'ebi' && ['coordenadora', 'coordenadora_chefe'].includes(escopo.papel ?? '')

  return (
    <section className="flex flex-col gap-6">
      {/* Faixa de abertura: saudação, papéis, contexto e a pessoa. */}
      <Card className="relative gap-4 overflow-hidden border-primary/15 bg-gradient-to-br from-primary-soft via-card to-card px-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 text-primary/15 sm:block"
        >
          <svg viewBox="0 0 240 160" className="size-full" fill="none" focusable="false">
            <defs>
              <pattern id="padrao-inicio" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.5" fill="currentColor" />
                <path d="M0 24L24 0" stroke="currentColor" strokeWidth="0.75" />
              </pattern>
            </defs>
            <rect width="240" height="160" fill="url(#padrao-inicio)" />
          </svg>
        </div>
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              Olá, {primeiroNome(usuario.nome) || 'bem-vindo(a)'}!
            </h2>
            <p className="text-muted-foreground">Este é o painel da Escola Bíblica Infantil.</p>
            {papeis.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Seus papéis">
                {papeis.map((p) => (
                  <li key={p}>
                    <Badge variant="secondary">{rotuloPapel(p)}</Badge>
                  </li>
                ))}
              </ul>
            )}
            {escopo && (
              <p className="text-sm text-muted-foreground">
                Atuando como{' '}
                <strong className="text-foreground">{rotuloPapel(escopo.papel)}</strong> ·{' '}
                {rotuloTipoEscopo(escopo.tipo_escopo)}
              </p>
            )}
          </div>
          <div className="flex min-w-0 items-center gap-3">
            <Avatar size="lg" aria-hidden="true">
              <AvatarFallback className="bg-primary-soft text-sm font-semibold text-primary">
                {iniciaisDe(usuario.nome ?? '')}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col">
              <p data-testid="usuario-nome" className="truncate font-medium text-foreground">
                {usuario.nome}
              </p>
              <p className="truncate text-sm text-muted-foreground">{usuario.email}</p>
            </div>
          </div>
        </div>
      </Card>

      {usuario.mfa_ativo === false && (
        <Alert variant="warning">
          <ShieldAlertIcon aria-hidden="true" />
          <AlertTitle>Proteja sua conta</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            Ative a verificação em duas etapas para dificultar o acesso de terceiros.
            <Button type="button" size="sm" variant="outline" onClick={() => onSelecionarTela('perfil')}>
              Ativar agora
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Entrada escalonada de 50 ms só nos KPIs, só no primeiro carregamento:
          cada cartão anima quando monta e não remonta ao trocar o contexto. */}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {mostraAniversarios && escopo && (
          <FazemDozeAnos escopo={escopo} onSelecionarTela={onSelecionarTela} atrasoMs={0} />
        )}
        <PendenciasEscala
          escopo={escopo}
          onSelecionarTela={onSelecionarTela}
          atrasoMs={mostraAniversarios && escopo ? 50 : 0}
        />
      </div>

      {grupos.length > 0 && (
        <section className="flex flex-col gap-4" aria-labelledby="titulo-atalhos">
          <h2
            id="titulo-atalhos"
            className="text-sm font-semibold tracking-wide text-muted-foreground uppercase"
          >
            Acesso rápido
          </h2>
          {grupos.map((grupo) => (
            <div key={grupo.grupo} className="flex flex-col gap-2">
              {grupo.rotulo && (
                <h3 className="text-sm font-medium text-foreground">{grupo.rotulo}</h3>
              )}
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {grupo.itens.map((item) => {
                  const Icone = item.icone
                  return (
                    <li key={item.id}>
                      <Card variant="interactive" className="h-full p-0">
                        <button
                          type="button"
                          onClick={() => onSelecionarTela(item.id)}
                          className="group flex h-full w-full items-start gap-3 rounded-xl p-4 text-left focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                            <Icone className="size-5" aria-hidden="true" />
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col gap-1">
                            <span className="flex items-center gap-1 font-medium">
                              {item.rotulo}
                              <ArrowRightIcon
                                className="size-4 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100"
                                aria-hidden="true"
                              />
                            </span>
                            <span className="text-sm text-muted-foreground">
                              {item.descricao}
                            </span>
                          </span>
                        </button>
                      </Card>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </section>
      )}
    </section>
  )
}
