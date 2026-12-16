import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { KeyRoundIcon, MailIcon, UserPlusIcon, UsersIcon, UsersRoundIcon } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { cabecalhos, type ContextoAtuacao, type Usuario } from '../api/sessao'
import { CelulaPessoa } from '../components/CelulaPessoa'
import { ConfirmarAcao } from '../components/ConfirmarAcao'
import { FormField } from '../components/FormField'
import { Obrigatorio } from '../components/Obrigatorio'
import { PageHeader } from '../components/PageHeader'
import { RodapeAcoes } from '../components/RodapeAcoes'
import { SectionCard } from '../components/SectionCard'
import { StatusBadge } from '../components/StatusBadge'
import { TabelaResponsiva, type ColunaTabela } from '../components/TabelaResponsiva'
import { PAPEIS_CONHECIDOS, PAPEIS_SO_EBI, rotuloPapel, rotuloStatus, rotuloTipoEscopo } from '@/lib/formatos'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CampoComIcone, Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface Convite {
  id?: string
  email?: string
  papel?: string
  tipo_escopo?: ContextoAtuacao['tipo_escopo']
  escopo_id?: string
  pendente?: boolean
}

type TipoEscopo = NonNullable<ContextoAtuacao['tipo_escopo']>

const TIPOS_ESCOPO: TipoEscopo[] = ['central', 'regional', 'setor', 'igreja', 'ebi']

/**
 * Equipe: lista usuários do escopo, convida pessoas e encerra convites.
 * Toda chamada envia o contexto de atuação (`X-Acting-Scope`) e o servidor
 * revalida a autoridade por papel e escopo.
 */
