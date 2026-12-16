import { cn } from '@/lib/utils'

const LARGURA = 100
const ALTURA = 32
const MARGEM = 3

function pontos(valores: number[]): string {
  const minimo = Math.min(...valores)
  const maximo = Math.max(...valores)
  const faixa = maximo - minimo
  const passo = valores.length > 1 ? LARGURA / (valores.length - 1) : 0
  return valores
    .map((valor, indice) => {
      const x = indice * passo
      // Série constante fica na linha do meio, sem dividir por zero.
      const y =
        faixa === 0
          ? ALTURA / 2
          : MARGEM + (1 - (valor - minimo) / faixa) * (ALTURA - MARGEM * 2)
      return `${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')
}

/**
 * Série mínima em SVG próprio (spec 4.3): só é usada quando existe série real
 * de dados, nunca como enfeite. É uma imagem com nome acessível (`role="img"`),
 * porque o número ao lado já resume o valor; a linha é decorativa.
 */
export function Sparkline({
  valores,
  rotulo,
  className,
}: {
  valores: number[]
  /** Nome acessível da série, ex.: "Presenças nas últimas 6 sessões". */
  rotulo: string
  className?: string
}) {
  if (valores.length < 2) return null

  const lista = pontos(valores)

  return (
    <svg
      role="img"
      aria-label={rotulo}
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      preserveAspectRatio="none"
      className={cn('h-8 w-full text-primary', className)}
    >
      <polyline
        points={lista}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
