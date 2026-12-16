import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { MenuAcoesLinha, type AcaoDaLinha } from './MenuAcoesLinha'

function acoesExtras(): AcaoDaLinha[] {
  return [
    { rotulo: 'Ver detalhes', onSelecionar: vi.fn() },
    { rotulo: 'Editar', onSelecionar: vi.fn() },
    { rotulo: 'Remover', onSelecionar: vi.fn(), destrutiva: true },
  ]
}

describe('MenuAcoesLinha', () => {
  it('com uma ou duas ações mostra botões visíveis com texto', async () => {
    const user = userEvent.setup()
    const editar = vi.fn()
    render(
      <MenuAcoesLinha
        nome="Ana Souza"
        acoes={[
          { rotulo: 'Ver', onSelecionar: vi.fn() },
          { rotulo: 'Editar', onSelecionar: editar },
        ]}
      />
    )
    expect(screen.queryByRole('button', { name: /Ações de/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Editar' }))
    expect(editar).toHaveBeenCalledOnce()
  })

  it('com três ou mais ações usa menu com gatilho nomeado', async () => {
    const user = userEvent.setup()
    const acoes = acoesExtras()
    render(<MenuAcoesLinha nome="Ana Souza" acoes={acoes} />)

    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Ações de Ana Souza' }))

    const menu = await screen.findByRole('menu')
    await user.click(within(menu).getByRole('menuitem', { name: 'Remover' }))
    expect(acoes[2]?.onSelecionar).toHaveBeenCalledOnce()
  })

  it('sem ações não renderiza nada', () => {
    const { container } = render(<MenuAcoesLinha nome="Ana" acoes={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
