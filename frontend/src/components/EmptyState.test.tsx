import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { InboxIcon } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'

import { EmptyState } from './EmptyState'
import { IlustracaoListaVazia } from './ilustracoes'

describe('EmptyState', () => {
  it('mostra título, descrição e ação, que dispara onClick', async () => {
    const user = userEvent.setup()
    const aoClicar = vi.fn()
    render(
      <EmptyState
        icone={InboxIcon}
        titulo="Nenhuma sessão"
        descricao="Crie a primeira para começar"
        acao={<button onClick={aoClicar}>Criar sessão</button>}
      />
    )
    expect(screen.getByText('Nenhuma sessão')).toBeInTheDocument()
    expect(screen.getByText('Crie a primeira para começar')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Criar sessão' }))
    expect(aoClicar).toHaveBeenCalledOnce()
  })

  it('aceita ilustração própria, sempre decorativa', () => {
    const { container } = render(
      <EmptyState ilustracao={<IlustracaoListaVazia />} titulo="Nada por aqui" />
    )
    expect(screen.getByText('Nada por aqui')).toBeInTheDocument()
    const svg = container.querySelector('svg')
    expect(svg).not.toBeNull()
    expect(svg?.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it('funciona só com o título', () => {
    render(<EmptyState titulo="Nada por aqui" />)
    expect(screen.getByText('Nada por aqui')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
