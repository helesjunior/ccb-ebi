import { render, screen } from '@testing-library/react'
import { UsersIcon } from 'lucide-react'
import { describe, expect, it } from 'vitest'

import { SectionCard } from './SectionCard'

describe('SectionCard', () => {
  it('usa h2 no título e mostra descrição, ações e conteúdo', () => {
    render(
      <SectionCard titulo="Equipe" descricao="Quem serve" acoes={<button>Filtrar</button>}>
        Corpo da seção
      </SectionCard>
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Equipe' })).toBeInTheDocument()
    expect(screen.getByText('Quem serve')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filtrar' })).toBeInTheDocument()
    expect(screen.getByText('Corpo da seção')).toBeInTheDocument()
  })

  it('mostra o ícone em tile decorativo e o rodapé', () => {
    render(
      <SectionCard
        titulo="Equipe"
        icone={UsersIcon}
        tom="pessoas"
        rodape={<span>Total: 4</span>}
      >
        Corpo
      </SectionCard>
    )
    const titulo = screen.getByRole('heading', { level: 2, name: 'Equipe' })
    const tile = titulo.querySelector('span[aria-hidden="true"]')
    expect(tile).not.toBeNull()
    expect(tile?.querySelector('svg')).not.toBeNull()
    expect(screen.getByText('Total: 4')).toBeInTheDocument()
  })

  it('funciona só com o título', () => {
    render(<SectionCard titulo="Avisos" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Avisos' })).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
