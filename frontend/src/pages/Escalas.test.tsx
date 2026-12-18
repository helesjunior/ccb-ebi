import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn()
const post = vi.fn()
const patch = vi.fn()
const del = vi.fn()
const toastSuccess = vi.hoisted(() => vi.fn())

vi.mock('../api/client', () => ({
  api: {
    GET: (...args: unknown[]) => get(...args),
    POST: (...args: unknown[]) => post(...args),
    PATCH: (...args: unknown[]) => patch(...args),
    DELETE: (...args: unknown[]) => del(...args),
  },
}))

vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: vi.fn() } }))

import { Escalas } from './Escalas'
import type { ContextoAtuacao } from '../api/sessao'
import { formatarData } from '../lib/formatos'

const contexto: ContextoAtuacao = { papel: 'coordenadora', tipo_escopo: 'ebi', escopo_id: 'ebi-1' }
const usuario = { id: 'u-coord' }

// O Radix usa APIs de layout que o jsdom não implementa; o seletor de origem
// da cópia só abre nos testes por causa destes apelidos.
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

const resumo = (situacao: string, extras = {}) => ({
  sessao_id: 'ses-1',
  inicio_previsto: '2026-12-05T23:00:00Z',
  fim_previsto: '2026-12-06T01:00:00Z',
  sessao_status: 'prevista',
  escala_id: situacao === 'sem_escala' ? null : 'esc-1',
  situacao,
  confirmados: 0,
  membros: 0,
  ...extras,
})

const detalhe = (extras = {}) => ({
  id: 'esc-1',
  sessao_id: 'ses-1',
  status: 'prevista',
  situacao: 'abaixo_do_minimo',
  estimativa_participantes: 8,
  participantes_por_auxiliar: 4,
  sessao: { inicio_previsto: '2026-12-05T23:00:00Z', fim_previsto: '2026-12-06T01:00:00Z', status: 'prevista' },
  equipe_minima: {
    estimativa: 8,
    participantes_por_auxiliar: 4,
    coordenadoras_necessarias: 1,
    auxiliares_necessarios: 2,
    coordenadoras_escaladas: 1,
    auxiliares_escalados: 0,
    atingida: false,
  },
  membros: [
    { id: 'm-1', usuario_id: 'u-1', nome: 'Ana', funcao: 'coordenadora', status: 'escalado', conflitos: [] },
    {
      id: 'm-2',
      usuario_id: 'u-2',
      nome: 'Bia',
      funcao: 'auxiliar',
      status: 'escalado',
      conflitos: [{ sessao_id: null, inicio: '2026-12-05T23:30:00Z', fim: '2026-12-06T00:30:00Z', igreja_nome: null, ebi_nome: null }],
    },
  ],
  presenca_equipe_pendente: false,
  ...extras,
})

function responderResumo(situacao: string) {
  get.mockImplementation((rota: string) => {
    if (rota === '/me/ebis') return Promise.resolve({ data: { data: [{ id: 'ebi-1', nome: 'EBI Central', igreja_nome: 'Igreja' }] } })
    if (rota === '/ebis/{id}/schedules') return Promise.resolve({ data: { data: [resumo(situacao)] } })
    if (rota === '/schedules/{id}') return Promise.resolve({ data: { escala: detalhe() } })
    if (rota === '/ebis/{id}/equipes') {
      return Promise.resolve({ data: { data: [{ id: 'eq-1', coordenadora_id: 'u-1', coordenadora_nome: 'Ana', quantidade_membros: 2 }] } })
    }
    if (rota === '/equipes/{id}') {
      return Promise.resolve({
        data: {
          data: {
            id: 'eq-1', ebi_id: 'ebi-1', coordenadora_id: 'u-1', coordenadora_nome: 'Ana',
            membros: [
              { usuario_id: 'u-2', nome: 'Bia' },
              { usuario_id: 'u-3', nome: 'Caio', sem_vinculo: true },
            ],
          },
        },
      })
    }
    if (rota === '/ebis/{id}/team') {
      return Promise.resolve({
        data: {
          data: [
            { usuario_id: 'u-1', nome: 'Ana', papeis: ['coordenadora'], equipe_id: 'eq-1' },
            { usuario_id: 'u-2', nome: 'Bia', papeis: ['auxiliar'], equipe_id: 'eq-1' },
            { usuario_id: 'u-3', nome: 'Caio', papeis: ['auxiliar'], equipe_id: 'eq-1', sem_vinculo: true },
          ],
        },
      })
    }
    if (rota === '/schedule-swaps') return Promise.resolve({ data: { data: [] } })
    return Promise.resolve({ error: { status: 404, detail: 'x' } })
  })
}

