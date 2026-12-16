import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { StatusBadge } from './StatusBadge'

const ESTADOS: [string, string][] = [
  ['prevista', 'Prevista'],
  ['aprovada', 'Aprovada'],
  ['pendente', 'Pendente'],
  ['cancelada', 'Cancelada'],
  ['confirmado', 'Confirmado'],
  ['troca_solicitada', 'Troca solicitada'],
]

describe('StatusBadge', () => {
  it.each(ESTADOS)('mostra texto e ícone para %s', (estado, texto) => {
    const { container } = render(<StatusBadge estado={estado} />)
    expect(screen.getByText(texto)).toBeInTheDocument()
    expect(container.querySelector('svg')).not.toBeNull()
  })

  it('mostra o ponto colorido, mas o texto continua sendo a informação', () => {
    const { container } = render(<StatusBadge estado="cancelada" />)
    expect(container.querySelector('circle')).not.toBeNull()
    expect(screen.getByText('Cancelada')).toBeInTheDocument()
  })

  it('o ícone de domínio é opcional (icone)', () => {
    const { container } = render(<StatusBadge estado="aprovada" icone />)
    expect(container.querySelectorAll('svg')).toHaveLength(2)
    expect(screen.getByText('Aprovada')).toBeInTheDocument()
  })

  it('estado desconhecido cai na variante neutra sem quebrar', () => {
    const { container } = render(<StatusBadge estado="em_analise" />)
    expect(screen.getByText('em analise')).toBeInTheDocument()
    expect(container.querySelector('[data-slot="badge"]')).toHaveAttribute(
      'data-variant',
      'outline'
    )
  })

  it('aceita o texto que a tela já usa', () => {
    render(<StatusBadge estado="aprovada">Aprovada pela coordenação</StatusBadge>)
    expect(screen.getByText('Aprovada pela coordenação')).toBeInTheDocument()
  })
})
