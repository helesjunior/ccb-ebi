import { useEffect, useState, type FormEvent } from 'react'
import {
  CalendarIcon,
  ChurchIcon,
  HashIcon,
  LinkIcon,
  PhoneIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { cabecalhos, type ContextoAtuacao } from '../api/sessao'
import type { components } from '../api/schema'
import { FormField } from './FormField'
import { SectionCard } from './SectionCard'
import { Sugestoes } from './Sugestoes'
import { hojeIso, SUGESTOES_RELACAO } from '@/lib/formatos'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type Ebi = components['schemas']['EbiResumo']

const LEVAR_DOCUMENTO =
  'Pedido enviado. Leve um documento que comprove a relação à coordenação do EBI que a criança frequenta.'

/**
 * Aba *Pedir vínculo* do responsável (RF-03): pela matrícula e data de
 * nascimento, ou cadastrando a criança. A resposta pela matrícula é sempre a
 * mesma, exista ou não a criança. Todas as chamadas vão no contexto de
 * responsável, mesmo que o contexto ativo seja outro.
 */
export function PedirVinculo({
  escopo,
  onSolicitado,
}: {
  escopo: ContextoAtuacao
  onSolicitado: () => void
}) {
  const [modo, setModo] = useState<'matricula' | 'cadastro'>('matricula')
  const [matricula, setMatricula] = useState('')
  const [nomeCrianca, setNomeCrianca] = useState('')
  const [nascimento, setNascimento] = useState('')
  const [ebis, setEbis] = useState<Ebi[]>([])
  const [ebiId, setEbiId] = useState('')
  const [nome, setNome] = useState('')
  const [tipoRelacao, setTipoRelacao] = useState('')
  const [telefone, setTelefone] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [sucesso, setSucesso] = useState<string | null>(null)

  useEffect(() => {
    if (modo !== 'cadastro') return
    void api.GET('/me/ebis', { headers: cabecalhos(undefined, escopo) }).then(({ data }) => {
      setEbis(data?.data ?? [])
    })
  }, [modo, escopo])

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setSucesso(null)
    setEnviando(true)
    const headers = cabecalhos(undefined, escopo)
    const comum = {
      data_nascimento: nascimento,
      responsavel_nome: nome,
      tipo_relacao: tipoRelacao,
      responsavel_telefone: telefone || undefined,
    }
    const { data, error, response } =
      modo === 'matricula'
        ? await api.POST('/me/guardian-requests', { headers, body: { ...comum, matricula } })
        : await api.POST('/me/participants', {
            headers,
            body: { ...comum, nome: nomeCrianca, ebi_id: ebiId },
          })
    setEnviando(false)
    if (error || !data) {
      setErro(
        response.status === 429
          ? 'Muitos pedidos em pouco tempo. Tente de novo mais tarde.'
          : lerErro(error, 'Não foi possível enviar o pedido.').detail,
      )
      return
    }
    const nova = 'participante' in data ? data.participante?.matricula : undefined
    setSucesso(nova ? `Cadastro feito. Matrícula ${nova}. ${LEVAR_DOCUMENTO}` : LEVAR_DOCUMENTO)
    setMatricula('')
    setNomeCrianca('')
    setNascimento('')
    setEbiId('')
    setNome('')
    setTipoRelacao('')
    setTelefone('')
    onSolicitado()
  }

  return (
    <SectionCard
      titulo="Pedir vínculo"
      icone={LinkIcon}
      tom="admin"
      descricao="A coordenação do EBI confere o pedido e libera o acesso à criança."
    >
      <div className="flex flex-col gap-4">
        {erro && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{erro}</AlertDescription>
          </Alert>
        )}
        {sucesso && (
          <Alert variant="success" role="alert" data-testid="pedido-enviado">
            <AlertDescription>{sucesso}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-wrap gap-2" role="group" aria-label="Como pedir o vínculo">
          <Button
            type="button"
            variant={modo === 'matricula' ? 'default' : 'outline'}
            aria-pressed={modo === 'matricula'}
            onClick={() => setModo('matricula')}
          >
            Tenho a matrícula
          </Button>
          <Button
            type="button"
            variant={modo === 'cadastro' ? 'default' : 'outline'}
            aria-pressed={modo === 'cadastro'}
            onClick={() => setModo('cadastro')}
          >
            A criança ainda não tem cadastro
          </Button>
        </div>

        <form onSubmit={enviar} className="flex flex-col gap-4">
          {modo === 'matricula' ? (
            <FormField rotulo="Matrícula" id="pedido-matricula" obrigatorio icone={HashIcon}>
              <Input
                value={matricula}
                onChange={(e) => setMatricula(e.target.value.toUpperCase())}
                autoComplete="off"
              />
            </FormField>
          ) : (
            <FormField
              rotulo="Nome completo"
              id="pedido-nome-crianca"
              obrigatorio
              icone={UserIcon}
            >
              <Input value={nomeCrianca} onChange={(e) => setNomeCrianca(e.target.value)} />
            </FormField>
          )}
          <FormField
            rotulo="Data de nascimento"
            id="pedido-nascimento"
            obrigatorio
            icone={CalendarIcon}
          >
            <Input
              type="date"
              max={hojeIso()}
              value={nascimento}
              onChange={(e) => setNascimento(e.target.value)}
            />
          </FormField>
          {modo === 'cadastro' && (
            <FormField rotulo="EBI" id="pedido-ebi" obrigatorio icone={ChurchIcon}>
              <Select value={ebiId} onValueChange={setEbiId}>
                <SelectTrigger id="pedido-ebi" className="w-full">
                  <SelectValue placeholder="Selecione o EBI que a criança frequenta" />
                </SelectTrigger>
                <SelectContent>
                  {ebis.filter((ebi) => ebi.id).map((ebi) => (
                    <SelectItem key={ebi.id} value={ebi.id!}>
                      {ebi.nome} — {ebi.igreja_nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}
          <FormField rotulo="Seu nome" id="pedido-nome" obrigatorio icone={UserIcon}>
            <Input value={nome} onChange={(e) => setNome(e.target.value)} />
          </FormField>
          <div className="flex flex-col gap-2">
            <FormField
              rotulo="Relação com a criança"
              id="pedido-relacao"
              obrigatorio
              icone={UsersIcon}
            >
              <Input
                list="pedido-relacao-sugestoes"
                value={tipoRelacao}
                onChange={(e) => setTipoRelacao(e.target.value)}
              />
            </FormField>
            <Sugestoes id="pedido-relacao-sugestoes" opcoes={SUGESTOES_RELACAO} />
          </div>
          <FormField rotulo="Telefone (opcional)" id="pedido-telefone" icone={PhoneIcon}>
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
            disabled={enviando || (modo === 'cadastro' && !ebiId)}
            className="self-start"
          >
            {enviando ? 'Enviando…' : 'Enviar pedido'}
          </Button>
        </form>
      </div>
    </SectionCard>
  )
}
