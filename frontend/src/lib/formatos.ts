/**
 * Formatação para exibição: datas no padrão brasileiro e rótulos humanos para
 * códigos da API (papéis, escopos, status). Só apresentação: o valor enviado
 * ao servidor continua sendo o código original.
 */

/**
 * `2018-03-05` → `05/03/2018`. Aceita também data-hora ISO e, nesse caso, usa
 * o fuso informado (o da igreja) em vez do fuso do navegador. Vazio → `—`.
 */
export function formatarData(valor?: string | null, timeZone?: string): string {
  if (!valor) return '—'
  const soData = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor)
  if (soData) return `${soData[3]}/${soData[2]}/${soData[1]}`
  const data = new Date(valor)
  return Number.isNaN(data.getTime()) ? valor : data.toLocaleDateString('pt-BR', timeZone ? { timeZone } : undefined)
}

/** `2026-11-18T13:00:00Z` → `13:00` no fuso informado (padrão: do navegador). */
export function formatarHora(valor?: string | null, timeZone?: string): string {
  if (!valor) return '—'
  const data = new Date(valor)
  return Number.isNaN(data.getTime())
    ? valor
    : data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', ...(timeZone ? { timeZone } : {}) })
}

/** Data-hora ISO → `05/03/2018 14:30` no fuso informado. */
export function formatarDataHora(valor?: string | null, timeZone?: string): string {
  if (!valor) return '—'
  const data = new Date(valor)
  return Number.isNaN(data.getTime())
    ? valor
    : data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', ...(timeZone ? { timeZone } : {}) })
}

const PAPEIS: Record<string, string> = {
  super_admin: 'Administração geral',
  adm_regional: 'Administração regional',
  adm_setor: 'Administração de setor',
  adm_igreja: 'Administração da igreja',
  coordenadora: 'Coordenação',
  coordenadora_chefe: 'Coordenação chefe',
  auxiliar: 'Auxiliar',
  ministerio_local: 'Ministério local',
  responsavel: 'Responsável',
}

/** Papéis conhecidos, na ordem em que aparecem nos seletores. */
export const PAPEIS_CONHECIDOS = Object.keys(PAPEIS)

/**
 * Papéis que só existem com escopo de EBI (a chefe coordena uma EBI). Nos
 * formulários de vínculo, escolher um deles trava o tipo de escopo em `ebi`.
 */
export const PAPEIS_SO_EBI = ['coordenadora_chefe']

export function rotuloPapel(codigo?: string | null): string {
  if (!codigo) return '—'
  return PAPEIS[codigo] ?? codigo
}

const TIPOS_ESCOPO: Record<string, string> = {
  central: 'Central',
  regional: 'Regional',
  setor: 'Setor',
  igreja: 'Igreja',
  ebi: 'EBI',
}

export function rotuloTipoEscopo(codigo?: string | null): string {
  if (!codigo) return '—'
  return TIPOS_ESCOPO[codigo] ?? codigo
}

const STATUS: Record<string, string> = {
  ativo: 'Ativo',
  inativo: 'Inativo',
  suspenso: 'Suspenso',
  suspensa: 'Suspensa',
  pendente: 'Pendente',
  aprovada: 'Aprovada',
  aprovado: 'Aprovado',
  recusada: 'Recusada',
  recusado: 'Recusado',
  revogada: 'Revogada',
  expirada: 'Expirada',
  contestada: 'Contestada',
  aguardando_documento: 'Aguardando documento',
  solicitada: 'Solicitada',
  aceito: 'Aceito',
  retirado: 'Retirado',
  mesclado: 'Mesclado',
  prevista: 'Prevista',
  aberta: 'Aberta',
  encerrada: 'Encerrada',
  cancelada: 'Cancelada',
  valida: 'Válida',
  estornada: 'Estornada',
  feriado: 'Feriado',
  cancelamento: 'Cancelamento',
  horario_especial: 'Horário especial',
}

/** Rótulo de status; códigos desconhecidos aparecem com o `_` trocado por espaço. */
export function rotuloStatus(codigo?: string | null): string {
  if (!codigo) return '—'
  return STATUS[codigo] ?? codigo.replaceAll('_', ' ')
}

