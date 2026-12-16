import { useCallback, useEffect, useState } from 'react'
import { MonitorSmartphoneIcon } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { cabecalhos } from '../api/sessao'
import { ConfirmarAcao } from '../components/ConfirmarAcao'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { TabelaResponsiva, type ColunaTabela } from '../components/TabelaResponsiva'
import { formatarDataHora } from '@/lib/formatos'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

interface SessaoLogin {
  id?: string
  dispositivo?: string
  criada_em?: string
  expira_em?: string
}

/**
 * Dispositivos: lista as sessões vigentes e permite revogar cada uma
 * individualmente (RF-05).
 */
export function Dispositivos() {
  const [sessoes, setSessoes] = useState<SessaoLogin[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)

  const carregar = useCallback(async () => {
    const { data, error } = await api.GET('/me/sessions', { headers: cabecalhos() })
    setCarregando(false)
    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível carregar os dispositivos.').detail)
      return
    }
    setSessoes(data.data ?? [])
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function revogar(id: string) {
    const { error } = await api.DELETE('/me/sessions/{id}', {
      params: { path: { id } },
      headers: cabecalhos(),
    })
    if (error) {
      setErro(lerErro(error, 'Não foi possível revogar o dispositivo.').detail)
      return
    }
    toast.success('Dispositivo desconectado.')
    await carregar()
  }

  const colunas: ColunaTabela<SessaoLogin>[] = [
    {
      chave: 'dispositivo',
      rotulo: 'Dispositivo',
      principal: true,
      conteudo: (s) => s.dispositivo ?? 'Dispositivo desconhecido',
    },
    {
      chave: 'criada_em',
      rotulo: 'Conectado em',
      conteudo: (s) => (
        <span className="text-muted-foreground">{formatarDataHora(s.criada_em)}</span>
      ),
    },
    {
      chave: 'expira_em',
      rotulo: 'Expira em',
      conteudo: (s) => (
        <span className="text-muted-foreground">{formatarDataHora(s.expira_em)}</span>
      ),
    },
    {
      chave: 'acoes',
      rotulo: 'Ações',
      acao: true,
      conteudo: (s) => (
        <ConfirmarAcao
          titulo="Desconectar este dispositivo?"
          descricao="Quem estiver usando a conta nele precisará entrar de novo com e-mail e senha."
          rotuloConfirmar="Desconectar"
          onConfirmar={() => (s.id ? revogar(s.id) : undefined)}
        >
          <Button type="button" variant="outline" size="sm" className="min-h-11">
            Revogar
          </Button>
        </ConfirmarAcao>
      ),
    },
  ]

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        preTitulo="Minha conta"
        descricao="Sessões vigentes na sua conta. Revogue as que não reconhece."
      />

      {erro && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      )}

      <SectionCard
        titulo="Dispositivos conectados"
        descricao="Cada navegador ou aparelho com sessão aberta aparece aqui; revogar encerra só aquela sessão."
        icone={MonitorSmartphoneIcon}
        tom="conta"
      >
        <TabelaResponsiva
          colunas={colunas}
          itens={sessoes}
          carregando={carregando}
          mensagemVazio="Nenhuma sessão ativa além desta."
          testid="sessoes"
        />
      </SectionCard>
    </section>
  )
}
