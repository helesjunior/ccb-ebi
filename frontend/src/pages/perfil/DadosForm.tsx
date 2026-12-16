import { useState, type FormEvent } from 'react'
import { MailIcon, UserIcon } from 'lucide-react'

import { api } from '@/api/client'
import { lerErro } from '@/api/erro'
import { cabecalhos, type Usuario } from '@/api/sessao'
import { FormField } from '@/components/FormField'
import { RodapeAcoes } from '@/components/RodapeAcoes'
import { SectionCard } from '@/components/SectionCard'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'

interface DadosFormProps {
  usuario: Usuario
  onAtualizado: (usuario: Usuario) => void
}

/** Cartão "Dados": edita nome e e-mail do próprio usuário (`PATCH /me`). */
export function DadosForm({ usuario, onAtualizado }: DadosFormProps) {
  const [nome, setNome] = useState(usuario.nome ?? '')
  const [email, setEmail] = useState(usuario.email ?? '')
  const [erroEmail, setErroEmail] = useState<string | null>(null)
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [avisoVerificacao, setAvisoVerificacao] = useState(false)
  const [enviando, setEnviando] = useState(false)

  async function submeter(evento: FormEvent) {
    evento.preventDefault()
    setErroEmail(null)
    setErroGeral(null)
    setAvisoVerificacao(false)
    setEnviando(true)

    const { data, error } = await api.PATCH('/me', {
      headers: cabecalhos(),
      body: { nome, email },
    })
    setEnviando(false)

    if (error || !data) {
      const problema = lerErro(error, 'Não foi possível salvar os dados.')
      if (problema.code === 'email_em_uso') {
        setErroEmail(problema.detail)
      } else {
        setErroGeral(problema.detail)
      }
      return
    }

    // O e-mail só perde a verificação quando muda de fato.
    const mudouEmail = (usuario.email ?? '') !== (data.email ?? '')
    onAtualizado(data)
    toast.success('Perfil atualizado.')
    if (mudouEmail) {
      setAvisoVerificacao(true)
    }
  }

  const alterado = nome !== (usuario.nome ?? '') || email !== (usuario.email ?? '')

  return (
    <SectionCard
      titulo="Dados"
      descricao="Seu nome e e-mail de acesso."
      icone={UserIcon}
      tom="conta"
    >
      <form onSubmit={submeter} noValidate className="flex flex-col gap-4">
        <FormField rotulo="Nome" id="perfil-nome" obrigatorio icone={UserIcon}>
          <Input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            autoComplete="name"
            required
          />
        </FormField>
        <FormField rotulo="E-mail" id="perfil-email" obrigatorio icone={MailIcon} erro={erroEmail}>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </FormField>
        {avisoVerificacao && (
          <Alert role="status">
            <AlertDescription>
              Seu e-mail foi alterado. A verificação do novo endereço está pendente.
            </AlertDescription>
          </Alert>
        )}
        {erroGeral && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{erroGeral}</AlertDescription>
          </Alert>
        )}
        <RodapeAcoes carregando={enviando}>
          <Button type="submit" disabled={enviando || !alterado}>
            {enviando ? 'Salvando…' : 'Salvar'}
          </Button>
        </RodapeAcoes>
      </form>
    </SectionCard>
  )
}
