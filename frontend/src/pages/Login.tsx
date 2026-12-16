import { useState, type FormEvent, type ReactNode } from 'react'
import { KeyRoundIcon, ShieldCheckIcon } from 'lucide-react'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import type { components } from '../api/schema'
import type { Usuario } from '../api/sessao'
import { CampoSenha } from '@/components/CampoSenha'
import { FormField } from '@/components/FormField'
import { MolduraLogin } from '@/components/MolduraLogin'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'

/** Resposta 200 do login: desafio de MFA (sem sessão plena). */
type LoginDesafio = components['schemas']['LoginResponse']

interface LoginProps {
  onEntrar: (token: string, usuario: Usuario) => void
}

/** Título da tela; cada estado do login renderiza o seu (um `h1` por página). */
function Titulo({ children }: { children: ReactNode }) {
  return <h1 className="text-xl font-semibold text-balance">{children}</h1>
}

/** Faixa de erro acessível (anunciada por leitores de tela). */
function ErroAlert({ mensagem }: { mensagem: string | null }) {
  if (!mensagem) return null

  return (
    <Alert variant="destructive" aria-live="polite">
      <AlertDescription>{mensagem}</AlertDescription>
    </Alert>
  )
}

/**
 * Login em dois passos. Perfis com MFA obrigatório recebem `mfa_required` +
 * `token_desafio`; a sessão plena só é emitida após validar o segundo fator
 * em `/auth/mfa/verify` (CA-15: o token de desafio não abre a área operacional).
 *
 * Quando o perfil ainda não tem fator inscrito (`mfa_inscricao_pendente`), o
 * mesmo token de desafio inscreve o TOTP (`/me/mfa/totp` + `/confirm`) antes de
 * verificar — assim um usuário novo conclui o login sem travar.
 */
