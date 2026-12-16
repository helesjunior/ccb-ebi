import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PageHeader } from './PageHeader'

describe('PageHeader', () => {
  it('mostra descrição e ações, sem h1', () => {
    render(<PageHeader descricao="Acompanhe as sessões" acoes={<button>Montar</button>} />)
    expect(screen.getByText('Acompanhe as sessões')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Montar' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  })

  it('coloca as ações depois do conteúdo no DOM', () => {
    const { container } = render(
      <PageHeader titulo="Sessões" descricao="Lista" acoes={<button>Nova</button>} />
    )
    const ordem = Array.from(container.querySelectorAll('h2, p, button')).map(
      (elemento) => elemento.textContent
    )
    expect(ordem).toEqual(['Sessões', 'Lista', 'Nova'])
  })

  it('mostra o pré-título do grupo acima do título', () => {
    const { container } = render(
      <PageHeader preTitulo="Sessões e escalas" titulo="Sessões" />
    )
    const ordem = Array.from(container.querySelectorAll('p, h2')).map(
      (elemento) => elemento.textContent
    )
    expect(ordem).toEqual(['Sessões e escalas', 'Sessões'])
  })

  it('renderiza só com o pré-título', () => {
    render(<PageHeader preTitulo="Administração" />)
    expect(screen.getByText('Administração')).toBeInTheDocument()
  })

  it('não renderiza nada sem conteúdo', () => {
    const { container } = render(<PageHeader />)
    expect(container).toBeEmptyDOMElement()
  })
})
