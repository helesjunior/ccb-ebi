import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from '@/components/ui/card'
import { TONS, type Tom } from '@/lib/tons'
import { cn } from '@/lib/utils'

/**
 * Cartão de seção: tile de ícone opcional (36 px, tingido pelo tom do grupo),
 * título em `h2` (hierarquia h1 do `AppShell` > h2 > h3), descrição e ações no
 * cabeçalho, conteúdo no corpo e rodapé opcional. Só apresentação.
 */
export function SectionCard({
  titulo,
  descricao,
  acoes,
  icone: Icone,
  tom = 'sessoes',
  rodape,
  children,
  className,
}: {
  titulo: ReactNode
  descricao?: ReactNode
  acoes?: ReactNode
  /** Ícone estrutural da seção; sempre dentro de um tile tingido. */
  icone?: LucideIcon
  tom?: Tom
  rodape?: ReactNode
  children?: ReactNode
  className?: string
}) {
  const classes = TONS[tom]

  return (
    <Card className={cn('gap-4', className)}>
      <CardHeader>
        <h2 className="flex items-center gap-3 text-base leading-snug font-semibold">
          {Icone ? (
            <span
              aria-hidden="true"
              className={cn('grid size-9 shrink-0 place-items-center rounded-lg', classes.tile)}
            >
              <Icone className={cn('size-4', classes.icone)} />
            </span>
          ) : null}
          <span className="min-w-0 text-balance">{titulo}</span>
        </h2>
        {descricao ? <CardDescription>{descricao}</CardDescription> : null}
        {acoes ? <CardAction>{acoes}</CardAction> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
      {rodape ? <CardFooter className="border-t pt-4">{rodape}</CardFooter> : null}
    </Card>
  )
}
