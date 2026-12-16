import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  BanIcon,
  CheckIcon,
  ClipboardListIcon,
  FileTextIcon,
  LinkIcon,
  MessageSquareWarningIcon,
  PhoneIcon,
  SearchIcon,
  UserIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { CelulaPessoa } from '@/components/CelulaPessoa'
import { FormField } from '@/components/FormField'
import { MenuAcoesLinha, type AcaoDaLinha } from '@/components/MenuAcoesLinha'
import { PageHeader } from '@/components/PageHeader'
import { PedirVinculo } from '../components/PedirVinculo'
import { SectionCard } from '@/components/SectionCard'
import { StatusBadge } from '@/components/StatusBadge'
import { Sugestoes } from '../components/Sugestoes'
import { TabelaResponsiva, type ColunaTabela } from '@/components/TabelaResponsiva'
import { EmptyState } from '@/components/EmptyState'
import { formatarData, rotuloStatus, SUGESTOES_RELACAO } from '@/lib/formatos'
import { cabecalhos, type ContextoAtuacao } from '../api/sessao'
import type { components, paths } from '../api/schema'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type Vinculo = components['schemas']['ResponsavelParticipante']
type Participante = components['schemas']['Participante']
type Decisao = components['schemas']['DecisaoVinculoInput']['decisao']
/** Enum de situação do contrato (`validacao`), sem cast. */
type Situacao = NonNullable<
  NonNullable<paths['/guardian-requests']['get']['parameters']['query']>['validacao']
>

/** Finalidade declarada da listagem de pedidos (registrada na auditoria). */
const FINALIDADE = 'triagem_vinculo'
/** Finalidade declarada da busca por nome na aba Solicitar. */
const FINALIDADE_BUSCA = 'cadastro_vinculo'

/** Ações de decisão oferecidas por linha, na ordem em que aparecem. */
const DECISOES: { valor: Decisao; rotulo: string }[] = [
  { valor: 'aprovar', rotulo: 'Aprovar' },
  { valor: 'recusar', rotulo: 'Recusar' },
  { valor: 'pedir_documento', rotulo: 'Pedir documento' },
  { valor: 'revogar', rotulo: 'Revogar' },
]

const SITUACOES: { valor: Situacao; rotulo: string }[] = [
  { valor: 'pendente', rotulo: 'Pendentes' },
  { valor: 'aprovada', rotulo: 'Aprovados' },
  { valor: 'aguardando_documento', rotulo: 'Aguardando documento' },
  { valor: 'recusada', rotulo: 'Recusados' },
  { valor: 'todos', rotulo: 'Todos' },
]

/**
 * Ícone de cada decisão, usado no menu de ações da linha. Cobre o enum inteiro
 * do contrato; `contestar` existe no schema, mas esta tela não o oferece.
 */
const ICONE_DECISAO: Record<Decisao, typeof CheckIcon> = {
  aprovar: CheckIcon,
  recusar: XIcon,
  pedir_documento: FileTextIcon,
  revogar: BanIcon,
  contestar: MessageSquareWarningIcon,
}

/** Papéis que leem o cadastro de participantes (`participante.ler`). */
const PAPEIS_CADASTRO = [
  'super_admin',
  'adm_regional',
  'adm_setor',
  'adm_igreja',
  'coordenadora',
  'coordenadora_chefe',
  'auxiliar',
  'ministerio_local',
]

/** Papéis com `vinculo.gerenciar`: veem o território e decidem. */
const PAPEIS_GESTAO_VINCULO = [
  'super_admin',
  'adm_regional',
  'adm_setor',
  'adm_igreja',
  'coordenadora',
  'coordenadora_chefe',
  'auxiliar',
  'ministerio_local',
]

/**
 * A busca por nome exige `participante.ler`. O `responsavel` **não** tem esse
 * escopo: a busca daria 403, então a aba Solicitar não aparece para ele — ele
 * pede na aba Pedir vínculo, pela matrícula ou cadastrando a criança.
 */
