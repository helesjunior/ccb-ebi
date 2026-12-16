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
    await user.click(screen.getByRole('combobox', { name: 'EBI' }))
    await user.click(await screen.findByRole('option', { name: /EBI Centro/ }))
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    await screen.findByTestId('pedido-enviado')

    const cabecalho = 'papel=responsavel;escopo=central:c1'
    expect(chamadasDe('/me/ebis')[0][1].headers['X-Acting-Scope']).toBe(cabecalho)
    expect(post.mock.calls[0][0]).toBe('/me/participants')
    expect(post.mock.calls[0][1].headers['X-Acting-Scope']).toBe(cabecalho)
  })
})

describe('aprovacao assumindo vinculo sem conta', () => {
  const pedido = (solicitado_como: string) => ({
    id: 'p1', participante_id: 'c1', usuario_id: 'u-resp', nome: 'Marta', tipo_relacao: 'mae',
    validacao: 'pendente', solicitado_como, participante: { nome: 'Ana' },
  })
  const semConta = { id: 'v0', participante_id: 'c1', usuario_id: null, nome: 'Marta Souza', tipo_relacao: 'mae', validacao: 'aprovada' }

  function responder(p: object, aprovados: object[]) {
    get.mockImplementation((_rota: string, opcoes: { params: { query: { validacao: string } } }) =>
      Promise.resolve({ data: { data: opcoes.params.query.validacao === 'aprovada' ? aprovados : [p] } }),
    )
    patch.mockResolvedValue({ data: { id: 'p1', validacao: 'aprovada' } })
  }

  const aprovados = () => get.mock.calls.filter(([, o]) => o?.params?.query?.validacao === 'aprovada')

  async function aprovar() {
    const user = userEvent.setup()
    render(<Vinculos escopos={[coordenadora]} usuarioId="u-coord" />)
    // As ações da linha vão para o menu (3+ ações): abre pelo gatilho da linha.
    await user.click(await screen.findByRole('button', { name: 'Ações de Ana' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Aprovar' }))
    return user
  }

  it('F8 abre o dialogo e envia o vinculo escolhido', async () => {
    responder(pedido('responsavel'), [semConta])
    const user = await aprovar()

    expect(await screen.findByRole('dialog')).toHaveTextContent('A escolha não pode ser desfeita.')
    expect(aprovados()[0][1].params.query.participante_id).toBe('c1')
    await user.click(screen.getByRole('radio', { name: /Marta Souza/ }))
    await user.click(screen.getByRole('button', { name: 'Confirmar aprovação' }))

    await waitFor(() => expect(patch).toHaveBeenCalledOnce())
    expect(patch.mock.calls[0][1].body).toEqual({ decisao: 'aprovar', assumir_vinculo_id: 'v0' })
  })

  it('F9 sem vinculo sem conta aprova direto', async () => {
    responder(pedido('responsavel'), [{ ...semConta, usuario_id: 'outro' }])
    await aprovar()

    await waitFor(() => expect(patch).toHaveBeenCalledOnce())
    expect(patch.mock.calls[0][1].body).toEqual({ decisao: 'aprovar' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('F10 erro do PATCH aparece no dialogo, que continua aberto', async () => {
    responder(pedido('responsavel'), [semConta])
    patch.mockResolvedValue({ error: { status: 422, detail: 'O vínculo escolhido não é um vínculo sem conta vigente desta criança.' } })
    const user = await aprovar()

    await screen.findByRole('dialog')
    await user.click(screen.getByRole('radio', { name: /Marta Souza/ }))
    await user.click(screen.getByRole('button', { name: 'Confirmar aprovação' }))

    const dialogo = screen.getByRole('dialog')
    await waitFor(() => expect(dialogo).toHaveTextContent('O vínculo escolhido não é um vínculo sem conta vigente desta criança.'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('falha ao buscar os aprovados nao aprova', async () => {
    responder(pedido('responsavel'), [])
    const base = get.getMockImplementation()!
    get.mockImplementation((rota: string, opcoes: { params: { query: { validacao: string } } }) =>
      opcoes.params.query.validacao === 'aprovada'
        ? Promise.resolve({ error: { status: 500, detail: 'Falha.' } })
        : base(rota, opcoes),
    )
    await aprovar()

    expect(await screen.findByRole('alert')).toHaveTextContent('Falha.')
    expect(patch).not.toHaveBeenCalled()
  })

  it('F13 pedido registrado pela coordenacao aprova direto', async () => {
    responder(pedido('coordenadora'), [semConta])
    await aprovar()

    await waitFor(() => expect(patch).toHaveBeenCalledOnce())
    expect(aprovados()).toHaveLength(0)
    expect(patch.mock.calls[0][1].body).toEqual({ decisao: 'aprovar' })
  })
})
