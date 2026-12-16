import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { StatCard } from './StatCard'

describe('StatCard', () => {
  it('mostra rótulo, valor e ajuda, repassando data-testid', () => {
    render(
      <StatCard
        rotulo="Aniversários"
        valor={4}
        ajuda="Nos próximos 12 dias"
        data-testid="aniversarios-12"
      />
    )
    expect(screen.getByTestId('aniversarios-12')).toBeInTheDocument()
    expect(screen.getByText('Aniversários')).toBeInTheDocument()
    expect(screen.getByText('4')).toBeInTheDocument()
    expect(screen.getByText('Nos próximos 12 dias')).toBeInTheDocument()
  })

  it('em carregamento mostra esqueleto com role=status e sem o valor', () => {
    render(<StatCard rotulo="Pendências" valor={7} carregando />)
    expect(screen.queryByText('7')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
  })

  it('mostra "—" quando ainda não há valor', () => {
    render(<StatCard rotulo="Presenças" />)
    expect(screen.getByText('—')).toBeInTheDocument()
  })

  it('só desenha a sparkline quando há série real', () => {
    const { rerender } = render(<StatCard rotulo="Presenças" valor={12} />)
    expect(screen.queryByRole('img')).toBeNull()

    rerender(
      <StatCard
        rotulo="Presenças"
        valor={12}
        serie={[3, 5, 4, 8, 6, 12]}
        rotuloSerie="Presenças nas últimas 6 sessões"
      />
    )
    expect(
      screen.getByRole('img', { name: 'Presenças nas últimas 6 sessões' })
    ).toBeInTheDocument()
  })

  it('mostra a tendência com ícone e rótulo, nunca só cor', () => {
    render(
      <StatCard
        rotulo="Presenças"
        valor={12}
        tendencia={{ valor: '+12%', rotulo: 'vs. mês anterior', sentido: 'alta' }}
      />
    )
    expect(screen.getByText('+12%')).toBeInTheDocument()
    expect(screen.getByText('vs. mês anterior')).toBeInTheDocument()
  })
})
