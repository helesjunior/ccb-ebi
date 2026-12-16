import { CalendarIcon, CheckIcon, CopyIcon, XIcon } from 'lucide-react'

import type { components } from '@/api/schema'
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
import { formatarData, formatarHora } from '@/lib/formatos'

import { SITUACOES } from './situacoes'

type EscalaResumo = components['schemas']['EscalaResumo']

type CopiaDeOutraSessaoProps = {
  candidatas: EscalaResumo[]
  aberto: boolean
  origem: string
  copiando: boolean
  enviando: boolean
  aoAbrir: () => void
  aoMudarOrigem: (valor: string) => void
  aoCopiar: () => void
  aoCancelar: () => void
}

/**
 * Cópia de outra sessão: o botão só aparece quando há candidata na janela
 * própria da cópia (02-spec 5.5). O seletor lista as sessões da mais recente
 * para a mais antiga, já sem a sessão de destino. Só apresentação.
 */
export function CopiaDeOutraSessao({
  candidatas,
  aberto,
  origem,
  copiando,
  enviando,
  aoAbrir,
  aoMudarOrigem,
  aoCopiar,
  aoCancelar,
}: CopiaDeOutraSessaoProps) {
  if (candidatas.length === 0) return null

  return (
    <div className="flex flex-wrap items-end gap-3 border-t pt-4">
      {!aberto ? (
        <Button type="button" variant="outline" disabled={enviando} onClick={aoAbrir}>
          <CopyIcon aria-hidden="true" />
          Copiar de outra sessão
        </Button>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="escala-origem">Copiar de</Label>
            <CampoComIcone icone={CalendarIcon}>
              <Select value={origem} onValueChange={aoMudarOrigem} disabled={copiando}>
                <SelectTrigger id="escala-origem" className="w-full">
                  <SelectValue placeholder="Escolha a sessão" />
                </SelectTrigger>
                <SelectContent>
                  {candidatas.map((c) => (
                    <SelectItem key={c.escala_id ?? ''} value={c.escala_id!}>
                      {formatarData(c.inicio_previsto)} {formatarHora(c.inicio_previsto)} —{' '}
                      {SITUACOES[c.situacao ?? ''] ?? c.situacao ?? ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CampoComIcone>
          </div>
          <Button type="button" disabled={copiando || !origem} onClick={aoCopiar}>
            <CheckIcon aria-hidden="true" />
            Copiar escala
          </Button>
          <Button type="button" variant="ghost" disabled={copiando} onClick={aoCancelar}>
            <XIcon aria-hidden="true" />
            Cancelar
          </Button>
        </>
      )}
    </div>
  )
}
