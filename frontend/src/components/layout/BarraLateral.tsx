import { PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react'

import { Marca } from '@/components/Marca'
import type { Usuario } from '@/api/sessao'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ListaNav, type GrupoNav, type IdTela } from './ListaNav'
import { MenuConta } from './MenuConta'

interface BarraLateralProps {
  ativo: IdTela
  papeis: string[]
  onSelecionar: (tela: IdTela) => void
  /** Resultado de `useDesktop()`: o rodapé da conta só existe a partir de 1024 px. */
  desktop: boolean
  recolhida: boolean
  onAlternarRecolhida: () => void
  gruposAbertos: Record<string, boolean>
  onAlternarGrupo: (grupo: GrupoNav) => void
  usuario: Usuario
  papel: string | null
  onIrPerfil: () => void
  onSair: () => void
}

/**
 * Barra lateral fixa (>= 1024 px), montada nos dois sentidos do breakpoint: quem
 * esconde é o `hidden lg:flex` do CSS, não o React (resolução P1). No modo
 * trilho (68 px) o menu mostra só os ícones, com nome acessível e dica.
 */
export function BarraLateral({
  ativo,
  papeis,
  onSelecionar,
  desktop,
  recolhida,
  onAlternarRecolhida,
  gruposAbertos,
  onAlternarGrupo,
  usuario,
  papel,
  onIrPerfil,
  onSair,
}: BarraLateralProps) {
  return (
    <aside
      aria-label="Menu lateral"
      data-recolhida={recolhida || undefined}
      className={cn(
        'degrade-barra sticky top-0 hidden h-dvh shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex',
        recolhida ? 'w-[68px]' : 'w-[264px]',
      )}
    >
      <div
        className={cn(
          'flex h-16 shrink-0 items-center',
          recolhida ? 'justify-center px-2' : 'px-4',
        )}
      >
        <Marca compacta={recolhida} />
      </div>

      <div
        className={cn(
          'rolagem-discreta min-h-0 flex-1 overflow-y-auto py-1.5',
          recolhida ? 'px-2' : 'px-3',
        )}
      >
        <ListaNav
          ativo={ativo}
          papeis={papeis}
          onSelecionar={onSelecionar}
          abertos={gruposAbertos}
          onAlternarGrupo={onAlternarGrupo}
          recolhida={recolhida}
        />
      </div>

      {desktop && (
        <div
          className={cn(
            'shrink-0 gap-1 border-t border-sidebar-foreground/10 p-2',
            recolhida ? 'flex flex-col items-center' : 'flex h-16 items-center',
          )}
        >
          <MenuConta
            usuario={usuario}
            papel={papel}
            ativo={ativo}
            variante={recolhida ? 'avatar' : 'completo'}
            onIrPerfil={onIrPerfil}
            onSelecionarTela={onSelecionar}
            onSair={onSair}
            className={recolhida ? undefined : 'min-w-0 flex-1'}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onAlternarRecolhida}
            aria-label={recolhida ? 'Expandir menu' : 'Recolher menu'}
            aria-expanded={!recolhida}
            className="shrink-0 text-sidebar-muted hover:bg-sidebar-active hover:text-sidebar-foreground focus-visible:ring-sidebar-indicator/60 dark:hover:bg-sidebar-active"
          >
            {recolhida ? (
              <PanelLeftOpenIcon className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftCloseIcon className="size-4" aria-hidden="true" />
            )}
          </Button>
        </div>
      )}
    </aside>
  )
}
