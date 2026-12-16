import { useState, type FormEvent } from 'react'
import { KeyRoundIcon, LockIcon } from 'lucide-react'

import { api } from '@/api/client'
import { lerErro } from '@/api/erro'
import { cabecalhos } from '@/api/sessao'
import { CampoSenha } from '@/components/CampoSenha'
import { FormField } from '@/components/FormField'
import { RodapeAcoes } from '@/components/RodapeAcoes'
import { SectionCard } from '@/components/SectionCard'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'

/**
 * Cartão "Senha": troca a senha do próprio usuário (`POST /me/password`).
 * A sessão atual permanece válida; as demais são revogadas no servidor.
 */
export function SenhaForm() {
  const [senhaAtual, setSenhaAtual] = useState('')
  const [nova, setNova] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erroAtual, setErroAtual] = useState<string | null>(null)
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  function limpar() {
    setSenhaAtual('')
    setNova('')
    setConfirmacao('')
  }

  async function submeter(evento: FormEvent) {
    evento.preventDefault()
    setErroAtual(null)
    setErroGeral(null)

    if (nova !== confirmacao) {
      setErroGeral('A confirmação não confere com a nova senha.')
      return
    }

    setEnviando(true)
    const { error } = await api.POST('/me/password', {
      headers: cabecalhos(),
      body: {
        senha_atual: senhaAtual,
        nova_senha: nova,
        nova_senha_confirmation: confirmacao,
      },
    })
    setEnviando(false)

    if (error) {
      const problema = lerErro(error, 'Não foi possível alterar a senha.')
      if (problema.code === 'senha_atual_invalida') {
        setErroAtual(problema.detail)
      } else {
        setErroGeral(problema.detail)
      }
      return
    }

    limpar()
    toast.success('Senha alterada.')
  }

  return (
    <SectionCard
      titulo="Senha"
      descricao="Mínimo de 12 caracteres. As outras sessões serão encerradas."
      icone={KeyRoundIcon}
      tom="conta"
    >
      <form onSubmit={submeter} noValidate className="flex flex-col gap-4">
        <FormField
          rotulo="Senha atual"
          id="senha-atual"
          obrigatorio
          icone={KeyRoundIcon}
          erro={erroAtual}
        >
          <CampoSenha
            valor={senhaAtual}
            onValor={setSenhaAtual}
            autoComplete="current-password"
            required
          />
        </FormField>
        <FormField rotulo="Nova senha" id="senha-nova" obrigatorio icone={LockIcon}>
          <CampoSenha
            valor={nova}
            onValor={setNova}
            autoComplete="new-password"
            minLength={12}
            required
          />
        </FormField>
        <FormField
          rotulo="Confirmar nova senha"
          id="senha-confirmacao"
          obrigatorio
          icone={LockIcon}
        >
          <CampoSenha
            valor={confirmacao}
            onValor={setConfirmacao}
            autoComplete="new-password"
            minLength={12}
            required
          />
        </FormField>
        {erroGeral && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{erroGeral}</AlertDescription>
          </Alert>
        )}
        <RodapeAcoes carregando={enviando}>
          <Button type="submit" disabled={enviando}>
            {enviando ? 'Alterando…' : 'Alterar senha'}
          </Button>
        </RodapeAcoes>
      </form>
    </SectionCard>
  )
}
