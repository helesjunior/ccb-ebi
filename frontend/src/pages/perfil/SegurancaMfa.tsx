import { useState } from 'react'
import { KeyRoundIcon, ShieldCheckIcon, ShieldPlusIcon } from 'lucide-react'

import { api } from '@/api/client'
import { lerErro } from '@/api/erro'
import { cabecalhos, type Usuario } from '@/api/sessao'
import { ConfirmarAcao } from '@/components/ConfirmarAcao'
import { FormField } from '@/components/FormField'
import { RodapeAcoes } from '@/components/RodapeAcoes'
import { SectionCard } from '@/components/SectionCard'
import { StatusBadge } from '@/components/StatusBadge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'

interface SegurancaMfaProps {
  usuario: Usuario
  onAtualizado: (usuario: Usuario) => void
}

interface Inscricao {
  segredo?: string
  uri?: string
}

/**
 * Cartão "Segurança": habilita ou renova o MFA (TOTP). Renovar sobrescreve o
 * segredo, revoga o fator antigo e invalida os códigos de recuperação antigos,
 * por isso exige confirmação explícita.
 */
export function SegurancaMfa({ usuario, onAtualizado }: SegurancaMfaProps) {
  const [inscricao, setInscricao] = useState<Inscricao | null>(null)
  const [codigo, setCodigo] = useState('')
  const [codigos, setCodigos] = useState<string[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const ativo = usuario.mfa_ativo === true

  function reiniciar() {
    setInscricao(null)
    setCodigo('')
    setCodigos([])
    setErro(null)
  }

  async function inscrever() {
    setErro(null)
    setEnviando(true)
    const { data, error } = await api.POST('/me/mfa/totp', { headers: cabecalhos() })
    setEnviando(false)
    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível iniciar a inscrição do MFA.').detail)
      return
    }
    setInscricao(data)
  }

  async function confirmar() {
    setErro(null)
    setEnviando(true)
    const { error } = await api.POST('/me/mfa/totp/confirm', {
      headers: cabecalhos(),
      body: { codigo },
    })
    if (error) {
      setEnviando(false)
      setErro(lerErro(error, 'Código inválido.').detail)
      return
    }
    await gerarCodigos()
    setEnviando(false)
  }

  async function gerarCodigos() {
    const { data, error } = await api.POST('/me/mfa/recovery-codes', { headers: cabecalhos() })
    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível gerar os códigos de recuperação.').detail)
      return
    }
    setCodigos(data.codigos ?? [])
    // Recarrega o perfil para refletir `mfa_ativo`.
    const { data: atualizado } = await api.GET('/me', { headers: cabecalhos() })
    if (atualizado) {
      onAtualizado(atualizado)
    }
    toast.success('MFA atualizado.')
  }

  function renovar() {
    reiniciar()
    void inscrever()
  }

  /**
   * Desiste da inscrição/renovação. Recarrega o perfil: entre iniciar e
   * confirmar o backend mantém o fator antigo ativo, e o estado local não pode
   * continuar mostrando uma inscrição abandonada.
   */
  async function cancelar() {
    reiniciar()
    const { data } = await api.GET('/me', { headers: cabecalhos() })
    if (data) {
      onAtualizado(data)
    }
  }

  return (
    <SectionCard
      titulo={
        <span className="flex flex-wrap items-center gap-2">
          Segurança
          <StatusBadge estado={ativo ? 'ativo' : 'inativo'}>
            {ativo ? 'Ativo' : 'Inativo'}
          </StatusBadge>
        </span>
      }
      descricao="Autenticação em duas etapas por aplicativo autenticador (TOTP)."
      icone={ShieldCheckIcon}
      tom="conta"
    >
      <div className="flex flex-col gap-4">
        {!inscricao && (
          <p className="text-sm text-muted-foreground">
            {ativo
              ? 'O MFA está ativo nesta conta.'
              : 'Proteja sua conta habilitando a autenticação em duas etapas.'}
          </p>
        )}

        {inscricao && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Adicione o segredo ao seu aplicativo autenticador e informe o código gerado.
            </p>
            <p className="text-sm">
              Segredo:{' '}
              <code data-testid="totp-segredo" className="font-mono break-all">
                {inscricao.segredo}
              </code>
            </p>
            <p className="truncate text-sm text-muted-foreground">
              URI: <code>{inscricao.uri}</code>
            </p>
            <FormField
              rotulo="Código do aplicativo"
              id="codigo-mfa"
              ajuda="Seis dígitos gerados pelo aplicativo autenticador."
              icone={KeyRoundIcon}
            >
              <Input
                inputMode="numeric"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                autoComplete="one-time-code"
              />
            </FormField>
            <RodapeAcoes carregando={enviando}>
              <Button type="button" variant="ghost" onClick={cancelar} disabled={enviando}>
                Cancelar
              </Button>
              <Button type="button" onClick={confirmar} disabled={enviando || !codigo}>
                {enviando ? 'Confirmando…' : 'Confirmar'}
              </Button>
            </RodapeAcoes>
          </div>
        )}

        {codigos.length > 0 && (
          <Alert role="status">
            <AlertDescription>
              <p className="mb-2 font-medium">
                Guarde os códigos de recuperação: eles serão exibidos apenas uma vez.
              </p>
              <ul data-testid="recovery-codes" className="grid grid-cols-2 gap-1 font-mono">
                {codigos.map((c) => (
                  <li key={c}>
                    <code>{c}</code>
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {erro && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{erro}</AlertDescription>
          </Alert>
        )}

        {!inscricao && (
          <div className="flex flex-wrap gap-2">
            {ativo ? (
              <ConfirmarAcao
                titulo="Renovar MFA?"
                descricao="Isto invalida seu aplicativo atual e os códigos de recuperação antigos. Você precisará configurar o autenticador novamente. Continuar?"
                rotuloConfirmar="Renovar"
                onConfirmar={renovar}
              >
                <Button type="button" variant="outline">
                  <ShieldPlusIcon className="size-4" aria-hidden="true" />
                  Renovar MFA
                </Button>
              </ConfirmarAcao>
            ) : (
              <Button type="button" onClick={inscrever} disabled={enviando}>
                <ShieldCheckIcon className="size-4" aria-hidden="true" />
                {enviando ? 'Iniciando…' : 'Habilitar MFA'}
              </Button>
            )}
          </div>
        )}
      </div>
    </SectionCard>
  )
}
