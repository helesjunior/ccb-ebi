import { useState } from 'react'
import {
  AccessibilityIcon,
  CalendarIcon,
  ClipboardListIcon,
  GavelIcon,
  HashIcon,
  MessageSquareIcon,
  SparklesIcon,
} from 'lucide-react'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { FormField } from '../components/FormField'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { StatusBadge } from '../components/StatusBadge'
import { formatarData, rotuloStatus } from '@/lib/formatos'
import { toast } from 'sonner'
import { cabecalhos } from '../api/sessao'
import type { components } from '../api/schema'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type Excecao = components['schemas']['ExcecaoEtaria']
type Decisao = components['schemas']['DecisaoExcecaoInput']['decisao']

const DECISOES: { valor: Decisao; rotulo: string }[] = [
  { valor: 'aprovar', rotulo: 'Aprovar' },
  { valor: 'recusar', rotulo: 'Recusar' },
  { valor: 'suspender', rotulo: 'Suspender' },
  { valor: 'revogar', rotulo: 'Revogar' },
]

/**
 * Exceção inclusiva (FL-06, ADR-0012): o responsável solicita, a coordenadora
 * decide. A exceção libera a presença de quem completou 12 anos, mas **nunca**
 * libera o bloqueio de menores de 3 anos (CA-19). Estados suspensa/revogada/
 * expirada deixam de valer (RN-15).
 */
export function ExcecaoInclusiva() {
  const [participanteId, setParticipanteId] = useState('')
  const [tipoNecessidade, setTipoNecessidade] = useState('neurodivergencia')
  const [apoios, setApoios] = useState('')

  const [excecaoId, setExcecaoId] = useState('')
  const [decisao, setDecisao] = useState<Decisao>('aprovar')
  const [vigenteAte, setVigenteAte] = useState('')
  const [motivo, setMotivo] = useState('')

  const [excecao, setExcecao] = useState<Excecao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function solicitar() {
    setErro(null)
    setOcupado(true)
    const { data, error } = await api.POST('/participants/{id}/age-exceptions', {
      params: { path: { id: participanteId } },
      headers: cabecalhos(),
      body: { tipo_necessidade: tipoNecessidade, apoios_necessarios: apoios || undefined },
    })
    setOcupado(false)
    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível solicitar a exceção.').detail)
      return
    }
    setExcecao(data)
    toast.success('Pedido de exceção enviado.')
    setApoios('')
  }

  async function decidir() {
    setErro(null)
    setOcupado(true)
    const { data, error } = await api.PATCH('/age-exceptions/{id}', {
      params: { path: { id: excecaoId } },
      headers: cabecalhos(),
      body: {
        decisao,
        vigente_ate: vigenteAte || undefined,
        motivo: motivo || undefined,
      },
    })
    setOcupado(false)
    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível decidir a exceção.').detail)
      return
    }
    setExcecao(data)
    toast.success(`Exceção ${rotuloStatus(data.status).toLowerCase()}.`)
    setMotivo('')
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        preTitulo="Participantes"
        titulo="Exceção inclusiva"
        descricao="A exceção inclusiva libera a presença de quem completou 12 anos. Ela nunca libera o bloqueio de menores de 3 anos."
      />

      {erro ? (
        <Alert variant="destructive">
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      ) : null}

      {excecao ? (
        <Alert variant="info" role="status" data-testid="excecao-situacao">
          <AlertDescription>
            <span className="flex flex-wrap items-center gap-2">
              Exceção <code className="break-all">{excecao.id}</code>
              <StatusBadge estado={excecao.status ?? ''}>{rotuloStatus(excecao.status)}</StatusBadge>
              {excecao.vigente_ate ? (
                <span>· vigente até {formatarData(excecao.vigente_ate)}</span>
              ) : null}
            </span>
          </AlertDescription>
        </Alert>
      ) : null}

      <SectionCard
        titulo="Solicitar (responsável)"
        icone={AccessibilityIcon}
        tom="pessoas"
        descricao="Peça a exceção inclusiva para um participante."
      >
        <div className="flex flex-col gap-4">
          <FormField
            rotulo="ID do participante"
            id="excecao-participante"
            obrigatorio
            icone={HashIcon}
          >
            <Input
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              value={participanteId}
              onChange={(e) => setParticipanteId(e.target.value)}
              required
              disabled={ocupado}
            />
          </FormField>
          <FormField
            rotulo="Tipo de necessidade"
            id="excecao-tipo"
            obrigatorio
            icone={SparklesIcon}
          >
            <Input
              value={tipoNecessidade}
              onChange={(e) => setTipoNecessidade(e.target.value)}
              required
              disabled={ocupado}
            />
          </FormField>
          <FormField
            rotulo="Apoios necessários (opcional)"
            id="excecao-apoios"
            ajuda="Descreva os apoios que a criança precisa para participar."
          >
            <Textarea
              value={apoios}
              onChange={(e) => setApoios(e.target.value)}
              disabled={ocupado}
            />
          </FormField>
          <Button
            type="button"
            onClick={solicitar}
            disabled={ocupado || !participanteId || !tipoNecessidade}
            className="self-start"
          >
            {ocupado ? 'Enviando…' : 'Solicitar exceção'}
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        titulo="Decidir (coordenadora)"
        icone={GavelIcon}
        tom="admin"
        descricao="Aprove, recuse, suspenda ou revogue a exceção."
      >
        <div className="flex flex-col gap-4">
          <FormField rotulo="ID da exceção" id="excecao-id" obrigatorio icone={HashIcon}>
            <Input
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              value={excecaoId}
              onChange={(e) => setExcecaoId(e.target.value)}
              required
              disabled={ocupado}
            />
          </FormField>
          <FormField rotulo="Decisão" id="excecao-decisao" icone={ClipboardListIcon}>
            <Select value={decisao} onValueChange={(v) => setDecisao(v as Decisao)}>
              <SelectTrigger id="excecao-decisao" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DECISOES.map((d) => (
                  <SelectItem key={d.valor} value={d.valor}>
                    {d.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField rotulo="Vigente até (opcional)" id="excecao-vigencia" icone={CalendarIcon}>
            <Input
              type="date"
              value={vigenteAte}
              onChange={(e) => setVigenteAte(e.target.value)}
              disabled={ocupado}
            />
          </FormField>
          <FormField rotulo="Motivo (opcional)" id="excecao-motivo" icone={MessageSquareIcon}>
            <Input
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              disabled={ocupado}
            />
          </FormField>
          <Button
            type="button"
            onClick={decidir}
            disabled={ocupado || !excecaoId}
            className="self-start"
          >
            {ocupado ? 'Salvando…' : 'Registrar decisão'}
          </Button>
        </div>
      </SectionCard>
    </section>
  )
}
