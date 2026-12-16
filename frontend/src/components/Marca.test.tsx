import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Marca } from './Marca'

describe('Marca', () => {
  it('mostra o nome e o subtítulo do portal', () => {
    render(<Marca />)
    expect(screen.getByText('EBI')).toBeInTheDocument()
    expect(screen.getByText('Portal de gestão')).toBeInTheDocument()
  })

  it('a variante de login mantém o mesmo texto', () => {
    render(<Marca variante="login" />)
    expect(screen.getByText('EBI')).toBeInTheDocument()
  })
})