function podeBuscarParticipante(escopos: ContextoAtuacao[]): boolean {
  return escopos.some((e) => PAPEIS_CADASTRO.includes(e.papel ?? ''))
}

/** Quem decide pedidos de vínculo; para os demais a lista é só leitura. */
function podeDecidirVinculo(escopos: ContextoAtuacao[]): boolean {
  return escopos.some((e) => PAPEIS_GESTAO_VINCULO.includes(e.papel ?? ''))
}

/**
 * Ações válidas para a linha. Vínculo encerrado (`fim`) só aceita revogar de
 * novo — aprovar um encerrado o reabriria mantendo `fim`, sem dar acesso.
 */
function acoesDoPedido(pedido: Vinculo): typeof DECISOES {
  if (pedido.fim) {
    return DECISOES.filter((d) => d.valor === 'revogar')
  }
  if (pedido.validacao === 'recusada') {
    return DECISOES.filter((d) => d.valor === 'aprovar')
  }
  return DECISOES
}

/**
 * Linha de autoria do usuário: ele vê o pedido, mas a decisão é de outro
 * operador. Só vale com identificadores presentes — `undefined === undefined`
 * marcaria linhas alheias como próprias.
 */
function ehDoUsuario(pedido: Vinculo, usuarioId: string | null): boolean {
  return usuarioId !== null && !!pedido.usuario_id && pedido.usuario_id === usuarioId
}

/** Pedido ainda admite decisão do autor? Estado final não pede espera. */
function aguardaOutroOperador(pedido: Vinculo): boolean {
  return !pedido.fim && (pedido.validacao === 'pendente' || pedido.validacao === 'aguardando_documento')
}

/**
 * Vínculos: pedidos de vínculo do responsável e decisão da coordenadora (RF-03).
 *
 * Duas abas. *Pedidos* lista o que o servidor considera visível ao ator — o
 * território dele para quem gerencia, os pedidos que ele mesmo abriu para os
 * demais — e permite decidir por botão. *Solicitar* escolhe o participante pelo
 * nome: o produto nunca pede ULID ao usuário. A tela não calcula escopo: só
 * esconde o que o servidor recusaria de qualquer forma.
 */