export function Equipe() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [convites, setConvites] = useState<Convite[]>([])
  const [email, setEmail] = useState('')
  const [papel, setPapel] = useState('')
  const [tipoEscopo, setTipoEscopo] = useState<TipoEscopo>('igreja')
  const [escopoId, setEscopoId] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [carregando, setCarregando] = useState(true)

  const carregar = useCallback(async () => {
    const [u, c] = await Promise.all([
      api.GET('/users', { headers: cabecalhos() }),
      api.GET('/invitations', { headers: cabecalhos() }),
    ])
    setCarregando(false)
    if (u.error || !u.data) {
      setErro(lerErro(u.error, 'Não foi possível carregar a equipe.').detail)
      return
    }
    setUsuarios(u.data.data ?? [])
    if (!c.error && c.data) {
      setConvites(c.data.data ?? [])
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function convidar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setEnviando(true)
    const { error } = await api.POST('/invitations', {
      headers: cabecalhos(),
      body: { email, papel, tipo_escopo: tipoEscopo, escopo_id: escopoId },
    })
    setEnviando(false)
    if (error) {
      setErro(lerErro(error, 'Não foi possível criar o convite.').detail)
      return
    }
    toast.success(`Convite enviado para ${email}.`)
    setEmail('')
    setPapel('')
    setEscopoId('')
    await carregar()
  }

  async function cancelarConvite(id: string) {
    const { error } = await api.DELETE('/invitations/{id}', {
      params: { path: { id } },
      headers: cabecalhos(),
    })
    if (error) {
      setErro(lerErro(error, 'Não foi possível cancelar o convite.').detail)
      return
    }
    toast.success('Convite cancelado.')
    await carregar()
  }

  const podeConvidar = email.trim() !== '' && papel !== '' && escopoId.trim() !== ''

  const colunasUsuarios: ColunaTabela<Usuario>[] = [
    {
      chave: 'nome',
      rotulo: 'Nome',
      principal: true,
      conteudo: (u) => <CelulaPessoa nome={u.nome ?? '—'} />,
    },
    {
      chave: 'email',
      rotulo: 'E-mail',
      conteudo: (u) => <span className="break-all">{u.email}</span>,
    },
    {
      chave: 'status',
      rotulo: 'Status',
      conteudo: (u) => (
        <StatusBadge estado={u.status ?? ''}>{rotuloStatus(u.status)}</StatusBadge>
      ),
    },
  ]

  const colunasConvites: ColunaTabela<Convite>[] = [
    {
      chave: 'convite',
      rotulo: 'Convite',
      principal: true,
      conteudo: (c) => (
        <div className="flex flex-col gap-0.5">
          <span className="break-all">{c.email}</span>
          <span className="text-xs font-normal text-muted-foreground">
            {rotuloPapel(c.papel)} · {rotuloTipoEscopo(c.tipo_escopo)}{' '}
            <code title={c.escopo_id}>{c.escopo_id?.slice(-6)}</code>
          </span>
        </div>
      ),
    },
    {
      chave: 'acoes',
      rotulo: 'Ações',
      acao: true,
      conteudo: (c) => (
        <ConfirmarAcao
          titulo="Cancelar este convite?"
          descricao={`O link enviado para ${c.email ?? 'esta pessoa'} deixará de funcionar.`}
          rotuloConfirmar="Cancelar convite"
          onConfirmar={() => (c.id ? cancelarConvite(c.id) : undefined)}
        >
          <Button type="button" variant="outline" size="sm" className="min-h-11">
            Cancelar
          </Button>
        </ConfirmarAcao>
      ),
    },
  ]

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        preTitulo="Administração"
        descricao="Quem tem acesso neste escopo, os convites enviados e a criação de novos acessos."
      />

      {erro && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      )}

      <SectionCard
        titulo="Usuários"
        descricao="Pessoas com acesso no escopo de atuação atual."
        icone={UsersIcon}
        tom="admin"
      >
        <TabelaResponsiva
          colunas={colunasUsuarios}
          itens={usuarios}
          carregando={carregando}
          mensagemVazio="Nenhum usuário neste escopo."
          testid="usuarios"
          rotulo="Usuários do escopo"
        />
      </SectionCard>

      <SectionCard
        titulo="Convidar"
        descricao={
          <>
            A pessoa recebe um e-mail com o link para criar o acesso. Campos com{' '}
            <Obrigatorio /> são obrigatórios.
          </>
        }
        icone={UserPlusIcon}
        tom="admin"
      >
        <form onSubmit={convidar} noValidate className="grid min-w-0 gap-4 sm:grid-cols-2">
          <FormField
            rotulo="E-mail"
            id="convite-email"
            obrigatorio
            icone={MailIcon}
            className="sm:col-span-2"
          >
            <Input
              type="email"
              autoComplete="off"
              placeholder="nome@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </FormField>
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="convite-papel">
              Papel <Obrigatorio />
            </Label>
            <CampoComIcone icone={UsersRoundIcon}>
              <Select
                value={papel}
                onValueChange={(v) => {
                  setPapel(v)
                  // A chefe só existe com escopo de EBI: ao escolhê-la, o tipo
                  // de escopo acompanha e fica travado.
                  if (PAPEIS_SO_EBI.includes(v)) setTipoEscopo('ebi')
                }}
              >
                <SelectTrigger id="convite-papel" className="w-full" aria-required="true">
                  <SelectValue placeholder="Escolha o papel" />
                </SelectTrigger>
                <SelectContent>
                  {PAPEIS_CONHECIDOS.map((p) => (
                    <SelectItem key={p} value={p}>
                      {rotuloPapel(p)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CampoComIcone>
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="convite-escopo-tipo">
              Tipo de escopo <Obrigatorio />
            </Label>
            <CampoComIcone icone={UsersIcon}>
              <Select
                value={tipoEscopo}
                onValueChange={(v) => setTipoEscopo(v as TipoEscopo)}
                disabled={PAPEIS_SO_EBI.includes(papel)}
              >
                <SelectTrigger id="convite-escopo-tipo" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_ESCOPO.map((t) => (
                    <SelectItem key={t} value={t}>
                      {rotuloTipoEscopo(t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CampoComIcone>
          </div>
          <FormField
            rotulo="ID do escopo"
            id="convite-escopo-id"
            obrigatorio
            icone={KeyRoundIcon}
            className="sm:col-span-2"
            ajuda={
              PAPEIS_SO_EBI.includes(papel)
                ? 'Identificador da EBI que esta pessoa vai coordenar.'
                : `Identificador da ${rotuloTipoEscopo(tipoEscopo).toLowerCase()} onde a pessoa vai atuar.`
            }
          >
            <Input
              value={escopoId}
              onChange={(e) => setEscopoId(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              required
            />
          </FormField>
          <RodapeAcoes className="sm:col-span-2" carregando={enviando}>
            <Button type="submit" disabled={enviando || !podeConvidar}>
              {enviando ? 'Enviando…' : 'Enviar convite'}
            </Button>
          </RodapeAcoes>
        </form>
      </SectionCard>

      <SectionCard
        titulo="Convites pendentes"
        descricao="Convites enviados que ainda não foram aceitos."
        icone={MailIcon}
        tom="admin"
      >
        <TabelaResponsiva
          colunas={colunasConvites}
          itens={convites}
          carregando={carregando}
          mensagemVazio="Nenhum convite pendente."
          testid="convites"
          rotulo="Convites pendentes"
        />
      </SectionCard>
    </section>
  )
}
