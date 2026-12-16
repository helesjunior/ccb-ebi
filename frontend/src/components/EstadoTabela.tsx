import { InboxIcon } from 'lucide-react'

import { EmptyState } from '@/components/EmptyState'
import { LoadingState } from '@/components/LoadingState'
import { TableCell, TableRow } from '@/components/ui/table'

/**
 * Linha única de estado para tabelas: esqueleto enquanto a primeira página não
 * chega e estado vazio quando não há linhas. Some quando há dados, sem mudar a
 * estrutura da tabela (cabeçalhos continuam visíveis). A API é a mesma de
 * antes; por dentro delega a `LoadingState`/`EmptyState` (spec 5.2).
 */
export function EstadoTabela({
  colunas,
  carregando,
  vazio,
  mensagemVazio,
}: {
  colunas: number
  carregando: boolean
  vazio: boolean
  mensagemVazio: string
}) {
  if (!carregando && !vazio) return null
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colunas} className="py-6">
        {carregando ? (
          <LoadingState variante="tabela" linhas={2} />
        ) : (
          <EmptyState compacto icone={InboxIcon} titulo={mensagemVazio} className="py-2" />
        )}
      </TableCell>
    </TableRow>
  )
}
