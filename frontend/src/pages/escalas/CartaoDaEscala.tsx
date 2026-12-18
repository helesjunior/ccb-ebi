import type { ReactNode } from 'react'
import {
  CheckIcon,
  CircleCheckIcon,
  CrownIcon,
  SaveIcon,
  TriangleAlertIcon,
  Undo2Icon,
  UsersIcon,
} from 'lucide-react'

import type { components } from '@/api/schema'
import { ConfirmarAcao } from '@/components/ConfirmarAcao'
import { FormField } from '@/components/FormField'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { rotuloSituacaoEscala } from '@/lib/formatos'

type Escala = components['schemas']['Escala']

/** Reduz a equipe mínima sem depender do formato livre do contrato. */
function textoEquipeMinima(escala: Escala): string {
  const minima = escala.equipe_minima as Record<string, unknown> | undefined
  if (!minima) return '—'
  const coordenadoras = Number(minima.coordenadoras_escaladas ?? 0)
  const necessarias = Number(minima.coordenadoras_necessarias ?? 0)
  const auxiliares = Number(minima.auxiliares_escalados ?? 0)
  const necessarios = Number(minima.auxiliares_necessarios ?? 0)
  return `${coordenadoras}/${necessarias} coord. · ${auxiliares}/${necessarios} aux.`
}

type CartaoDaEscalaProps = {
  escala: Escala
  /** Só quem gere a escala vê a estimativa e as ações de gestão. */
  podeGerir: boolean
  podeAprovar: boolean
  enviando: boolean
  estimativa: string
  aoMudarEstimativa: (valor: string) => void
  aoSalvarEstimativa: () => void
  aoAprovar: () => void
  /** Texto do diálogo de confirmação; `null` esconde o desfazer. */
  impactosDoDesfazer: string | null
  aoDesfazer: () => void
  /** Ações de condução (ADR-0037) que quem chama já decidiu mostrar. */
  acoesExtras?: ReactNode
}

/**
 * Cartão de estado da escala aberta: situação, dona da condução, cobertura da
 * equipe mínima, estimativa de participantes e as ações de gestão (salvar
 * estimativa, aprovar e desfazer). Só apresentação — quem chama sabe o que
 * cada ação faz.
 */
export function CartaoDaEscala({
  escala,
  podeGerir,
  podeAprovar,
  enviando,
  estimativa,
  aoMudarEstimativa,
  aoSalvarEstimativa,
  aoAprovar,
  impactosDoDesfazer,
  aoDesfazer,
  acoesExtras,
}: CartaoDaEscalaProps) {
  const minima = escala.equipe_minima as Record<string, unknown> | undefined
  const atingida = Boolean(minima?.atingida)

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-muted/40 p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <StatusBadge estado={escala.status ?? 'prevista'} icone>
          {rotuloSituacaoEscala(escala.status)}
        </StatusBadge>
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <UsersIcon className="size-4" aria-hidden="true" />
          Equipe mínima:
          <span className="font-medium tabular-nums text-foreground">{textoEquipeMinima(escala)}</span>
        </span>
        {escala.dona_nome && (
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <CrownIcon className="size-4" aria-hidden="true" />
            Dona:
            <span className="font-medium text-foreground">{escala.dona_nome}</span>
          </span>
        )}
        {atingida ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-success">
            <CircleCheckIcon className="size-4" aria-hidden="true" />
            Atingida
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 font-medium text-warning">
            <TriangleAlertIcon className="size-4" aria-hidden="true" />
            Abaixo do mínimo
          </span>
        )}
      </div>

      {podeGerir && (
        <div className="flex flex-wrap items-end gap-3">
          <FormField rotulo="Estimativa" id="escala-nova-estimativa" icone={UsersIcon}>
            <Input
              type="number"
              min="0"
              step="1"
              value={estimativa}
              onChange={(e) => aoMudarEstimativa(e.target.value)}
            />
          </FormField>
          <Button
            type="button"
            variant="outline"
            disabled={enviando || estimativa === ''}
            onClick={aoSalvarEstimativa}
          >
            <SaveIcon aria-hidden="true" />
            Salvar estimativa
          </Button>
          {podeAprovar && escala.status === 'prevista' && (
            <Button type="button" disabled={enviando} onClick={aoAprovar}>
              <CheckIcon aria-hidden="true" />
              Aprovar
            </Button>
          )}
          {impactosDoDesfazer !== null && (
            <ConfirmarAcao
              titulo="Desfazer a escala?"
              descricao={impactosDoDesfazer}
              rotuloConfirmar="Desfazer escala"
              onConfirmar={aoDesfazer}
            >
              <Button type="button" variant="destructive" disabled={enviando}>
                <Undo2Icon aria-hidden="true" />
                Desfazer escala
              </Button>
            </ConfirmarAcao>
          )}
        </div>
      )}
      {acoesExtras && (
        <div className="flex flex-wrap items-center gap-3">{acoesExtras}</div>
      )}
    </div>
  )
}