/**
 * Situação da escala. A escala só tem `prevista` e `aprovada` (alterar uma
 * aprovada volta para `prevista`), por isso não reusa o `rotuloStatus` de
 * sessão.
 */
const SITUACOES_ESCALA: Record<string, string> = {
  prevista: 'Prevista',
  aprovada: 'Aprovada',
}

export function rotuloSituacaoEscala(codigo?: string | null): string {
  if (!codigo) return '—'
  return SITUACOES_ESCALA[codigo] ?? codigo.replaceAll('_', ' ')
}

/** Situação da vaga na escala (a presença é registrada à parte). */
const SITUACOES_MEMBRO: Record<string, string> = {
  escalado: 'Escalado',
  confirmado: 'Confirmado',
  troca_solicitada: 'Troca solicitada',
  substituido: 'Substituído',
}

export function rotuloSituacaoMembro(codigo?: string | null): string {
  if (!codigo) return '—'
  return SITUACOES_MEMBRO[codigo] ?? codigo.replaceAll('_', ' ')
}

/** Primeiro nome, para saudações. */
export function primeiroNome(nome?: string | null): string {
  return (nome ?? '').trim().split(/\s+/)[0] ?? ''
}

/**
 * Iniciais para avatar: primeira letra do primeiro e do último nome. Nome vazio
 * (ou só espaços) cai em `?`, para a célula nunca ficar sem conteúdo. Só entram
 * palavras que começam com letra: "Coordenadora EBI (fictícia)" → "CE", não "C(".
 */
export function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter((parte) => /^\p{L}/u.test(parte))
  if (partes.length === 0) return '?'
  const primeira = partes[0]?.[0] ?? ''
  const ultima = partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? '') : ''
  return `${primeira}${ultima}`.toUpperCase() || '?'
}

const STATUS_VAGA: Record<string, string> = {
  aberta: 'Aberta',
  preenchida: 'Preenchida',
  cancelada: 'Cancelada',
}

const TIPO_VAGA: Record<string, string> = {
  acrescimo: 'Acréscimo',
  substituicao: 'Substituição',
}

const STATUS_OFERTA: Record<string, string> = {
  pendente: 'Pendente',
  aceita: 'Aceita',
  descartada: 'Descartada',
  retirada: 'Retirada',
}

export function rotuloStatusVaga(codigo?: string | null): string {
  if (!codigo) return '—'
  return STATUS_VAGA[codigo] ?? codigo.replaceAll('_', ' ')
}

export function rotuloTipoVaga(codigo?: string | null): string {
  if (!codigo) return '—'
  return TIPO_VAGA[codigo] ?? codigo.replaceAll('_', ' ')
}

export function rotuloStatusOferta(codigo?: string | null): string {
  if (!codigo) return '—'
  return STATUS_OFERTA[codigo] ?? codigo.replaceAll('_', ' ')
}

/** Sugestões para o campo livre "tipo de relação" (o servidor aceita qualquer texto). */
export const SUGESTOES_RELACAO: { valor: string; rotulo: string }[] = [
  { valor: 'mae', rotulo: 'Mãe' },
  { valor: 'pai', rotulo: 'Pai' },
  { valor: 'avo', rotulo: 'Avó / avô' },
  { valor: 'tio', rotulo: 'Tia / tio' },
  { valor: 'irmao', rotulo: 'Irmã / irmão' },
  { valor: 'tutor', rotulo: 'Tutor(a) legal' },
  { valor: 'responsavel', rotulo: 'Outro responsável' },
]

/** Sugestões para a finalidade declarada da leitura identificável (texto livre, auditado). */
export const SUGESTOES_FINALIDADE: { valor: string; rotulo: string }[] = [
  { valor: 'confirmacao_cadastro', rotulo: 'Confirmar se já existe cadastro' },
  { valor: 'deduplicacao', rotulo: 'Encontrar cadastros duplicados' },
  { valor: 'atendimento_responsavel', rotulo: 'Atender um responsável' },
  { valor: 'aviso_12_anos', rotulo: 'Acompanhar quem faz 12 anos' },
]

/** Data de hoje no formato do `<input type="date">` (para `max`). */
export function hojeIso(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}
