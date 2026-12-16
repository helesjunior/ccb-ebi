import type { ComponentProps, ReactNode } from 'react'
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon, type LucideIcon } from 'lucide-react'

import { Card } from '@/components/ui/card'
import { Sparkline } from '@/components/Sparkline'
import { cn } from '@/lib/utils'

export type VarianteStatCard =
  | 'default'
  | 'primary'
  | 'success'
  | 'warning'
  | 'info'
  | 'destructive'

const FUNDO_DO_ICONE: Record<VarianteStatCard, string> = {
  default: 'bg-muted text-foreground',
  primary: 'bg-primary-soft text-primary',
  success: 'bg-success-soft text-success-strong',
  warning: 'bg-warning-soft text-warning-strong',
  info: 'bg-info-soft text-info-strong',
  destructive: 'bg-destructive-soft text-destructive-strong',
}

const TENDENCIA = {
  alta: { icone: ArrowUpRightIcon, classe: 'text-success-strong' },
  baixa: { icone: ArrowDownRightIcon, classe: 'text-destructive-strong' },
  neutra: { icone: MinusIcon, classe: 'text-muted-foreground' },
} as const

export interface TendenciaStatCard {
  /** Variação já formatada, ex.: "+12%". */
  valor: ReactNode
  /** Contexto da variação, ex.: "vs. mês anterior". */
  rotulo?: string
  sentido?: keyof typeof TENDENCIA
}

/**
 * Número de destaque com rótulo, ícone em tile tingido (40 px) e ajuda
 * opcionais. O valor usa `tabular-nums` e cai em "—" quando não há dado;
 * `carregando` troca o valor por um esqueleto da mesma forma, com
 * `role="status"`. `tendencia` e `serie` (Sparkline) só aparecem com dado
 * real. Props de `div` (inclusive `data-testid`) são repassadas.
 */
export function StatCard({
  rotulo,
  valor,
  icone: Icone,
  variante = 'default',
  ajuda,
  detalhe,
  tendencia,
  serie,
  rotuloSerie,
  carregando = false,
  className,
  ...props
}: {
  rotulo: ReactNode
  valor?: ReactNode
  icone?: LucideIcon
  variante?: VarianteStatCard
  ajuda?: ReactNode
  /** Conteúdo extra abaixo do valor (lista curta, ações); não aparece ao carregar. */
  detalhe?: ReactNode
  tendencia?: TendenciaStatCard
  /** Série real para a sparkline; sem série, nada é desenhado. */
  serie?: number[]
  rotuloSerie?: string
  carregando?: boolean
  className?: string
} & Omit<ComponentProps<'div'>, 'children' | 'className'>) {
  const TendenciaIcone = tendencia ? TENDENCIA[tendencia.sentido ?? 'neutra'].icone : null

  return (
    <Card className={cn('gap-2 px-6', className)} {...props}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{rotulo}</p>
        {Icone ? (
          <span
            aria-hidden="true"
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-lg',
              FUNDO_DO_ICONE[variante]
            )}
          >
            <Icone className="size-5" />
          </span>
        ) : null}
      </div>
      {carregando ? (
        <div role="status" aria-busy="true">
          <span className="sr-only">Carregando…</span>
          <span
            aria-hidden="true"
            className="block h-8 w-24 animate-pulse rounded-md bg-muted"
          />
        </div>
      ) : (
        <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {valor ?? '—'}
        </p>
      )}
      {!carregando && tendencia && TendenciaIcone ? (
        <p
          className={cn(
            'flex items-center gap-1 text-sm font-medium tabular-nums',
            TENDENCIA[tendencia.sentido ?? 'neutra'].classe
          )}
        >
          <TendenciaIcone className="size-4 shrink-0" aria-hidden="true" />
          <span>{tendencia.valor}</span>
          {tendencia.rotulo ? (
            <span className="font-normal text-muted-foreground">{tendencia.rotulo}</span>
          ) : null}
        </p>
      ) : null}
      {!carregando && serie && serie.length > 1 ? (
        <Sparkline
          valores={serie}
          rotulo={rotuloSerie ?? 'Série do indicador'}
          className="mt-1"
        />
      ) : null}
      {ajuda ? <p className="text-sm text-muted-foreground">{ajuda}</p> : null}
      {!carregando && detalhe ? <div className="pt-1">{detalhe}</div> : null}
    </Card>
  )
}
