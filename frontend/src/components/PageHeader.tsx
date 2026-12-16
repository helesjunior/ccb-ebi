import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * Cabeçalho de conteúdo da tela: pré-título (rótulo do grupo), título de seção,
 * descrição, migalhas e ações. **Não renderiza `h1`** — o título único e focável
 * continua no cabeçalho do `AppShell` (spec 5.5). O `titulo` opcional vira um
 * `h2` de seção, sem repetir o nome da tela. As ações vêm depois do conteúdo no
 * DOM (ordem de leitura) e ficam à direita a partir de `sm`.
 */
export function PageHeader({
  preTitulo,
  titulo,
  descricao,
  acoes,
  migalhas,
  className,
}: {
  /** Rótulo do grupo acima do título (12 px, maiúsculas). */
  preTitulo?: ReactNode
  titulo?: ReactNode
  descricao?: ReactNode
  acoes?: ReactNode
  migalhas?: ReactNode
  className?: string
}) {
  if (!preTitulo && !titulo && !descricao && !acoes && !migalhas) return null

  return (
    <header
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
        className
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        {migalhas ? (
          <nav aria-label="Trilha de navegação" className="text-sm text-muted-foreground">
            {migalhas}
          </nav>
        ) : null}
        {preTitulo ? (
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {preTitulo}
          </p>
        ) : null}
        {titulo ? (
          <h2 className="text-xl font-semibold tracking-tight text-balance">{titulo}</h2>
        ) : null}
        {descricao ? (
          <p className="max-w-prose text-muted-foreground">{descricao}</p>
        ) : null}
      </div>
      {acoes ? (
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
          {acoes}
        </div>
      ) : null}
    </header>
  )
}
