import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'jest-axe'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const post = vi.fn()

vi.mock('../api/client', () => ({
  api: {
    POST: (...args: unknown[]) => post(...args),
  },
}))

import { AceitarConvite } from './AceitarConvite'

describe('aceitar convite', () => {
  beforeEach(() => {
    post.mockReset()
  })

  it('mostra o formulário com um único título e sem violações de acessibilidade', async () => {
    const { container } = render(<AceitarConvite conviteId="c1" token="t1" />)

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Aceitar convite' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nome completo')).toBeInTheDocument()
    expect(screen.getByLabelText('Senha')).toHaveAttribute('autocomplete', 'new-password')

    expect(await axe(container)).toHaveNoViolations()
  })

  it('envia nome, senha e token e mostra a confirmação', async () => {
    const usuario = userEvent.setup()
    post.mockResolvedValue({ error: undefined })

    render(<AceitarConvite conviteId="c1" token="t1" />)

    await usuario.type(screen.getByLabelText('Nome completo'), 'Maria Teste')
    await usuario.type(screen.getByLabelText('Senha'), 'senha-de-teste-123')
    await usuario.click(screen.getByRole('button', { name: 'Aceitar convite' }))

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/invitations/{id}/accept', {
      params: { path: { id: 'c1' } },
      body: { token: 't1', nome: 'Maria Teste', password: 'senha-de-teste-123' },
    })
    expect(await screen.findByRole('heading', { name: 'Convite aceito' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Sua conta foi criada')
  })

  it('mostra a mensagem da coordenação chefe já definida e mantém o formulário', async () => {
    const usuario = userEvent.setup()
    post.mockResolvedValue({ error: { code: 'chefe_ja_definida', detail: 'x' } })

    render(<AceitarConvite conviteId="c1" token="t1" />)

    await usuario.type(screen.getByLabelText('Nome completo'), 'Maria Teste')
    await usuario.type(screen.getByLabelText('Senha'), 'senha-de-teste-123')
    await usuario.click(screen.getByRole('button', { name: 'Aceitar convite' }))

    expect(await screen.findByText(/já tem uma coordenação chefe vigente/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aceitar convite' })).toBeInTheDocument()
  })
})
