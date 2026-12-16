import {
  BarChart3Icon,
  AccessibilityIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  ClipboardListIcon,
  CombineIcon,
  HouseIcon,
  LinkIcon,
  MonitorSmartphoneIcon,
  ScrollTextIcon,
  SearchIcon,
  ShieldCheckIcon,
  UserIcon,
  UserPlusIcon,
  UsersIcon,
  UsersRoundIcon,
  type LucideIcon,
} from 'lucide-react'

// O componente do grupo tem o mesmo nome do tipo (`GrupoNav`), então entra com
// um apelido local para não sombrear o tipo usado nas assinaturas.
import { cn } from '@/lib/utils'
import { GrupoNav as GrupoNavLista } from './GrupoNav'

/** Identificador de tela do portal (espelha o tipo `Tela` de App.tsx). */
export type IdTela =
  | 'inicio'
  | 'perfil'
  | 'dispositivos'
  | 'equipe'
  | 'privacidade'
  | 'participantes'
  | 'dependentes'
  | 'sessoes'
  | 'presenca'
  | 'escalas'
  | 'minhas-escalas'
  | 'equipes-escala'
  | 'cadastro-assistido'
  | 'vinculos'
  | 'excecao'
  | 'mesclagem'
  | 'auditoria'
  | 'relatorios'

/** Grupos da navegação, na ordem em que aparecem. "Minha conta" só existe no menu da conta. */
export type GrupoNav = 'Geral' | 'Sessões e escalas' | 'Participantes' | 'Administração' | 'Minha conta'

const GRUPOS: GrupoNav[] = [
  'Geral',
  'Sessões e escalas',
  'Participantes',
  'Administração',
  'Minha conta',
]

export interface ItemNav {
  id: IdTela
  rotulo: string
  /** Frase curta do que a tela faz (atalhos da tela inicial). */
  descricao: string
  icone: LucideIcon
  grupo: GrupoNav
  /** Papéis que enxergam o item. Vazio = todos os usuários autenticados. */
  papeis: string[]
}

/**
 * Itens de navegação e os papéis que os enxergam, espelhando a matriz de
 * autorização (`AutorizadorOperacao::MATRIZ` + `docs/05-seguranca-e-privacidade/
 * matriz-de-autorizacao.md`) por operação que cada tela servidor exige. A
 * filtragem é só de apresentação: a autoridade real é do servidor (`can:`), que
 * recusa o que estiver fora do escopo de qualquer forma.
 */
const EQUIPE = ['super_admin', 'adm_regional', 'adm_setor', 'adm_igreja']
const PARTICIPANTES = [
  'super_admin',
  'adm_regional',
  'adm_setor',
  'adm_igreja',
  'coordenadora',
  'coordenadora_chefe',
  'auxiliar',
  'ministerio_local',
]
const CADASTRO = ['super_admin', 'adm_igreja', 'coordenadora', 'coordenadora_chefe', 'auxiliar']
const SESSOES = [
  'super_admin',
  'adm_regional',
  'adm_setor',
  'adm_igreja',
  'coordenadora',
  'coordenadora_chefe',
  'auxiliar',
  'ministerio_local',
]
const MESCLAGEM = ['super_admin', 'coordenadora', 'coordenadora_chefe']
// Quem tem `escala.ler` na matriz (a propria pessoa escalada tambem ve a sua).
const ESCALAS = [
  'super_admin',
  'adm_regional',
  'adm_setor',
  'adm_igreja',
  'coordenadora',
  'coordenadora_chefe',
  'ministerio_local',
]
const MINHAS_ESCALAS = ['coordenadora', 'coordenadora_chefe', 'auxiliar']
// Quem tem `equipe.gerenciar` na matriz: monta e mantem a propria equipe.
const EQUIPES_ESCALA = ['coordenadora', 'coordenadora_chefe', 'adm_igreja']
const AUDITORIA = ['super_admin', 'adm_regional', 'adm_setor']
// Quem tem `relatorio.ler` na matriz de autorizacao (ver docs).
const RELATORIOS = [
  'super_admin',
  'adm_regional',
  'adm_setor',
  'adm_igreja',
  'ministerio_central',
  'ministerio_regional',
  'ministerio_setorial',
  'ministerio_local',
  'coordenadora',
  'coordenadora_chefe',
]

