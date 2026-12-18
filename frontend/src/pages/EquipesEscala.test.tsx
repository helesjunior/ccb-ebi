import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { axe } from 'jest-axe'
import { describe, expect, it, vi } from 'vitest'

const get = vi.fn()
const post = vi.fn()
const del = vi.fn()

vi.mock('../api/client', () => ({
  api: {
    GET: (...args: unknown[]) => get(...args),
    POST: (...args: unknown[]) => post(...args),
    DELETE: (...args: unknown[]) => del(...args),
  },
}))

import { EquipesEscala } from './EquipesEscala'

const coordenadora = { id: 'u-coord', nome: 'Ana', papeis: ['coordenadora'] }
const contexto = { papel: 'coordenadora', tipo_escopo: 'ebi', escopo_id: 'ebi-1' } as const

const membro = (usuario_id: string, nome: string, sem_vinculo = false) => ({ usuario_id, nome, sem_vinculo })

function equipe(extras = {}) {
  return {
    id: 'eq-1',
    ebi_id: 'ebi-1',
    igreja_id: 'ig-1',
    coordenadora_id: 'u-coord',
    coordenadora_nome: 'Ana',
    coordenadora_sem_vinculo: false,
    membros: [membro('u-bia', 'Bia'), membro('u-caio', 'Caio', true)],
    ...extras,
  }
}

/** Responde as rotas da tela; `extras` sobrescreve por rota. */
function responder(rotas: {
  equipes?: unknown[]
  detalhe?: unknown
  erroEquipes?: unknown
  erroIncluir?: unknown
  equipeDoEbi?: unknown[]
  coordenadoraDaEquipe?: string
} = {}) {
  get.mockImplementation((rota: string) => {
    if (rota === '/me/ebis') return Promise.resolve({ data: { data: [{ id: 'ebi-1', nome: 'EBI Central' }] } })
    if (rota === '/ebis/{id}/equipes') {
      if (rotas.erroEquipes) return Promise.resolve({ error: rotas.erroEquipes })
      return Promise.resolve({ data: { data: rotas.equipes ?? [{ id: 'eq-1', coordenadora_id: rotas.coordenadoraDaEquipe ?? 'u-coord', coordenadora_nome: 'Ana', quantidade_membros: 2 }] } })
    }
    if (rota === '/equipes/{id}') return Promise.resolve({ data: { data: rotas.detalhe ?? equipe() } })
    if (rota === '/ebis/{id}/team') return Promise.resolve({ data: { data: rotas.equipeDoEbi ?? [] } })
    return Promise.resolve({ error: { status: 404, detail: 'x' } })
  })
}

