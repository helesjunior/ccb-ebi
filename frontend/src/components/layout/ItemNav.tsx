import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { IdTela, ItemNav } from './ListaNav'

interface ItemNavBotaoProps {
  item: ItemNav
  ativo: boolean
  /** Barra no modo trilho: o rótulo visível some e vira nome acessível + dica. */
  recolhida: boolean
  /** Dentro da gaveta: alvo de 44 px em vez de 36 px. */
  gaveta: boolean
  onSelecionar: (tela: IdTela) => void
}

/**
 * Item do menu: quadrado de 28 px com o ícone, ouro e `aria-current` no item
 * ativo (não só cor). No trilho mostra só o quadrado, com o nome acessível e
 * a dica ao passar o mouse ou focar pelo teclado.
 */
export function ItemNavBotao({
  item,
  ativo,
  recolhida,
  gaveta,
  onSelecionar,
}: ItemNavBotaoProps) {
  const Icone = item.icone

  const botao = (
    <Button
      type="button"
      variant="ghost"
      aria-current={ativo ? 'page' : undefined}
      aria-label={recolhida ? item.rotulo : undefined}
      onClick={() => onSelecionar(item.id)}
      className={cn(
        'relative w-full justify-start gap-3 rounded-lg px-2 text-sm font-medium text-sidebar-foreground/90 hover:bg-sidebar-active/70 hover:text-sidebar-foreground focus-visible:ring-sidebar-indicator/60 dark:hover:bg-sidebar-active/70',
        // `md:` repete a altura porque o `Button` traz `md:h-10` na base: sem
        // ele, a barra ficava com 40 px (plano: 36) e a gaveta com 40 px entre
        // 768 e 1023 px (plano: 44).
        gaveta ? 'h-11 md:h-11' : 'h-9 md:h-9',
        recolhida && 'justify-center px-0',
        ativo &&
          'bg-sidebar-active font-semibold text-sidebar-foreground hover:bg-sidebar-active dark:hover:bg-sidebar-active',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-lg bg-sidebar-foreground/8 text-sidebar-foreground',
          ativo && 'bg-sidebar-indicator text-sidebar',
        )}
      >
        <Icone className="size-4" aria-hidden="true" />
      </span>
      <span className={cn('truncate', recolhida && 'sr-only')}>{item.rotulo}</span>
    </Button>
  )

  if (!recolhida) return botao

  return (
    <Tooltip>
      <TooltipTrigger asChild>{botao}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {item.rotulo}
      </TooltipContent>
    </Tooltip>
  )
}
