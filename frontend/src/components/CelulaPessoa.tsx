import type { ReactNode } from 'react'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { iniciaisDe } from '@/lib/formatos'
import { cn } from '@/lib/utils'

/**
 * Primeira coluna "pessoa" de uma tabela (spec 4.4): avatar com iniciais,
 * nome em peso 500 e um identificador secundário opcional (matrícula, e-mail).
 * O nome continua sendo texto simples, encontrado por leitores de tela e
 * testes; o avatar é decorativo.
 */
export function CelulaPessoa({
  nome,
  detalhe,
  className,
}: {
  nome: string
  detalhe?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <Avatar aria-hidden="true" className="shrink-0">
        <AvatarFallback className="bg-primary-soft text-xs font-semibold text-primary">
          {iniciaisDe(nome)}
        </AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{nome}</span>
        {detalhe ? (
          <span className="truncate text-sm text-muted-foreground">{detalhe}</span>
        ) : null}
      </div>
    </div>
  )
}