describe('Equipes de escala', () => {
  it('não tem violações de acessibilidade (passo 7.4)', async () => {
    responder()
    const { container } = render(
      <EquipesEscala contexto={contexto} papeis={['coordenadora']} usuario={coordenadora} />,
    )
    await screen.findByText('Bia')

    expect(await axe(container)).toHaveNoViolations()
  })

  it('lista as equipes do EBI com coordenadora sem vinculo marcada', async () => {
    responder({
      equipes: [
        { id: 'eq-1', coordenadora_id: 'u-coord', coordenadora_nome: 'Ana', coordenadora_sem_vinculo: true, quantidade_membros: 2 },
      ],
      detalhe: equipe({ coordenadora_sem_vinculo: true }),
    })
    render(<EquipesEscala contexto={contexto} papeis={['coordenadora']} usuario={coordenadora} />)

    expect(await screen.findByText('Ana')).toBeInTheDocument()
    expect((await screen.findAllByText(/coordenadora sem vínculo/i)).length).toBeGreaterThan(0)
  })

  it('coordenadora sem equipe ve "Criar minha equipe"', async () => {
    responder({ equipes: [] })
    post.mockResolvedValue({ data: { data: equipe() } })
    render(<EquipesEscala contexto={contexto} papeis={['coordenadora']} usuario={coordenadora} />)

    fireEvent.click(await screen.findByRole('button', { name: /criar minha equipe/i }))

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith('/ebis/{id}/equipes', expect.objectContaining({
        params: { path: { id: 'ebi-1' } },
        body: { coordenadora_id: 'u-coord' },
      }))
    })
  })

  it('inclui membro a partir do GET /ebis/{id}/team', async () => {
    responder({
      equipeDoEbi: [
        { usuario_id: 'u-bia', nome: 'Bia', papeis: ['auxiliar'] },
        { usuario_id: 'u-novo', nome: 'Dora', papeis: ['auxiliar'] },
      ],
    })
    post.mockResolvedValue({ data: { data: equipe({ membros: [membro('u-bia', 'Bia'), membro('u-novo', 'Dora')] }) } })
    render(<EquipesEscala contexto={contexto} papeis={['coordenadora']} usuario={coordenadora} />)

    // Bia ja esta na equipe; so Dora aparece como candidata.
    await screen.findByText('Bia')
    const opcao = await screen.findByRole('button', { name: /Dora/i })
    fireEvent.click(opcao)

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith('/equipes/{id}/members', expect.objectContaining({
        params: { path: { id: 'eq-1' } },
        body: { usuario_id: 'u-novo' },
      }))
    })
  })

  it('mostra o erro do servidor ao incluir membro', async () => {
    responder({ equipeDoEbi: [{ usuario_id: 'u-novo', nome: 'Dora', papeis: ['auxiliar'] }] })
    post.mockResolvedValue({
      error: { status: 403, code: 'nao_e_dona_da_equipe', detail: 'Só a dona da equipe edita os membros.' },
    })
    render(<EquipesEscala contexto={contexto} papeis={['coordenadora']} usuario={coordenadora} />)

    fireEvent.click(await screen.findByRole('button', { name: /Dora/i }))

    expect(await screen.findByText('Só a dona da equipe edita os membros.')).toBeInTheDocument()
  })

  it('membro sem vinculo aparece marcado', async () => {
    responder({ detalhe: equipe({ membros: [membro('u-bia', 'Bia'), membro('u-caio', 'Caio', true)] }) })
    render(<EquipesEscala contexto={contexto} papeis={['coordenadora']} usuario={coordenadora} />)

    const linha = (await screen.findByText('Caio')).closest('tr')
    expect(linha).not.toBeNull()
    expect(linha).toHaveTextContent(/sem vínculo/i)
  })

  it('quem nao e dona ve a equipe sem os botoes de escrita', async () => {
    // A chefe enxerga a equipe da Ana, mas nao a edita: so a dona inclui e retira.
    // Ela ja tem a propria equipe, entao tambem nao ve "Criar minha equipe".
    responder({
      equipeDoEbi: [{ usuario_id: 'u-novo', nome: 'Dora', papeis: ['auxiliar'] }],
      coordenadoraDaEquipe: 'u-coord',
      equipes: [
        { id: 'eq-1', coordenadora_id: 'u-coord', coordenadora_nome: 'Ana', quantidade_membros: 2 },
        { id: 'eq-2', coordenadora_id: 'u-chefe', coordenadora_nome: 'Chefe', quantidade_membros: 0 },
      ],
    })
    render(<EquipesEscala contexto={contexto} papeis={['coordenadora_chefe']} usuario={{ ...coordenadora, id: 'u-chefe', nome: 'Chefe', papeis: ['coordenadora_chefe'] }} />)

    // Espera o detalhe (o cabecalho vem antes de qualquer botao de escrita).
    await screen.findByText(/equipe de ana/i)
    expect(screen.queryByRole('button', { name: /Dora/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^retirar$/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /criar minha equipe/i })).not.toBeInTheDocument()
  })
})

