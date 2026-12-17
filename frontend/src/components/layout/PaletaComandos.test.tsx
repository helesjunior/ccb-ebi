import { useState } from 'react'

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'jest-axe'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PaletaComandos } from './PaletaComandos'
import type { IdTela } from './ListaNav'

const plataformaOriginal = window.navigator.platform
const fetchOriginal = globalThis.fetch

/**
 * Casca controlada: um botão abre a paleta (para o teste de foco) e expõe os
 * espiões usados nas asserções.
 */
function criarPaleta(
  extras: { papeis?: string[]; abertaInicial?: boolean; telaAtual?: IdTela } = {},
) {
  const onSelecionarTela = vi.fn()
  const onSair = vi.fn()

  function Paleta() {
    const [aberta, setAberta] = useState(extras.abertaInicial ?? false)
    return (
      <>
        <button type="button" onClick={() => setAberta(true)}>
          Abrir busca
        </button>
        <PaletaComandos
          aberta={aberta}
          onAbertaChange={setAberta}
          papeis={extras.papeis ?? ['coordenadora']}
          telaAtual={extras.telaAtual ?? ('inicio' as IdTela)}
          onSelecionarTela={onSelecionarTela}
          onSair={onSair}
        />
      </>
    )
  }

  return { Paleta, onSelecionarTela, onSair }
}

function atalho(teclas: { ctrlKey?: boolean; metaKey?: boolean } = { ctrlKey: true }) {
  const evento = new KeyboardEvent('keydown', {
    key: 'k',
    bubbles: true,
    cancelable: true,
    ...teclas,
  })
  window.dispatchEvent(evento)
  return evento
}

beforeEach(() => {
  localStorage.clear()
  globalThis.fetch = vi.fn() as unknown as typeof fetch
})

afterEach(() => {
  Object.defineProperty(window.navigator, 'platform', {
    value: plataformaOriginal,
    configurable: true,
  })
  globalThis.fetch = fetchOriginal
})

describe('PaletaComandos', () => {
  it('abre com Ctrl+K, consome o atalho e lista as telas do papel (T13)', async () => {
    const { Paleta } = criarPaleta()
    render(<Paleta />)

    const evento = atalho()
    expect(evento.defaultPrevented).toBe(true)

    const dialogo = await screen.findByRole('dialog')
    expect(dialogo).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Sessões/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Minhas escalas/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Tema claro/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Sair/ })).toBeInTheDocument()

    // `presenca` não tem item de menu: não entra na paleta.
    expect(screen.queryByText('Presença')).toBeNull()
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('também abre com ⌘K no macOS', async () => {
    const { Paleta } = criarPaleta()
    render(<Paleta />)

    atalho({ metaKey: true })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('digitar filtra a lista e Enter navega para a tela escolhida (T13)', async () => {
    const { Paleta, onSelecionarTela } = criarPaleta()
    render(<Paleta />)

    atalho()
    const busca = await screen.findByPlaceholderText('Buscar tela ou ação…')
    const total = screen.getAllByRole('option').length

    await userEvent.type(busca, 'Sessões')

    // A lista encolhe e "Sessões" fica selecionada: o Enter do cmdk aciona o
    // item com `aria-selected="true"`.
    expect(screen.getAllByRole('option').length).toBeLessThan(total)
    const sessoes = screen.getByRole('option', { name: /Sessões/ })
    expect(sessoes).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('option', { name: /Tema claro/ })).toBeNull()

    await userEvent.keyboard('{Enter}')

    expect(onSelecionarTela).toHaveBeenCalledWith('sessoes')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('sem resultado, mostra "Nada encontrado."', async () => {
    const { Paleta } = criarPaleta()
    render(<Paleta />)

    atalho()
    const busca = await screen.findByPlaceholderText('Buscar tela ou ação…')
    await userEvent.type(busca, 'zzzz')

    expect(screen.getByText('Nada encontrado.')).toBeInTheDocument()
  })

  it('Esc fecha e devolve o foco ao gatilho (T13)', async () => {
    const { Paleta } = criarPaleta()
    render(<Paleta />)

    const gatilho = screen.getByRole('button', { name: 'Abrir busca' })
    await userEvent.click(gatilho)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(gatilho).toHaveFocus())
  })

  it('escolher um tema aplica a preferência e fecha a paleta', async () => {
    const { Paleta } = criarPaleta()
    render(<Paleta />)

    atalho()
    await userEvent.click(await screen.findByRole('option', { name: /Tema escuro/ }))

    expect(localStorage.getItem('ebi.tema')).toBe('dark')
    expect(document.documentElement).toHaveClass('dark')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('"Sair" chama o callback da casca (T13)', async () => {
    const { Paleta, onSair } = criarPaleta()
    render(<Paleta />)

    atalho()
    await userEvent.click(await screen.findByRole('option', { name: /Sair/ }))

    expect(onSair).toHaveBeenCalledTimes(1)
  })

  it('não abre nem consome o atalho com outro diálogo aberto (T13b)', () => {
    const { Paleta } = criarPaleta()
    render(
      <>
        <Paleta />
        <div role="dialog" data-state="open" aria-label="Outro diálogo" />
      </>,
    )

    const evento = atalho()

    expect(evento.defaultPrevented).toBe(false)
    expect(screen.queryByRole('option', { name: /Tema claro/ })).toBeNull()
  })

  it('não abre nem consome o atalho com a própria paleta já aberta (T13b)', async () => {
    const { Paleta } = criarPaleta()
    render(<Paleta />)

    atalho()
    await screen.findByRole('dialog')

    const evento = atalho()
    expect(evento.defaultPrevented).toBe(false)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('para o auxiliar, não lista as telas de Administração (T14)', async () => {
    const { Paleta } = criarPaleta({ papeis: ['auxiliar'] })
    render(<Paleta />)

    atalho()
    await screen.findByRole('dialog')

    expect(screen.getByRole('option', { name: /Minhas escalas/ })).toBeInTheDocument()
    for (const nome of ['Auditoria', 'Equipe', 'Relatórios']) {
      expect(screen.queryByText(nome)).toBeNull()
    }
  })

  // Plano do redesign, passo 7.4: a paleta abre em portal, então o axe roda no body.
  it('não tem violações de acessibilidade com a paleta aberta', async () => {
    const { Paleta } = criarPaleta()
    render(<Paleta />)

    atalho()
    await screen.findByRole('dialog')

    expect(await axe(document.body)).toHaveNoViolations()
  })

  it('mostra a dica "⌘ K" no macOS e "Ctrl K" nas demais plataformas (T13b)', async () => {
    Object.defineProperty(window.navigator, 'platform', {
      value: 'MacIntel',
      configurable: true,
    })
    const primeiro = criarPaleta({ abertaInicial: true })
    const { unmount } = render(<primeiro.Paleta />)
    expect(await screen.findByText('⌘ K')).toBeInTheDocument()
    unmount()

    Object.defineProperty(window.navigator, 'platform', {
      value: 'Win32',
      configurable: true,
    })
    const segundo = criarPaleta({ abertaInicial: true })
    render(<segundo.Paleta />)
    expect(await screen.findByText('Ctrl K')).toBeInTheDocument()
  })
})
