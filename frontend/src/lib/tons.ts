/** Tons de identidade por grupo do menu (spec 3, `--tone-*`). */
export type Tom = 'sessoes' | 'pessoas' | 'admin' | 'conta'

export interface ClassesTom {
  /** Fundo do tile de ícone (10–15% de tint). */
  tile: string
  /** Cor do ícone sobre o tile (contraste 4,5:1, coberto pelo teste). */
  icone: string
}

/** Classes fixas por tom; nunca cor bruta nas telas. */
export const TONS: Record<Tom, ClassesTom> = {
  sessoes: { tile: 'bg-tone-sessoes-soft', icone: 'text-tone-sessoes-strong' },
  pessoas: { tile: 'bg-tone-pessoas-soft', icone: 'text-tone-pessoas-strong' },
  admin: { tile: 'bg-tone-admin-soft', icone: 'text-tone-admin-strong' },
  conta: { tile: 'bg-tone-conta-soft', icone: 'text-tone-conta-strong' },
}

const TOM_POR_GRUPO: Record<string, Tom> = {
  'Sessões e escalas': 'sessoes',
  Sessões: 'sessoes',
  Geral: 'sessoes',
  Participantes: 'pessoas',
  Administração: 'admin',
  'Minha conta': 'conta',
}

/** Tom do grupo de navegação; grupos desconhecidos caem no tom de conta. */
export function tomDoGrupo(grupo: string | null | undefined): Tom {
  if (!grupo) return 'conta'
  return TOM_POR_GRUPO[grupo] ?? 'conta'
}

/** Atalho para as classes do grupo. */
export function classesDoGrupo(grupo: string | null | undefined): ClassesTom {
  return TONS[tomDoGrupo(grupo)]
}
