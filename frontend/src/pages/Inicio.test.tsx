import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'jest-axe'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const getJson = vi.fn()

vi.mock('../api/client', () => ({
  api: {
    GET: (...args: unknown[]) => getJson(...args),
  },
}))

import { Inicio } from './Inicio'

const usuario = { id: 'u1', nome: 'Carla Souza', email: 'carla@x.com', papeis: ['coordenadora'], mfa_ativo: true }

/** Contadores de pendências todos zerados; o teste sobrescreve os que importam. */
function contadores(extras: Record<string, number> = {}) {
  return {
    escalas_a_aprovar: 0,
    trocas_a_decidir: 0,
    ofertas_a_escolher: 0,
    sessoes_sem_escala: 0,
    confirmacoes_pendentes: 0,
    vagas_abertas_para_mim: 0,
    ...extras,
  }
}

const respostaAlertas = (lista: unknown[]) => ({ data: { data: lista } })
const respostaPendencias = (extras: Record<string, number> = {}) => ({
  data: { data: { inicio: '2026-12-14', fim: '2027-01-13', ...contadores(extras) } },
})

/** Cada rota responde o seu; a tela faz duas chamadas independentes. */
function responder(rotas: { alertas?: unknown; pendencias?: unknown } = {}) {
  getJson.mockImplementation((rota: string) => {
    if (rota === '/ebis/{id}/age-alerts') return Promise.resolve(rotas.alertas ?? respostaAlertas([]))
    if (rota === '/me/schedule-pendencies') return Promise.resolve(rotas.pendencias ?? respostaPendencias())
    return Promise.resolve({ error: { status: 404 } })
  })
}

function renderizar(papel: string, tipo_escopo: 'ebi' | 'igreja' = 'ebi', onSelecionarTela = vi.fn()) {
  render(
    <Inicio
      usuario={usuario}
      escopo={{ papel, tipo_escopo, escopo_id: 'E1' }}
      onSelecionarTela={onSelecionarTela}
    />,
  )
  return onSelecionarTela
}

const chamouAlertas = () => getJson.mock.calls.some(([rota]) => rota === '/ebis/{id}/age-alerts')
const chamadaDeAlertas = () => getJson.mock.calls.find(([rota]) => rota === '/ebis/{id}/age-alerts')

beforeEach(() => getJson.mockReset())

describe('bloco Fazem 12 anos no Início', () => {
  it.each(['coordenadora', 'coordenadora_chefe'])('CT-3 %s ve a lista e vai para a exceção', async (papel) => {
    responder({
      alertas: respostaAlertas([{ participante_id: 'p1', nome: 'Ana Lima', matricula: 'M-1', faz_12_em: '2026-12-10' }]),
    })
    const usuarioEvt = userEvent.setup()

    const onSelecionarTela = renderizar(papel)

    const card = await screen.findByTestId('aniversarios-12')
    expect(await screen.findByText('Ana Lima')).toBeInTheDocument()
    expect(card).toHaveTextContent('10/12/2026')
    const [, opcoes] = chamadaDeAlertas()!
    expect(opcoes.params).toEqual({ path: { id: 'E1' }, query: { finalidade: 'aviso_12_anos' } })

    await usuarioEvt.click(screen.getByRole('button', { name: 'Exceção inclusiva' }))
    expect(onSelecionarTela).toHaveBeenCalledWith('excecao')
  })

  it('CT-3 lista vazia', async () => {
    responder()
    renderizar('coordenadora')
    expect(await screen.findByText('Ninguém faz 12 anos nos próximos 30 dias.')).toBeInTheDocument()
  })

  it.each([
    ['auxiliar', 'ebi'],
    ['coordenadora_chefe', 'igreja'],
  ] as const)('CT-3 %s em escopo %s não vê o bloco', (papel, tipo) => {
    responder()
    renderizar(papel, tipo)
    expect(screen.queryByTestId('aniversarios-12')).not.toBeInTheDocument()
    expect(chamouAlertas()).toBe(false)
  })

  it('CT-4 erro mostra a mensagem e mantém o resto do Início', async () => {
    responder({ alertas: { error: { status: 403 } } })
    renderizar('coordenadora')
    expect(await screen.findByText('Não foi possível carregar os aniversários.')).toBeInTheDocument()
    expect(screen.getByText('Acesso rápido')).toBeInTheDocument()
  })
})

