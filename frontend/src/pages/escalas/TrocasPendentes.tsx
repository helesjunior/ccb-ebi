import { ArrowLeftRightIcon, CheckIcon, UserRoundIcon, XIcon } from 'lucide-react'

import type { MembroDaEquipe } from '@/api/escalas'
import type { components } from '@/api/schema'
import { EmptyState } from '@/components/EmptyState'
import { SectionCard } from '@/components/SectionCard'
import { Button } from '@/components/ui/button'
import { CampoComIcone } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { IlustracaoTudoEmDia } from '@/components/ilustracoes'

type TrocaEscala = components['schemas']['TrocaEscala']

const SITUACOES_TROCA: Record<string, string> = {
  pendente: 'Pendente',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
  cancelada: 'Cancelada',
  expirada: 'Expirada',
}

type TrocasPendentesProps = {
  trocas: TrocaEscala[]
  /** Pessoas da equipe do EBI que podem assumir a sessão no lugar de quem sai. */
  equipe: MembroDaEquipe[]
  substituto: Record<string, string>
  enviando: boolean
  aoEscolherSubstituto: (trocaId: string, usuarioId: string) => void
  aoDecidir: (troca: TrocaEscala, decisao: 'aprovar' | 'recusar') => void
}

/**
 * Cartão "Trocas pendentes": quem pediu, o motivo e a escolha do substituto,
 * com aprovar/recusar. Só apresentação.
 */
export function TrocasPendentes({
  trocas,
  equipe,
  substituto,
  enviando,
  aoEscolherSubstituto,
  aoDecidir,
}: TrocasPendentesProps) {
  return (
    <SectionCard
      titulo="Trocas pendentes"
      descricao="Pedidos de troca esperando a sua decisão. Aprovar exige escolher quem assume a sessão."
      icone={ArrowLeftRightIcon}
    >
      {trocas.length === 0 ? (
        <EmptyState
          compacto
          ilustracao={<IlustracaoTudoEmDia />}
          titulo="Nenhuma troca pendente."
          descricao="Quando alguém pedir troca, o pedido aparece aqui para a sua decisão."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {trocas.map((troca) => (
            <div key={troca.id} className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs">
              <p className="text-sm">
                {troca.solicitante_nome ?? 'Solicitante'} pediu troca
                {troca.motivo ? `: ${troca.motivo}` : '.'}
                {troca.situacao === 'expirada' && ' (expirada)'}
              </p>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`substituto-${troca.id}`}>Substituto</Label>
                  <CampoComIcone icone={UserRoundIcon}>
                    <Select
                      value={substituto[troca.id ?? ''] ?? ''}
                      onValueChange={(valor) => aoEscolherSubstituto(troca.id ?? '', valor)}
                    >
                      <SelectTrigger id={`substituto-${troca.id}`} className="w-full">
                        <SelectValue placeholder="Escolha a pessoa" />
                      </SelectTrigger>
                      <SelectContent>
                        {equipe.map((pessoa) => (
                          <SelectItem key={pessoa.usuario_id} value={pessoa.usuario_id}>
                            {pessoa.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </CampoComIcone>
                </div>
                <Button type="button" size="sm" disabled={enviando} onClick={() => aoDecidir(troca, 'aprovar')}>
                  <CheckIcon aria-hidden="true" />
                  Aprovar troca
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={enviando}
                  onClick={() => aoDecidir(troca, 'recusar')}
                >
                  <XIcon aria-hidden="true" />
                  Recusar
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {SITUACOES_TROCA[troca.situacao ?? ''] ?? troca.situacao}
              </p>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  )
}