export function Login({ onEntrar }: LoginProps) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [desafio, setDesafio] = useState<string | null>(null)
  const [inscricaoPendente, setInscricaoPendente] = useState(false)
  const [segredo, setSegredo] = useState<string | null>(null)
  const [uri, setUri] = useState<string | null>(null)
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function enviarCredenciais(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setEnviando(true)

    const { data, error, response } = await api.POST('/auth/login', {
      body: { email, password: senha },
    })

    setEnviando(false)

    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível entrar. Confira o e-mail e a senha.').detail)
      return
    }

    // 200 = desafio de MFA (sessão plena bloqueada); 201 = sessão emitida.
    if (response.status === 200) {
      const desafioResp = data as LoginDesafio
      if (desafioResp.token_desafio) {
        setDesafio(desafioResp.token_desafio)
        setInscricaoPendente(desafioResp.mfa_inscricao_pendente === true)
      }
      return
    }

    if (data.token && data.usuario) {
      onEntrar(data.token, data.usuario)
    }
  }

  /** Busca o segredo/URI para inscrever o TOTP usando o token de desafio. */
  async function iniciarInscricao() {
    setErro(null)
    setEnviando(true)

    const { data, error } = await api.POST('/me/mfa/totp', {
      headers: { Authorization: `Bearer ${desafio ?? ''}` },
    })

    setEnviando(false)

    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível iniciar a inscrição do aplicativo autenticador.').detail)
      return
    }

    setSegredo(data.segredo ?? null)
    setUri(data.uri ?? null)
  }

  /**
   * Confirma a inscrição com o código gerado pelo app e, em seguida (mesmo
   * passo), conclui o desafio no `/auth/mfa/verify` com o mesmo código.
   */
  async function confirmarInscricao(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setEnviando(true)

    const confirmar = await api.POST('/me/mfa/totp/confirm', {
      headers: { Authorization: `Bearer ${desafio ?? ''}` },
      body: { codigo },
    })

    if (confirmar.error || !confirmar.data) {
      setEnviando(false)
      setErro(lerErro(confirmar.error, 'Código inválido. Confira o horário do aparelho e tente novamente.').detail)
      return
    }

    await concluirVerificacao()
  }

  async function enviarCodigo(evento: FormEvent) {
    evento.preventDefault()
    await concluirVerificacao()
  }

  /** Valida o segundo fator e emite a sessão plena. */
  async function concluirVerificacao() {
    setErro(null)
    setEnviando(true)

    const { data, error } = await api.POST('/auth/mfa/verify', {
      headers: { Authorization: `Bearer ${desafio ?? ''}` },
      body: { codigo },
    })

    setEnviando(false)

    if (error || !data || !data.token || !data.usuario) {
      setErro(lerErro(error, 'Código inválido. Tente novamente.').detail)
      return
    }

    onEntrar(data.token, data.usuario)
  }

  if (desafio) {
    // Usuário sem fator: primeiro inscreve o TOTP (mostra o segredo/URI), depois
    // confirma o código. O código confirmado conclui o desafio no mesmo passo.
    if (inscricaoPendente && !segredo) {
      return (
        <MolduraLogin>
          <Card>
            <CardHeader>
              <Titulo>
                <span className="flex items-center gap-2">
                  <ShieldCheckIcon className="size-5 shrink-0" aria-hidden="true" />
                  Configurar verificação em duas etapas
                </span>
              </Titulo>
              <CardDescription>
                Sua conta exige um segundo fator. Configure um aplicativo autenticador
                (Google Authenticator, Authy, 1Password…) para continuar.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ErroAlert mensagem={erro} />
            </CardContent>
            <CardFooter>
              <Button
                type="button"
                onClick={iniciarInscricao}
                carregando={enviando}
                className="w-full"
              >
                {enviando ? 'Gerando…' : 'Gerar chave'}
              </Button>
            </CardFooter>
          </Card>
        </MolduraLogin>
      )
    }

    if (inscricaoPendente && segredo) {
      return (
        <MolduraLogin>
          <Card>
            <CardHeader>
              <Titulo>Configurar verificação em duas etapas</Titulo>
              <CardDescription>
                Adicione a chave abaixo ao seu aplicativo autenticador.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium">Chave</span>
                <code className="break-all rounded-md bg-muted px-3 py-2 text-sm">{segredo}</code>
              </div>
              {uri && (
                <p className="break-all text-xs text-muted-foreground">Ou use o link otpauth: {uri}</p>
              )}
              <form onSubmit={confirmarInscricao} noValidate className="flex flex-col gap-4">
                <FormField rotulo="Código gerado pelo aplicativo" id="codigoInscricao">
                  <Input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                    required
                  />
                </FormField>
                <ErroAlert mensagem={erro} />
                <Button type="submit" carregando={enviando} className="w-full">
                  {enviando ? 'Confirmando…' : 'Confirmar e entrar'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </MolduraLogin>
      )
    }

    return (
      <MolduraLogin>
        <Card>
          <CardHeader>
            <Titulo>
              <span className="flex items-center gap-2">
                <KeyRoundIcon className="size-5 shrink-0" aria-hidden="true" />
                Confirmar acesso
              </span>
            </Titulo>
            <CardDescription>
              Informe o código do seu aplicativo autenticador ou um código de recuperação.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={enviarCodigo} noValidate className="flex flex-col gap-4">
              <FormField rotulo="Código" id="codigo">
                <Input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  required
                />
              </FormField>
              <ErroAlert mensagem={erro} />
              <Button type="submit" carregando={enviando} className="w-full">
                {enviando ? 'Validando…' : 'Validar'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </MolduraLogin>
    )
  }

  return (
    <MolduraLogin>
      <Card>
        <CardHeader>
          <Titulo>Entrar</Titulo>
          <CardDescription>Acesse a plataforma EBI.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={enviarCredenciais} noValidate className="flex flex-col gap-4">
            <FormField rotulo="E-mail" id="email">
              <Input
                type="email"
                autoComplete="username"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </FormField>
            <FormField rotulo="Senha" id="senha">
              <CampoSenha
                valor={senha}
                onValor={setSenha}
                autoComplete="current-password"
                required
              />
            </FormField>
            <ErroAlert mensagem={erro} />
            <Button type="submit" carregando={enviando} className="w-full">
              {enviando ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </MolduraLogin>
  )
}
