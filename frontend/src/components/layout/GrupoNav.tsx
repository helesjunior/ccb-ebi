import { ChevronDownIcon } from 'lucide-react'

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import { ItemNavBotao } from './ItemNav'
import type { GrupoVisivel, IdTela } from './ListaNav'

interface GrupoNavProps {
  grupo: GrupoVisivel
  ativo: IdTela
  aberto: boolean
  onAlternar?: () => void
  onSelecionar: (tela: IdTela) => void
  recolhida: boolean
  gaveta: boolean
}

function idDoGrupo(nome: string): string {
  const semAcento = nome.normalize('NFD').replace(/[̀-ͯ]/g, '')
  return `nav-grupo-${semAcento.replace(/\s+/g, '-').toLowerCase()}`
}

/**
 * Um grupo do menu. O grupo sem rótulo (Início) é uma lista direta; os demais
 * abrem e fecham com `aria-expanded` e altura animada (`grid-template-rows`).
 * Fechado, o conteúdo continua montado (para a animação), mas fica `inert` e
 * `aria-hidden` — fora do foco e da árvore de acessibilidade. No trilho não há
 * acordeão: todos os itens aparecem.
 */
export function GrupoNav({
  grupo,
  ativo,
  aberto,
  onAlternar,
  onSelecionar,
  recolhida,
  gaveta,
}: GrupoNavProps) {
  const idGrupo = idDoGrupo(grupo.grupo)

  const itens = grupo.itens.map((item) => (
    <li key={item.id}>
      <ItemNavBotao
        item={item}
        ativo={item.id === ativo}
        recolhida={recolhida}
        gaveta={gaveta}
        onSelecionar={onSelecionar}
      />
    </li>
  ))

  if (!grupo.rotulo) {
    return <ul className="flex flex-col gap-0.5">{itens}</ul>
  }

  if (recolhida) {
    return (
      <div className="flex flex-col gap-1">
        <p id={idGrupo} className="sr-only">
          {grupo.rotulo}
        </p>
        <span
          aria-hidden="true"
          className="mx-auto my-0.5 h-px w-6 rounded-full bg-sidebar-foreground/20"
        />
        <ul aria-labelledby={idGrupo} className="flex flex-col gap-0.5">
          {itens}
        </ul>
      </div>
    )
  }

  return (
    <Collapsible open={aberto} onOpenChange={() => onAlternar?.()}>
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold tracking-wide text-sidebar-muted uppercase transition-colors hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-indicator/60 focus-visible:outline-none"
        >
          <span id={idGrupo}>{grupo.rotulo}</span>
          <ChevronDownIcon
            aria-hidden="true"
            className={cn('size-3.5 shrink-0 transition-transform', aberto && 'rotate-180')}
          />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent forceMount>
        <div
          className="grid transicao-grupo"
          style={{ gridTemplateRows: aberto ? '1fr' : '0fr' }}
        >
          <div
            data-slot="grupo-nav-conteudo"
            className="overflow-hidden"
            inert={!aberto || undefined}
            aria-hidden={!aberto || undefined}
          >
            <ul aria-labelledby={idGrupo} className="flex flex-col gap-0.5 pt-1">
              {itens}
            </ul>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
