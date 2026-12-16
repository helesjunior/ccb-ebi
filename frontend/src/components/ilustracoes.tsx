import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * Ilustrações vetoriais dos estados vazios (spec 4.3/4.7). São decorativas:
 * o significado vem sempre do título e da descrição ao lado, por isso
 * `aria-hidden` e `focusable="false"`. Cores só por token.
 */
interface IlustracaoProps {
  className?: string
}

function Moldura({ children, className }: IlustracaoProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn('size-16 shrink-0', className)}
    >
      {children}
    </svg>
  )
}

/** Lista vazia: prancheta sem linhas. */
export function IlustracaoListaVazia({ className }: IlustracaoProps) {
  return (
    <Moldura className={className}>
      <rect x="24" y="20" width="48" height="58" rx="8" className="fill-primary-soft" />
      <rect x="24" y="20" width="48" height="58" rx="8" stroke="currentColor" strokeWidth="2" className="text-primary" />
      <rect x="38" y="14" width="20" height="10" rx="4" stroke="currentColor" strokeWidth="2" className="fill-card text-primary" />
      <path d="M34 42h28M34 52h28M34 62h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-primary/50" />
    </Moldura>
  )
}

/** Sem resultados: lupa com um traço. */
export function IlustracaoSemResultados({ className }: IlustracaoProps) {
  return (
    <Moldura className={className}>
      <circle cx="44" cy="44" r="20" className="fill-primary-soft" />
      <circle cx="44" cy="44" r="20" stroke="currentColor" strokeWidth="2" className="text-primary" />
      <path d="M59 59l14 14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-primary" />
      <path d="M37 44h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-primary/60" />
    </Moldura>
  )
}

/** Tudo em dia: círculo com marca de conferido. */
export function IlustracaoTudoEmDia({ className }: IlustracaoProps) {
  return (
    <Moldura className={className}>
      <circle cx="48" cy="48" r="28" className="fill-success-soft" />
      <circle cx="48" cy="48" r="28" stroke="currentColor" strokeWidth="2" className="text-success" />
      <path d="M36 49l8 8 16-18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-success-strong" />
    </Moldura>
  )
}

/** Erro: triângulo de atenção. */
export function IlustracaoErro({ className }: IlustracaoProps) {
  return (
    <Moldura className={className}>
      <path d="M48 20l30 52H18L48 20z" className="fill-destructive-soft" />
      <path d="M48 20l30 52H18L48 20z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" className="text-destructive" />
      <path d="M48 42v14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-destructive-strong" />
      <circle cx="48" cy="63" r="2" className="fill-destructive-strong" />
    </Moldura>
  )
}

/** Escala/calendário vazio. */
export function IlustracaoEscalaVazia({ className }: IlustracaoProps) {
  return (
    <Moldura className={className}>
      <rect x="20" y="24" width="56" height="52" rx="8" className="fill-primary-soft" />
      <rect x="20" y="24" width="56" height="52" rx="8" stroke="currentColor" strokeWidth="2" className="text-primary" />
      <path d="M20 38h56" stroke="currentColor" strokeWidth="2" className="text-primary" />
      <path d="M32 18v10M64 18v10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-primary" />
      <path d="M34 50h8v8h-8zM54 50h8v8h-8z" className="fill-accent-gold/40" />
    </Moldura>
  )
}
