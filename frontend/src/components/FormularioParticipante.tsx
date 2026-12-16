import { useState, type FormEvent } from 'react'
import { CalendarIcon, ChurchIcon, UserIcon, UserRoundIcon } from 'lucide-react'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { cabecalhos } from '../api/sessao'
import type { components } from '../api/schema'
import { FormField } from './FormField'
import { RodapeAcoes } from './RodapeAcoes'
import { hojeIso } from '@/lib/formatos'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export type Participante = components['schemas']['Participante']

export interface DadosParticipante {
  nome: string
  nome_social: string
  data_nascimento: string
  igreja_referencia_id: string
}

const VAZIO: DadosParticipante = {
  nome: '',
  nome_social: '',
  data_nascimento: '',
  igreja_referencia_id: '',
}

/**
 * Formulário de cadastro do participante pelo responsável (RF-02). Chama
 * `POST /participants` e entrega o participante criado ao pai. Os dados de
 * consentimento (termo) são registrados na tela de Privacidade; aqui só o
 * cadastro identificável, que é auditado no servidor.
 *
 * A apresentação segue o checklist de tela (spec 5): campos em duas seções
 * (`fieldset` + `legend`), ícone nos campos e ações no rodapé `RodapeAcoes`.
 */
export function FormularioParticipante({
  onCriado,
}: {
  onCriado: (p: Participante) => void
}) {
  const [dados, setDados] = useState<DadosParticipante>(VAZIO)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  function campo<K extends keyof DadosParticipante>(chave: K) {
    return (evento: { target: { value: string } }) =>
      setDados((atual) => ({ ...atual, [chave]: evento.target.value }))
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setEnviando(true)

    const { data, error } = await api.POST('/participants', {
      headers: cabecalhos(),
      body: {
        nome: dados.nome,
        nome_social: dados.nome_social || undefined,
        data_nascimento: dados.data_nascimento,
        igreja_referencia_id: dados.igreja_referencia_id || undefined,
      },
    })

    setEnviando(false)

    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível cadastrar o participante.').detail)
      return
    }

    setDados(VAZIO)
    onCriado(data)
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-6">
      <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        <legend className="mb-1 text-sm font-semibold text-foreground">Identificação</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            rotulo="Nome completo"
            id="participante-nome"
            obrigatorio
            icone={UserIcon}
            className="sm:col-span-2"
          >
            <Input
              autoComplete="off"
              value={dados.nome}
              onChange={campo('nome')}
              required
              disabled={enviando}
            />
          </FormField>
          <FormField rotulo="Nome social (opcional)" id="participante-nome-social" icone={UserRoundIcon}>
            <Input value={dados.nome_social} onChange={campo('nome_social')} disabled={enviando} />
          </FormField>
          <FormField
            rotulo="Data de nascimento"
            id="participante-nascimento"
            obrigatorio
            icone={CalendarIcon}
          >
            <Input
              type="date"
              max={hojeIso()}
              value={dados.data_nascimento}
              onChange={campo('data_nascimento')}
              required
              disabled={enviando}
            />
          </FormField>
        </div>
      </fieldset>

      <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        <legend className="mb-1 text-sm font-semibold text-foreground">Igreja</legend>
        <FormField
          rotulo="Igreja de referência (opcional)"
          id="participante-igreja"
          ajuda="Ajuda a encontrar a pessoa em buscas futuras."
          icone={ChurchIcon}
        >
          <Input
            value={dados.igreja_referencia_id}
            onChange={campo('igreja_referencia_id')}
            disabled={enviando}
          />
        </FormField>
      </fieldset>

      {erro ? (
        <Alert variant="destructive">
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      ) : null}

      <RodapeAcoes carregando={enviando}>
        <Button
          type="submit"
          disabled={enviando || !dados.nome.trim() || !dados.data_nascimento}
        >
          {enviando ? 'Cadastrando…' : 'Cadastrar participante'}
        </Button>
      </RodapeAcoes>
    </form>
  )
}
