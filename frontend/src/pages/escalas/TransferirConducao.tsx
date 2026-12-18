import { useId, useState } from 'react'
import { ArrowRightLeftIcon, CheckIcon, XIcon } from 'lucide-react'

import type { MotivoTransferencia } from '@/api/escalas'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/** Motivos do contrato, com o rótulo que a pessoa lê (sem texto livre). */
const MOTIVOS: { valor: MotivoTransferencia; rotulo: string }[] = [
  { valor: 'falta_na_sessao', rotulo: 'Falta na sessão' },
  { valor: 'afastamento', rotulo: 'Afastamento' },
  { valor: 'redistribuicao', rotulo: 'Redistribuição' },
  { valor: 'outro', rotulo: 'Outro' },
]

type TransferirConducaoProps = {
  /** Texto do botão que abre o diálogo. */
  rotulo: string
  titulo: string
  /** O que muda para as duas coordenações; a decisão é do servidor. */
  impacto: string
  /** Ressalva específica da tela (vigência na data, escalas ignoradas). */
  aviso?: string
  /** Coordenadoras que podem assumir; o chamador já exclui a dona atual. */
  candidatas: { id: string; nome: string }[]
  enviando: boolean
  /** `true` só quando o servidor confirmou; aí o diálogo fecha. */
  aoTransferir: (coordenadoraId: string, motivo: MotivoTransferencia) => Promise<boolean>
}

/**
 * Diálogo de transferência de condução (ADR-0037): escolhe a nova coordenadora
 * e o motivo. A visibilidade do botão vem das flags do backend; aqui só se
 * evita mandar um pedido que o servidor já recusaria. Erro 422 mantém o
 * diálogo aberto para a pessoa corrigir a escolha.
 */
export function TransferirConducao({
  rotulo,
  titulo,
  impacto,
  aviso,
  candidatas,
  enviando,
  aoTransferir,
}: TransferirConducaoProps) {
  const idBase = useId()
  const [aberto, setAberto] = useState(false)
  const [destino, setDestino] = useState('')
  const [motivo, setMotivo] = useState<MotivoTransferencia>('outro')
  const [ocupado, setOcupado] = useState(false)

  function mudarAberto(novo: boolean) {
    setAberto(novo)
    if (!novo) {
      setDestino('')
      setMotivo('outro')
    }
  }

  async function confirmar() {
    if (!destino || ocupado) return
    setOcupado(true)
    const confirmado = await aoTransferir(destino, motivo)
    setOcupado(false)
    if (confirmado) mudarAberto(false)
  }

  return (
    <Dialog open={aberto} onOpenChange={mudarAberto}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={enviando || candidatas.length === 0}
        >
          <ArrowRightLeftIcon aria-hidden="true" />
          {rotulo}
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{impacto}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${idBase}-destino`}>Nova coordenadora</Label>
            <Select value={destino} onValueChange={setDestino} disabled={ocupado}>
              <SelectTrigger id={`${idBase}-destino`} className="w-full">
                <SelectValue placeholder="Escolha a coordenadora" />
              </SelectTrigger>
              <SelectContent>
                {candidatas.map((pessoa) => (
                  <SelectItem key={pessoa.id} value={pessoa.id}>
                    {pessoa.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={`${idBase}-motivo`}>Motivo</Label>
            <Select
              value={motivo}
              onValueChange={(valor) => setMotivo(valor as MotivoTransferencia)}
              disabled={ocupado}
            >
              <SelectTrigger id={`${idBase}-motivo`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MOTIVOS.map((opcao) => (
                  <SelectItem key={opcao.valor} value={opcao.valor}>
                    {opcao.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {aviso && <p className="text-sm text-muted-foreground">{aviso}</p>}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={ocupado}>
              <XIcon aria-hidden="true" />
              Cancelar
            </Button>
          </DialogClose>
          <Button type="button" onClick={() => void confirmar()} disabled={ocupado || !destino}>
            <CheckIcon aria-hidden="true" />
            {ocupado ? 'Aguarde…' : 'Transferir'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
