import { cn } from '@/lib/utils'

/**
 * Símbolo do portal: um livro aberto, desenhado aqui mesmo (sem marca de
 * terceiros). O mesmo desenho está em `public/favicon.svg`.
 */
function Simbolo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 6.75C10.15 5.5 7.9 5.1 5.5 5.5v11.5c2.4-.4 4.65 0 6.5 1.25 1.85-1.25 4.1-1.65 6.5-1.25V5.5c-2.4-.4-4.65 0-6.5 1.25Z" />
      <path d="M12 6.75v11.5" />
    </svg>
  )
}

type VarianteMarca = 'menu' | 'login'
type TamanhoMarca = 'padrao' | 'grande'

/**
 * Marca do EBI com duas apresentações: `menu` (topo da navegação, sobre o
 * índigo) e `login` (moldura de entrada, sobre o fundo claro). `compacta`
 * mostra só o símbolo (trilho recolhido da barra lateral); `grande` amplia
 * símbolo e texto (painel de marca da entrada). É só apresentação; não recebe
 * estado nem faz requisições.
 */
export function Marca({
  variante = 'menu',
  compacta = false,
  tamanho = 'padrao',
  className,
}: {
  variante?: VarianteMarca
  compacta?: boolean
  tamanho?: TamanhoMarca
  className?: string
}) {
  const naBarra = variante === 'menu'
  const grande = tamanho === 'grande'
  const coresDoSimbolo = naBarra
    ? 'bg-sidebar-indicator text-sidebar'
    : 'bg-primary text-primary-foreground'

  if (compacta) {
    return (
      <div className={cn('flex items-center justify-center', className)}>
        <span
          className={cn(
            'flex shrink-0 items-center justify-center rounded-lg',
            grande ? 'size-14 rounded-xl' : 'size-10',
            coresDoSimbolo
          )}
        >
          <Simbolo className={grande ? 'size-8' : 'size-6'} />
        </span>
        <span className="sr-only">EBI — Portal de gestão</span>
      </div>
    )
  }

  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span
        className={cn(
          'flex shrink-0 items-center justify-center rounded-lg',
          grande ? 'size-14 rounded-xl' : 'size-10',
          coresDoSimbolo
        )}
      >
        <Simbolo className={grande ? 'size-8' : 'size-6'} />
      </span>
      <span className="flex flex-col leading-tight">
        <span
          className={cn(
            'font-semibold',
            grande ? 'text-2xl' : 'text-base',
            naBarra ? 'text-sidebar-foreground' : 'text-foreground'
          )}
        >
          EBI
        </span>
        <span
          className={cn(
            grande ? 'text-sm' : 'text-xs',
            naBarra ? 'text-sidebar-muted' : 'text-muted-foreground'
          )}
        >
          Portal de gestão
        </span>
      </span>
    </div>
  )
}