// O Radix usa APIs de layout que o jsdom não implementa.
class ResizeObserverFalso {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverFalso as unknown as typeof ResizeObserver
Element.prototype.scrollIntoView = () => {}
Element.prototype.hasPointerCapture = () => false
Element.prototype.setPointerCapture = () => {}
Element.prototype.releasePointerCapture = () => {}

describe('Equipes de escala: continuidade (ADR-0037)', () => {
  const coordenadoras = [
    { usuario_id: 'u-coord', nome: 'Ana', papeis: ['coordenadora'] },
    { usuario_id: 'u-nova', nome: 'Nina', papeis: ['coordenadora'] },
  ]

  async function transferirParaNina() {
    fireEvent.click(await screen.findByRole('button', { name: /^transferir equipe$/i }))
    fireEvent.click(await screen.findByLabelText(/nova coordenadora/i))
    fireEvent.click(await screen.findByRole('option', { name: /nina/i }))
    fireEvent.click(screen.getByRole('button', { name: /^transferir$/i }))
  }

  it('sem as flags do detalhe nao mostra Transferir nem Assumir', async () => {
    post.mockReset()
    responder({ detalhe: equipe({ pode_transferir: false, pode_assumir: false }), equipeDoEbi: coordenadoras })
    render(<EquipesEscala contexto={contexto} papeis={['coordenadora']} usuario={coordenadora} />)

    await screen.findByText('Bia')
    expect(screen.queryByRole('button', { name: /transferir equipe/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /assumir equipe/i })).not.toBeInTheDocument()
  })

  it('pode_transferir mostra o botao e o envio leva coordenadora e motivo', async () => {
    post.mockReset()
    responder({ detalhe: equipe({ pode_transferir: true }), equipeDoEbi: coordenadoras })
    post.mockResolvedValue({
      data: { equipe: equipe({ coordenadora_id: 'u-nova' }), escalas_atualizadas: ['esc-1'], escalas_ignoradas: [] },
    })
    render(<EquipesEscala contexto={contexto} papeis={['coordenadora']} usuario={coordenadora} />)

    await transferirParaNina()

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/equipes/{id}/transfer-owner', expect.objectContaining({
      params: { path: { id: 'eq-1' } },
      body: expect.objectContaining({ coordenadora_id: 'u-nova', motivo: expect.any(String) }),
    }))
  })

  it('409 equipe_existente mantem o dialogo aberto e mostra o problema', async () => {
    post.mockReset()
    responder({ detalhe: equipe({ pode_transferir: true }), equipeDoEbi: coordenadoras })
    post.mockResolvedValue({ error: { status: 409, code: 'equipe_existente', detail: 'Esta coordenadora já conduz uma equipe deste EBI.' } })
    render(<EquipesEscala contexto={contexto} papeis={['coordenadora']} usuario={coordenadora} />)

    await transferirParaNina()

    expect((await screen.findAllByText(/já conduz uma equipe/i)).length).toBeGreaterThan(0)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('escalas ignoradas aparecem num aviso depois de assumir a equipe', async () => {
    post.mockReset()
    responder({
      equipes: [{ id: 'eq-1', coordenadora_id: 'u-outra', coordenadora_nome: 'Outra', quantidade_membros: 2 }],
      detalhe: equipe({ coordenadora_id: 'u-outra', coordenadora_nome: 'Outra', pode_assumir: true }),
      equipeDoEbi: coordenadoras,
    })
    post.mockResolvedValue({
      data: {
        equipe: equipe(),
        escalas_atualizadas: [],
        escalas_ignoradas: [{ escala_id: 'esc-9', motivo: 'membro_ja_escalado' }],
      },
    })
    render(<EquipesEscala contexto={contexto} papeis={['coordenadora']} usuario={coordenadora} />)

    fireEvent.click(await screen.findByRole('button', { name: /^assumir equipe$/i }))
    const dialogo = await screen.findByRole('dialog')
    fireEvent.click(within(dialogo).getByRole('button', { name: /^assumir equipe$/i }))

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/equipes/{id}/transfer-owner', expect.objectContaining({
      body: expect.objectContaining({ coordenadora_id: 'u-coord', motivo: 'outro' }),
    }))
    expect(await screen.findByText(/já é auxiliar na escala/i)).toBeInTheDocument()
  })
})