describe('cartão de pendências de escalas no Início', () => {
  it('F7 mostra só os itens maiores que zero, com singular e plural', async () => {
    responder({
      pendencias: respostaPendencias({
        escalas_a_aprovar: 1,
        trocas_a_decidir: 2,
        ofertas_a_escolher: 1,
        sessoes_sem_escala: 2,
        confirmacoes_pendentes: 1,
        vagas_abertas_para_mim: 2,
      }),
    })
    renderizar('coordenadora')

    expect(await screen.findByText('1 escala espera sua aprovação')).toBeInTheDocument()
    expect(screen.getByText('2 pedidos de troca para decidir')).toBeInTheDocument()
    expect(screen.getByText('1 vaga com oferta para você escolher')).toBeInTheDocument()
    expect(screen.getByText('2 sessões sem escala nos próximos 30 dias')).toBeInTheDocument()
    expect(screen.getByText('1 escala espera sua confirmação')).toBeInTheDocument()
    expect(screen.getByText('2 vagas abertas em que você pode se oferecer')).toBeInTheDocument()
    expect(screen.queryByText('Nada pendente nas escalas')).not.toBeInTheDocument()
  })

  it('F7 esconde os itens zerados', async () => {
    responder({ pendencias: respostaPendencias({ confirmacoes_pendentes: 3 }) })
    renderizar('coordenadora')

    expect(await screen.findByText('3 escalas esperam sua confirmação')).toBeInTheDocument()
    expect(screen.queryByText(/esperam sua aprovação/)).not.toBeInTheDocument()
    expect(screen.queryByText(/pedidos de troca/)).not.toBeInTheDocument()
    expect(screen.queryByText(/vagas com oferta/)).not.toBeInTheDocument()
  })

  it('F8 cada item leva para a tela da escala', async () => {
    responder({
      pendencias: respostaPendencias({ escalas_a_aprovar: 1, vagas_abertas_para_mim: 1 }),
    })
    const usuarioEvt = userEvent.setup()
    const onSelecionarTela = renderizar('coordenadora')

    await usuarioEvt.click(await screen.findByRole('button', { name: '1 escala espera sua aprovação' }))
    expect(onSelecionarTela).toHaveBeenCalledWith('escalas')

    await usuarioEvt.click(screen.getByRole('button', { name: '1 vaga aberta em que você pode se oferecer' }))
    expect(onSelecionarTela).toHaveBeenCalledWith('minhas-escalas')
  })

  it('F9 sem pendências mostra o aviso', async () => {
    responder()
    renderizar('coordenadora')
    expect(await screen.findByText('Nada pendente nas escalas')).toBeInTheDocument()
  })

  it('F9 sem pendências mostra o estado vazio "tudo em dia"', async () => {
    responder()
    renderizar('coordenadora')
    expect(await screen.findByText('Tudo em dia')).toBeInTheDocument()
    expect(screen.getByText('Nada espera por você nas escalas deste contexto.')).toBeInTheDocument()
    expect(screen.getByText('Nada pendente nas escalas')).toBeInTheDocument()
  })

  it('F9 enquanto carrega mostra esqueleto com a forma do conteúdo', async () => {
    let liberar: (() => void) | undefined
    const pendente = new Promise((resolver) => {
      liberar = () => resolver(respostaPendencias())
    })
    getJson.mockImplementation((rota: string) => {
      if (rota === '/ebis/{id}/age-alerts') return Promise.resolve(respostaAlertas([]))
      return pendente
    })
    renderizar('coordenadora')

    // Esqueletos com a forma do conteúdo: os KPIs e a lista de próximos passos.
    expect((await screen.findAllByRole('status')).length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Próximos passos')).toBeInTheDocument()

    liberar?.()
    expect(await screen.findByTestId('pendencias-escala')).toBeInTheDocument()
  })

  it('F10 falha na chamada não bloqueia o Início', async () => {
    responder({ pendencias: { error: { status: 500, detail: 'erro' } } })
    renderizar('coordenadora')

    expect(await screen.findByText('Ninguém faz 12 anos nos próximos 30 dias.')).toBeInTheDocument()
    expect(screen.getByText('Acesso rápido')).toBeInTheDocument()
    expect(screen.queryByTestId('pendencias-escala')).not.toBeInTheDocument()
  })

  it('não tem violações de acessibilidade no Início (passo 7.4)', async () => {
    responder({ pendencias: respostaPendencias({ escalas_a_aprovar: 1, vagas_abertas_para_mim: 2 }) })
    const { container } = render(
      <Inicio
        usuario={usuario}
        escopo={{ papel: 'coordenadora', tipo_escopo: 'ebi', escopo_id: 'E1' }}
        onSelecionarTela={vi.fn()}
      />,
    )

    await screen.findByText('Acesso rápido')
    expect(await axe(container)).toHaveNoViolations()
  })

  it('F11 formato inesperado não lança e esconde o cartão', async () => {
    // A rota de pendências devolve o formato de age-alerts.
    responder({
      pendencias: respostaAlertas([
        { participante_id: 'p1', nome: 'Ana Lima', matricula: 'M-1', faz_12_em: '2026-12-10' },
      ]),
    })
    renderizar('coordenadora')

    expect(await screen.findByText('Ninguém faz 12 anos nos próximos 30 dias.')).toBeInTheDocument()
    expect(screen.queryByTestId('pendencias-escala')).not.toBeInTheDocument()
  })
})
