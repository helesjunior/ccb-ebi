import { useState } from 'react'
import { EyeIcon, EyeOffIcon } from 'lucide-react'

import { Input } from '@/components/ui/input'

/**
 * Campo de senha com botão mostrar/ocultar. Repassa `id`, `required` e os
 * `aria-*` ao `Input`, então pode ser usado dentro do `FormField`. O valor
 * nunca é registrado nem persistido, e colar continua permitido.
 */
export function CampoSenha({
  id,
  valor,
  onValor,
  autoComplete,
  required,
  minLength,
  autoFocus,
  ...props
}: {
  id?: string
  valor: string
  onValor: (valor: string) => void
  autoComplete?: string
  required?: boolean
  minLength?: number
  autoFocus?: boolean
  'aria-describedby'?: string
  'aria-invalid'?: boolean | 'true' | 'false' | 'grammar' | 'spelling'
}) {
  const [visivel, setVisivel] = useState(false)

  return (
    <div className="relative">
      <Input
        id={id}
        type={visivel ? 'text' : 'password'}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        autoFocus={autoFocus}
        value={valor}
        onChange={(evento) => onValor(evento.target.value)}
        className="pr-12"
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisivel((atual) => !atual)}
        aria-pressed={visivel}
        aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground"
      >
        {visivel ? (
          <EyeOffIcon className="size-4" aria-hidden="true" />
        ) : (
          <EyeIcon className="size-4" aria-hidden="true" />
        )}
      </button>
    </div>
  )
}
