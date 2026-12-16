import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { LoadingState } from './LoadingState'

describe('LoadingState', () => {
  it('anuncia o carregamento com role=status e texto acessível', () => {
    render(<LoadingState />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Carregando')
    expect(status.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(3)
  })

  it('na variante tabela reserva a altura da linha e respeita linhas', () => {
    render(<LoadingState variante="tabela" linhas={2} />)
    const esqueletos = screen.getByRole('status').querySelectorAll('[data-slot="skeleton"]')
    expect(esqueletos).toHaveLength(2)
    expect(esqueletos[0]).toHaveClass('h-11')
  })
})