export function Vinculos({
  escopos,
  usuarioId,
}: {
  escopos: ContextoAtuacao[]
  usuarioId: string | null
}) {
  const [aba, setAba] = useState<string>('pedidos')

  const [validacao, setValidacao] = useState<Situacao>('pendente')
  const [pedidos, setPedidos] = useState<Vinculo[]>([])
  const [carregando, setCarregando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aprovacao, setAprovacao] = useState<{
    id: string
    semConta: Vinculo[]
    escolha: string
    erro: string | null
  } | null>(null)
  const gerencia = podeDecidirVinculo(escopos)
  const escopoResponsavel = escopos.find((e) => e.papel === 'responsavel')

  const carregar = useCallback(async () => {
    setCarregando(true)
    const { data, error } = await api.GET('/guardian-requests', {
      params: { query: { validacao, finalidade: FINALIDADE } },
      headers: cabecalhos(),
    })
    setCarregando(false)
    if (error || !data) {
      setPedidos([])
      setErro(lerErro(error, 'Não foi possível carregar os pedidos de vínculo.').detail)
      return
    }
    setErro(null)
    setPedidos(Array.isArray(data) ? data : (data.data ?? []))
  }, [validacao])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function patch(id: string, decisao: Decisao, assumir?: string) {
    setOcupado(true)
    const { data, error } = await api.PATCH('/guardian-requests/{id}', {
      params: { path: { id } },
      headers: cabecalhos(),
      body: assumir ? { decisao, assumir_vinculo_id: assumir } : { decisao },
    })
    setOcupado(false)
    if (error || !data) {
      return lerErro(error, 'Não foi possível decidir o vínculo.').detail
    }
    toast.success(`Vínculo atualizado: ${rotuloStatus(data.validacao).toLowerCase()}.`)
    void carregar()
    return null
  }

  /**
   * Pedido feito como responsável: antes de aprovar, oferece os vínculos sem
   * conta da criança para ele assumir. Sem nenhum, aprova direto.
   */
  async function decidir(pedido: Vinculo, decisao: Decisao) {
    setErro(null)
    const id = pedido.id ?? ''
    if (decisao === 'aprovar' && pedido.solicitado_como === 'responsavel') {
      setOcupado(true)
      const { data, error } = await api.GET('/guardian-requests', {
        params: {
          query: { validacao: 'aprovada', participante_id: pedido.participante_id, finalidade: FINALIDADE },
        },
        headers: cabecalhos(),
      })
      setOcupado(false)
      // Sem a lista, nao aprova: a escolha de vinculo assumido seria perdida.
      if (error || !data) {
        setErro(lerErro(error, 'Não foi possível decidir o vínculo.').detail)
        return
      }
      const semConta = (Array.isArray(data) ? data : (data.data ?? [])).filter((v) => v.usuario_id === null)
      if (semConta.length > 0) {
        setAprovacao({ id, semConta, escolha: '', erro: null })
        return
      }
    }
    setErro(await patch(id, decisao))
  }

  async function confirmarAprovacao() {
    if (!aprovacao) return
    const falha = await patch(aprovacao.id, 'aprovar', aprovacao.escolha || undefined)
    setAprovacao(falha ? { ...aprovacao, erro: falha } : null)
  }

  const colunaAcoes: ColunaTabela<Vinculo> = {
    chave: 'acoes',
    rotulo: 'Ações',
    acao: true,
    conteudo: (pedido) => {
      if (ehDoUsuario(pedido, usuarioId)) {
        return aguardaOutroOperador(pedido) ? (
          <span className="text-xs text-muted-foreground">Aguardando outro operador</span>
        ) : null
      }
      const acoes: AcaoDaLinha[] = acoesDoPedido(pedido).map((d) => ({
        rotulo: d.rotulo,
        icone: ICONE_DECISAO[d.valor],
        onSelecionar: () => void decidir(pedido, d.valor),
        destrutiva: d.valor === 'recusar' || d.valor === 'revogar',
        desabilitada: ocupado,
      }))
      return (
        <MenuAcoesLinha
          nome={pedido.participante?.nome ?? pedido.nome ?? 'pedido'}
          acoes={acoes}
        />
      )
    },
  }

  const colunasPedidos: ColunaTabela<Vinculo>[] = [
    {
      chave: 'crianca',
      rotulo: 'Criança',
      principal: true,
      conteudo: (pedido) => (
        <CelulaPessoa
          nome={pedido.participante?.nome ?? '—'}
          detalhe={
            pedido.participante?.matricula ? (
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                {pedido.participante.matricula}
              </code>
            ) : undefined
          }
        />
      ),
    },
    { chave: 'responsavel', rotulo: 'Responsável', conteudo: (pedido) => pedido.nome },
    {
      chave: 'relacao',
      rotulo: 'Relação',
      conteudo: (pedido) => rotuloStatus(pedido.tipo_relacao),
    },
    {
      chave: 'situacao',
      rotulo: 'Situação',
      conteudo: (pedido) => (
        <span className="flex flex-wrap items-center gap-2">
          <StatusBadge estado={pedido.validacao ?? ''}>{rotuloStatus(pedido.validacao)}</StatusBadge>
          {pedido.fim ? (
            <span className="text-xs text-muted-foreground">
              encerrado em {formatarData(pedido.fim)}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      chave: 'inicio',
      rotulo: 'Solicitado em',
      conteudo: (pedido) => formatarData(pedido.inicio),
    },
    ...(gerencia ? [colunaAcoes] : []),
  ]

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        preTitulo="Administração"
        titulo="Vínculos"
        descricao="Pedidos de vínculo entre responsáveis e crianças, e a decisão da coordenação."
      />

      {erro && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      )}

      <Tabs value={aba} onValueChange={setAba}>
        <TabsList aria-label="Vínculos">
          <TabsTrigger value="pedidos">Pedidos</TabsTrigger>
          {podeBuscarParticipante(escopos) && (
            <TabsTrigger value="solicitar">Solicitar</TabsTrigger>
          )}
          {escopoResponsavel && <TabsTrigger value="pedir">Pedir vínculo</TabsTrigger>}
        </TabsList>

        <TabsContent value="pedidos">
          <SectionCard
            titulo="Pedidos de vínculo"
            icone={LinkIcon}
            tom="admin"
            descricao="Pedidos visíveis para você. A aprovação libera o acesso do responsável."
          >
            <div className="flex flex-col gap-4">
              <FormField
                rotulo="Situação"
                id="vinculos-situacao"
                icone={ClipboardListIcon}
                className="sm:max-w-xs"
              >
                <Select value={validacao} onValueChange={(v) => setValidacao(v as Situacao)}>
                  <SelectTrigger id="vinculos-situacao" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SITUACOES.map((s) => (
                      <SelectItem key={s.valor} value={s.valor}>
                        {s.rotulo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <TabelaResponsiva
                colunas={colunasPedidos}
                itens={pedidos}
                carregando={carregando}
                mensagemVazio="Nenhum pedido de vínculo."
                testid="pedidos-vinculo"
              />
            </div>
          </SectionCard>
        </TabsContent>

        <TabsContent value="solicitar">
          <SolicitarVinculo
            onSolicitado={() => {
              setAba('pedidos')
              void carregar()
            }}
          />
        </TabsContent>

        {escopoResponsavel && (
          <TabsContent value="pedir">
            <PedirVinculo escopo={escopoResponsavel} onSolicitado={() => void carregar()} />
          </TabsContent>
        )}
      </Tabs>

      <Dialog open={aprovacao !== null} onOpenChange={(aberto) => !aberto && setAprovacao(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Aprovar vínculo</DialogTitle>
            <DialogDescription>
              Esta criança tem responsável cadastrado sem conta. Escolha qual ele assume, ou nenhum. A
              escolha não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          {aprovacao?.erro && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{aprovacao.erro}</AlertDescription>
            </Alert>
          )}
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Vínculo assumido</legend>
            {[{ id: '', rotulo: 'Nenhum' }, ...(aprovacao?.semConta ?? []).map((v) => ({
              id: v.id ?? '',
              rotulo: `${v.nome} · ${rotuloStatus(v.tipo_relacao)}`,
            }))].map((o) => (
              <label
                key={o.id}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm transition-colors hover:bg-muted/50 has-[:checked]:border-primary has-[:checked]:bg-primary-soft"
              >
                <input
                  type="radio"
                  name="assumir"
                  value={o.id}
                  className="size-4 accent-primary"
                  checked={aprovacao?.escolha === o.id}
                  onChange={() => aprovacao && setAprovacao({ ...aprovacao, escolha: o.id })}
                />
                {o.rotulo}
              </label>
            ))}
          </fieldset>
          <DialogFooter>
            <Button type="button" disabled={ocupado} onClick={() => void confirmarAprovacao()}>
              Confirmar aprovação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

/**
 * Aba *Solicitar*: escolhe o participante pelo nome (nunca por ULID) e envia o
 * pedido. O pedido nasce `pendente`; só a aprovação da coordenação libera acesso.
 */
function SolicitarVinculo({ onSolicitado }: { onSolicitado: () => void }) {
  const [termo, setTermo] = useState('')
  const [resultados, setResultados] = useState<Participante[]>([])
  const [buscando, setBuscando] = useState(false)
  const [buscou, setBuscou] = useState(false)
  const [escolhido, setEscolhido] = useState<Participante | null>(null)

  const [nome, setNome] = useState('')
  const [tipoRelacao, setTipoRelacao] = useState('responsavel')
  const [telefone, setTelefone] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function buscar(evento: FormEvent) {
    evento.preventDefault()
    if (!termo.trim()) return
    setErro(null)
    setBuscando(true)
    const { data, error } = await api.GET('/participants', {
      params: { query: { q: termo, finalidade: FINALIDADE_BUSCA } },
      headers: cabecalhos(),
    })
    setBuscando(false)
    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível buscar participantes.').detail)
      return
    }
    setResultados(Array.isArray(data) ? data : (data.data ?? []))
    setBuscou(true)
  }

  async function solicitar(evento: FormEvent) {
    evento.preventDefault()
    if (!escolhido) return
    setErro(null)
    setEnviando(true)
    const { data, error } = await api.POST('/participants/{id}/guardians', {
      params: { path: { id: escolhido.id ?? '' } },
      headers: cabecalhos(),
      body: { nome, tipo_relacao: tipoRelacao, telefone: telefone || undefined },
    })
    setEnviando(false)
    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível solicitar o vínculo.').detail)
      return
    }
    toast.success('Pedido de vínculo enviado. A coordenação vai analisar.')
    setNome('')
    setTelefone('')
    setTermo('')
    setResultados([])
    setBuscou(false)
    setEscolhido(null)
    onSolicitado()
  }

  return (
    <SectionCard
      titulo="Solicitar vínculo"
      icone={LinkIcon}
      tom="admin"
      descricao="Busque o participante pelo nome e peça o vínculo de responsável."
    >
      <div className="flex flex-col gap-4">
        {erro && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{erro}</AlertDescription>
          </Alert>
        )}

        {escolhido ? (
          <form onSubmit={solicitar} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3">
              <CelulaPessoa
                nome={escolhido.nome}
                detalhe={
                  escolhido.matricula ? (
                    <code className="text-xs text-muted-foreground">{escolhido.matricula}</code>
                  ) : undefined
                }
              />
              <Button type="button" variant="ghost" onClick={() => setEscolhido(null)}>
                Trocar
              </Button>
            </div>

            <FormField rotulo="Seu nome" id="vinculo-nome" obrigatorio icone={UserIcon}>
              <Input value={nome} onChange={(e) => setNome(e.target.value)} />
            </FormField>
            <div className="flex flex-col gap-2">
              <FormField
                rotulo="Relação com a criança"
                id="vinculo-relacao"
                obrigatorio
                icone={UsersIcon}
              >
                <Input
                  list="vinculo-relacao-sugestoes"
                  value={tipoRelacao}
                  onChange={(e) => setTipoRelacao(e.target.value)}
                />
              </FormField>
              <Sugestoes id="vinculo-relacao-sugestoes" opcoes={SUGESTOES_RELACAO} />
            </div>
            <FormField
              rotulo="Telefone (opcional)"
              id="vinculo-telefone"
              icone={PhoneIcon}
            >
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="(61) 90000-0000"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
              />
            </FormField>
            <Button
              type="submit"
              disabled={enviando || !nome || !tipoRelacao}
              className="self-start"
            >
              {enviando ? 'Enviando…' : 'Solicitar vínculo'}
            </Button>
          </form>
        ) : (
          <>
            <form
              onSubmit={buscar}
              role="search"
              className="flex flex-col gap-3 sm:flex-row sm:items-start"
            >
              <FormField
                rotulo="Nome do participante"
                id="vinculo-busca"
                icone={SearchIcon}
                className="flex-1"
              >
                <Input
                  value={termo}
                  onChange={(e) => setTermo(e.target.value)}
                  placeholder="Ex.: Ana Clara"
                />
              </FormField>
              <Button type="submit" disabled={buscando || !termo.trim()} className="sm:mt-7">
                <SearchIcon className="size-4" aria-hidden="true" />
                {buscando ? 'Buscando…' : 'Buscar'}
              </Button>
            </form>

            {buscou && resultados.length === 0 && (
              <EmptyState icone={SearchIcon} titulo="Nenhum participante encontrado." />
            )}
            {resultados.length > 0 && (
              <ul className="flex flex-col divide-y rounded-lg border">
                {resultados.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setEscolhido(p)}
                      className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                    >
                      <span className="font-medium">{p.nome}</span>
                      {p.matricula && (
                        <code className="text-xs text-muted-foreground">{p.matricula}</code>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </SectionCard>
  )
}
