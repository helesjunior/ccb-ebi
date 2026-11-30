import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn()
const post = vi.fn()
const patch = vi.fn()

vi.mock('../api/client', () => ({
  api: {
    GET: (...args: unknown[]) => get(...args),
    POST: (...args: unknown[]) => post(...args),
    PATCH: (...args: unknown[]) => patch(...args),
  },
}))

import { Vinculos } from './Vinculos'
import { guardarEscopo, type ContextoAtuacao } from '../api/sessao'

const responsavel: ContextoAtuacao = { papel: 'responsavel', tipo_escopo: 'central', escopo_id: 'c1' }
const coordenadora: ContextoAtuacao = { papel: 'coordenadora', tipo_escopo: 'ebi', escopo_id: 'e1' }

const chamadasDe = (rota: string) => get.mock.calls.filter(([r]) => r === rota)

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  patch.mockReset()
  sessionStorage.clear()
  get.mockImplementation((rota: string) =>
    Promise.resolve(
      rota === '/me/ebis'
        ? { data: { data: [{ id: 'e1', nome: 'EBI Centro', igreja_nome: 'Igreja Sul' }] } }
        : { data: { data: [] } },
    ),
  )
})

describe('aba Pedir vinculo', () => {
  it('F11 aparece so para o responsavel e o envio recarrega Pedidos sem trocar de aba', async () => {
    const { unmount } = render(<Vinculos escopos={[coordenadora]} usuarioId="u1" />)
    expect(screen.queryByRole('tab', { name: 'Pedir vínculo' })).not.toBeInTheDocument()
    unmount()
    get.mockClear()

    post.mockResolvedValue({ data: { status: 'enviado' }, response: { status: 202 } })
    const user = userEvent.setup()
    render(<Vinculos escopos={[responsavel]} usuarioId="u1" />)
    await user.click(screen.getByRole('tab', { name: 'Pedir vínculo' }))
    await waitFor(() => expect(chamadasDe('/guardian-requests')).toHaveLength(1))

    await user.type(screen.getByLabelText(/Matrícula/), '7K2M9QXAT')
    fireEvent.change(screen.getByLabelText(/Data de nascimento/), { target: { value: '2016-05-10' } })
    await user.type(screen.getByLabelText(/Seu nome/), 'Marta')
    await user.type(screen.getByLabelText(/Relação com a criança/), 'mae')
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }))

    expect(await screen.findByTestId('pedido-enviado')).toBeInTheDocument()
    await waitFor(() => expect(chamadasDe('/guardian-requests')).toHaveLength(2))
    expect(screen.getByRole('tab', { name: 'Pedir vínculo' })).toHaveAttribute('aria-selected', 'true')
  })

  it('F12 com contexto ativo de coordenadora as chamadas vao no contexto de responsavel', async () => {
    guardarEscopo(coordenadora)
    post.mockResolvedValue({
      data: { participante: { id: 'p1', matricula: '7K2M9QXAT' }, vinculo: { id: 'v1' } },
      response: { status: 201 },
    })
    const user = userEvent.setup()
    render(<Vinculos escopos={[coordenadora, responsavel]} usuarioId="u1" />)

    await user.click(screen.getByRole('tab', { name: 'Pedir vínculo' }))
    await user.click(screen.getByRole('button', { name: 'A criança ainda não tem cadastro' }))
    await user.type(screen.getByLabelText(/Nome completo/), 'Ana Souza')
    fireEvent.change(screen.getByLabelText(/Data de nascimento/), { target: { value: '2016-05-10' } })
    await user.type(screen.getByLabelText(/Seu nome/), 'Marta')
    await user.type(screen.getByLabelText(/Relação com a criança/), 'mae')
    await waitFor(() => expect(screen.getAllByRole('option', { hidden: true }).length).toBeGreaterThan(0))
    fireEvent.change(document.querySelector('select')!, { target: { value: 'e1' } })
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    await screen.findByTestId('pedido-enviado')

    const cabecalho = 'papel=responsavel;escopo=central:c1'
    expect(chamadasDe('/me/ebis')[0][1].headers['X-Acting-Scope']).toBe(cabecalho)
    expect(post.mock.calls[0][0]).toBe('/me/participants')
    expect(post.mock.calls[0][1].headers['X-Acting-Scope']).toBe(cabecalho)
  })
})
