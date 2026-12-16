import { ChevronRightIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import type { CaminhoTela, IdTela } from './ListaNav'

interface TrilhaProps {
  caminho: CaminhoTela
  onSelecionar: (tela: IdTela) => void
}

/**
 * Trilha de navegação do cabeçalho: grupo → nível intermediário → tela atual.
 * O último nível é texto com `aria-current="page"`; o intermediário é um botão
 * que leva à tela pai. Abaixo de `xl` só o último nível aparece (o resto fica
 * oculto por classe, mas continua na árvore de acessibilidade para leitores de
 * tela — `display: none` só vale no CSS).
 */
export function Trilha({ caminho, onSelecionar }: TrilhaProps) {
  const niveis: Array<{ rotulo: string; tela?: IdTela }> = []
  if (caminho.grupoRotulo) niveis.push({ rotulo: caminho.grupoRotulo })
  if (caminho.pai) niveis.push({ rotulo: caminho.pai.rotulo, tela: caminho.pai.id })
  if (caminho.rotulo) niveis.push({ rotulo: caminho.rotulo })

  return (
    <nav aria-label="Trilha" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {niveis.map((nivel, indice) => {
          const ultimo = indice === niveis.length - 1
          return (
            <li
              key={`${nivel.rotulo}-${indice}`}
              className={cn('flex min-w-0 items-center gap-1.5', !ultimo && 'hidden xl:flex')}
            >
              {indice > 0 && (
                <ChevronRightIcon
                  aria-hidden="true"
                  className="hidden size-3.5 shrink-0 text-muted-foreground xl:block"
                />
              )}
              {ultimo ? (
                <span aria-current="page" className="truncate font-medium">
                  {nivel.rotulo}
                </span>
              ) : nivel.tela ? (
                <button
                  type="button"
                  onClick={() => onSelecionar(nivel.tela as IdTela)}
                  className="truncate rounded text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {nivel.rotulo}
                </button>
              ) : (
                <span className="truncate text-muted-foreground">{nivel.rotulo}</span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
