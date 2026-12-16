import { useState, type FormEvent } from 'react'
import { CheckCircle2Icon } from 'lucide-react'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { CampoSenha } from '@/components/CampoSenha'
import { FormField } from '@/components/FormField'
import { MolduraLogin } from '@/components/MolduraLogin'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'

interface AceitarConviteProps {
  conviteId: string
  token: string
}

/**
 * Aceite de convite sem login: o token secreto do convite é a credencial.
 * Cria a conta já vinculada (uso único). Replay/token inválido devolve 410.
 */
export function AceitarConvite({ conviteId, token }: AceitarConviteProps) {
  const [nome, setNome] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [concluido, setConcluido] = useState(false)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setEnviando(true)

    const { error } = await api.POST('/invitations/{id}/accept', {
      params: { path: { id: conviteId } },
      body: { token, nome, password: senha },
    })

    setEnviando(false)

    if (error) {
      const problema = lerErro(error, 'Não foi possível aceitar o convite.')
      setErro(
        problema.code === 'chefe_ja_definida'
          ? 'Este EBI já tem uma coordenação chefe vigente. Peça um novo convite ao administrador.'
          : problema.detail,
      )
      return
    }

    setConcluido(true)
  }

  if (concluido) {
    return (
      <MolduraLogin>
        <Card>
          <CardHeader>
            <h1 className="flex items-center gap-2 text-xl font-semibold text-balance">
              <CheckCircle2Icon className="size-5 shrink-0" aria-hidden="true" />
              Convite aceito
            </h1>
          </CardHeader>
          <CardContent>
            <p role="status" className="text-sm">
              Sua conta foi criada e vinculada. Você já pode entrar.
            </p>
          </CardContent>
        </Card>
      </MolduraLogin>
    )
  }

  return (
    <MolduraLogin>
      <Card>
        <CardHeader>
          <h1 className="text-xl font-semibold text-balance">Aceitar convite</h1>
          <CardDescription>
            Defina seu nome e uma senha para ativar o acesso à plataforma.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
            <FormField rotulo="Nome completo" id="nome">
              <Input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
              />
            </FormField>
            <FormField
              rotulo="Senha"
              id="senha"
              ajuda="Use pelo menos 12 caracteres."
            >
              <CampoSenha
                valor={senha}
                onValor={setSenha}
                autoComplete="new-password"
                minLength={12}
                required
              />
            </FormField>
            {erro ? (
              <Alert variant="destructive" aria-live="polite">
                <AlertDescription>{erro}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" carregando={enviando} className="w-full">
              {enviando ? 'Enviando…' : 'Aceitar convite'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </MolduraLogin>
  )
}