/** Rotas da tela com um detalhe controlado pelo teste e as trocas informadas. */
function responderDetalhe(escala: Record<string, unknown>, extras: { trocas?: unknown[] } = {}) {
  get.mockImplementation((rota: string) => {
    if (rota === '/me/ebis') return Promise.resolve({ data: { data: [{ id: 'ebi-1', nome: 'EBI Central', igreja_nome: 'Igreja' }] } })
    if (rota === '/ebis/{id}/schedules') return Promise.resolve({ data: { data: [resumo('abaixo_do_minimo')] } })
    if (rota === '/schedules/{id}') return Promise.resolve({ data: { escala } })
    if (rota === '/ebis/{id}/equipes') {
      return Promise.resolve({ data: { data: [{ id: 'eq-1', coordenadora_id: 'u-1', coordenadora_nome: 'Ana', quantidade_membros: 2 }] } })
    }
    if (rota === '/ebis/{id}/team') return Promise.resolve({ data: { data: [] } })
    if (rota === '/schedule-vacancies') return Promise.resolve({ data: { data: [] } })
    if (rota === '/schedule-swaps') return Promise.resolve({ data: { data: extras.trocas ?? [] } })
    return Promise.resolve({ error: { status: 404, detail: 'x' } })
  })
}

/** Candidata a origem da cópia: sessão passada que já tem escala montada. */
const candidata = (escalaId: string, sessaoId: string, inicio: string, extras = {}) => ({
  sessao_id: sessaoId,
  inicio_previsto: inicio,
  fim_previsto: inicio,
  sessao_status: 'encerrada',
  escala_id: escalaId,
  equipe_id: 'eq-1',
  situacao: 'aprovada',
  confirmados: 2,
  membros: 2,
  ...extras,
})

/** Data local no formato do `<input type="date">`, deslocada em dias. */
function dataLocal(dias: number) {
  const data = new Date()
  data.setDate(data.getDate() + dias)
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
}

/** Primeiro dia da janela fixa de candidatas (02-spec 5.5). */
const INICIO_DAS_CANDIDATAS = () => dataLocal(-56)

/** Tela com a sessão de destino sem escala e as candidatas informadas. */
function responderCopia(
  candidatas: unknown[],
  extras: { destinos?: unknown[]; erroCandidatas?: boolean } = {},
) {
  get.mockImplementation((rota: string, pedido?: { params?: { query?: { inicio?: string } } }) => {
    if (rota === '/me/ebis') return Promise.resolve({ data: { data: [{ id: 'ebi-1', nome: 'EBI Central', igreja_nome: 'Igreja' }] } })
    if (rota === '/ebis/{id}/schedules') {
      // Só a busca de candidatas usa a janela fixa; o resto é a lista da tela.
      if (pedido?.params?.query?.inicio === INICIO_DAS_CANDIDATAS()) {
        return Promise.resolve(extras.erroCandidatas
          ? { error: { status: 500, detail: 'Falhou.' } }
          : { data: { data: candidatas } })
      }
      return Promise.resolve({ data: { data: extras.destinos ?? [resumo('sem_escala')] } })
    }
    if (rota === '/ebis/{id}/equipes') {
      return Promise.resolve({ data: { data: [{ id: 'eq-1', coordenadora_id: 'u-coord', coordenadora_nome: 'Ana', quantidade_membros: 2 }] } })
    }
    if (rota === '/ebis/{id}/team') return Promise.resolve({ data: { data: [] } })
    if (rota === '/schedule-vacancies') return Promise.resolve({ data: { data: [] } })
    if (rota === '/schedule-swaps') return Promise.resolve({ data: { data: [] } })
    return Promise.resolve({ error: { status: 404, detail: 'x' } })
  })
}

function chamouCandidatas() {
  return get.mock.calls.some(([rota, pedido]) => rota === '/ebis/{id}/schedules'
    && (pedido as { params?: { query?: { inicio?: string } } } | undefined)?.params?.query?.inicio === INICIO_DAS_CANDIDATAS())
}

/** Abre o seletor do Radix e escolhe a opção pelo texto. */
function escolherNoSelect(rotulo: RegExp, opcao: RegExp) {
  fireEvent.click(screen.getByLabelText(rotulo))
  fireEvent.click(screen.getByRole('option', { name: opcao }))
}

