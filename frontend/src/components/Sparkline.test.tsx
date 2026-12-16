import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Sparkline } from './Sparkline'

describe('Sparkline', () => {
  it('é uma imagem com nome acessível e desenha a série', () => {
    const { container } = render(
      <Sparkline valores={[1, 4, 2, 8]} rotulo="Presenças por sessão" />
    )
    expect(screen.getByRole('img', { name: 'Presenças por sessão' })).toBeInTheDocument()
    expect(container.querySelector('polyline')).not.toBeNull()
  })

  it('série constante não quebra (fica na linha do meio)', () => {
    const { container } = render(<Sparkline valores={[5, 5, 5]} rotulo="Constante" />)
    expect(container.querySelector('polyline')?.getAttribute('points')).toContain(
      '16.00'
    )
  })

  it('não renderiza com menos de dois pontos', () => {
    const { container } = render(<Sparkline valores={[7]} rotulo="Um ponto" />)
    expect(container).toBeEmptyDOMElement()
  })
})
