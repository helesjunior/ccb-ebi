import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'jest-axe'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const post = vi.fn()

vi.mock('../api/client', () => ({
  api: {
    POST: (...args: unknown[]) => post(...args),
  },
}))

import { Login } from './Login'

describe('login', () => {
  beforeEach(() => {
    post.mockReset()
  })

  it('mostra e oculta a senha sem perder o valor digitado', async () => {
    const usuario = userEvent.setup()

    render(<Login onEntrar={vi.fn()} />)

    const senha = screen.getByLabelText('Senha')
    await usuario.type(senha, 'segredo-de-teste')

    const mostrar = screen.getByRole('button', { name: 'Mostrar senha' })
    expect(mostrar).toHaveAttribute('aria-pressed', 'false')
    expect(senha).toHaveAttribute('type', 'password')

    await usuario.click(mostrar)

    const ocultar = screen.getByRole('button', { name: 'Ocultar senha' })
    expect(ocultar).toHaveAttribute('aria-pressed', 'true')
    expect(senha).toHaveAttribute('type', 'text')
    expect(senha).toHaveValue('segredo-de-teste')

    await usuario.click(ocultar)

    expect(screen.getByRole('button', { name: 'Mostrar senha' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(senha).toHaveAttribute('type', 'password')
    expect(senha).toHaveValue('segredo-de-teste')
  })

  it('marca os campos para os gerenciadores de senha e para o código TOTP', async () => {
    const usuario = userEvent.setup()

    render(<Login onEntrar={vi.fn()} />)

    const email = screen.getByLabelText('E-mail')
    expect(email).toHaveAttribute('autocomplete', 'username')
    expect(screen.getByLabelText('Senha')).toHaveAttribute(
      'autocomplete',
      'current-password',
    )

    post.mockResolvedValueOnce({
      data: { mfa_required: true, token_desafio: 'desafio' },
      response: { status: 200 },
    })

    await usuario.type(email, 'ana@example.org')
    await usuario.type(screen.getByLabelText('Senha'), 'segredo-de-teste')
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

    const codigo = await screen.findByLabelText('Código')
    expect(codigo).toHaveAttribute('inputmode', 'numeric')
    expect(codigo).toHaveAttribute('autocomplete', 'one-time-code')
    expect(screen.getByRole('button', { name: 'Validar' })).toBeInTheDocument()
  })

  it('anuncia o erro de credencial como alerta geral, sem amarrá-lo a um campo', async () => {
    const usuario = userEvent.setup()
    post.mockResolvedValueOnce({
      error: { detail: 'Credenciais inválidas.' },
      response: { status: 401 },
    })

    render(<Login onEntrar={vi.fn()} />)

    await usuario.type(screen.getByLabelText('E-mail'), 'ana@example.org')
    await usuario.type(screen.getByLabelText('Senha'), 'senha-errada')
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('Credenciais inválidas.')
    expect(screen.getByLabelText('E-mail')).not.toHaveAttribute('aria-describedby')
    expect(screen.getByLabelText('Senha')).not.toHaveAttribute('aria-describedby')
  })

  it('não tem violações de acessibilidade (passo 7.4)', async () => {
    const { container } = render(<Login onEntrar={vi.fn()} />)
    expect(await axe(container)).toHaveNoViolations()
  })
})
