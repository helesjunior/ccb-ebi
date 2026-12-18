import { useEffect, useState } from 'react'
import {
  CalendarIcon,
  ChurchIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  FileSearchIcon,
  PlusIcon,
  UserCheckIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersIcon,
  UsersRoundIcon,
  WrenchIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import type { components } from '../api/schema'
import { cabecalhos, type ContextoAtuacao } from '../api/sessao'
import {
  abrirVaga,
  alterarEstimativa,
  aprovarEscala,
  cancelarVaga,
  copiarEscala,
  criarEscala,
  decidirTroca,
  desfazerEscala,
  equipeDoEbi,
  type EquipeResumo,
  escolherOferta,
  incluirMembro,
  listarEquipes,
  listarEscalas,
  listarTrocas,
  listarVagasEbi,
  obterEquipe,
  obterEscala,
  retirarMembro,
  type MembroDaEquipe,
  type MotivoTransferencia,
  transferirDonaEscala,
  type VagaEscala,
} from '../api/escalas'
import { CelulaPessoa } from '../components/CelulaPessoa'
import { ConfirmarAcao } from '../components/ConfirmarAcao'
import { FormField } from '../components/FormField'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { StatusBadge } from '../components/StatusBadge'
import { TabelaResponsiva, type ColunaTabela } from '../components/TabelaResponsiva'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CampoComIcone, Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { formatarData, formatarHora, hojeIso, rotuloSituacaoMembro } from '@/lib/formatos'

import { CartaoDaEscala } from './escalas/CartaoDaEscala'
import { CopiaDeOutraSessao } from './escalas/CopiaDeOutraSessao'
import { SITUACOES } from './escalas/situacoes'
import { TransferirConducao } from './escalas/TransferirConducao'
import { TrocasPendentes } from './escalas/TrocasPendentes'
import { VagasDaEscala } from './escalas/VagasDaEscala'
import { VagasDoEbi } from './escalas/VagasDoEbi'

type Escala = components['schemas']['Escala']
type EscalaMembro = components['schemas']['EscalaMembro']
type EscalaResumo = components['schemas']['EscalaResumo']
type TrocaEscala = components['schemas']['TrocaEscala']

/** Data local no formato do `<input type="date">`, deslocada em dias. */
function deslocarDias(dias: number) {
  const data = new Date()
  data.setDate(data.getDate() + dias)
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
}

function daquiTrintaDias() {
  return deslocarDias(30)
}

/**
 * Janela fixa de onde saem as escalas que podem ser copiadas: 8 semanas atrás
 * até 30 dias à frente, independente do período visível na lista (02-spec 5.5).
 */
const DIAS_DE_CANDIDATAS = 56

/**
 * Candidatas a origem da cópia: só sessões que já têm escala, fora a sessão de
 * destino, da mais recente para a mais antiga. A coordenadora só copia das
 * escalas da própria equipe; chefe e `adm_igreja` veem todas.
 */
function filtraCandidatas(
  resumos: EscalaResumo[],
  sessaoDestino: string,
  equipeDaCoordenadora: string | null,
): EscalaResumo[] {
  return resumos
    .filter((r) => Boolean(r.escala_id) && r.sessao_id !== sessaoDestino)
    .filter((r) => equipeDaCoordenadora === null || r.equipe_id === equipeDaCoordenadora)
    .sort((a, b) => (b.inicio_previsto ?? '').localeCompare(a.inicio_previsto ?? ''))
}

/** Só sessão prevista ou aberta aceita desfazer (fora disso o servidor responde 409). */
function aceitaDesfazer(escala: Escala): boolean {
  return ['prevista', 'aberta'].includes(escala.sessao?.status ?? '')
}

/**
 * Impactos do desfazer com os números do detalhe já carregado; as trocas só
 * são conhecidas por quem as decide na tela (`null` vira texto sem número).
 */
function impactosDoDesfazer(escala: Escala, trocasPendentes: number | null): string {
  const pessoas = (escala.membros ?? []).filter((m) => m.status !== 'substituido').length
  const vagas = (escala.vagas ?? []).filter((v) => v.status === 'aberta').length
  const textoPessoas = `${pessoas} ${pessoas === 1 ? 'pessoa' : 'pessoas'}`
  const textoVagas = `${vagas} ${vagas === 1 ? 'vaga aberta' : 'vagas abertas'}`
  if (trocasPendentes === null) {
    return `Isto remove ${textoPessoas} e ${textoVagas} desta escala. Não dá para desfazer.`
  }
  const textoTrocas = `${trocasPendentes} ${trocasPendentes === 1 ? 'troca pendente' : 'trocas pendentes'}`
  return `Isto remove ${textoPessoas}, ${textoTrocas} e ${textoVagas} desta escala. Não dá para desfazer.`
}

/**
 * Escalas: por EBI e período, a situação da escala de cada sessão; no detalhe,
 * a estimativa, os membros com conflitos (CA-12) e a equipe mínima; "Aprovar"
 * apenas para quem aprova de fato (a chefe, ou o `adm_igreja` sem chefe); e as
 * trocas pendentes com a escolha do substituto.
 *
 * Montar parte da equipe da coordenadora: a dona entra como coordenadora e os
 * demais membros vigentes como auxiliares — a escala nasce inteira, e a equipe
 * fica registrada como dona dela.
 */
export function Escalas({
  contexto,
  papeis,
  usuario,
}: {
  contexto: ContextoAtuacao | null
  papeis: string[]
  usuario: { id?: string } | null
}) {
  const [ebis, setEbis] = useState<components['schemas']['EbiResumo'][]>([])
  const [ebiId, setEbiId] = useState('')
  const [inicio, setInicio] = useState(hojeIso)
  const [fim, setFim] = useState(daquiTrintaDias)
  const [resumos, setResumos] = useState<EscalaResumo[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [sessaoAberta, setSessaoAberta] = useState<string | null>(null)
  const [escala, setEscala] = useState<Escala | null>(null)
  const [equipe, setEquipe] = useState<MembroDaEquipe[]>([])
  const [novaEstimativa, setNovaEstimativa] = useState('')
  const [novoMembro, setNovoMembro] = useState('')
  const novaFuncao = 'auxiliar' as const
  const [trocas, setTrocas] = useState<TrocaEscala[]>([])
  const [substituto, setSubstituto] = useState<Record<string, string>>({})
  const [vagasDoEbi, setVagasDoEbi] = useState<VagaEscala[]>([])
  const [abrindoVaga, setAbrindoVaga] = useState(false)
  const [vagaObservacao, setVagaObservacao] = useState('')
  const [vagaSubstitui, setVagaSubstitui] = useState('')
  const [equipesDisponiveis, setEquipesDisponiveis] = useState<EquipeResumo[]>([])
  const [equipeEscolhida, setEquipeEscolhida] = useState('')
  const [candidatas, setCandidatas] = useState<EscalaResumo[]>([])
  const [copiando, setCopiando] = useState(false)
  const [copiandoAberto, setCopiandoAberto] = useState(false)
  const [origemEscolhida, setOrigemEscolhida] = useState('')

  const podeAprovar = papeis.some((p) => ['coordenadora_chefe', 'adm_igreja'].includes(p))
  const podeGerir = papeis.some((p) => ['coordenadora', 'coordenadora_chefe', 'adm_igreja'].includes(p))
  // O detalhe não traz as trocas: só quem as decide as conhece na tela.
  const trocasPendentesDaEscala = escala && podeAprovar
    ? trocas.filter((t) => t.escala_id === escala.id).length
    : null
  // A leitura sem EBI explícito no contexto usa o primeiro EBI do usuário.
  const ebiDoContexto = contexto?.tipo_escopo === 'ebi' ? contexto.escopo_id : ''

  useEffect(() => {
    let vivo = true
    async function carregarEbis() {
      const { data } = await api.GET('/me/ebis', { headers: cabecalhos() })
      if (!vivo) return
      const lista = data?.data ?? []
      setEbis(lista)
      // O seletor começa no EBI do contexto (ou no primeiro da lista) e o
      // carregamento segue a partir da escolha.
      const inicial = ebiDoContexto || lista[0]?.id || ''
      if (inicial) setEbiId(inicial)
      if (lista.length === 0) setCarregando(false)
    }
    void carregarEbis()
    return () => { vivo = false }
  }, [ebiDoContexto])

  async function carregarEscalas(mostrarCarregando = false) {
    if (!ebiId) return
    if (mostrarCarregando) setCarregando(true)
    setErro(null)
    const { data, error } = await listarEscalas(ebiId, inicio, fim)
    if (error) setErro(lerErro(error, 'Não foi possível carregar as escalas.').detail)
    setResumos(data ?? [])
    setCarregando(false)
  }

  // A tela já abre carregando: o primeiro pedido não marca o estado no efeito.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void carregarEscalas() }, [ebiId, inicio, fim]) // eslint-disable-line react-hooks/exhaustive-deps

  async function carregarTrocas() {
    if (!ebiId || !podeAprovar) return
    const { data } = await listarTrocas(ebiId)
    setTrocas((data ?? []).filter((t) => t.situacao === 'pendente'))
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void carregarTrocas() }, [ebiId, podeAprovar]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Painel do EBI: todas as vagas abertas, a mais próxima primeiro. */
  async function carregarVagas() {
    if (!ebiId) return
    const { data } = await listarVagasEbi(ebiId, { status: 'aberta', inicio: hojeIso(), fim })
    setVagasDoEbi(data ?? [])
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void carregarVagas() }, [ebiId, fim]) // eslint-disable-line react-hooks/exhaustive-deps

  async function abrir(sessaoId: string) {
    setErro(null)
    setSessaoAberta(sessaoId)
    setEscala(null)
    limparCopia()
    const resumo = resumos.find((r) => r.sessao_id === sessaoId)
    // Sem escala ainda: a lista sabe a situação; o painel vira criação.
    if (!resumo?.escala_id) {
      setNovaEstimativa('')
      const equipes = await carregarEquipe()
      // Só quem monta a escala precisa saber de onde copiar.
      if (podeGerir) await carregarCandidatas(sessaoId, equipes)
      return
    }
    const { data, error } = await obterEscala(resumo.escala_id)
    if (error) {
      setErro(lerErro(error, 'Não foi possível carregar a escala.').detail)
      return
    }
    setEscala(data ?? null)
    setNovaEstimativa(String(data?.estimativa_participantes ?? ''))
    await carregarEquipe()
  }

  /** Fecha o seletor de cópia ao trocar de sessão. */
  function limparCopia() {
    setCandidatas([])
    setOrigemEscolhida('')
    setCopiandoAberto(false)
    setCopiando(false)
  }

  async function carregarEquipe(): Promise<EquipeResumo[]> {
    if (!ebiId) return []
    const { data } = await equipeDoEbi(ebiId)
    setEquipe(data ?? [])
    // A lista de equipes tambem alimenta o seletor de quem monta a escala.
    const { data: todas } = await listarEquipes(ebiId)
    const lista = (todas ?? []) as EquipeResumo[]
    setEquipesDisponiveis(lista)
    return lista
  }

  /**
   * Candidatas à cópia: busca própria na janela fixa, sem depender do período
   * visível na lista. A falha só esconde o botão — a criação segue normal.
   */
  async function carregarCandidatas(sessaoDestino: string, equipes: EquipeResumo[]) {
    if (!ebiId) return
    const equipeDaCoordenadora = contexto?.papel === 'coordenadora'
      ? equipes.find((e) => e.coordenadora_id === (usuario?.id ?? ''))?.id ?? ''
      : null
    const { data, error } = await listarEscalas(
      ebiId,
      deslocarDias(-DIAS_DE_CANDIDATAS),
      daquiTrintaDias(),
    )
    if (error) {
      setCandidatas([])
      return
    }
    setCandidatas(filtraCandidatas(data ?? [], sessaoDestino, equipeDaCoordenadora))
  }

  /** Copia a escala de outra sessão para a sessão aberta. */
  async function copiar() {
    if (!origemEscolhida || !sessaoAberta || enviando) return
    setCopiando(true)
    setErro(null)
    const { data, ignorados, error } = await copiarEscala(origemEscolhida, sessaoAberta)
    setCopiando(false)
    if (error) {
      setErro(lerErro(error, 'Não foi possível copiar a escala.').detail)
      return
    }
    const quantos = ignorados?.length ?? 0
    // Sem nomes: a tela só informa quantas pessoas ficaram de fora.
    toast.success(
      quantos === 0
        ? 'Escala copiada.'
        : quantos === 1
          ? 'Escala copiada. 1 pessoa não foi copiada porque já não está elegível.'
          : `Escala copiada. ${quantos} pessoas não foram copiadas porque já não estão elegíveis.`,
    )
    limparCopia()
    if (data) {
      setEscala(data)
      setNovaEstimativa(String(data.estimativa_participantes ?? ''))
    }
    await Promise.all([carregarEquipe(), carregarEscalas()])
  }

  /**
   * Equipe da coordenadora que monta a escala: `null` quando não há nenhuma
   * (a própria ou, para chefe e `adm_igreja`, a de qualquer coordenadora
   * vigente). Quem monta a escala é a dona da equipe escolhida.
   */
  async function equipeParaMontar(): Promise<EquipeResumo | null> {
    const { data, error } = await listarEquipes(ebiId)
    if (error) {
      setErro(lerErro(error, 'Não foi possível carregar as equipes.').detail)
      return null
    }
    const todas = data ?? []
    setEquipesDisponiveis(todas)
    const minha = todas.find((e) => e.coordenadora_id === (usuario?.id ?? ''))
    if (minha || todas.length === 0) return minha ?? null

    // Chefe/adm_igreja sem equipe própria: quem é dona da equipe escolhida é
    // quem vai escolher a vaga. A primeira é só o padrão; a tela deixa trocar.
    return todas.find((e) => e.id === equipeEscolhida) ?? todas[0]
  }

  /** Dona como coordenadora e os demais membros vigentes como auxiliares. */
  async function membrosDaEquipe(equipeDona: EquipeResumo) {
    const { data } = await obterEquipe(equipeDona.id ?? '')
    const membros = data?.membros ?? []
    const linhas: { usuario_id: string; funcao: 'coordenadora' | 'auxiliar' }[] = []

    if (data?.coordenadora_id) {
      linhas.push({ usuario_id: data.coordenadora_id, funcao: 'coordenadora' })
    }
    for (const membro of membros) {
      if (membro.usuario_id && !membro.sem_vinculo) {
        linhas.push({ usuario_id: membro.usuario_id, funcao: 'auxiliar' })
      }
    }

    return linhas
  }

  async function executar<T>(acao: () => Promise<{ data?: T; error?: unknown }>, sucesso: string) {
    setEnviando(true)
    setErro(null)
    const { data, error } = await acao()
    setEnviando(false)
    if (error) {
      setErro(lerErro(error, 'Não foi possível concluir a ação.').detail)
      return null
    }
    toast.success(sucesso)
    return data ?? null
  }

  async function criar() {
    if (!sessaoAberta || enviando) return
    setEnviando(true)
    setErro(null)

    const equipeDona = await equipeParaMontar()

    if (!equipeDona) {
      setEnviando(false)
      setErro('Crie a equipe da coordenadora em “Equipes de escala” antes de montar a escala.')
      return
    }

    const membros = await membrosDaEquipe(equipeDona)
    setEnviando(false)

    const dados = await executar(
      () => criarEscala(sessaoAberta, Number(novaEstimativa || 0), membros, equipeDona.id ?? ''),
      'Escala criada.',
    )
    if (dados) {
      setEscala(dados)
      setNovaEstimativa(String(dados.estimativa_participantes ?? ''))
      await carregarEscalas()
    }
  }

  async function salvarEstimativa() {
    if (!escala?.id) return
    const dados = await executar(
      () => alterarEstimativa(escala.id!, Number(novaEstimativa || 0)),
      'Estimativa alterada; a escala voltou a prevista.',
    )
    if (dados) {
      setEscala(dados)
      await carregarEscalas()
    }
  }

  async function incluir() {
    if (!escala?.id || !novoMembro) return
    const dados = await executar(
      () => incluirMembro(escala.id!, novoMembro, novaFuncao),
      'Membro incluído.',
    )
    if (dados) {
      setEscala(dados)
      setNovoMembro('')
      await carregarEscalas()
    }
  }

  async function retirar(membroId: string) {
    const dados = await executar(() => retirarMembro(membroId), 'Membro retirado.')
    if (dados) {
      setEscala(dados)
      await carregarEscalas()
    }
  }

  async function aprovar() {
    if (!escala?.id) return
    const dados = await executar(() => aprovarEscala(escala.id!), 'Escala aprovada.')
    if (dados) {
      setEscala(dados)
      await carregarEscalas()
    }
  }

  /** Some com a escala e volta a sessão ao estado de criação. */
  async function desfazer() {
    const id = escala?.id
    if (!id || enviando) return
    setEnviando(true)
    setErro(null)
    const { error } = await desfazerEscala(id)
    setEnviando(false)
    if (error) {
      // A escala continua na tela: o detalhe só sai quando o servidor confirma.
      setErro(lerErro(error, 'Não foi possível desfazer a escala.').detail)
      return
    }
    toast.success('Escala desfeita.')
    setEscala(null)
    setNovaEstimativa('')
    await carregarEscalas()
  }

  async function abrirVagaNaEscala() {
    if (!escala?.id) return
    const dados = await executar(
      () => abrirVaga(escala.id!, {
        observacao: vagaObservacao || null,
        substitui_membro_id: vagaSubstitui || null,
      }),
      'Vaga aberta; os auxiliares do EBI podem se oferecer.',
    )
    if (dados) {
      setAbrindoVaga(false)
      setVagaObservacao('')
      setVagaSubstitui('')
    }
    // Mesmo no erro, o cartão pode ter mudado (vaga já aberta por outra pessoa).
    await Promise.all([abrir(escala.sessao_id!), carregarVagas()])
  }

  async function cancelarVagaDaEscala(vagaId: string) {
    await executar(() => cancelarVaga(vagaId), 'Vaga cancelada.')
    await Promise.all([abrir(escala!.sessao_id!), carregarVagas()])
  }

  /** A dona escolhe; a pessoa entra já confirmada e a vaga fecha. */
  async function escolher(vagaId: string, ofertaId: string) {
    await executar(() => escolherOferta(vagaId, ofertaId), 'Oferta aceita.')
    await Promise.all([abrir(escala!.sessao_id!), carregarVagas(), carregarEscalas()])
  }

  async function decidir(troca: TrocaEscala, decisao: 'aprovar' | 'recusar') {
    if (!troca.id) return
    const escolhido = substituto[troca.id!]
    if (decisao === 'aprovar' && !escolhido) {
      setErro('Escolha o substituto para aprovar a troca.')
      return
    }
    const dados = await executar(
      () => decidirTroca(troca.id!, decisao, escolhido),
      decisao === 'aprovar' ? 'Troca aprovada.' : 'Troca recusada.',
    )
    if (dados !== null) {
      // A vaga teve a situação alterada: recarrega o detalhe aberto, se for da sessão.
      const vaga = vagaDaTroca(troca)
      const daSessao = (escala?.membros ?? []).some((m) => m.id === vaga)
      if (daSessao) await abrir(escala!.sessao_id!)
      await Promise.all([carregarTrocas(), carregarEscalas()])
    }
  }

  /** Id da vaga que a troca pede para substituir, quando o contrato o traz. */
  function vagaDaTroca(troca: TrocaEscala): string | undefined {
    const registro = troca as unknown as { escala_membro_id?: string; membro_id?: string }
    return registro.escala_membro_id ?? registro.membro_id
  }

  /**
   * Passa a condução da escala aberta (ADR-0037). O diálogo só fecha quando o
   * servidor confirma; num 422 a escolha continua na tela para corrigir.
   */
  async function transferirConducao(
    coordenadoraId: string,
    motivo: MotivoTransferencia,
  ): Promise<boolean> {
    const id = escala?.id
    const sessaoId = escala?.sessao_id
    if (!id || enviando) return false
    setEnviando(true)
    setErro(null)
    const { error } = await transferirDonaEscala(id, coordenadoraId, motivo)
    setEnviando(false)
    if (error) {
      setErro(lerErro(error, 'Não foi possível passar a condução.').detail)
      return false
    }
    toast.success('Condução transferida.')
    if (sessaoId) await Promise.all([abrir(sessaoId), carregarVagas(), carregarEscalas()])
    return true
  }

  /** A coordenadora vigente assume a escala para si, sem seletor. */
  async function assumirConducao() {
    const id = escala?.id
    const sessaoId = escala?.sessao_id
    if (!id || !usuario?.id || enviando) return
    const dados = await executar(
      () => transferirDonaEscala(id, usuario.id!, 'outro'),
      'Você assumiu a condução da escala.',
    )
    if (dados && sessaoId) await Promise.all([abrir(sessaoId), carregarVagas(), carregarEscalas()])
  }

  /**
   * Quem pode assumir a condução: coordenadoras vigentes do EBI menos a dona
   * atual. A vigência na data da sessão é o servidor quem confere.
   */
  const coordenadoras = equipe
    .filter((pessoa) => pessoa.papeis.some((papel) => ['coordenadora', 'coordenadora_chefe'].includes(papel)))
    .filter((pessoa) => pessoa.usuario_id !== escala?.dona_id)
    .map((pessoa) => ({ id: pessoa.usuario_id, nome: pessoa.nome }))

  const resumoDaSessao = resumos.find((r) => r.sessao_id === sessaoAberta)

  const colunasSessoes: ColunaTabela<EscalaResumo>[] = [
    {
      chave: 'sessao',
      rotulo: 'Sessão',
      principal: true,
      conteudo: (r) =>
        `${formatarData(r.inicio_previsto)} ${formatarHora(r.inicio_previsto)} – ${formatarHora(r.fim_previsto)}`,
    },
    {
      chave: 'situacao',
      rotulo: 'Situação',
      conteudo: (r) => (
        <StatusBadge estado={r.situacao ?? ''}>
          {SITUACOES[r.situacao ?? ''] ?? r.situacao ?? '—'}
        </StatusBadge>
      ),
    },
    {
      chave: 'equipe',
      rotulo: 'Equipe',
      conteudo: (r) => `${r.membros ?? 0} (${r.confirmados ?? 0} confirmados)`,
    },
    {
      chave: 'dona',
      rotulo: 'Dona',
      conteudo: (r) => r.dona_nome ?? '—',
    },
    {
      chave: 'acoes',
      rotulo: 'Ações',
      acao: true,
      conteudo: (r) => (
        <Button type="button" variant="outline" size="sm" disabled={enviando} onClick={() => void abrir(r.sessao_id!)}>
          {r.escala_id ? <FileSearchIcon aria-hidden="true" /> : <WrenchIcon aria-hidden="true" />}
          {r.escala_id ? 'Detalhe' : 'Montar'}
        </Button>
      ),
    },
  ]

  const colunasMembros: ColunaTabela<EscalaMembro>[] = [
    {
      chave: 'pessoa',
      rotulo: 'Pessoa',
      principal: true,
      conteudo: (membro) => <CelulaPessoa nome={membro.nome ?? '—'} />,
    },
    {
      chave: 'funcao',
      rotulo: 'Função',
      conteudo: (membro) => (membro.funcao === 'coordenadora' ? 'Coordenação' : 'Auxiliar'),
    },
    {
      chave: 'situacao',
      rotulo: 'Situação',
      conteudo: (membro) => (
        <StatusBadge estado={membro.status ?? ''}>{rotuloSituacaoMembro(membro.status)}</StatusBadge>
      ),
    },
    {
      chave: 'conflitos',
      rotulo: 'Conflitos',
      conteudo: (membro) =>
        (membro.conflitos ?? []).length === 0 ? (
          '—'
        ) : (
          <div className="flex flex-col gap-1">
            {(membro.conflitos ?? []).map((c) => (
              <p key={`${c.inicio}-${c.fim}`} className="text-xs text-muted-foreground">
                {formatarData(c.inicio)} {formatarHora(c.inicio)} – {formatarHora(c.fim)}
                {c.sessao_id === null && ' (outra igreja)'}
                {c.sessao_id !== null && c.ebi_nome && ` (${c.ebi_nome})`}
              </p>
            ))}
          </div>
        ),
    },
    {
      chave: 'acoes',
      rotulo: 'Ações',
      acao: true,
      conteudo: (membro) =>
        podeGerir && membro.status !== 'substituido' && membro.id ? (
          <Button type="button" variant="outline" size="sm" disabled={enviando} onClick={() => void retirar(membro.id!)}>
            <UserMinusIcon aria-hidden="true" />
            Retirar
          </Button>
        ) : null,
    },
  ]

  const impactosDesfazer = escala ? impactosDoDesfazer(escala, trocasPendentesDaEscala) : null

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        preTitulo="Sessões e escalas"
        descricao="Monte a equipe de cada sessão e acompanhe a cobertura do período."
      />
      {erro && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      )}

      <SectionCard
        titulo="Escalas"
        descricao="Equipe de cada sessão e a cobertura do período."
        icone={ClipboardListIcon}
      >
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor="escalas-ebi">EBI</Label>
              <CampoComIcone icone={ChurchIcon}>
                <Select value={ebiId} onValueChange={setEbiId} disabled={ebis.length === 0 || enviando}>
                  <SelectTrigger id="escalas-ebi" className="w-full">
                    <SelectValue placeholder="Selecione um EBI" />
                  </SelectTrigger>
                  <SelectContent>
                    {ebis.filter((ebi) => ebi.id).map((ebi) => (
                      <SelectItem key={ebi.id} value={ebi.id!}>
                        {ebi.nome} — {ebi.igreja_nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </CampoComIcone>
            </div>
            <FormField rotulo="De" id="escalas-inicio" icone={CalendarIcon} className="min-w-0">
              <Input
                type="date"
                value={inicio}
                max={fim || undefined}
                onChange={(e) => setInicio(e.target.value)}
              />
            </FormField>
            <FormField rotulo="Até" id="escalas-fim" icone={CalendarIcon} className="min-w-0">
              <Input
                type="date"
                value={fim}
                min={inicio || undefined}
                onChange={(e) => setFim(e.target.value)}
              />
            </FormField>
          </div>
          <TabelaResponsiva
            colunas={colunasSessoes}
            itens={resumos}
            carregando={carregando}
            mensagemVazio="Nenhuma sessão neste período."
          />
        </div>
      </SectionCard>

      {sessaoAberta && (
        <SectionCard
          titulo="Escala da sessão"
          icone={ClipboardCheckIcon}
          descricao={
            resumoDaSessao
              ? `${formatarData(resumoDaSessao.inicio_previsto)} — ${SITUACOES[resumoDaSessao.situacao ?? ''] ?? ''}`
              : 'Detalhe'
          }
        >
          <div className="flex flex-col gap-4">
            {!escala && podeGerir && (
              <>
                <div className="flex flex-wrap items-end gap-3">
                  {equipesDisponiveis.some((e) => e.coordenadora_id === (usuario?.id ?? '')) === false
                    && equipesDisponiveis.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="escala-equipe">Equipe que monta esta escala</Label>
                      <CampoComIcone icone={UsersRoundIcon}>
                        <Select value={equipeEscolhida} onValueChange={setEquipeEscolhida}>
                          <SelectTrigger id="escala-equipe" className="w-full">
                            <SelectValue placeholder="Escolha a coordenadora" />
                          </SelectTrigger>
                          <SelectContent>
                            {equipesDisponiveis.map((e) => (
                              <SelectItem key={e.id} value={e.id ?? ''}>
                                {e.coordenadora_nome || e.coordenadora_id || 'Coordenadora'}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </CampoComIcone>
                      <p className="text-xs text-muted-foreground">A dona desta equipe é quem escolhe quem preenche a vaga.</p>
                    </div>
                  )}
                  <FormField rotulo="Estimativa de participantes" id="escala-estimativa" icone={UsersIcon}>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      value={novaEstimativa}
                      onChange={(e) => setNovaEstimativa(e.target.value)}
                    />
                  </FormField>
                  <Button type="button" disabled={enviando || novaEstimativa === ''} onClick={() => void criar()}>
                    <PlusIcon aria-hidden="true" />
                    Criar escala
                  </Button>
                </div>
                <CopiaDeOutraSessao
                  candidatas={candidatas}
                  aberto={copiandoAberto}
                  origem={origemEscolhida}
                  copiando={copiando}
                  enviando={enviando}
                  aoAbrir={() => setCopiandoAberto(true)}
                  aoMudarOrigem={setOrigemEscolhida}
                  aoCopiar={() => void copiar()}
                  aoCancelar={() => setCopiandoAberto(false)}
                />
              </>
            )}
            {escala && (
              <>
                <CartaoDaEscala
                  escala={escala}
                  podeGerir={podeGerir}
                  podeAprovar={podeAprovar}
                  enviando={enviando}
                  estimativa={novaEstimativa}
                  aoMudarEstimativa={setNovaEstimativa}
                  aoSalvarEstimativa={() => void salvarEstimativa()}
                  aoAprovar={() => void aprovar()}
                  impactosDoDesfazer={aceitaDesfazer(escala) ? impactosDesfazer : null}
                  aoDesfazer={() => void desfazer()}
                  acoesExtras={
                    <>
                      {escala.pode_transferir_conducao && (
                        <TransferirConducao
                          rotulo="Passar a condução"
                          titulo="Passar a condução desta escala?"
                          impacto="A atual deixa a escala; a nova entra confirmada; a aprovação é mantida."
                          aviso="A vigência da nova coordenadora na data da sessão é conferida pelo servidor; se ela não puder assumir, nada muda."
                          candidatas={coordenadoras}
                          enviando={enviando}
                          aoTransferir={transferirConducao}
                        />
                      )}
                      {escala.pode_assumir_conducao && usuario?.id && (
                        <ConfirmarAcao
                          titulo="Assumir a condução desta escala?"
                          descricao="Você passa a conduzir esta escala no lugar da dona atual. Ela deixa a escala; você entra confirmada; a aprovação é mantida."
                          rotuloConfirmar="Assumir a condução"
                          destrutiva={false}
                          onConfirmar={() => void assumirConducao()}
                        >
                          <Button type="button" variant="outline" disabled={enviando}>
                            <UserCheckIcon aria-hidden="true" />
                            Assumir a condução
                          </Button>
                        </ConfirmarAcao>
                      )}
                    </>
                  }
                />
                <TabelaResponsiva
                  colunas={colunasMembros}
                  itens={escala.membros ?? []}
                  mensagemVazio="Nenhum membro nesta escala."
                />
                {podeGerir && (
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="escala-membro">Incluir da equipe do EBI</Label>
                      <CampoComIcone icone={UserPlusIcon}>
                        <Select value={novoMembro} onValueChange={setNovoMembro}>
                          <SelectTrigger id="escala-membro" className="w-full">
                            <SelectValue placeholder="Escolha a pessoa" />
                          </SelectTrigger>
                          <SelectContent>
                            {equipe.map((pessoa) => (
                              <SelectItem key={pessoa.usuario_id} value={pessoa.usuario_id}>{pessoa.nome}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </CampoComIcone>
                    </div>
                    <Button type="button" variant="outline" disabled={enviando || !novoMembro} onClick={() => void incluir()}>
                      <UserPlusIcon aria-hidden="true" />
                      Incluir
                    </Button>
                  </div>
                )}

                {podeGerir && (
                  <VagasDaEscala
                    escala={escala}
                    enviando={enviando}
                    formularioAberto={abrindoVaga}
                    observacao={vagaObservacao}
                    substitui={vagaSubstitui}
                    aoMudarObservacao={setVagaObservacao}
                    aoMudarSubstitui={setVagaSubstitui}
                    aoAbrirFormulario={() => setAbrindoVaga(true)}
                    aoFecharFormulario={() => setAbrindoVaga(false)}
                    aoConfirmarVaga={() => void abrirVagaNaEscala()}
                    aoCancelarVaga={(vagaId) => void cancelarVagaDaEscala(vagaId)}
                    aoEscolherOferta={(vagaId, ofertaId) => void escolher(vagaId, ofertaId)}
                  />
                )}
              </>
            )}
          </div>
        </SectionCard>
      )}

      {podeGerir && <VagasDoEbi vagas={vagasDoEbi} />}

      {podeAprovar && (
        <TrocasPendentes
          trocas={trocas}
          equipe={equipe}
          substituto={substituto}
          enviando={enviando}
          aoEscolherSubstituto={(trocaId, usuarioId) => setSubstituto({ ...substituto, [trocaId]: usuarioId })}
          aoDecidir={(troca, decisao) => void decidir(troca, decisao)}
        />
      )}
    </section>
  )
}
