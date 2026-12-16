import type { ReactNode } from 'react'

import { Marca } from '@/components/Marca'

/**
 * Ilustração própria da moldura: uma escala da semana em forma de calendário
 * abstrato (sem pessoas nem fotos), com uma marcação em ouro. Só decoração:
 * `aria-hidden` e cores por token. O SVG herda `currentColor` do painel.
 */
function IlustracaoAbertura({ className }: { className?: string }) {
  // 4 colunas x 3 linhas; a marcação de ouro é a "sessão já confirmada".
  const celulas = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  const douradas = new Set([5])

  return (
    <svg
      viewBox="0 0 320 200"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect
        x="1"
        y="1"
        width="318"
        height="198"
        rx="20"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="2"
      />
      <path d="M1 46h318" stroke="currentColor" strokeOpacity="0.28" strokeWidth="2" />
      <circle cx="26" cy="24" r="5" fill="currentColor" fillOpacity="0.55" />
      <rect x="42" y="18" width="76" height="12" rx="6" fill="currentColor" fillOpacity="0.35" />
      <circle cx="292" cy="24" r="6" fill="var(--sidebar-indicator)" />
      {celulas.map((indice) => {
        const coluna = indice % 4
        const linha = Math.floor(indice / 4)
        const ouro = douradas.has(indice)
        return (
          <rect
            key={indice}
            x={26 + coluna * 70}
            y={70 + linha * 40}
            width="54"
            height="24"
            rx="8"
            fill={ouro ? 'var(--sidebar-indicator)' : 'currentColor'}
            fillOpacity={ouro ? 0.9 : 0.16}
          />
        )
      })}
    </svg>
  )
}

/**
 * Moldura das telas públicas (login e aceite de convite): painel de marca em
 * índigo à esquerda e formulário em cartão à direita; no celular/tablet, faixa
 * de marca compacta no topo e formulário logo abaixo. É só apresentação — não
 * recebe estado.
 */
export function MolduraLogin({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-background text-foreground lg:grid lg:grid-cols-2">
      <section className="degrade-barra hidden flex-col gap-10 p-10 text-sidebar-foreground lg:flex xl:p-14">
        <div className="flex max-w-md flex-1 flex-col justify-center gap-6">
          <Marca variante="menu" tamanho="grande" />
          <div className="flex flex-col gap-3">
            <p className="font-heading text-3xl leading-tight font-semibold text-balance">
              Cuidar da formação das crianças começa por aqui.
            </p>
            <p className="text-sidebar-muted">
              Sessões, presenças e escalas da Escola Bíblica Infantil em um só lugar.
            </p>
          </div>
          <IlustracaoAbertura className="mt-2 w-full max-w-sm text-sidebar-foreground/80" />
        </div>
        <p className="text-xs text-sidebar-muted">Portal de gestão da Escola Bíblica Infantil.</p>
      </section>

      <div className="degrade-barra flex items-center px-6 py-4 text-sidebar-foreground lg:hidden">
        <Marca />
      </div>

      <div className="flex flex-1 items-center justify-center p-4 py-10 sm:p-8">
        <div className="flex w-full max-w-md flex-col gap-6">{children}</div>
      </div>
    </main>
  )
}
