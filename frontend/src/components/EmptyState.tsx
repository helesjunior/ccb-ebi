import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

/**
 * Estado vazio de uma lista, tabela ou cartão: ícone, título, descrição e ação
 * opcionais. `compacto` serve para dentro de células de tabela, onde o espaço é
 * menor. Só apresentação.
 */
export function EmptyState({
  icone: Icone,
  ilustracao,
  titulo,
  descricao,
  acao,
  compacto = false,
  className,
}: {
  icone?: LucideIcon
  /** Ilustração própria (`components/ilustracoes.tsx`); tem prioridade sobre o ícone. */
  ilustracao?: ReactNode
  titulo: ReactNode
  descricao?: ReactNode
  acao?: ReactNode
  compacto?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center text-center text-muted-foreground',
        compacto ? 'gap-2 py-4' : 'gap-3 px-4 py-10',
        className
      )}
    >
      {ilustracao ? (
        <div aria-hidden="true" className={cn(compacto && 'scale-75')}>
          {ilustracao}
        </div>
      ) : Icone ? (
        <span
          aria-hidden="true"
          className={cn(
            'grid shrink-0 place-items-center rounded-full bg-muted',
            compacto ? 'size-8' : 'size-12'
          )}
        >
          <Icone className={compacto ? 'size-4' : 'size-6'} />
        </span>
      ) : null}
      <p className="font-medium text-foreground">{titulo}</p>
      {descricao ? <p className="max-w-sm text-sm">{descricao}</p> : null}
      {acao ? <div className="mt-1 flex flex-wrap justify-center gap-2">{acao}</div> : null}
    </div>
  )
}
