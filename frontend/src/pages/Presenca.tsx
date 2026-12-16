import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeftIcon,
  CheckIcon,
  CircleCheckIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  SearchIcon,
  TagIcon,
  TriangleAlertIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { cabecalhos } from '../api/sessao'
import type { components } from '../api/schema'
import { obterEscala, registrarPresencaEquipe } from '../api/escalas'
import { CelulaPessoa } from '@/components/CelulaPessoa'
import { EmptyState } from '@/components/EmptyState'
import { FormField } from '@/components/FormField'
import { IlustracaoSemResultados } from '@/components/ilustracoes'
import { LoadingState } from '@/components/LoadingState'
import { PageHeader } from '@/components/PageHeader'
import { SectionCard } from '@/components/SectionCard'
import { StatusBadge } from '@/components/StatusBadge'
import { Sugestoes } from '../components/Sugestoes'
import { TabelaResponsiva, type ColunaTabela } from '@/components/TabelaResponsiva'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  formatarDataHora, formatarHora, rotuloSituacaoMembro, rotuloStatus, SUGESTOES_FINALIDADE,
} from '@/lib/formatos'

type Candidato = components['schemas']['CandidatoPresenca']
type Registro = components['schemas']['Presenca']
type Escala = components['schemas']['Escala']

const FINALIDADES = [
  ...SUGESTOES_FINALIDADE,
  { valor: 'registro_presenca', rotulo: 'Registrar presença na sessão' },
]

