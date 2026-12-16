import * as React from "react"
import { CircleAlert } from "lucide-react"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  const invalido =
    props["aria-invalid"] === true || props["aria-invalid"] === "true"

  const campo = (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:h-10 md:text-sm dark:bg-input/30",
        "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        "aria-invalid:border-destructive aria-invalid:pr-10 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )

  if (!invalido) return campo

  return (
    <span data-slot="input-wrapper" className="relative block w-full">
      {campo}
      <CircleAlert
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-destructive"
      />
    </span>
  )
}

type CampoComIconeProps = {
  /** Ícone decorativo à esquerda do controle. */
  icone: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>
  children: React.ReactNode
  className?: string
}

/**
 * Envolve um controle de formulário com um ícone decorativo à esquerda.
 * O ícone é `aria-hidden` porque repete o rótulo visível do campo. O `pl-9`
 * alcança `input`, `select` nativo e o gatilho do `Select` do Radix, que é um
 * `button[data-slot="select-trigger"]`.
 */
function CampoComIcone({ icone: Icone, children, className }: CampoComIconeProps) {
  return (
    <span
      data-slot="campo-com-icone"
      className={cn(
        "relative block w-full [&_input]:pl-9 [&_select]:pl-9 [&_[data-slot='select-trigger']]:pl-9",
        className
      )}
    >
      <Icone
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      {children}
    </span>
  )
}

export { Input, CampoComIcone }
