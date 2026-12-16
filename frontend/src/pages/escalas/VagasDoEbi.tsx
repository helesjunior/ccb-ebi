import { MegaphoneIcon } from 'lucide-react'

import type { components } from '@/api/schema'
import { EmptyState } from '@/components/EmptyState'
import { SectionCard } from '@/components/SectionCard'
import { Badge } from '@/components/ui/badge'
import { IlustracaoTudoEmDia } from '@/components/ilustracoes'
import { formatarData, formatarHora, rotuloTipoVaga } from '@/lib/formatos'

type VagaEscala = components['schemas']['VagaEscala']

/**
 * Painel de vagas abertas do EBI: a mais próxima primeiro, com a contagem de
 * ofertas. Os nomes de quem se ofereceu ficam só na tela da coordenadora dona
 * da escala. Só apresentação.
 */
export function VagasDoEbi({ vagas }: { vagas: VagaEscala[] }) {
  return (
    <SectionCard
      titulo="Vagas do EBI"
      descricao="Vagas abertas nas escalas deste EBI, a mais próxima primeiro. Quem se ofereceu aparece só na tela da coordenadora dona da escala — aqui, apenas a contagem."
      icone={MegaphoneIcon}
    >
      {vagas.length === 0 ? (
        <EmptyState
          compacto
          ilustracao={<IlustracaoTudoEmDia />}
          titulo="Nenhuma vaga aberta no período."
          descricao="Quando uma escala precisar de gente, a vaga aparece aqui."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {vagas.map((vaga) => (
            <li
              key={vaga.id}
              className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 text-sm shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-primary/20 hover:shadow-md motion-reduce:transition-none"
            >
              <span className="font-medium">
                {formatarData(vaga.sessao?.inicio_previsto)} {formatarHora(vaga.sessao?.inicio_previsto)} –{' '}
                {formatarHora(vaga.sessao?.fim_previsto)}
              </span>
              <Badge variant="outline">{rotuloTipoVaga(vaga.tipo)}</Badge>
              {vaga.dona_nome && <span className="text-muted-foreground">· {vaga.dona_nome}</span>}
              <span className="text-muted-foreground">
                · {vaga.ofertas_pendentes ?? 0} {(vaga.ofertas_pendentes ?? 0) === 1 ? 'oferta' : 'ofertas'}
              </span>
              {vaga.escolhido_nome && <span>· escolhida: {vaga.escolhido_nome}</span>}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}
