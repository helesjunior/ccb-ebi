import { cloneElement, type ReactElement, type ReactNode } from 'react'
import { CircleAlertIcon, type LucideIcon } from 'lucide-react'

import { Obrigatorio } from '@/components/Obrigatorio'
import { CampoComIcone } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type PropsControle = {
  id?: string
  required?: boolean
  'aria-invalid'?: boolean | 'true' | 'false' | 'grammar' | 'spelling'
  'aria-describedby'?: string
}

/**
 * Rótulo, ajuda e erro de um campo, associados ao controle filho por
 * `aria-describedby` e `aria-invalid` (padrão `Field` do shadcn, spec 5.3).
 * A ajuda fica logo abaixo do rótulo e o erro abaixo do campo; renderize o
 * `erro` só depois da validação/envio, para que o `role="alert"` anuncie de
 * fato uma mudança.
 */
export function FormField({
  rotulo,
  id,
  ajuda,
  erro,
  obrigatorio = false,
  icone,
  children,
  className,
}: {
  rotulo: ReactNode
  id: string
  ajuda?: ReactNode
  erro?: ReactNode
  obrigatorio?: boolean
  /** Ícone decorativo dentro do campo (e-mail, senha, busca, data, telefone). */
  icone?: LucideIcon
  children: ReactElement<PropsControle>
  className?: string
}) {
  const idAjuda = `${id}-ajuda`
  const idErro = `${id}-erro`

  const descritoPor = [
    children.props['aria-describedby'],
    ajuda ? idAjuda : null,
    erro ? idErro : null,
  ]
    .filter(Boolean)
    .join(' ')

  const controle = cloneElement(children, {
    id,
    'aria-describedby': descritoPor || undefined,
    'aria-invalid': erro ? true : children.props['aria-invalid'],
    required: obrigatorio ? true : children.props.required,
  })

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex flex-col gap-1">
        <Label htmlFor={id}>
          <span>
            {rotulo}
            {obrigatorio ? <> <Obrigatorio /></> : null}
          </span>
        </Label>
        {ajuda ? (
          <p id={idAjuda} className="text-sm text-muted-foreground">
            {ajuda}
          </p>
        ) : null}
      </div>
      {icone ? <CampoComIcone icone={icone}>{controle}</CampoComIcone> : controle}
      {erro ? (
        <p
          id={idErro}
          role="alert"
          className="flex items-start gap-1.5 text-sm text-destructive"
        >
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{erro}</span>
        </p>
      ) : null}
    </div>
  )
}
