import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * Rodapé de ações de formulário (spec 4.5): separado do corpo por borda, ações
 * alinhadas à direita com a primária por último na ordem de leitura.
 *
 * `carregando` usa `fieldset disabled`, que desabilita os controles filhos sem
 * tirá-los do DOM (o foco não fica preso e o envio não duplica). `sticky` só em
 * formulários com duas ou mais seções; nesse caso o contêiner rolável precisa de
 * `scroll-padding-bottom` para o campo focado não ficar coberto (WCAG 2.4.11).
 */
export function RodapeAcoes({
  children,
  sticky = false,
  carregando = false,
  className,
  ...props
}: {
  children: ReactNode
  sticky?: boolean
  carregando?: boolean
  className?: string
} & Omit<ComponentProps<'fieldset'>, 'children' | 'className' | 'disabled'>) {
  return (
    <fieldset
      disabled={carregando || undefined}
      aria-busy={carregando || undefined}
      className={cn(
        'm-0 flex min-w-0 flex-wrap items-center justify-end gap-2 border-0 border-t border-border p-0 pt-4',
        sticky && 'sticky bottom-0 z-10 bg-card/95 pb-2 backdrop-blur',
        className
      )}
      {...props}
    >
      {children}
    </fieldset>
  )
}
