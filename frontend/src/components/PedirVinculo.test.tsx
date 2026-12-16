import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn()
const post = vi.fn()

vi.mock('../api/client', () => ({
  api: {
    GET: (...args: unknown[]) => get(...args),
    POST: (...args: unknown[]) => post(...args),
  },
}))

import { PedirVinculo } from './PedirVinculo'
import type { ContextoAtuacao } from '../api/sessao'

const escopo: ContextoAtuacao = { papel: 'responsavel', tipo_escopo: 'central', escopo_id: 'c1' }
const LEVAR =
  'Pedido enviado. Leve um documento que comprove a relação à coordenação do EBI que a criança frequenta.'

function renderizar() {
  const onSolicitado = vi.fn()
  render(<PedirVinculo escopo={escopo} onSolicitado={onSolicitado} />)
  return onSolicitado
}

async function preencherComum(user: ReturnType<typeof userEvent.setup>) {
  fireEvent.change(screen.getByLabelText(/Data de nascimento/), { target: { value: '2016-05-10' } })
  await user.type(screen.getByLabelText(/Seu nome/), 'Marta Souza')
  await user.type(screen.getByLabelText(/Relação com a criança/), 'mae')
}

async function enviarPorMatricula() {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText(/Matrícula/), '7k2m9qxat')
  await preencherComum(user)
  await user.click(screen.getByRole('button', { name: 'Enviar pedido' }))
}

const ebis = {
  data: {
    data: [
      { id: 'e1', nome: 'EBI Centro', igreja_nome: 'Igreja Sul' },
      { id: 'e2', nome: 'EBI Norte', igreja_nome: 'Igreja Norte' },
    ],
  },
}

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  get.mockResolvedValue(ebis)
})

describe('Pedir vinculo', () => {
  it('F1 pela matricula mostra a mensagem, chama onSolicitado e nao busca EBIs', async () => {
    post.mockResolvedValue({ data: { status: 'enviado' }, response: { status: 202 } })
    const onSolicitado = renderizar()

    await enviarPorMatricula()

    expect(await screen.findByTestId('pedido-enviado')).toHaveTextContent(LEVAR)
    expect(onSolicitado).toHaveBeenCalledOnce()
    expect(get).not.toHaveBeenCalled()
    expect(post).toHaveBeenCalledWith('/me/guardian-requests', expect.objectContaining({
      body: expect.objectContaining({ matricula: '7K2M9QXAT', data_nascimento: '2016-05-10' }),
    }))
  })

  it('F2 matricula invalida mostra o detail', async () => {
    post.mockResolvedValue({
      error: { status: 422, code: 'matricula_invalida', detail: 'Matrícula inválida. Confira os 9 caracteres.' },
      response: { status: 422 },
    })
    renderizar()

    await enviarPorMatricula()

    expect(await screen.findByRole('alert')).toHaveTextContent('Matrícula inválida. Confira os 9 caracteres.')
  })

  it('F3 409 mostra o detail e nao chama onSolicitado', async () => {
    post.mockResolvedValue({
      error: { status: 409, code: 'pedido_em_aberto', detail: 'Você já tem um pedido em aberto para esta criança.' },
      response: { status: 409 },
    })
    const onSolicitado = renderizar()

    await enviarPorMatricula()

    expect(await screen.findByRole('alert')).toHaveTextContent('Você já tem um pedido em aberto para esta criança.')
    expect(onSolicitado).not.toHaveBeenCalled()
  })

  it('F4 429 sem detail mostra a mensagem de limite', async () => {
    post.mockResolvedValue({ error: { message: 'Too Many Attempts.' }, response: { status: 429 } })
    renderizar()

    await enviarPorMatricula()

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitos pedidos em pouco tempo. Tente de novo mais tarde.')
  })

  it('F5 no cadastro a mensagem traz a matricula nova', async () => {
    post.mockResolvedValue({
      data: { participante: { id: 'p1', matricula: '7K2M9QXAT' }, vinculo: { id: 'v1' } },
      response: { status: 201 },
    })
    const user = userEvent.setup()
    renderizar()

    await user.click(screen.getByRole('button', { name: 'A criança ainda não tem cadastro' }))
    await user.type(screen.getByLabelText(/Nome completo/), 'Ana Souza')
    await preencherComum(user)
    await waitFor(() => expect(screen.getAllByRole('option', { hidden: true }).length).toBeGreaterThan(0))
    await user.click(screen.getByRole('combobox', { name: 'EBI' }))
    await user.click(await screen.findByRole('option', { name: /EBI Norte/ }))
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }))

    expect(await screen.findByTestId('pedido-enviado')).toHaveTextContent('Matrícula 7K2M9QXAT')
    expect(post).toHaveBeenCalledWith('/me/participants', expect.objectContaining({
      body: expect.objectContaining({ nome: 'Ana Souza', ebi_id: 'e2' }),
    }))
  })

  it('F6 o seletor mostra nome e igreja e Enviar fica desabilitado sem EBI', async () => {
    const user = userEvent.setup()
    renderizar()

    await user.click(screen.getByRole('button', { name: 'A criança ainda não tem cadastro' }))

    await waitFor(() => expect(get).toHaveBeenCalledWith('/me/ebis', expect.anything()))
    const opcoes = await screen.findAllByRole('option', { hidden: true })
    const textos = opcoes.map((o) => o.textContent)
    expect(textos).toContain('EBI Centro — Igreja Sul')
    expect(textos).toContain('EBI Norte — Igreja Norte')
    expect(screen.getByRole('button', { name: 'Enviar pedido' })).toBeDisabled()
  })
})