describe('tela de escalas', () => {
  beforeEach(() => {
    get.mockClear()
    post.mockReset()
    del.mockReset()
    toastSuccess.mockReset()
  })

  it('mostra a situacao de cada sessao', async () => {
    responderResumo('sem_escala')
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)
    expect(await screen.findByText('Sem escala')).toBeInTheDocument()
  })

  it('mostra abaixo do minimo e aguardando aprovacao', async () => {
    responderResumo('abaixo_do_minimo')
    const { unmount } = render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)
    expect(await screen.findByText('Abaixo do mínimo')).toBeInTheDocument()
    unmount()

    responderResumo('aguardando_aprovacao')
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)
    expect(await screen.findByText('Aguardando aprovação')).toBeInTheDocument()
  })

  it('Aprovar so aparece para a chefe', async () => {
    responderResumo('aguardando_aprovacao')
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)
    expect(await screen.findByText('Aguardando aprovação')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /detalhe/i }))
    await screen.findByText('Ana')
    expect(screen.queryByRole('button', { name: /^aprovar$/i })).not.toBeInTheDocument()
  })

  it('Aprovar so aparece para a chefe', async () => {
    responderResumo('aguardando_aprovacao')
    post.mockResolvedValue({ ok: true })
    render(<Escalas contexto={contexto} papeis={['coordenadora_chefe']} usuario={usuario} />)
    expect(await screen.findByText('Aguardando aprovação')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /detalhe/i }))
    await screen.findByText('Ana')
    expect(await screen.findByRole('button', { name: /^aprovar$/i })).toBeInTheDocument()
  })

  it('a coordenadora ve o botao de criar a escala numa sessao sem escala', async () => {
    // Reproduz o relato: "entrei em Escalas e nao aparecem botoes" — a
    // coordenadora tem escala.gerenciar e precisa conseguir montar a escala.
    responderResumo('sem_escala')
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)
    fireEvent.click(await screen.findByRole('button', { name: /montar/i }))
    expect(await screen.findByRole('button', { name: /criar escala/i })).toBeInTheDocument()
  })

  it('a chefe aprova pelo detalhe', async () => {
    responderResumo('aguardando_aprovacao')
    post.mockResolvedValue({ data: { escala: detalhe({ status: 'aprovada', situacao: 'aprovada' }) } })
    render(<Escalas contexto={contexto} papeis={['coordenadora_chefe']} usuario={usuario} />)
    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    const aprovar = await screen.findByRole('button', { name: /^aprovar$/i })
    fireEvent.click(aprovar)
    await waitFor(() => expect(post).toHaveBeenCalledWith('/schedules/{id}/approve', expect.anything()))
  })

  it('conflito fora do territorio aparece como outra igreja', async () => {
    responderResumo('abaixo_do_minimo')
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)
    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    expect(await screen.findByText(/outra igreja/i)).toBeInTheDocument()
  })

  // Fixado pela Task 13.
  it('montar pre-seleciona a dona e os membros vigentes da equipe', async () => {
    responderResumo('sem_escala')
    post.mockResolvedValue({ data: { escala: detalhe({ status: 'prevista', situacao: 'em_montagem' }) } })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
    fireEvent.change(await screen.findByLabelText(/estimativa de participantes/i), { target: { value: '8' } })
    fireEvent.click(screen.getByRole('button', { name: /criar escala/i }))

    await waitFor(() => expect(post).toHaveBeenCalled())
    const [, pedido] = post.mock.calls.at(-1) as [string, { body: Record<string, unknown> }]

    expect(pedido.body.equipe_id).toBe('eq-1')
    expect(pedido.body.membros).toEqual([
      { usuario_id: 'u-1', funcao: 'coordenadora' },
      { usuario_id: 'u-2', funcao: 'auxiliar' },
    ])
  })

  it('sem equipe mostra o atalho para criar a equipe', async () => {
    get.mockImplementation((rota: string) => {
      if (rota === '/me/ebis') return Promise.resolve({ data: { data: [{ id: 'ebi-1', nome: 'EBI Central', igreja_nome: 'Igreja' }] } })
      if (rota === '/ebis/{id}/schedules') return Promise.resolve({ data: { data: [resumo('sem_escala')] } })
      if (rota === '/ebis/{id}/equipes') return Promise.resolve({ data: { data: [] } })
      if (rota === '/ebis/{id}/team') return Promise.resolve({ data: { data: [] } })
      if (rota === '/schedule-swaps') return Promise.resolve({ data: { data: [] } })
      return Promise.resolve({ error: { status: 404, detail: 'x' } })
    })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={{ id: 'u-1' }} />)

    fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
    fireEvent.change(await screen.findByLabelText(/estimativa de participantes/i), { target: { value: '8' } })
    fireEvent.click(screen.getByRole('button', { name: /criar escala/i }))

    expect(await screen.findByText(/equipes de escala/i)).toBeInTheDocument()
    expect(post).not.toHaveBeenCalled()
  })

  it('escrita obedece pode_gerir do detalhe', async () => {
    get.mockImplementation((rota: string) => {
      if (rota === '/me/ebis') return Promise.resolve({ data: { data: [{ id: 'ebi-1', nome: 'EBI Central', igreja_nome: 'Igreja' }] } })
      if (rota === '/ebis/{id}/schedules') return Promise.resolve({ data: { data: [resumo('abaixo_do_minimo')] } })
      if (rota === '/schedules/{id}') return Promise.resolve({ data: { escala: detalhe(), pode_gerir: false } })
      if (rota === '/ebis/{id}/team') return Promise.resolve({ data: { data: [] } })
      if (rota === '/schedule-swaps') return Promise.resolve({ data: { data: [] } })
      return Promise.resolve({ error: { status: 404, detail: 'x' } })
    })
    // O papel de leitura abre o detalhe, mas o servidor diz que nao gere.
    render(<Escalas contexto={contexto} papeis={['ministerio_local']} usuario={{ id: 'u-1' }} />)

    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    await screen.findByText('Ana')

    expect(screen.queryByRole('button', { name: /retirar/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /salvar estimativa/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^aprovar$/i })).not.toBeInTheDocument()
  })

  it('dona abre vaga avisando que o texto e visivel a todos os auxiliares do EBI', async () => {
    responderResumo('abaixo_do_minimo')
    get.mockImplementation((rota: string) => {
      if (rota === '/me/ebis') return Promise.resolve({ data: { data: [{ id: 'ebi-1', nome: 'EBI Central', igreja_nome: 'Igreja' }] } })
      if (rota === '/ebis/{id}/schedules') return Promise.resolve({ data: { data: [resumo('abaixo_do_minimo')] } })
      if (rota === '/schedules/{id}') {
        return Promise.resolve({ data: { escala: detalhe({ vagas: [], pode_escolher_oferta: true, equipe: { id: 'eq-1', coordenadora_id: 'u-1', coordenadora_nome: 'Ana' } }) } })
      }
      if (rota === '/ebis/{id}/team') return Promise.resolve({ data: { data: [] } })
      if (rota === '/schedule-vacancies') return Promise.resolve({ data: { data: [] } })
      if (rota === '/schedule-swaps') return Promise.resolve({ data: { data: [] } })
      return Promise.resolve({ error: { status: 404, detail: 'x' } })
    })
    post.mockResolvedValue({ data: { data: { id: 'vg-1', status: 'aberta', tipo: 'acrescimo' } } })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={{ id: 'u-1' }} />)

    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    fireEvent.click(await screen.findByRole('button', { name: /abrir vaga/i }))

    expect(await screen.findByText(/visível a todos os auxiliares do EBI/i)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/observação/i), { target: { value: 'Precisamos de 2 pessoas' } })
    fireEvent.click(screen.getByRole('button', { name: /confirmar vaga/i }))

    await waitFor(() => expect(post).toHaveBeenCalledWith('/schedules/{id}/vacancies', expect.objectContaining({
      params: { path: { id: 'esc-1' } },
      body: { substitui_membro_id: null, observacao: 'Precisamos de 2 pessoas' },
    })))
  })

  it('escolher oferta so aparece com pode_escolher_oferta', async () => {
    const vaga = {
      id: 'vg-1',
      status: 'aberta',
      tipo: 'acrescimo',
      ofertas_pendentes: 2,
      ofertas: [
        { id: 'of-1', usuario_id: 'u-2', nome: 'Bia', status: 'pendente', conflitos: [] },
        { id: 'of-2', usuario_id: 'u-5', nome: 'Dora', status: 'pendente', conflitos: [] },
      ],
    }

    // A chefe supervisa e ve os nomes, mas nao escolhe.
    get.mockImplementation((rota: string) => {
      if (rota === '/me/ebis') return Promise.resolve({ data: { data: [{ id: 'ebi-1', nome: 'EBI Central', igreja_nome: 'Igreja' }] } })
      if (rota === '/ebis/{id}/schedules') return Promise.resolve({ data: { data: [resumo('abaixo_do_minimo')] } })
      if (rota === '/schedules/{id}') return Promise.resolve({ data: { escala: detalhe({ vagas: [vaga], pode_escolher_oferta: false, pode_gerir: true }) } })
      if (rota === '/ebis/{id}/team') return Promise.resolve({ data: { data: [] } })
      if (rota === '/schedule-vacancies') return Promise.resolve({ data: { data: [] } })
      if (rota === '/schedule-swaps') return Promise.resolve({ data: { data: [] } })
      return Promise.resolve({ error: { status: 404, detail: 'x' } })
    })
    const { unmount } = render(<Escalas contexto={contexto} papeis={['coordenadora_chefe']} usuario={{ id: 'u-chefe' }} />)
    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    await screen.findByText('Dora')
    expect(screen.queryByRole('button', { name: /escolher/i })).not.toBeInTheDocument()
    unmount()

    // A dona escolhe.
    get.mockImplementation((rota: string) => {
      if (rota === '/me/ebis') return Promise.resolve({ data: { data: [{ id: 'ebi-1', nome: 'EBI Central', igreja_nome: 'Igreja' }] } })
      if (rota === '/ebis/{id}/schedules') return Promise.resolve({ data: { data: [resumo('abaixo_do_minimo')] } })
      if (rota === '/schedules/{id}') return Promise.resolve({ data: { escala: detalhe({ vagas: [vaga], pode_escolher_oferta: true, pode_gerir: true }) } })
      if (rota === '/ebis/{id}/team') return Promise.resolve({ data: { data: [] } })
      if (rota === '/schedule-vacancies') return Promise.resolve({ data: { data: [] } })
      if (rota === '/schedule-swaps') return Promise.resolve({ data: { data: [] } })
      return Promise.resolve({ error: { status: 404, detail: 'x' } })
    })
    post.mockResolvedValue({ data: { data: { ...vaga, status: 'preenchida' }, membro_id: 'm-9' } })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={{ id: 'u-1' }} />)
    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))

    const escolher = await screen.findAllByRole('button', { name: /^escolher$/i })
    fireEvent.click(escolher.at(-1)!)

    await waitFor(() => expect(post).toHaveBeenCalledWith('/schedule-vacancies/{id}/choose', expect.objectContaining({
      params: { path: { id: 'vg-1' } },
      body: { oferta_id: 'of-2' },
    })))
  })

  it('painel de vagas do EBI lista por data', async () => {
    get.mockImplementation((rota: string) => {
      if (rota === '/me/ebis') return Promise.resolve({ data: { data: [{ id: 'ebi-1', nome: 'EBI Central', igreja_nome: 'Igreja' }] } })
      if (rota === '/ebis/{id}/schedules') return Promise.resolve({ data: { data: [] } })
      if (rota === '/schedule-vacancies') {
        return Promise.resolve({
          data: {
            data: [
              {
                id: 'vg-2', status: 'aberta', tipo: 'substituicao', ebi_nome: 'EBI Central', ofertas_pendentes: 3,
                sessao: { id: 'ses-9', inicio_previsto: '2026-12-20T23:00:00Z', fim_previsto: '2026-12-21T01:00:00Z' },
              },
              {
                id: 'vg-1', status: 'aberta', tipo: 'acrescimo', ebi_nome: 'EBI Central', ofertas_pendentes: 0,
                sessao: { id: 'ses-8', inicio_previsto: '2026-12-06T23:00:00Z', fim_previsto: '2026-12-07T01:00:00Z' },
              },
            ],
          },
        })
      }
      if (rota === '/ebis/{id}/team') return Promise.resolve({ data: { data: [] } })
      return Promise.resolve({ error: { status: 404, detail: 'x' } })
    })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={{ id: 'u-1' }} />)

    expect(await screen.findByText(/vagas do EBI/i)).toBeInTheDocument()

    // O servidor entrega a vaga mais proxima primeiro; a tela preserva a ordem.
    const itens = await screen.findAllByRole('listitem')
    expect(itens.length).toBe(2)
    expect(itens[0]).toHaveTextContent('Substituição')
    expect(itens[1]).toHaveTextContent('Acréscimo')
  })

  it('gerente ve Desfazer escala na sessao prevista', async () => {
    responderDetalhe(detalhe())
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    expect(await screen.findByRole('button', { name: /desfazer escala/i })).toBeInTheDocument()
  })

  it('sem Desfazer em sessao encerrada ou para quem so le', async () => {
    const encerrada = detalhe({ status: 'aprovada', sessao: { ...detalhe().sessao, status: 'encerrada' } })
    responderDetalhe(encerrada)
    const { unmount } = render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)
    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    await screen.findByText('Ana')
    expect(screen.queryByRole('button', { name: /desfazer escala/i })).not.toBeInTheDocument()
    unmount()

    // O papel de leitura nao gere a escala, mesmo na sessao prevista.
    responderDetalhe(detalhe())
    render(<Escalas contexto={contexto} papeis={['ministerio_local']} usuario={usuario} />)
    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    await screen.findByText('Ana')
    expect(screen.queryByRole('button', { name: /desfazer escala/i })).not.toBeInTheDocument()
  })

  it('dialogo de desfazer mostra os impactos da escala', async () => {
    responderDetalhe(
      detalhe({ vagas: [{ id: 'vg-1', status: 'aberta', tipo: 'acrescimo' }] }),
      { trocas: [{ id: 'tr-1', escala_id: 'esc-1', situacao: 'pendente', solicitante_nome: 'Bia' }] },
    )
    render(<Escalas contexto={contexto} papeis={['coordenadora_chefe']} usuario={{ id: 'u-chefe' }} />)

    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    fireEvent.click(await screen.findByRole('button', { name: /desfazer escala/i }))

    expect(await screen.findByText(
      'Isto remove 2 pessoas, 1 troca pendente e 1 vaga aberta desta escala. Não dá para desfazer.',
    )).toBeInTheDocument()
  })

  it('voltar no dialogo nao desfaz a escala', async () => {
    responderDetalhe(detalhe())
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    fireEvent.click(await screen.findByRole('button', { name: /desfazer escala/i }))
    fireEvent.click(await screen.findByRole('button', { name: /voltar/i }))

    await waitFor(() => expect(screen.queryByText(/não dá para desfazer/i)).not.toBeInTheDocument())
    expect(del).not.toHaveBeenCalled()
    expect(screen.getByText('Ana')).toBeInTheDocument()
  })

  it('confirmar desfaz a escala, limpa o detalhe e recarrega a lista', async () => {
    responderDetalhe(detalhe())
    del.mockResolvedValue({ data: undefined })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    fireEvent.click(await screen.findByRole('button', { name: /desfazer escala/i }))
    const dialogo = await screen.findByRole('dialog')
    fireEvent.click(within(dialogo).getByRole('button', { name: /desfazer escala/i }))

    await waitFor(() => expect(del).toHaveBeenCalledTimes(1))
    expect(del).toHaveBeenCalledWith('/schedules/{id}', expect.objectContaining({
      params: { path: { id: 'esc-1' } },
    }))
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Escala desfeita.'))
    // O detalhe some e a sessao volta para a criacao.
    await waitFor(() => expect(screen.queryByText('Ana')).not.toBeInTheDocument())
    expect(await screen.findByRole('button', { name: /criar escala/i })).toBeInTheDocument()
    // A lista do periodo e recarregada depois do desfazer.
    const listas = get.mock.calls.filter(([rota]) => rota === '/ebis/{id}/schedules')
    expect(listas.length).toBeGreaterThanOrEqual(2)
  })

  it('desfazer com conflito mostra o erro e mantem o detalhe', async () => {
    responderDetalhe(detalhe())
    del.mockResolvedValue({ error: { status: 409, detail: 'A sessão já foi encerrada.' } })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
    fireEvent.click(await screen.findByRole('button', { name: /desfazer escala/i }))
    const dialogo = await screen.findByRole('dialog')
    fireEvent.click(within(dialogo).getByRole('button', { name: /desfazer escala/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('A sessão já foi encerrada.')
    expect(screen.getByText('Ana')).toBeInTheDocument()
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it('copia busca candidatas na janela propria, sem a sessao de destino', async () => {
    responderCopia([
      candidata('esc-antiga', 'ses-antiga', '2026-11-01T15:00:00Z'),
      candidata('esc-recente', 'ses-recente', '2026-12-20T15:00:00Z'),
      // A sessão de destino aparece na lista, mas nunca como origem.
      candidata('esc-1', 'ses-1', '2026-12-10T15:00:00Z'),
      { ...resumo('sem_escala'), sessao_id: 'ses-vazia' },
    ])
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
    fireEvent.click(await screen.findByRole('button', { name: /copiar de outra sessão/i }))
    fireEvent.click(screen.getByLabelText(/^copiar de$/i))

    const chamada = get.mock.calls.find(([rota, pedido]) => rota === '/ebis/{id}/schedules'
      && (pedido as { params?: { query?: { inicio?: string } } }).params?.query?.inicio === INICIO_DAS_CANDIDATAS())
    expect(chamada?.[1]).toEqual(expect.objectContaining({
      params: { path: { id: 'ebi-1' }, query: { inicio: INICIO_DAS_CANDIDATAS(), fim: dataLocal(30) } },
    }))

    // Da mais recente para a mais antiga, sem a sessão de destino nem a vazia.
    const opcoes = await screen.findAllByRole('option')
    expect(opcoes).toHaveLength(2)
    expect(opcoes[0]).toHaveTextContent(formatarData('2026-12-20T15:00:00Z'))
    expect(opcoes[1]).toHaveTextContent(formatarData('2026-11-01T15:00:00Z'))
  })

  it('sem candidata, sem gestao ou com falha nao mostra o botao de copiar', async () => {
    // Nenhuma candidata na janela.
    responderCopia([])
    const vazio = render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)
    fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
    await waitFor(() => expect(chamouCandidatas()).toBe(true))
    expect(screen.queryByRole('button', { name: /copiar de outra sessão/i })).not.toBeInTheDocument()
    vazio.unmount()

    // Quem só lê a escala não monta nem copia.
    get.mockClear()
    responderCopia([candidata('esc-antiga', 'ses-antiga', '2026-12-01T15:00:00Z')])
    const leitura = render(<Escalas contexto={contexto} papeis={['ministerio_local']} usuario={usuario} />)
    fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
    expect(screen.queryByRole('button', { name: /copiar de outra sessão/i })).not.toBeInTheDocument()
    expect(chamouCandidatas()).toBe(false)
    leitura.unmount()

    // Falha na busca: o botão some e a montagem continua na tela.
    get.mockClear()
    responderCopia([], { erroCandidatas: true })
    const falha = render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)
    fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
    await waitFor(() => expect(chamouCandidatas()).toBe(true))
    expect(await screen.findByRole('button', { name: /criar escala/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /copiar de outra sessão/i })).not.toBeInTheDocument()
    falha.unmount()

    // A coordenadora só copia das escalas da própria equipe.
    get.mockClear()
    responderCopia([candidata('esc-outra', 'ses-outra', '2026-12-01T15:00:00Z', { equipe_id: 'eq-2' })])
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)
    fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
    await waitFor(() => expect(chamouCandidatas()).toBe(true))
    expect(screen.queryByRole('button', { name: /copiar de outra sessão/i })).not.toBeInTheDocument()
  })

  it('confirmar copia a escala, abre a nova e recarrega a lista', async () => {
    responderCopia([candidata('esc-antiga', 'ses-antiga', '2026-12-01T15:00:00Z')])
    post.mockResolvedValue({ data: { escala: detalhe({ id: 'esc-copiada' }), ignorados: [] } })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
    fireEvent.click(await screen.findByRole('button', { name: /copiar de outra sessão/i }))
    escolherNoSelect(/^copiar de$/i, new RegExp(formatarData('2026-12-01T15:00:00Z')))
    fireEvent.click(screen.getByRole('button', { name: /^copiar escala$/i }))

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/schedules/{id}/copy', expect.objectContaining({
      params: { path: { id: 'esc-antiga' } },
      body: { sessao_id: 'ses-1' },
    }))
    // A escala nova fica aberta e a lista do período é recarregada.
    expect(await screen.findByText('Ana')).toBeInTheDocument()
    await waitFor(() => {
      const listas = get.mock.calls.filter(([rota, pedido]) => rota === '/ebis/{id}/schedules'
        && (pedido as { params?: { query?: { inicio?: string } } }).params?.query?.inicio === dataLocal(0))
      expect(listas.length).toBeGreaterThanOrEqual(2)
    })
    expect(toastSuccess).toHaveBeenCalledWith('Escala copiada.')
  })

  it('copia avisa quantas pessoas ficaram de fora, sem nomes', async () => {
    responderCopia([candidata('esc-antiga', 'ses-antiga', '2026-12-01T15:00:00Z')])
    post.mockResolvedValue({
      data: {
        escala: detalhe({ id: 'esc-copiada' }),
        ignorados: [
          { usuario_id: 'u-2', motivo: 'membro_inelegivel' },
          { usuario_id: 'u-3', motivo: 'membro_inelegivel' },
        ],
      },
    })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
    fireEvent.click(await screen.findByRole('button', { name: /copiar de outra sessão/i }))
    escolherNoSelect(/^copiar de$/i, new RegExp(formatarData('2026-12-01T15:00:00Z')))
    fireEvent.click(screen.getByRole('button', { name: /^copiar escala$/i }))

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(
      'Escala copiada. 2 pessoas não foram copiadas porque já não estão elegíveis.',
    ))
    // O aviso conta as pessoas; não cita quem ficou de fora.
    expect(toastSuccess.mock.calls.flat().join(' ')).not.toContain('Bia')
  })

  it('copia com conflito mostra o erro do problema e mantem a montagem', async () => {
    responderCopia([candidata('esc-antiga', 'ses-antiga', '2026-12-01T15:00:00Z')])
    post.mockResolvedValue({ error: { status: 409, detail: 'A sessão de destino já tem escala.' } })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
    fireEvent.click(await screen.findByRole('button', { name: /copiar de outra sessão/i }))
    escolherNoSelect(/^copiar de$/i, new RegExp(formatarData('2026-12-01T15:00:00Z')))
    fireEvent.click(screen.getByRole('button', { name: /^copiar escala$/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('A sessão de destino já tem escala.')
    expect(screen.getByRole('button', { name: /criar escala/i })).toBeInTheDocument()
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it('chefe e adm_igreja copiam de escalas de qualquer equipe', async () => {
    for (const papel of ['coordenadora_chefe', 'adm_igreja']) {
      get.mockClear()
      responderCopia([
        candidata('esc-a', 'ses-a', '2026-12-01T15:00:00Z', { equipe_id: 'eq-1' }),
        candidata('esc-b', 'ses-b', '2026-11-20T15:00:00Z', { equipe_id: 'eq-2' }),
      ])
      const { unmount } = render(
        <Escalas
          contexto={{ papel, tipo_escopo: 'ebi', escopo_id: 'ebi-1' }}
          papeis={[papel]}
          usuario={{ id: 'u-chefe' }}
        />,
      )
      fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
      fireEvent.click(await screen.findByRole('button', { name: /copiar de outra sessão/i }))
      fireEvent.click(screen.getByLabelText(/^copiar de$/i))
      expect(await screen.findAllByRole('option')).toHaveLength(2)
      unmount()
    }
  })

  it('o periodo visivel da lista nao limita as candidatas', async () => {
    responderCopia([
      candidata('esc-passada', 'ses-passada', '2026-11-01T15:00:00Z'),
      candidata('esc-futura', 'ses-futura', '2026-12-20T15:00:00Z'),
    ])
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    // A lista passa a começar daqui a dez dias; a cópia continua vendo o passado.
    fireEvent.change(await screen.findByLabelText(/^de$/i), { target: { value: dataLocal(10) } })
    fireEvent.click(await screen.findByRole('button', { name: /^montar$/i }))
    fireEvent.click(await screen.findByRole('button', { name: /copiar de outra sessão/i }))
    fireEvent.click(screen.getByLabelText(/^copiar de$/i))

    expect(await screen.findAllByRole('option')).toHaveLength(2)
    expect(chamouCandidatas()).toBe(true)
  })
})

describe('tela de escalas: continuidade (ADR-0037)', () => {
  beforeEach(() => {
    get.mockClear()
    post.mockReset()
    toastSuccess.mockReset()
  })

  /** Detalhe controlado, com a Nina como coordenadora vigente do EBI. */
  function responderConducao(escala: Record<string, unknown>) {
    responderDetalhe(escala)
    const base = get.getMockImplementation()!
    get.mockImplementation((rota: string, ...resto: unknown[]) => {
      if (rota === '/ebis/{id}/team') {
        return Promise.resolve({
          data: {
            data: [
              { usuario_id: 'u-1', nome: 'Ana', papeis: ['coordenadora'] },
              { usuario_id: 'u-nova', nome: 'Nina', papeis: ['coordenadora'] },
            ],
          },
        })
      }
      return base(rota, ...resto)
    })
  }

  async function abrirDetalhe() {
    fireEvent.click(await screen.findByRole('button', { name: /detalhe/i }))
  }

  it('mostra a coluna Dona com o nome da dona da escala', async () => {
    responderResumo('abaixo_do_minimo')
    const base = get.getMockImplementation()!
    get.mockImplementation((rota: string, ...resto: unknown[]) => {
      if (rota === '/ebis/{id}/schedules') {
        return Promise.resolve({ data: { data: [resumo('abaixo_do_minimo', { dona_id: 'u-1', dona_nome: 'Dona Zeta' })] } })
      }
      return base(rota, ...resto)
    })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    expect(await screen.findByText('Dona Zeta')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /^dona$/i })).toBeInTheDocument()
  })

  it('sem as flags nao mostra Passar nem Assumir a conducao', async () => {
    responderConducao(detalhe({ pode_transferir_conducao: false, pode_assumir_conducao: false }))
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    await abrirDetalhe()
    await screen.findByText('Ana')
    expect(screen.queryByRole('button', { name: /passar a condução/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /assumir a condução/i })).not.toBeInTheDocument()
  })

  it('pode_transferir_conducao abre o dialogo e envia coordenadora e motivo', async () => {
    responderConducao(detalhe({ dona_id: 'u-1', pode_transferir_conducao: true }))
    post.mockResolvedValue({ data: { escala: detalhe({ dona_id: 'u-nova' }) } })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    await abrirDetalhe()
    fireEvent.click(await screen.findByRole('button', { name: /passar a condução/i }))
    fireEvent.click(await screen.findByLabelText(/nova coordenadora/i))
    fireEvent.click(await screen.findByRole('option', { name: /nina/i }))
    fireEvent.click(screen.getByRole('button', { name: /^transferir$/i }))

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/schedules/{id}/transfer-owner', expect.objectContaining({
      params: { path: { id: 'esc-1' } },
      body: expect.objectContaining({ coordenadora_id: 'u-nova', motivo: expect.any(String) }),
    }))
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Condução transferida.'))
  })

  it('422 do servidor mantem o dialogo aberto e mostra o problema', async () => {
    responderConducao(detalhe({ dona_id: 'u-1', pode_transferir_conducao: true }))
    post.mockResolvedValue({ error: { status: 422, code: 'membro_ja_escalado', detail: 'Esta pessoa já está na escala desta sessão como auxiliar.' } })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    await abrirDetalhe()
    fireEvent.click(await screen.findByRole('button', { name: /passar a condução/i }))
    fireEvent.click(await screen.findByLabelText(/nova coordenadora/i))
    fireEvent.click(await screen.findByRole('option', { name: /nina/i }))
    fireEvent.click(screen.getByRole('button', { name: /^transferir$/i }))

    expect((await screen.findAllByText(/já está na escala desta sessão/i)).length).toBeGreaterThan(0)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it('pode_assumir_conducao confirma e envia o proprio id com motivo outro', async () => {
    responderConducao(detalhe({ dona_id: 'u-1', pode_assumir_conducao: true }))
    post.mockResolvedValue({ data: { escala: detalhe({ dona_id: 'u-coord' }) } })
    render(<Escalas contexto={contexto} papeis={['coordenadora']} usuario={usuario} />)

    await abrirDetalhe()
    fireEvent.click(await screen.findByRole('button', { name: /^assumir a condução$/i }))
    const dialogo = await screen.findByRole('dialog')
    fireEvent.click(within(dialogo).getByRole('button', { name: /^assumir a condução$/i }))

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenCalledWith('/schedules/{id}/transfer-owner', expect.objectContaining({
      body: expect.objectContaining({ coordenadora_id: 'u-coord', motivo: 'outro' }),
    }))
  })
})
