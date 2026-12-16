import {
  AccessibilityIcon,
  BabyIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  ChartColumnIcon,
  CircleUserIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  Link2Icon,
  LockKeyholeIcon,
  MergeIcon,
  ScrollTextIcon,
  ShieldUserIcon,
  SmartphoneIcon,
  UserPlusIcon,
  UsersIcon,
  UsersRoundIcon,
  LayoutDashboardIcon,
  type LucideIcon,
} from 'lucide-react'

import type { IdTela } from './ListaNav'

/**
 * Fonte única dos ícones de tela (spec 4.7): um ícone distinto por tela, usado
 * pelo menu, pelos atalhos do Início, pela paleta ⌘K e pelos KPIs. Todos são
 * decorativos (`aria-hidden`); o nome acessível vem sempre do texto ao lado.
 */
export const ICONES: Record<IdTela, LucideIcon> = {
  inicio: LayoutDashboardIcon,
  sessoes: CalendarDaysIcon,
  presenca: ClipboardCheckIcon,
  escalas: ClipboardListIcon,
  'minhas-escalas': CalendarCheckIcon,
  'equipes-escala': UsersRoundIcon,
  dependentes: BabyIcon,
  participantes: UsersIcon,
  'cadastro-assistido': UserPlusIcon,
  excecao: AccessibilityIcon,
  mesclagem: MergeIcon,
  equipe: ShieldUserIcon,
  vinculos: Link2Icon,
  relatorios: ChartColumnIcon,
  auditoria: ScrollTextIcon,
  perfil: CircleUserIcon,
  dispositivos: SmartphoneIcon,
  privacidade: LockKeyholeIcon,
}
