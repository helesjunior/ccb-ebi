import { MoreHorizontalIcon, type LucideIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

export interface AcaoDaLinha {
  rotulo: string
  icone?: LucideIcon
  onSelecionar: () => void
  /** Ação que pede confirmação continua passando por `ConfirmarAcao` no caller. */
  destrutiva?: boolean
  desabilitada?: boolean
}

/** A partir desta quantidade as ações vão para o menu (spec 4.4). */
export const LIMITE_ACOES_MENU = 3

/**
 * Ações de uma linha de tabela (spec 4.4). Com 1–2 ações elas ficam visíveis
 * como botões pequenos `ghost`, com ícone e texto — a ação principal nunca é
 * escondida e os testes existentes continuam encontrando os botões. Com 3 ou
 * mais, viram um menu com gatilho só de ícone, que por isso tem
 * `aria-label="Ações de {nome}"`. Ações destrutivas usam a variante destrutiva
 * (no menu) ou texto destrutivo (botão visível) e seguem passando por
 * `ConfirmarAcao` no caller.
 */
export function MenuAcoesLinha({
  nome,
  acoes,
  className,
}: {
  /** Nome da pessoa/registro da linha, usado no nome acessível do gatilho. */
  nome: string
  acoes: AcaoDaLinha[]
  className?: string
}) {
  if (acoes.length === 0) return null

  if (acoes.length < LIMITE_ACOES_MENU) {
    return (
      <div className={cn('flex flex-wrap items-center justify-end gap-1', className)}>
        {acoes.map((acao) => {
          const Icone = acao.icone
          return (
            <Button
              key={acao.rotulo}
              type="button"
              variant="ghost"
              size="sm"
              disabled={acao.desabilitada}
              onClick={() => acao.onSelecionar()}
              className={cn(acao.destrutiva && 'text-destructive-strong')}
            >
              {Icone ? <Icone aria-hidden="true" /> : null}
              {acao.rotulo}
            </Button>
          )
        })}
      </div>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Ações de ${nome}`}
          className={cn('text-muted-foreground', className)}
        >
          <MoreHorizontalIcon className="size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {acoes.map((acao) => {
          const Icone = acao.icone
          return (
            <DropdownMenuItem
              key={acao.rotulo}
              variant={acao.destrutiva ? 'destructive' : 'default'}
              disabled={acao.desabilitada}
              onSelect={() => acao.onSelecionar()}
            >
              {Icone ? <Icone aria-hidden="true" /> : null}
              {acao.rotulo}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
