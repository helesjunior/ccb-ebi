import { BanIcon, CheckIcon, HandIcon, MegaphoneIcon, TagIcon, TriangleAlertIcon, UserMinusIcon, XIcon } from 'lucide-react'

import type { components } from '@/api/schema'
import { EmptyState } from '@/components/EmptyState'
import { StatusBadge } from '@/components/StatusBadge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CampoComIcone, Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { IlustracaoEscalaVazia } from '@/components/ilustracoes'
import { rotuloStatusOferta, rotuloStatusVaga, rotuloTipoVaga } from '@/lib/formatos'

type Escala = components['schemas']['Escala']

type VagasDaEscalaProps = {
  escala: Escala
  enviando: boolean
  formularioAberto: boolean
  observacao: string
  substitui: string
  aoMudarObservacao: (valor: string) => void
  aoMudarSubstitui: (valor: string) => void
  aoAbrirFormulario: () => void
  aoFecharFormulario: () => void
  aoConfirmarVaga: () => void
  aoCancelarVaga: (vagaId: string) => void
  aoEscolherOferta: (vagaId: string, ofertaId: string) => void
}

/**
 * Bloco "Vagas desta escala": abre uma vaga (com o aviso de que a observação é
 * visível a todos os auxiliares do EBI), lista as vagas com as ofertas
 * recebidas e deixa a dona escolher quem preenche. Só apresentação.
 */
export function VagasDaEscala({
  escala,
  enviando,
  formularioAberto,
  observacao,
  substitui,
  aoMudarObservacao,
  aoMudarSubstitui,
  aoAbrirFormulario,
  aoFecharFormulario,
  aoConfirmarVaga,
  aoCancelarVaga,
  aoEscolherOferta,
}: VagasDaEscalaProps) {
  const vagas = escala.vagas ?? []

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <MegaphoneIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          Vagas desta escala
        </h3>
        {!formularioAberto && (
          <Button type="button" variant="outline" size="sm" disabled={enviando} onClick={aoAbrirFormulario}>
            <MegaphoneIcon aria-hidden="true" />
            Abrir vaga
          </Button>
        )}
      </div>

      {formularioAberto && (
        <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3">
          <Alert variant="warning">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertDescription>
              A observação fica <strong>visível a todos os auxiliares do EBI</strong>. Não coloque dados de saúde nem
              outros dados sensíveis.
            </AlertDescription>
          </Alert>
          <div className="flex flex-col gap-2">
            <Label htmlFor="vaga-substitui">Quem falta (opcional)</Label>
            <CampoComIcone icone={UserMinusIcon}>
              <Select value={substitui} onValueChange={aoMudarSubstitui}>
                <SelectTrigger id="vaga-substitui" className="w-full">
                  <SelectValue placeholder="Acréscimo (ninguém faltou)" />
                </SelectTrigger>
                <SelectContent>
                  {(escala.membros ?? [])
                    .filter((m) => m.status !== 'substituido' && m.funcao === 'auxiliar' && m.id)
                    .map((m) => (
                      <SelectItem key={m.id} value={m.id!}>
                        {m.nome}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </CampoComIcone>
            <p className="text-xs text-muted-foreground">
              Escolher alguém abre uma substituição: a pessoa entra no lugar dela quando a dona aceitar a oferta.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="vaga-observacao">Observação (opcional)</Label>
            <CampoComIcone icone={TagIcon}>
              <Input
                id="vaga-observacao"
                value={observacao}
                maxLength={280}
                onChange={(e) => aoMudarObservacao(e.target.value)}
              />
            </CampoComIcone>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={enviando} onClick={aoConfirmarVaga}>
              <CheckIcon aria-hidden="true" />
              Confirmar vaga
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={enviando} onClick={aoFecharFormulario}>
              <XIcon aria-hidden="true" />
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {vagas.length === 0 ? (
        <EmptyState
          compacto
          ilustracao={<IlustracaoEscalaVazia />}
          titulo="Nenhuma vaga nesta escala."
          descricao="Abra uma vaga quando faltar gente para cobrir a sessão."
        />
      ) : (
        vagas.map((vaga) => (
          <div key={vaga.id} className="flex flex-col gap-2 rounded-lg border bg-card p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="outline">{rotuloTipoVaga(vaga.tipo)}</Badge>
              <StatusBadge estado={vaga.status ?? ''}>{rotuloStatusVaga(vaga.status)}</StatusBadge>
              {vaga.substituido_nome && <span>substitui {vaga.substituido_nome}</span>}
              {vaga.escolhido_nome && <span>· escolhida: {vaga.escolhido_nome}</span>}
              {vaga.status === 'aberta' && (
                <span className="text-muted-foreground">
                  {vaga.ofertas_pendentes ?? 0} {(vaga.ofertas_pendentes ?? 0) === 1 ? 'oferta' : 'ofertas'}
                </span>
              )}
            </div>
            {vaga.observacao && <p className="text-sm text-muted-foreground">{vaga.observacao}</p>}
            {vaga.motivo_encerramento && (
              <p className="text-xs text-muted-foreground">Encerrada: {vaga.motivo_encerramento}</p>
            )}
            {vaga.status === 'aberta' && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="self-start"
                disabled={enviando}
                onClick={() => aoCancelarVaga(vaga.id!)}
              >
                <BanIcon aria-hidden="true" />
                Cancelar vaga
              </Button>
            )}
            {(vaga.ofertas ?? []).length > 0 && (
              <ul className="flex flex-col gap-1">
                {(vaga.ofertas ?? []).map((oferta) => (
                  <li key={oferta.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span>{oferta.nome}</span>
                    <StatusBadge estado={oferta.status ?? ''}>{rotuloStatusOferta(oferta.status)}</StatusBadge>
                    {(oferta.conflitos ?? []).length > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {oferta.conflitos?.length} conflito(s) de horário
                      </span>
                    )}
                    {vaga.status === 'aberta' && oferta.status === 'pendente' && escala.pode_escolher_oferta && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={enviando}
                        onClick={() => aoEscolherOferta(vaga.id!, oferta.id!)}
                      >
                        <HandIcon aria-hidden="true" />
                        Escolher
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))
      )}
    </div>
  )
}