export function Presenca({ sessaoId, onVoltar, papeis }: {
  sessaoId: string
  onVoltar: () => void
  papeis: string[]
}) {
  const [sessao, setSessao] = useState<components['schemas']['SessaoDetalhe'] | null>(null)
  const [presencas, setPresencas] = useState<Registro[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [termo, setTermo] = useState('')
  const [finalidade, setFinalidade] = useState('registro_presenca')
  const [resultados, setResultados] = useState<Candidato[]>([])
  const [buscando, setBuscando] = useState(false)
  const [selecionado, setSelecionado] = useState<Candidato | null>(null)
  const [modoContingencia, setModoContingencia] = useState(false)
  const [motivoContingencia, setMotivoContingencia] = useState('')
  // A seleção da lista em papel sobrevive a novas buscas; só a troca de modo e o envio a limpam.
  const [marcados, setMarcados] = useState<Candidato[]>([])
  const [estorno, setEstorno] = useState<Registro | null>(null)
  const [motivoEstorno, setMotivoEstorno] = useState('')
  const [escala, setEscala] = useState<Escala | null>(null)
  const [presencaEquipe, setPresencaEquipe] = useState<Record<string, boolean>>({})
  const [erroEquipe, setErroEquipe] = useState<string | null>(null)
  const consulta = useRef<AbortController | null>(null)
  const consultaBusca = useRef<AbortController | null>(null)
  const podeGerenciar = papeis.some((p) => ['adm_igreja', 'coordenadora', 'coordenadora_chefe'].includes(p))
  const podeRegistrar = papeis.some((p) => ['coordenadora', 'coordenadora_chefe', 'auxiliar'].includes(p))
  const podeContingencia = sessao?.status === 'encerrada' && podeGerenciar
  const emContingencia = modoContingencia && podeContingencia
  const podeConfirmar = emContingencia || (sessao?.status === 'aberta' && podeRegistrar)
  const mostrarBusca = sessao?.status === 'aberta' || emContingencia
  const motivoContingenciaValido = motivoContingencia.trim().length >= 3 && motivoContingencia.trim().length <= 255
  const motivoEstornoValido = motivoEstorno.trim().length >= 3 && motivoEstorno.trim().length <= 255

  const carregar = useCallback(async () => {
    consulta.current?.abort()
    const controller = new AbortController()
    consulta.current = controller
    const options = { params: { path: { id: sessaoId } }, headers: cabecalhos(), signal: controller.signal }
    setCarregando(true)
    setErro(null)
    try {
      const [detalhe, lista] = await Promise.all([
        api.GET('/sessions/{id}', options),
        api.GET('/sessions/{id}/attendance', {
          ...options,
          params: { path: { id: sessaoId }, query: { finalidade: 'registro_presenca' } },
        }),
      ])
      if (controller.signal.aborted) return
      if (detalhe.error || !detalhe.data) throw detalhe.error
      if (lista.error || !lista.data) throw lista.error
      setSessao(detalhe.data)
      setPresencas(lista.data.data ?? [])
    } catch (error) {
      if (!controller.signal.aborted) setErro(lerErro(error, 'Não foi possível carregar a presença da sessão.').detail)
    } finally {
      if (!controller.signal.aborted) setCarregando(false)
    }
  }, [sessaoId])

  useEffect(() => {
    setSessao(null)
    setPresencas([])
    setTermo('')
    setSelecionado(null)
    setModoContingencia(false)
    setMotivoContingencia('')
    setMarcados([])
    setEstorno(null)
    setEscala(null)
    setPresencaEquipe({})
    setErroEquipe(null)
    void carregar()
    return () => consulta.current?.abort()
  }, [carregar])

  useEffect(() => {
    if (sessao === null) return
    void carregarEquipeDaEscala(sessao.escala_id ?? null)
  }, [sessao])

  useEffect(() => {
    const controller = new AbortController()
    consultaBusca.current = controller
    setResultados([])
    setBuscando(false)
    if (!mostrarBusca || termo.trim().length < 3 || !finalidade.trim()) return () => controller.abort()
    setBuscando(true)
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await api.GET('/sessions/{id}/participants', {
          params: { path: { id: sessaoId }, query: { busca: termo.trim(), finalidade: finalidade.trim() } },
          headers: cabecalhos(), signal: controller.signal,
        })
        if (controller.signal.aborted) return
        if (error || !data) throw error
        setResultados(data.data ?? [])
      } catch (error) {
        if (!controller.signal.aborted) setErro(lerErro(error, 'Não foi possível buscar participantes.').detail)
      } finally {
        if (!controller.signal.aborted) setBuscando(false)
      }
    }, 300)
    return () => { clearTimeout(timer); controller.abort() }
  }, [sessaoId, termo, finalidade, mostrarBusca])

  function limparBusca() {
    consultaBusca.current?.abort()
    setResultados([])
    setSelecionado(null)
    setBuscando(false)
  }

  function alternarMarcado(candidato: Candidato) {
    setMarcados((atuais) => atuais.some((m) => m.id === candidato.id)
      ? atuais.filter((m) => m.id !== candidato.id)
      : [...atuais, candidato])
  }

  async function lancarLote() {
    if (enviando || carregando || !emContingencia || marcados.length === 0 || !motivoContingenciaValido) return
    setEnviando(true)
    setErro(null)
    try {
      const { data, error } = await api.POST('/sessions/{id}/contingency-attendance/batch', {
        params: { path: { id: sessaoId } }, headers: cabecalhos(),
        body: { participante_ids: marcados.map((m) => m.id!), motivo: motivoContingencia.trim() },
      })
      if (error || !data) throw error
      toast.success(`${data.resumo.criadas} lançadas, ${data.resumo.ja_existiam} já existiam`)
      const falhas = data.data.filter((l) => l.resultado === 'erro')
        .map((l) => marcados.find((m) => m.id === l.participante_id)?.nome ?? l.participante_id)
      setMarcados([])
      setMotivoContingencia('')
      limparBusca()
      setTermo('')
      await carregar() // zera o erro; por isso as falhas vêm depois
      if (falhas.length > 0) setErro(`Não lançadas: ${falhas.join(', ')}`)
    } catch (error) {
      setErro(lerErro(error, 'Não foi possível lançar a lista.').detail)
    } finally {
      setEnviando(false)
    }
  }

  async function confirmar() {
    if (enviando || carregando || !podeConfirmar || emContingencia || !selecionado?.id || !selecionado.elegivel) return
    setEnviando(true)
    setErro(null)
    const options = { params: { path: { id: sessaoId } }, headers: cabecalhos() }
    try {
      const resposta = await api.POST('/sessions/{id}/attendance', {
        ...options, body: { participante_id: selecionado.id, origem: 'web' },
      })
      if (resposta.error) throw resposta.error
      toast.success('Presença confirmada.')
      limparBusca()
      setTermo('')
      setMotivoContingencia('')
      await carregar()
    } catch (error) {
      setErro(lerErro(error, 'Não foi possível registrar a presença.').detail)
    } finally {
      setEnviando(false)
    }
  }

  async function estornar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando || !podeGerenciar || !estorno?.id || !motivoEstornoValido) return
    setEnviando(true)
    setErro(null)
    try {
      const { error } = await api.POST('/attendance/{id}/reversal', {
        params: { path: { id: estorno.id } }, headers: cabecalhos(), body: { motivo: motivoEstorno.trim() },
      })
      if (error) throw error
      toast.success('Presença estornada.')
      setEstorno(null)
      limparBusca()
      setTermo('')
      await carregar()
    } catch (error) {
      setErro(lerErro(error, 'Não foi possível estornar a presença.').detail)
    } finally {
      setEnviando(false)
    }
  }

  const equipe = sessao?.equipe_minima
  const resumoEquipe = equipe
    ? `Equipe mínima: ${equipe.presentes ?? 0} presentes exigem ${equipe.auxiliares_necessarios ?? 0} auxiliares; ${equipe.auxiliares_informados ?? 'não'} informados.`
    : ''
  // A presença da equipe só faz sentido com a escala aprovada e a sessão
  // encerrada; a marcação parte do que foi confirmado antes da sessão.
  const vagasDaEquipe = (escala?.membros ?? []).filter((m) => m.id && m.status !== 'substituido')
  // Quem lê sem gerir vê a equipe, mas não marca nem envia.
  const podeEditarEquipe = escala?.pode_gerir === true
  const mostrarEquipe =
    sessao?.status === 'encerrada' && podeGerenciar && escala?.status === 'aprovada' && vagasDaEquipe.length > 0
  const pendenteEquipe = escala?.presenca_equipe_pendente === true

  const colunasPresentes: ColunaTabela<Registro>[] = [
    {
      chave: 'hora',
      rotulo: 'Hora',
      conteudo: (p) => (
        <span className={p.status === 'estornada' ? 'line-through' : undefined}>
          {formatarHora(p.registrado_em, sessao?.timezone)}
        </span>
      ),
    },
    {
      chave: 'nome',
      rotulo: 'Nome',
      principal: true,
      conteudo: (p) => (
        <CelulaPessoa
          nome={p.participante?.nome ?? '—'}
          detalhe={p.participante?.matricula}
          className={p.status === 'estornada' ? 'line-through' : undefined}
        />
      ),
    },
    {
      chave: 'registro',
      rotulo: 'Registro',
      conteudo: (p) => (
        <span className="flex flex-col items-start gap-1">
          {p.origem === 'contingencia' && <Badge variant="outline">contingência</Badge>}
          {p.status === 'estornada' && (
            <span className="text-sm text-muted-foreground">Estornada: {p.motivo_estorno}</span>
          )}
        </span>
      ),
    },
  ]
  if (podeGerenciar && sessao?.status !== 'cancelada') {
    colunasPresentes.push({
      chave: 'acoes',
      rotulo: 'Ações',
      acao: true,
      conteudo: (p) => p.status === 'valida' && p.id ? (
        <Button type="button" variant="outline" size="sm" disabled={enviando} onClick={() => {
          setErro(null)
          setMotivoEstorno('')
          setEstorno(p)
        }}>Estornar</Button>
      ) : null,
    })
  }

  const colunasEquipe: ColunaTabela<(typeof vagasDaEquipe)[number]>[] = [
    {
      chave: 'pessoa',
      rotulo: 'Pessoa',
      principal: true,
      conteudo: (m) => <CelulaPessoa nome={m.nome ?? '—'} />,
    },
    { chave: 'funcao', rotulo: 'Função', conteudo: (m) => m.funcao === 'coordenadora' ? 'Coordenação' : 'Auxiliar' },
    { chave: 'confirmou', rotulo: 'Confirmou', conteudo: (m) => rotuloSituacaoMembro(m.status) },
    {
      chave: 'esteve',
      rotulo: 'Esteve',
      conteudo: (m) => (
        <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center scroll-mb-32">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            aria-label={`Esteve: ${m.nome ?? 'membro da equipe'}`}
            checked={presencaEquipe[m.id!] === true}
            disabled={enviando || !podeEditarEquipe}
            onChange={(e) => setPresencaEquipe({ ...presencaEquipe, [m.id!]: e.target.checked })}
          />
        </label>
      ),
    },
  ]

  async function carregarEquipeDaEscala(escalaId: string | null, manterMarcacoes = false) {
    if (!escalaId) {
      setEscala(null)
      setPresencaEquipe({})
      return
    }
    const { data } = await obterEscala(escalaId)
    setEscala(data ?? null)
    setPresencaEquipe((anteriores) => {
      const inicio: Record<string, boolean> = {}
      for (const membro of data?.membros ?? []) {
        if (!membro.id) continue
        // Depois de um 422 a vaga saiu: mantém o que a pessoa já marcou.
        inicio[membro.id] = manterMarcacoes && membro.id in anteriores
          ? anteriores[membro.id]
          : membro.status === 'confirmado' || membro.presente === true
      }
      return inicio
    })
  }

  async function enviarPresencaEquipe() {
    if (!escala?.id || enviando || !podeEditarEquipe) return
    setEnviando(true)
    setErroEquipe(null)
    const { data, error } = await registrarPresencaEquipe(
      escala.id,
      vagasDaEquipe.map((m) => ({ id: m.id!, presente: presencaEquipe[m.id!] === true })),
    )
    setEnviando(false)
    if (error) {
      // O formulário fica como está para a pessoa corrigir e reenviar.
      setErroEquipe(lerErro(error, 'Não foi possível registrar a presença da equipe.').detail)
      // A vaga pode ter saído enquanto a tela estava aberta: recarrega a
      // equipe mantendo o que já foi marcado.
      if (lerErro(error, '').code === 'membro_invalido') {
        await carregarEquipeDaEscala(escala.id, true)
      }
      return
    }
    setEscala(data ?? null)
    toast.success('Presença da equipe registrada.')
  }

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-32">
      <PageHeader
        preTitulo="Sessões e escalas"
        titulo={sessao ? `Presença — ${sessao.ebi_nome ?? 'EBI'}` : 'Presença'}
        descricao={
          sessao ? (
            <span className="flex flex-wrap items-center gap-3">
              <span>{formatarDataHora(sessao.inicio_previsto, sessao.timezone)}</span>
              <StatusBadge estado={sessao.status ?? ''}>{rotuloStatus(sessao.status)}</StatusBadge>
            </span>
          ) : undefined
        }
        acoes={
          <Button type="button" variant="outline" onClick={onVoltar} disabled={enviando}>
            <ArrowLeftIcon aria-hidden="true" />
            Voltar para sessões
          </Button>
        }
      />
      {erro && !estorno && <Alert variant="destructive" role="alert"><AlertDescription>{erro}</AlertDescription></Alert>}
      {sessao?.status === 'cancelada' ? (
        <Alert><AlertDescription>Sessão cancelada: {sessao.motivo_cancelamento || 'Motivo não informado.'}</AlertDescription></Alert>
      ) : equipe && (
        equipe.alerta
          ? <Alert role="status"><AlertDescription>{resumoEquipe}</AlertDescription></Alert>
          : <p className="text-sm text-muted-foreground">{resumoEquipe}</p>
      )}
      {podeContingencia && <Button type="button" variant="outline" className="self-start" disabled={enviando || carregando} onClick={() => {
        limparBusca()
        setTermo('')
        setMotivoContingencia('')
        setMarcados([])
        setModoContingencia(!modoContingencia)
      }}>
        <ClipboardListIcon aria-hidden="true" />
        {emContingencia ? 'Sair da contingência' : 'Lançar lista em papel'}
      </Button>}
      {emContingencia && <Alert variant="warning" role="status">
        <TriangleAlertIcon aria-hidden="true" />
        <AlertDescription className="flex flex-col gap-3">
          <p>Modo contingência: lançando lista em papel de uma sessão encerrada. Marque todos da lista e informe o motivo uma vez.</p>
          <FormField
            rotulo="Motivo da contingência (3 a 255 caracteres)"
            id="contingencia-motivo"
            className="w-full"
            icone={ClipboardListIcon}
          >
            <Input value={motivoContingencia} onChange={(e) => setMotivoContingencia(e.target.value)} minLength={3} maxLength={255} required disabled={enviando} />
          </FormField>
          {marcados.length > 0 && <ul data-testid="contingencia-marcados" className="flex flex-wrap gap-2">
            {marcados.map((m) => <li key={m.id}>
              <Badge variant="secondary" className="gap-1">
                {m.nome}
                <button type="button" className="ml-1 underline" aria-label={`Remover ${m.nome}`} disabled={enviando} onClick={() => alternarMarcado(m)}>×</button>
              </Badge>
            </li>)}
          </ul>}
        </AlertDescription>
      </Alert>}
      {mostrarBusca && <SectionCard
        titulo="Buscar participante"
        descricao="Procure pelo nome ou pela matrícula e toque na pessoa para marcar a presença."
        icone={SearchIcon}
      >
        <div className="flex flex-col gap-4">
          <form role="search" onSubmit={(e) => e.preventDefault()} className="grid gap-4 sm:grid-cols-2">
            <FormField rotulo="Nome ou matrícula" id="presenca-busca" ajuda="Digite pelo menos 3 caracteres." icone={SearchIcon}>
              <Input type="search" autoComplete="off" placeholder="Digite pelo menos 3 caracteres" value={termo} disabled={enviando || carregando} onChange={(e) => {
                limparBusca()
                setErro(null)
                setTermo(e.target.value)
              }} />
            </FormField>
            <FormField rotulo="Finalidade da leitura" id="presenca-finalidade" ajuda="Fica registrada na auditoria junto com o seu nome." icone={TagIcon}>
              <Input list="presenca-finalidades" value={finalidade} required disabled={enviando || carregando} onChange={(e) => {
                limparBusca()
                setErro(null)
                setFinalidade(e.target.value)
              }} />
            </FormField>
            <Sugestoes id="presenca-finalidades" opcoes={FINALIDADES} />
          </form>
          <div aria-live="polite" aria-busy={buscando}>
            {buscando ? (
              <LoadingState variante="lista" linhas={2} />
            ) : resultados.length === 0 ? (
              <EmptyState
                compacto
                ilustracao={<IlustracaoSemResultados />}
                titulo={termo.trim().length < 3 ? 'Digite pelo menos 3 caracteres para buscar.' : 'Nenhum participante encontrado.'}
              />
            ) : (
              <ul className="flex flex-col gap-2">
                {resultados.map((candidato) => {
                  const ativo = emContingencia ? marcados.some((m) => m.id === candidato.id) : selecionado?.id === candidato.id
                  const bloqueado = !candidato.elegivel
                  return <li key={candidato.id}>
                  <button type="button" className={`flex min-h-14 w-full scroll-mb-32 flex-col gap-2 rounded-lg border p-3 text-left break-words whitespace-normal transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70 ${ativo ? 'border-primary bg-primary/5 ring-1 ring-primary' : ''}`} disabled={enviando || carregando || bloqueado || !candidato.id || !podeConfirmar} aria-pressed={ativo} onClick={() => emContingencia ? alternarMarcado(candidato) : setSelecionado(candidato)}>
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-balance">{candidato.nome}</span>
                      {candidato.elegivel
                        ? <StatusBadge estado="elegivel" icone>Elegível</StatusBadge>
                        : <StatusBadge estado="bloqueado" icone className="text-left whitespace-normal">Bloqueado: {candidato.motivo_bloqueio ?? 'Motivo não informado'}</StatusBadge>}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span>Matrícula {candidato.matricula}</span>
                      <span>{candidato.igreja_referencia?.nome ?? 'Sem igreja de referência'}</span>
                      {ativo && <span className="inline-flex items-center gap-1 font-medium text-primary">
                        <CircleCheckIcon className="size-4" aria-hidden="true" />
                        Selecionado
                      </span>}
                    </span>
                  </button>
                </li>
                })}
              </ul>
            )}
          </div>
        </div>
      </SectionCard>}
      <SectionCard
        titulo="Presentes"
        icone={ClipboardCheckIcon}
        acoes={!carregando && presencas.length > 0 ? <Badge variant="secondary">{presencas.length}</Badge> : null}
      >
        <TabelaResponsiva
          colunas={colunasPresentes}
          itens={presencas}
          carregando={carregando}
          mensagemVazio="Nenhuma presença registrada."
          testid="presencas"
          rotulo="Presentes na sessão"
        />
      </SectionCard>
      {mostrarEquipe && (
        <SectionCard
          titulo="Presença da equipe"
          descricao="As caixas já vêm marcadas para quem confirmou a escala; confira com a sessão e envie."
          icone={UsersIcon}
        >
          <div className="flex flex-col gap-4">
            {pendenteEquipe && (
              <Alert role="status"><AlertDescription>Presença da equipe não registrada.</AlertDescription></Alert>
            )}
            {erroEquipe && <Alert variant="destructive" role="alert"><AlertDescription>{erroEquipe}</AlertDescription></Alert>}
            <TabelaResponsiva
              colunas={colunasEquipe}
              itens={vagasDaEquipe}
              mensagemVazio="Nenhum membro na escala."
              testid="presenca-equipe"
              rotulo="Presença da equipe"
            />
            {podeEditarEquipe && <Button type="button" className="self-start" disabled={enviando} onClick={() => void enviarPresencaEquipe()}>
              <CheckIcon aria-hidden="true" />
              {enviando ? 'Registrando…' : 'Registrar presença da equipe'}
            </Button>}
          </div>
        </SectionCard>
      )}
      {emContingencia && marcados.length > 0 && <div className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center justify-center gap-3 border-t bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg">
        <Button type="button" variant="outline" disabled={enviando} onClick={() => setMarcados([])}>
          <XIcon aria-hidden="true" />
          Limpar seleção
        </Button>
        <Button type="button" className="h-auto min-h-11 whitespace-normal" disabled={enviando || carregando || !motivoContingenciaValido} onClick={() => void lancarLote()}>
          <CheckIcon aria-hidden="true" />
          {enviando ? 'Registrando…' : `Lançar ${marcados.length} presenças`}
        </Button>
      </div>}
      {!emContingencia && selecionado && mostrarBusca && podeConfirmar && <div className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center justify-center gap-3 border-t bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg">
        <Button type="button" variant="outline" disabled={enviando} onClick={() => setSelecionado(null)}>
          <XIcon aria-hidden="true" />
          Cancelar seleção
        </Button>
        <Button type="button" className="h-auto min-h-11 whitespace-normal" disabled={enviando || carregando} onClick={() => void confirmar()}>
          <CheckIcon aria-hidden="true" />
          {enviando ? 'Registrando…' : `Confirmar presença de ${selecionado.nome}`}
        </Button>
      </div>}
      <Dialog open={Boolean(estorno)} onOpenChange={(aberto) => { if (!aberto && !enviando) setEstorno(null) }}>
        <DialogContent showCloseButton={!enviando}>
          <DialogHeader><DialogTitle>Estornar presença</DialogTitle><DialogDescription>Informe o motivo para estornar a presença de {estorno?.participante?.nome}.</DialogDescription></DialogHeader>
          {erro && <Alert variant="destructive" role="alert"><AlertDescription>{erro}</AlertDescription></Alert>}
          <form onSubmit={estornar} className="flex flex-col gap-4">
            <FormField rotulo="Motivo (3 a 255 caracteres)" id="estorno-motivo" className="w-full" icone={ClipboardListIcon}>
              <Input value={motivoEstorno} onChange={(e) => setMotivoEstorno(e.target.value)} minLength={3} maxLength={255} required disabled={enviando} />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={enviando} onClick={() => setEstorno(null)}>
                <XIcon aria-hidden="true" />
                Voltar
              </Button>
              <Button type="submit" variant="destructive" disabled={enviando || !motivoEstornoValido}>
                <CheckIcon aria-hidden="true" />
                {enviando ? 'Estornando…' : 'Confirmar estorno'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
