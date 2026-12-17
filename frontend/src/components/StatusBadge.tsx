import type { ComponentProps, ReactNode } from 'react'
import {
  ArrowLeftRightIcon,
  BanIcon,
  CalendarClockIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDotIcon,
  CircleHelpIcon,
  CircleSlashIcon,
  CircleXIcon,
  ClockIcon,
  UserCheckIcon,
  UserXIcon,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

type VarianteSelo = 'success' | 'warning' | 'info' | 'destructive' | 'secondary' | 'outline'

type Selo = {
  texto: string
  variante: VarianteSelo
  icone: typeof CircleCheckIcon
}

/**
 * Mapa único de estados de domínio para selo: ícone + variante + texto padrão.
 * As telas podem passar o texto que já usam como `children` (ex.: o rótulo de
 * `lib/formatos`); o texto do mapa é só o padrão. Estado desconhecido cai em
 * `outline` com o `_` trocado por espaço, sem quebrar a tela. O ícone é sempre
 * acompanhado de texto: cor nunca é o único sinal (spec 5.2).
 */
const SELOS: Record<string, Selo> = {
  // Escala
  prevista: { texto: 'Prevista', variante: 'info', icone: CalendarClockIcon },
  aprovada: { texto: 'Aprovada', variante: 'success', icone: CircleCheckIcon },
  // Situação da sessão na lista de escalas: três tons distintos (S5), para
  // "Abaixo do mínimo" não parecer o mesmo selo de "Sem escala".
  sem_escala: { texto: 'Sem escala', variante: 'outline', icone: CircleSlashIcon },
  abaixo_do_minimo: { texto: 'Abaixo do mínimo', variante: 'warning', icone: CircleAlertIcon },
  aguardando_aprovacao: { texto: 'Aguardando aprovação', variante: 'info', icone: ClockIcon },
  // Vaga e escala
  aberta: { texto: 'Aberta', variante: 'info', icone: CircleDotIcon },
  preenchida: { texto: 'Preenchida', variante: 'success', icone: UserCheckIcon },
  cancelada: { texto: 'Cancelada', variante: 'destructive', icone: CircleXIcon },
  cancelado: { texto: 'Cancelado', variante: 'destructive', icone: CircleXIcon },
  // Equipe de escala
  escalado: { texto: 'Escalado', variante: 'info', icone: CircleDotIcon },
  confirmado: { texto: 'Confirmado', variante: 'success', icone: UserCheckIcon },
  troca_solicitada: { texto: 'Troca solicitada', variante: 'warning', icone: ArrowLeftRightIcon },
  substituido: { texto: 'Substituído', variante: 'outline', icone: UserXIcon },
  // Oferta de vaga
  pendente: { texto: 'Pendente', variante: 'warning', icone: ClockIcon },
  aceita: { texto: 'Aceita', variante: 'success', icone: CircleCheckIcon },
  descartada: { texto: 'Descartada', variante: 'outline', icone: BanIcon },
  retirada: { texto: 'Retirada', variante: 'outline', icone: ArrowLeftRightIcon },
  // Sessão e agenda
  encerrada: { texto: 'Encerrada', variante: 'secondary', icone: CircleCheckIcon },
  vigente: { texto: 'Vigente', variante: 'success', icone: CircleCheckIcon },
  futura: { texto: 'Futura', variante: 'info', icone: CalendarClockIcon },
  valida: { texto: 'Válida', variante: 'success', icone: CircleCheckIcon },
  estornada: { texto: 'Estornada', variante: 'warning', icone: ArrowLeftRightIcon },
  feriado: { texto: 'Feriado', variante: 'info', icone: CalendarClockIcon },
  cancelamento: { texto: 'Cancelamento', variante: 'destructive', icone: CircleXIcon },
  horario_especial: { texto: 'Horário especial', variante: 'info', icone: ClockIcon },
  // Conta e vínculo
  ativo: { texto: 'Ativo', variante: 'success', icone: CircleCheckIcon },
  inativo: { texto: 'Inativo', variante: 'outline', icone: CircleSlashIcon },
  suspenso: { texto: 'Suspenso', variante: 'warning', icone: CircleAlertIcon },
  suspensa: { texto: 'Suspensa', variante: 'warning', icone: CircleAlertIcon },
  aprovado: { texto: 'Aprovado', variante: 'success', icone: CircleCheckIcon },
  recusada: { texto: 'Recusada', variante: 'destructive', icone: CircleXIcon },
  recusado: { texto: 'Recusado', variante: 'destructive', icone: CircleXIcon },
  revogada: { texto: 'Revogada', variante: 'destructive', icone: BanIcon },
  expirada: { texto: 'Expirada', variante: 'outline', icone: ClockIcon },
  contestada: { texto: 'Contestada', variante: 'warning', icone: CircleAlertIcon },
  aguardando_documento: {
    texto: 'Aguardando documento',
    variante: 'warning',
    icone: CircleAlertIcon,
  },
  solicitada: { texto: 'Solicitada', variante: 'info', icone: ClockIcon },
  aceito: { texto: 'Aceito', variante: 'success', icone: CircleCheckIcon },
  retirado: { texto: 'Retirado', variante: 'outline', icone: ArrowLeftRightIcon },
  mesclado: { texto: 'Mesclado', variante: 'info', icone: CircleDotIcon },
  // Presença
  elegivel: { texto: 'Elegível', variante: 'success', icone: CircleCheckIcon },
  bloqueado: { texto: 'Bloqueado', variante: 'destructive', icone: BanIcon },
}

/**
 * Selo de estado: ponto de 6 px + texto + variante a partir de `estado`. O ponto
 * tinge o selo, mas a informação está no texto: cor nunca é o único sinal
 * (spec 4.6). O ícone de domínio é opcional (`icone`) para telas que precisam
 * de mais contexto. O texto pode ser trocado por `children` para preservar o
 * rótulo já usado na tela.
 */
export function StatusBadge({
  estado,
  children,
  className,
  icone = false,
  ...props
}: {
  estado: string
  children?: ReactNode
  className?: string
  icone?: boolean
} & Omit<ComponentProps<typeof Badge>, 'children' | 'className' | 'variant'>) {
  const selo = SELOS[estado]
  const Icone = selo?.icone ?? CircleHelpIcon

  return (
    <Badge
      variant={selo?.variante ?? 'outline'}
      className={cn('gap-1.5', className)}
      {...props}
    >
      <svg
        viewBox="0 0 6 6"
        aria-hidden="true"
        focusable="false"
        className="size-1.5 shrink-0"
      >
        <circle cx="3" cy="3" r="3" fill="currentColor" />
      </svg>
      {icone ? <Icone aria-hidden="true" /> : null}
      {children ?? selo?.texto ?? estado.replaceAll('_', ' ')}
    </Badge>
  )
}
