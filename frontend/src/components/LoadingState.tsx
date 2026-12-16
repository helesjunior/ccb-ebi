import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

type VarianteCarregamento = 'lista' | 'cartao' | 'tabela' | 'linha'

const ALTURAS: Record<VarianteCarregamento, string> = {
  lista: 'h-14',
  cartao: 'h-32 rounded-xl',
  tabela: 'h-11',
  linha: 'h-7 w-24',
}

const LINHAS: Record<VarianteCarregamento, number> = {
  lista: 3,
  cartao: 1,
  tabela: 5,
  linha: 1,
}

/**
 * Esqueleto de carregamento com altura reservada (sem CLS). O texto
 * "Carregando" fica só para leitores de tela e o contêiner usa `role="status"`;
 * o conteúdo anunciado não fica dentro de `aria-busy` para não atrasar o
 * anúncio (spec 5.4).
 */
export function LoadingState({
  variante = 'lista',
  linhas,
  className,
}: {
  variante?: VarianteCarregamento
  linhas?: number
  className?: string
}) {
  const quantidade = linhas ?? LINHAS[variante]

  return (
    <div role="status" className={cn('w-full', className)}>
      <span className="sr-only">Carregando…</span>
      <div aria-busy="true" className="flex w-full flex-col gap-3">
        {Array.from({ length: quantidade }, (_, indice) => (
          <Skeleton key={indice} className={cn('w-full', ALTURAS[variante])} />
        ))}
      </div>
    </div>
  )
}