const ITENS: ItemNav[] = [
  { id: 'inicio', rotulo: 'Início', descricao: 'Visão geral e atalhos.', icone: HouseIcon, grupo: 'Geral', papeis: [] },
  {
    id: 'sessoes',
    rotulo: 'Sessões',
    descricao: 'Abra, encerre e registre presença.',
    icone: CalendarDaysIcon,
    grupo: 'Sessões e escalas',
    papeis: SESSOES,
  },
  {
    id: 'escalas',
    rotulo: 'Escalas',
    descricao: 'Monte a equipe de cada sessão e acompanhe a cobertura.',
    icone: ClipboardListIcon,
    grupo: 'Sessões e escalas',
    papeis: ESCALAS,
  },
  {
    id: 'minhas-escalas',
    rotulo: 'Minhas escalas',
    descricao: 'Confirme presença, peça troca e veja seus conflitos.',
    icone: CalendarCheckIcon,
    grupo: 'Sessões e escalas',
    papeis: MINHAS_ESCALAS,
  },
  {
    id: 'equipes-escala',
    rotulo: 'Equipes de escala',
    descricao: 'Monte a equipe de auxiliares de cada coordenadora.',
    icone: UsersRoundIcon,
    grupo: 'Sessões e escalas',
    papeis: EQUIPES_ESCALA,
  },
  {
    id: 'dependentes',
    rotulo: 'Meus dependentes',
    descricao: 'Crianças e adolescentes que você representa.',
    icone: UsersRoundIcon,
    grupo: 'Participantes',
    papeis: [],
  },
  {
    id: 'participantes',
    rotulo: 'Participantes',
    descricao: 'Cadastre e busque participantes.',
    icone: SearchIcon,
    grupo: 'Participantes',
    papeis: PARTICIPANTES,
  },
  {
    id: 'cadastro-assistido',
    rotulo: 'Cadastro assistido',
    descricao: 'Cadastro presencial com evidência de aceite.',
    icone: UserPlusIcon,
    grupo: 'Participantes',
    papeis: CADASTRO,
  },
  {
    id: 'excecao',
    rotulo: 'Exceção inclusiva',
    descricao: 'Peça ou decida exceções de faixa etária.',
    icone: AccessibilityIcon,
    grupo: 'Participantes',
    papeis: PARTICIPANTES,
  },
  {
    id: 'mesclagem',
    rotulo: 'Mesclagem',
    descricao: 'Junte cadastros duplicados (reversível).',
    icone: CombineIcon,
    grupo: 'Participantes',
    papeis: MESCLAGEM,
  },
  {
    id: 'equipe',
    rotulo: 'Equipe',
    descricao: 'Usuários do escopo e convites.',
    icone: UsersIcon,
    grupo: 'Administração',
    papeis: EQUIPE,
  },
  {
    id: 'vinculos',
    rotulo: 'Vínculos',
    descricao: 'Pedidos de vínculo entre responsável e participante.',
    icone: LinkIcon,
    grupo: 'Administração',
    papeis: [],
  },
  {
    id: 'relatorios',
    rotulo: 'Relatórios',
    descricao: 'Totais de presença e participantes por unidade.',
    icone: BarChart3Icon,
    grupo: 'Administração',
    papeis: RELATORIOS,
  },
  {
    id: 'auditoria',
    rotulo: 'Auditoria',
    descricao: 'Trilha de eventos do sistema.',
    icone: ScrollTextIcon,
    grupo: 'Administração',
    papeis: AUDITORIA,
  },
  {
    id: 'perfil',
    rotulo: 'Meu perfil',
    descricao: 'Nome, e-mail, senha e verificação em duas etapas.',
    icone: UserIcon,
    grupo: 'Minha conta',
    papeis: [],
  },
  {
    id: 'dispositivos',
    rotulo: 'Dispositivos',
    descricao: 'Onde sua conta está conectada.',
    icone: MonitorSmartphoneIcon,
    grupo: 'Minha conta',
    papeis: [],
  },
  {
    id: 'privacidade',
    rotulo: 'Privacidade',
    descricao: 'Termo, consentimento e pedidos sobre seus dados.',
    icone: ShieldCheckIcon,
    grupo: 'Minha conta',
    papeis: [],
  },
]

