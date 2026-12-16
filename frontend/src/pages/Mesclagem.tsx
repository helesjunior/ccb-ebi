import { useState, type FormEvent } from 'react'
import {
  CalendarIcon,
  CheckIcon,
  ClipboardListIcon,
  CombineIcon,
  SearchIcon,
  Undo2Icon,
  UsersIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { CelulaPessoa } from '../components/CelulaPessoa'
import { ConfirmarAcao } from '../components/ConfirmarAcao'
import { FormField } from '../components/FormField'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { Sugestoes } from '../components/Sugestoes'
import { TabelaResponsiva, type ColunaTabela } from '../components/TabelaResponsiva'
import { formatarData, SUGESTOES_FINALIDADE } from '@/lib/formatos'
import { cn } from '@/lib/utils'
import { cabecalhos } from '../api/sessao'
import type { components } from '../api/schema'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Participante = components['schemas']['Participante']

/**
 * Mesclagem (CA-27): busca candidatos por nome + data, escolhe o principal e o
 * duplicado, mescla e pode desfazer. Toda mesclagem é auditada e reversível no
 * servidor (o duplicado vira `mesclado`; desfazer restaura o estado anterior).
 */
export function Mesclagem() {
  const [termo, setTermo] = useState('')
  const [dataNascimento, setDataNascimento] = useState('')
  const [finalidade, setFinalidade] = useState('deduplicacao')
  const [candidatos, setCandidatos] = useState<Participante[]>([])
  const [principalId, setPrincipalId] = useState('')
  const [duplicadoId, setDuplicadoId] = useState('')
  const [mensagem, setMensagem] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [buscou, setBuscou] = useState(false)

  const principal = candidatos.find((p) => p.id === principalId)
  const duplicado = candidatos.find((p) => p.id === duplicadoId)

  const finalidadeValida = finalidade.trim() !== ''

  async function buscar(evento?: FormEvent) {
    evento?.preventDefault()
    if (!termo.trim()) return
    setErro(null)
    setMensagem(null)
    if (!finalidadeValida) {
      setErro('Informe a finalidade da leitura.')
      return
    }
    setOcupado(true)
    const { data, error } = await api.GET('/participants', {
      params: {
        query: {
          q: termo,
          finalidade,
          data_nascimento: dataNascimento || undefined,
        },
      },
      headers: cabecalhos(),
    })
    setOcupado(false)
    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível buscar candidatos.').detail)
      return
    }
    setCandidatos(data.data ?? [])
    setBuscou(true)
  }

  async function mesclar() {
    setErro(null)
    setMensagem(null)
    setOcupado(true)
    const { error } = await api.POST('/participants/{id}/merge', {
      params: { path: { id: principalId } },
      headers: cabecalhos(),
      body: { duplicado_id: duplicadoId },
    })
    setOcupado(false)
    if (error) {
      setErro(lerErro(error, 'Não foi possível mesclar.').detail)
      return
    }
    setMensagem('Mesclagem concluída. É possível desfazer.')
    toast.success('Cadastros mesclados.')
    await buscar()
  }

  async function desfazer() {
    if (!principalId) return
    setErro(null)
    setMensagem(null)
    setOcupado(true)
    const { error } = await api.POST('/participants/{id}/merge/undo', {
      params: { path: { id: principalId } },
      headers: cabecalhos(),
    })
    setOcupado(false)
    if (error) {
      setErro(lerErro(error, 'Não foi possível desfazer a mesclagem.').detail)
      return
    }
    setMensagem('Mesclagem desfeita.')
    toast.success('Mesclagem desfeita.')
    await buscar()
  }

  const colunas: ColunaTabela<Participante>[] = [
    {
      chave: 'nome',
      rotulo: 'Nome',
      principal: true,
      conteudo: (p) => (
        <CelulaPessoa
          nome={p.nome}
          detalhe={
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
              {p.matricula}
            </code>
          }
        />
      ),
    },
    {
      chave: 'nascimento',
      rotulo: 'Nascimento',
      conteudo: (p) => formatarData(p.data_nascimento),
    },
    {
      chave: 'acoes',
      rotulo: 'Escolher',
      acao: true,
      conteudo: (p) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant={p.id === principalId ? 'default' : 'outline'}
            size="sm"
            aria-pressed={p.id === principalId}
            aria-label={`Marcar ${p.nome} como principal`}
            onClick={() => {
              setPrincipalId(p.id)
              if (duplicadoId === p.id) setDuplicadoId('')
            }}
          >
            {p.id === principalId && <CheckIcon className="size-3" aria-hidden="true" />}
            Principal
          </Button>
          <Button
            type="button"
            variant={p.id === duplicadoId ? 'destructive' : 'outline'}
            size="sm"
            aria-pressed={p.id === duplicadoId}
            aria-label={`Marcar ${p.nome} como duplicado`}
            onClick={() => {
              setDuplicadoId(p.id)
              if (principalId === p.id) setPrincipalId('')
            }}
          >
            {p.id === duplicadoId && <CheckIcon className="size-3" aria-hidden="true" />}
            Duplicado
          </Button>
        </div>
      ),
    },
  ]

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        preTitulo="Participantes"
        titulo="Mesclagem de cadastros"
        descricao="Junte cadastros duplicados. A mesclagem fica registrada na auditoria e pode ser desfeita."
      />

      {erro ? (
        <Alert variant="destructive">
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      ) : null}
      {mensagem ? (
        <Alert variant="success" role="status">
          <AlertDescription>{mensagem}</AlertDescription>
        </Alert>
      ) : null}

      <SectionCard
        titulo="Candidatos"
        icone={UsersIcon}
        tom="pessoas"
        descricao="Busque possíveis duplicados por nome e data."
      >
        <div className="flex flex-col gap-4">
          <form
            onSubmit={buscar}
            role="search"
            noValidate
            className="grid gap-4 sm:grid-cols-3 sm:items-start"
          >
            <FormField rotulo="Nome" id="mescla-termo" icone={SearchIcon}>
              <Input
                type="search"
                autoComplete="off"
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
              />
            </FormField>
            <FormField
              rotulo="Data de nascimento (opcional)"
              id="mescla-nascimento"
              icone={CalendarIcon}
            >
              <Input
                type="date"
                value={dataNascimento}
                onChange={(e) => setDataNascimento(e.target.value)}
              />
            </FormField>
            <FormField
              rotulo="Finalidade da leitura"
              id="mescla-finalidade"
              icone={ClipboardListIcon}
            >
              <Input
                list="mescla-finalidade-sugestoes"
                value={finalidade}
                onChange={(e) => setFinalidade(e.target.value)}
                required
              />
            </FormField>
            <Sugestoes id="mescla-finalidade-sugestoes" opcoes={SUGESTOES_FINALIDADE} />
            <Button
              type="submit"
              disabled={ocupado || !termo.trim()}
              className="sm:col-span-3 sm:justify-self-start"
            >
              <SearchIcon className="size-4" aria-hidden="true" />
              Buscar candidatos
            </Button>
          </form>
          <p className="text-sm text-muted-foreground">
            Escolha qual cadastro fica (<strong>principal</strong>) e qual será absorvido (
            <strong>duplicado</strong>).
          </p>

          <TabelaResponsiva
            colunas={colunas}
            itens={candidatos}
            carregando={ocupado && candidatos.length === 0}
            mensagemVazio={
              buscou
                ? 'Nenhum candidato encontrado.'
                : 'Busque por nome para listar candidatos.'
            }
            testid="candidatos"
          />
        </div>
      </SectionCard>

      <SectionCard
        titulo="Mesclar"
        icone={CombineIcon}
        tom="pessoas"
        descricao="O duplicado passa a apontar para o principal. Dá para desfazer depois."
      >
        <div className="flex flex-col gap-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className={cn('rounded-lg border p-3', principalId && 'border-primary/50 bg-primary/5')}>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Principal (fica)</dt>
              <dd className="mt-1 font-medium">{principal?.nome ?? (principalId ? '' : 'Não escolhido')}</dd>
              <dd>
                <code data-testid="escolhidos">{principalId || '—'}</code>
              </dd>
            </div>
            <div className={cn('rounded-lg border p-3', duplicadoId && 'border-destructive/50 bg-destructive/5')}>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Duplicado (é absorvido)</dt>
              <dd className="mt-1 font-medium">{duplicado?.nome ?? (duplicadoId ? '' : 'Não escolhido')}</dd>
              <dd>
                <code>{duplicadoId || '—'}</code>
              </dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2">
            <ConfirmarAcao
              titulo="Mesclar estes cadastros?"
              descricao={`${duplicado?.nome ?? 'O duplicado'} será absorvido por ${principal?.nome ?? 'o principal'}. A operação fica registrada na auditoria e pode ser desfeita.`}
              rotuloConfirmar="Mesclar"
              onConfirmar={mesclar}
            >
              <Button
                type="button"
                disabled={ocupado || !principalId || !duplicadoId || principalId === duplicadoId}
              >
                <CombineIcon className="size-4" aria-hidden="true" />
                Mesclar
              </Button>
            </ConfirmarAcao>
            <Button
              type="button"
              variant="outline"
              onClick={desfazer}
              disabled={ocupado || !principalId}
            >
              <Undo2Icon className="size-4" aria-hidden="true" />
              Desfazer última mesclagem
            </Button>
          </div>
        </div>
      </SectionCard>
    </section>
  )
}