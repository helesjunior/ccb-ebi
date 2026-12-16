import { ChevronsUpDownIcon, LogOutIcon, MonitorSmartphoneIcon, ShieldCheckIcon, UserIcon } from 'lucide-react'

import type { Usuario } from '@/api/sessao'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { iniciaisDe, rotuloPapel } from '@/lib/formatos'
import { cn } from '@/lib/utils'
import type { IdTela } from './ListaNav'

interface MenuContaProps {
  usuario: Usuario
  /** Papel do contexto de atuação; aparece sob o nome no rodapé da barra. */
  papel?: string | null
  ativo: IdTela
  /** `completo` = avatar + nome + papel (rodapé expandido); `avatar` = só o avatar (rail e topo). */
  variante: 'completo' | 'avatar'
  onIrPerfil: () => void
  onSelecionarTela: (tela: IdTela) => void
  onSair: () => void
  className?: string
}

/**
 * Menu da conta: perfil, dispositivos, privacidade e sair. No rodapé expandido o
 * botão mostra nome e papel (esse é o nome acessível); nas variantes só-avatar o
 * nome acessível vem do `aria-label`, sempre no padrão "Menu da conta de {nome}"
 * (resolução P2 do review-v2-2).
 */
export function MenuConta({
  usuario,
  papel,
  ativo,
  variante,
  onIrPerfil,
  onSelecionarTela,
  onSair,
  className,
}: MenuContaProps) {
  const nome = usuario.nome ?? ''
  const naBarra = variante === 'completo'
  const iniciais = iniciaisDe(nome)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {naBarra ? (
          <Button
            variant="ghost"
            className={cn(
              'h-auto w-full cursor-pointer justify-start gap-3 px-2 py-2 text-sidebar-foreground hover:bg-sidebar-active hover:text-sidebar-foreground focus-visible:ring-sidebar-indicator/60 dark:hover:bg-sidebar-active',
              className,
            )}
          >
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sidebar-indicator text-sm font-semibold text-sidebar"
            >
              {iniciais}
            </span>
            <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
              <span className="truncate text-sm font-medium">{nome}</span>
              <span className="truncate text-xs font-normal text-sidebar-muted">
                {papel ? rotuloPapel(papel) : usuario.email}
              </span>
            </span>
            <ChevronsUpDownIcon className="size-4 shrink-0 text-sidebar-muted" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Menu da conta de ${nome}`}
            className={cn('cursor-pointer rounded-full', className)}
          >
            <span
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-full bg-sidebar-indicator text-xs font-semibold text-sidebar"
            >
              {iniciais}
            </span>
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={naBarra ? 'start' : 'end'} side={naBarra ? 'top' : 'bottom'} className="w-60">
        <DropdownMenuLabel className="flex flex-col">
          <span className="truncate font-medium">{nome}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">
            {papel ? rotuloPapel(papel) : usuario.email}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={onIrPerfil}
          aria-current={ativo === 'perfil' ? 'page' : undefined}
        >
          <UserIcon className="size-4" aria-hidden="true" />
          Editar perfil
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onSelecionarTela('dispositivos')}
          aria-current={ativo === 'dispositivos' ? 'page' : undefined}
        >
          <MonitorSmartphoneIcon className="size-4" aria-hidden="true" />
          Dispositivos
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onSelecionarTela('privacidade')}
          aria-current={ativo === 'privacidade' ? 'page' : undefined}
        >
          <ShieldCheckIcon className="size-4" aria-hidden="true" />
          Privacidade
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onSair}>
          <LogOutIcon className="size-4" aria-hidden="true" />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