/** Telas que não têm item próprio no menu, mas aparecem na trilha com um pai. */
export const TELAS_FORA_DO_MENU: Partial<Record<IdTela, { pai: IdTela; rotulo: string }>> = {
  presenca: { pai: 'sessoes', rotulo: 'Presença' },
}

/** Itens que o conjunto de papéis do usuário pode ver. */
export function itensVisiveis(papeis: string[]): ItemNav[] {
  return ITENS.filter((item) => item.papeis.length === 0 || item.papeis.some((p) => papeis.includes(p)))
}

export interface GrupoVisivel {
  grupo: GrupoNav
  /** Rótulo do grupo; `null` no grupo sem rótulo (Início). */
  rotulo: string | null
  itens: ItemNav[]
}

/**
 * Grupos com itens, na ordem do menu, já filtrados pelos papéis. "Minha conta"
 * fica de fora por padrão: essas telas moram no menu da conta (e na paleta de
 * comandos, que pede `incluirMinhaConta`).
 */
export function gruposVisiveis(
  papeis: string[],
  incluirMinhaConta = false,
): GrupoVisivel[] {
  const visiveis = itensVisiveis(papeis)
  return GRUPOS.filter((grupo) => incluirMinhaConta || grupo !== 'Minha conta')
    .map((grupo) => ({
      grupo,
      rotulo: grupo === 'Geral' ? null : grupo,
      itens: visiveis.filter((item) => item.grupo === grupo),
    }))
    .filter((entrada) => entrada.itens.length > 0)
}

export interface CaminhoTela {
  grupo: GrupoNav | null
  /** Rótulo do grupo para a trilha; `null` quando não há nível de grupo. */
  grupoRotulo: string | null
  rotulo: string
  /** Nível intermediário clicável (ex.: Presença → Sessões). */
  pai: { id: IdTela; rotulo: string } | null
}

/** Caminho da tela na trilha: grupo → pai → tela. */
export function caminhoDaTela(id: IdTela): CaminhoTela {
  const foraDoMenu = TELAS_FORA_DO_MENU[id]
  const item = foraDoMenu ? ITENS.find((i) => i.id === foraDoMenu.pai) : ITENS.find((i) => i.id === id)

  if (!item) {
    return { grupo: null, grupoRotulo: null, rotulo: '', pai: null }
  }

  return {
    grupo: item.grupo,
    grupoRotulo: item.grupo === 'Geral' ? null : item.grupo,
    rotulo: foraDoMenu ? foraDoMenu.rotulo : item.rotulo,
    pai: foraDoMenu ? { id: item.id, rotulo: item.rotulo } : null,
  }
}

interface ListaNavProps {
  ativo: IdTela
  papeis: string[]
  onSelecionar: (tela: IdTela) => void
  /** Grupos abertos (estado persistido). Sem a prop, só o grupo da tela ativa abre. */
  abertos?: Record<string, boolean>
  onAlternarGrupo?: (grupo: GrupoNav) => void
  /** Barra lateral no modo trilho: só ícones, com o rótulo acessível. */
  recolhida?: boolean
  /** Dentro da gaveta: itens com 44 px de alvo. */
  gaveta?: boolean
}

/** Lista de navegação reutilizada pela barra lateral (desktop) e pela gaveta (celular/tablet). */
export function ListaNav({
  ativo,
  papeis,
  onSelecionar,
  abertos,
  onAlternarGrupo,
  recolhida = false,
  gaveta = false,
}: ListaNavProps) {
  const grupos = gruposVisiveis(papeis)
  const caminho = caminhoDaTela(ativo)

  return (
    // O trilho já separa os grupos com um fio; o espaçamento pode ser menor
    // para o menu inteiro caber em 1280x720 sem rolagem (F2.5, V2b).
    <nav
      className={cn('flex flex-col', recolhida ? 'gap-1' : 'gap-2')}
      aria-label="Navegação principal"
    >
      {grupos.map((grupo) => (
        <GrupoNavLista
          key={grupo.grupo}
          grupo={grupo}
          ativo={ativo}
          aberto={abertos ? (abertos[grupo.grupo] ?? false) : grupo.grupo === caminho.grupo}
          onAlternar={onAlternarGrupo ? () => onAlternarGrupo(grupo.grupo) : undefined}
          onSelecionar={onSelecionar}
          recolhida={recolhida}
          gaveta={gaveta}
        />
      ))}
    </nav>
  )
}
