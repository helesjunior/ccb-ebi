import { useRef, useState, type FormEvent } from 'react'
import {
  CalendarIcon,
  FileTextIcon,
  UserIcon,
  UserPlusIcon,
  UserRoundIcon,
  UsersIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { FormField } from '../components/FormField'
import { PageHeader } from '../components/PageHeader'
import { RodapeAcoes } from '../components/RodapeAcoes'
import { SectionCard } from '../components/SectionCard'
import { Sugestoes } from '../components/Sugestoes'
import { hojeIso, SUGESTOES_RELACAO } from '@/lib/formatos'
import { cabecalhos } from '../api/sessao'
import type { components } from '../api/schema'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Participante = components['schemas']['Participante']

/**
 * Cadastro assistido (FL-01, CA-16): a coordenadora cadastra presencialmente e
 * envia a **evidência de aceite obrigatória** (arquivo). O arquivo entra pelo
 * pipeline de storage (`multipart/form-data`): o servidor guarda em quarentena,
 * valida o tipo real, roda o antivírus e só então promove para o bucket cifrado.
 *
 * A apresentação segue o checklist de tela (spec 5): três seções
 * (`fieldset` + `legend`), ícone nos campos e ações no `RodapeAcoes` fixo.
 */
export function CadastroAssistido() {
  const [nome, setNome] = useState('')
  const [dataNascimento, setDataNascimento] = useState('')
  const [responsavelNome, setResponsavelNome] = useState('')
  const [tipoRelacao, setTipoRelacao] = useState('mae')
  const [evidencia, setEvidencia] = useState<File | null>(null)
  const [criado, setCriado] = useState<Participante | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const formularioRef = useRef<HTMLFormElement>(null)
  const completo = nome.trim() && dataNascimento && responsavelNome.trim() && tipoRelacao.trim() && evidencia

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)

    if (!evidencia) {
      setErro('A evidência de aceite é obrigatória.')
      return
    }

    setEnviando(true)

    const formulario = new FormData()
    formulario.append('nome', nome)
    formulario.append('data_nascimento', dataNascimento)
    formulario.append('responsavel_nome', responsavelNome)
    formulario.append('tipo_relacao', tipoRelacao)
    formulario.append('evidencia', evidencia)

    const { data, error } = await api.POST('/participants/assisted', {
      headers: cabecalhos(),
      body: formulario as never,
    })

    setEnviando(false)

    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível concluir o cadastro assistido.').detail)
      return
    }

    setCriado(data)
    toast.success(`${data.nome} cadastrado(a) com evidência.`)
    formularioRef.current?.reset()
    setNome('')
    setDataNascimento('')
    setResponsavelNome('')
    setEvidencia(null)
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        preTitulo="Participantes"
        titulo="Cadastro assistido"
        descricao="Cadastro presencial pela coordenação, com a evidência de aceite assinada pelo responsável."
      />

      <SectionCard
        titulo="Dados do cadastro"
        descricao="Anexe a foto ou o PDF do termo assinado. Campos com * são obrigatórios."
        icone={UserPlusIcon}
        tom="pessoas"
      >
        <form ref={formularioRef} onSubmit={enviar} noValidate className="flex flex-col gap-6">
          <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
            <legend className="mb-1 text-sm font-semibold text-foreground">Dados da criança</legend>
            <FormField
              rotulo="Nome completo da criança"
              id="assistido-nome"
              obrigatorio
              icone={UserIcon}
            >
              <Input
                autoComplete="off"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                disabled={enviando}
              />
            </FormField>
            <FormField
              rotulo="Data de nascimento"
              id="assistido-nascimento"
              obrigatorio
              icone={CalendarIcon}
            >
              <Input
                max={hojeIso()}
                type="date"
                value={dataNascimento}
                onChange={(e) => setDataNascimento(e.target.value)}
                required
                disabled={enviando}
              />
            </FormField>
          </fieldset>

          <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
            <legend className="mb-1 text-sm font-semibold text-foreground">Responsável</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                rotulo="Nome do responsável"
                id="assistido-responsavel"
                obrigatorio
                icone={UserRoundIcon}
              >
                <Input
                  autoComplete="off"
                  value={responsavelNome}
                  onChange={(e) => setResponsavelNome(e.target.value)}
                  required
                  disabled={enviando}
                />
              </FormField>
              <FormField
                rotulo="Relação com a criança"
                id="assistido-relacao"
                obrigatorio
                icone={UsersIcon}
              >
                <Input
                  list="assistido-relacao-sugestoes"
                  value={tipoRelacao}
                  onChange={(e) => setTipoRelacao(e.target.value)}
                  required
                  disabled={enviando}
                />
              </FormField>
              <Sugestoes id="assistido-relacao-sugestoes" opcoes={SUGESTOES_RELACAO} />
            </div>
          </fieldset>

          <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
            <legend className="mb-1 text-sm font-semibold text-foreground">Aceite</legend>
            <FormField
              rotulo="Evidência de aceite"
              id="assistido-evidencia"
              obrigatorio
              icone={FileTextIcon}
              ajuda={
                evidencia
                  ? `Selecionado: ${evidencia.name} (${Math.ceil(evidencia.size / 1024)} KB)`
                  : 'PDF, JPEG ou PNG. O arquivo é verificado e guardado cifrado.'
              }
            >
              <Input
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                onChange={(e) => setEvidencia(e.target.files?.[0] ?? null)}
                className="cursor-pointer file:mr-3 file:cursor-pointer file:rounded file:bg-secondary file:px-2"
                required
              />
            </FormField>
          </fieldset>

          {erro ? (
            <Alert variant="destructive">
              <AlertDescription>{erro}</AlertDescription>
            </Alert>
          ) : null}

          <RodapeAcoes carregando={enviando} sticky>
            <Button type="submit" disabled={enviando || !completo}>
              {enviando ? 'Enviando…' : 'Cadastrar com evidência'}
            </Button>
          </RodapeAcoes>
        </form>

        {criado ? (
          <Alert variant="success" role="status" data-testid="assistido-criado" className="mt-4">
            <AlertDescription>
              Cadastrado: {criado.nome} — matrícula <code>{criado.matricula}</code>
            </AlertDescription>
          </Alert>
        ) : null}
      </SectionCard>
    </section>
  )
}
