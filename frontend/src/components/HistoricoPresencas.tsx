import { useCallback, useEffect, useState } from 'react'
import { HistoryIcon } from 'lucide-react'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { cabecalhos } from '../api/sessao'
import type { components } from '../api/schema'
import { StatusBadge } from './StatusBadge'
import { TabelaResponsiva, type ColunaTabela } from './TabelaResponsiva'
import { formatarDataHora, rotuloStatus } from '@/lib/formatos'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type Historico = components['schemas']['HistoricoPresenca']

const COLUNAS: ColunaTabela<Historico>[] = [
  {
    chave: 'data',
    rotulo: 'Data',
    principal: true,
    conteudo: (item) => formatarDataHora(item.inicio_previsto, item.ebi?.timezone),
  },
  {
    chave: 'ebi',
    rotulo: 'EBI',
    conteudo: (item) => item.ebi?.nome ?? '—',
  },
  {
    chave: 'situacao',
    rotulo: 'Situação',
    conteudo: (item) => (
      <StatusBadge estado={item.status ?? ''}>{rotuloStatus(item.status)}</StatusBadge>
    ),
  },
]

/**
 * Histórico de presenças de um participante, em diálogo: o operador usa a rota
 * de escopo (`/participants/{id}/attendance`) e o responsável, a de propriedade
 * (`/me/participants/{id}/attendance`). A API decide o acesso; a tela só exibe.
 */
export function HistoricoPresencas({ participanteId, rota }: {
  participanteId: string
  rota: 'operador' | 'responsavel'
}) {
  const [aberto, setAberto] = useState(false)
  const [itens, setItens] = useState<Historico[]>([])
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    const resposta = rota === 'operador'
      ? await api.GET('/participants/{id}/attendance', {
        params: { path: { id: participanteId }, query: { finalidade: 'consulta_historico' } }, headers: cabecalhos(),
      })
      : await api.GET('/me/participants/{id}/attendance', {
        params: { path: { id: participanteId } }, headers: cabecalhos(),
      })
    setCarregando(false)
    if (resposta.error || !resposta.data) {
      setErro(lerErro(resposta.error, 'Não foi possível carregar o histórico de presenças.').detail)
      return
    }
    setItens(resposta.data.data ?? [])
  }, [participanteId, rota])

  useEffect(() => {
    if (aberto) void carregar()
  }, [aberto, carregar])

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => setAberto(true)}>
        <HistoryIcon className="size-4" aria-hidden="true" />
        Histórico
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Histórico de presenças</DialogTitle>
            <DialogDescription>Presenças registradas em sessões do EBI.</DialogDescription>
          </DialogHeader>
          {erro && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{erro}</AlertDescription>
            </Alert>
          )}
          <TabelaResponsiva
            colunas={COLUNAS}
            itens={itens}
            carregando={carregando}
            mensagemVazio="Nenhuma presença registrada."
            densidade="compacta"
            testid="historico-presencas"
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
