import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'jest-axe'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ContextoAtuacao, Usuario } from '@/api/sessao'

import { AppShell } from './AppShell'
import type { IdTela } from './ListaNav'

const usuario: Usuario = {
  id: 'u-1',
  nome: 'Carla Souza',
  email: 'carla@ebi.test',
  papeis: ['coordenadora'],
  mfa_ativo: true,
}

const contexto: ContextoAtuacao = {
  papel: 'coordenadora',
  tipo_escopo: 'ebi',
  escopo_id: 'ebi-1',
}

/** Segundo contexto, para conferir a chave enviada a `onTrocarEscopo`. */
const contextoAuxiliar: ContextoAtuacao = {
  papel: 'auxiliar',
  tipo_escopo: 'ebi',
  escopo_id: 'ebi-2',
}

const matchMediaOriginal = window.matchMedia
const plataformaOriginal = window.navigator.platform

/**
 * O jsdom implementa `matchMedia` e, no viewport padrão (1024x768), responde
 * `(min-width: 1024px)` como verdadeiro. Para exercitar cada ramo de forma
 * determinística o teste fixa a resposta — mesmo padrão de
 * `TabelaResponsiva.test.tsx`. O padrão aqui é o ramo da gaveta (< 1024 px),
 * como no plano; os testes do rodapé da barra pedem `simularDesktop(true)`.
 */
function simularDesktop(desktop: boolean) {
  window.matchMedia = ((consulta: string) => ({
    matches: desktop,
    media: consulta,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

function definirPlataforma(plataforma: string) {
  Object.defineProperty(window.navigator, 'platform', {
    value: plataforma,
    configurable: true,
  })
}

interface Extras {
  titulo?: string
  tela?: IdTela
  escopos?: ContextoAtuacao[]
  escopo?: ContextoAtuacao | null
}

/** Props que o `App.tsx` passa; o conteúdo é uma tela qualquer. */
function criarProps(extras: Extras = {}) {
  return {
    titulo: extras.titulo ?? 'Início',
    tela: extras.tela ?? ('inicio' as IdTela),
    usuario,
    escopos: extras.escopos ?? [contexto],
    escopo: extras.escopo === undefined ? contexto : extras.escopo,
    onSelecionarTela: vi.fn(),
    onTrocarEscopo: vi.fn(),
    onIrPerfil: vi.fn(),
    onSair: vi.fn(),
  }
}

function renderizar(extras: Extras = {}) {
  const props = criarProps(extras)
  const resultado = render(
    <AppShell {...props}>
      <p>Conteúdo da tela</p>
    </AppShell>,
  )
  return { ...resultado, props }
}

/**
 * O gatilho do grupo "Participantes" e o item "Participantes" têm o mesmo nome
 * acessível; o gatilho é o único com `aria-expanded` (padrão Radix Collapsible).
 */
function gatilhoDoGrupo(rotulo: string) {
  const nav = screen.getByRole('navigation', { name: 'Navegação principal' })
  const gatilho = within(nav)
    .getAllByRole('button', { name: rotulo })
    .find((botao) => botao.hasAttribute('aria-expanded'))
  if (!gatilho) throw new Error(`gatilho do grupo "${rotulo}" não encontrado`)
  return gatilho
}

beforeEach(() => {
  // O jsdom não rola a janela; o `AppShell` chama `window.scrollTo` ao trocar de tela.
  window.scrollTo = vi.fn()
  // O estado da navegação persiste em `ebi.nav`; cada teste começa do zero.
  localStorage.clear()
  simularDesktop(false)
})

afterEach(() => {
  window.matchMedia = matchMediaOriginal
  definirPlataforma(plataformaOriginal)
  vi.restoreAllMocks()
})

describe('AppShell', () => {
  it('oferece o link "Pular para o conteúdo" apontando para a main', () => {
    renderizar()

    const pular = screen.getByRole('link', { name: 'Pular para o conteúdo' })
    expect(pular).toHaveAttribute('href', '#conteudo')

    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('id', 'conteudo')
    expect(main).toHaveTextContent('Conteúdo da tela')
  })

  it('leva o foco ao título quando a tela muda, mas não no primeiro render', () => {
    const { rerender, props } = renderizar({ tela: 'inicio' })

    const titulo = screen.getByRole('heading', { level: 1 })
    expect(titulo).toHaveTextContent('Início')
    expect(titulo).not.toHaveFocus()

    rerender(
      <AppShell {...props} titulo="Sessões" tela="sessoes">
        <p>Conteúdo da tela</p>
      </AppShell>,
    )

    const novoTitulo = screen.getByRole('heading', { level: 1 })
    expect(novoTitulo).toHaveTextContent('Sessões')
    expect(novoTitulo).toHaveFocus()
  })

  it('escolher uma tela na paleta deixa o foco no título, não no botão de busca (S1)', async () => {
    const { rerender, props } = renderizar({ tela: 'inicio' })

    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }))
    const campo = await screen.findByPlaceholderText('Buscar tela ou ação…')
    await userEvent.type(campo, 'Sessões')
    await userEvent.keyboard('{Enter}')

    expect(props.onSelecionarTela).toHaveBeenCalledWith('sessoes')

    rerender(
      <AppShell {...props} titulo="Sessões" tela="sessoes">
        <p>Conteúdo da tela</p>
      </AppShell>,
    )

    // A casca foca o título na troca de tela; o `onCloseAutoFocus` da paleta não
    // pode devolver o foco ao botão que a abriu.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Buscar' })).not.toHaveFocus()
  })

  it('escolher na paleta a tela que já está ativa não deixa o foco no body (S1 residual)', async () => {
    renderizar({ tela: 'inicio' })

    const busca = screen.getByRole('button', { name: 'Buscar' })
    await userEvent.click(busca)
    const campo = await screen.findByPlaceholderText('Buscar tela ou ação…')
    await userEvent.type(campo, 'Início')
    await userEvent.keyboard('{Enter}')

    // Sem troca de tela o `useEffect([tela])` da casca não roda; o foco deve
    // voltar ao gatilho que abriu a paleta, nunca cair no `body`.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).not.toBe(document.body)
    expect(busca).toHaveFocus()
  })

  it('Ctrl+K sem foco anterior e a tela ativa não deixa o foco no body (B-nova-2)', async () => {
    renderizar({ tela: 'inicio' })

    // Página recém-carregada, nada clicado: o `activeElement` é o `body` e não
    // há origem para onde devolver o foco ao fechar a paleta.
    expect(document.activeElement).toBe(document.body)

    await userEvent.keyboard('{Control>}k{/Control}')
    const campo = await screen.findByPlaceholderText('Buscar tela ou ação…')
    await userEvent.type(campo, 'Início')
    await userEvent.keyboard('{Enter}')

    // Sem troca de tela o `useEffect([tela])` não roda; o foco tem de cair no
    // destino reserva (o título), nunca no `body` (WCAG 2.4.3).
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).not.toBe(document.body)
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('mantém o título do documento no formato "tela · EBI"', () => {
    const { rerender, props } = renderizar({ titulo: 'Início' })
    expect(document.title).toBe('Início · EBI')

    rerender(
      <AppShell {...props} titulo="Sessões" tela="sessoes">
        <p>Conteúdo da tela</p>
      </AppShell>,
    )
    expect(document.title).toBe('Sessões · EBI')
  })

  it('marca o item da tela atual com aria-current="page", e só ele', async () => {
    renderizar({ tela: 'inicio' })

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' })
    expect(within(nav).getByRole('button', { name: 'Início' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    // O grupo "Sessões e escalas" começa fechado (`tela='inicio'`): abre antes.
    await userEvent.click(gatilhoDoGrupo('Sessões e escalas'))
    expect(within(nav).getByRole('button', { name: 'Sessões' })).not.toHaveAttribute(
      'aria-current',
    )
    expect(screen.getAllByRole('button', { current: 'page' })).toHaveLength(1)
  })

  it('chama onSelecionarTela ao clicar num item da navegação', async () => {
    const { props } = renderizar({ tela: 'inicio' })
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' })

    await userEvent.click(gatilhoDoGrupo('Sessões e escalas'))
    await userEvent.click(within(nav).getByRole('button', { name: 'Sessões' }))

    expect(props.onSelecionarTela).toHaveBeenCalledWith('sessoes')
  })

  it('mantém "Sair" dentro do menu do usuário, fora da navegação principal', async () => {
    const { props } = renderizar({ tela: 'inicio' })

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' })
    expect(within(nav).queryByText('Sair')).toBeNull()

    // Abaixo de 1024 px o gatilho do menu é o avatar do cabeçalho, com o nome
    // da pessoa no `aria-label` (resolução P2).
    await userEvent.click(screen.getByRole('button', { name: /Carla Souza/ }))

    const menu = await screen.findByRole('menu')
    const sair = within(menu).getByRole('menuitem', { name: /Sair/ })
    expect(within(nav).queryByText('Sair')).toBeNull()

    // "Sair" vem precedido de um separador próprio e com variante destrutiva
    // (review-2, observação 1).
    expect(sair.previousElementSibling).toHaveAttribute('role', 'separator')
    expect(sair).toHaveAttribute('data-variant', 'destructive')

    await userEvent.click(sair)
    expect(props.onSair).toHaveBeenCalledTimes(1)
  })

  it('recolhe e abre os grupos, persistindo o estado em ebi.nav', async () => {
    const { unmount } = renderizar({ tela: 'inicio' })

    const participantes = gatilhoDoGrupo('Participantes')
    expect(participantes).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(participantes)
    expect(gatilhoDoGrupo('Participantes')).toHaveAttribute('aria-expanded', 'true')
    expect(JSON.parse(localStorage.getItem('ebi.nav') ?? '{}').grupos.Participantes).toBe(true)

    // Remontar a casca lê a preferência gravada.
    unmount()
    renderizar({ tela: 'inicio' })
    expect(gatilhoDoGrupo('Participantes')).toHaveAttribute('aria-expanded', 'true')
    expect(gatilhoDoGrupo('Administração')).toHaveAttribute('aria-expanded', 'false')
  })

  it('mantém o grupo da tela ativa aberto mesmo com o ebi.nav fechado', () => {
    localStorage.setItem(
      'ebi.nav',
      JSON.stringify({ recolhida: false, grupos: { Participantes: false } }),
    )

    const { rerender, props } = renderizar({ titulo: 'Participantes', tela: 'participantes' })

    expect(gatilhoDoGrupo('Participantes')).toHaveAttribute('aria-expanded', 'true')
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' })
    expect(
      within(nav).getByRole('button', { name: 'Participantes', current: 'page' }),
    ).toBeInTheDocument()

    // Ao trocar para outra tela, o grupo não ativo volta a seguir o ebi.nav.
    rerender(
      <AppShell {...props} titulo="Sessões" tela="sessoes">
        <p>Conteúdo da tela</p>
      </AppShell>,
    )
    expect(gatilhoDoGrupo('Sessões e escalas')).toHaveAttribute('aria-expanded', 'true')
    expect(gatilhoDoGrupo('Participantes')).toHaveAttribute('aria-expanded', 'false')
  })

  it('mantém o conteúdo de grupo fechado fora da árvore de acessibilidade', async () => {
    renderizar({ tela: 'inicio' })
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' })

    // Fechado: o item não é encontrado por papel/nome, e o contêiner fica
    // `inert` + `aria-hidden` (resolução S-a do review-v2-2).
    expect(within(nav).queryByRole('button', { name: 'Sessões' })).toBeNull()
    const conteudos = nav.querySelectorAll('[data-slot="grupo-nav-conteudo"]')
    expect(conteudos).toHaveLength(3)
    for (const conteudo of conteudos) {
      expect(conteudo).toHaveAttribute('aria-hidden', 'true')
      expect(conteudo).toHaveAttribute('inert')
    }

    await userEvent.click(gatilhoDoGrupo('Administração'))
    const vinculos = within(nav).getByRole('button', { name: 'Vínculos' })
    const conteudoAberto = vinculos.closest('[data-slot="grupo-nav-conteudo"]')
    expect(conteudoAberto).not.toHaveAttribute('aria-hidden')
    expect(conteudoAberto).not.toHaveAttribute('inert')
  })

  it('usa o padrão de navegação quando o localStorage falha', () => {
    simularDesktop(true)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('armazenamento bloqueado')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('armazenamento bloqueado')
    })

    renderizar({ tela: 'inicio' })

    expect(gatilhoDoGrupo('Sessões e escalas')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: 'Recolher menu' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('no trilho, esconde o rótulo visível e mantém o nome acessível com dica', async () => {
    simularDesktop(true)
    renderizar({ tela: 'inicio' })

    const barra = screen.getByRole('complementary', { name: 'Menu lateral' })
    await userEvent.click(gatilhoDoGrupo('Sessões e escalas'))
    const antes = within(barra).getByRole('button', { name: 'Sessões' })
    expect(within(antes).getByText('Sessões')).not.toHaveClass('sr-only')

    await userEvent.click(within(barra).getByRole('button', { name: 'Recolher menu' }))

    const barraRecolhida = screen.getByRole('complementary', { name: 'Menu lateral' })
    expect(barraRecolhida).toHaveAttribute('data-recolhida')
    expect(
      within(barraRecolhida).getByRole('button', { name: 'Expandir menu' }),
    ).toHaveAttribute('aria-expanded', 'false')

    // O nome acessível continua o mesmo; o texto visível vira `sr-only`.
    const noTrilho = within(barraRecolhida).getByRole('button', { name: 'Sessões' })
    expect(within(noTrilho).getByText('Sessões')).toHaveClass('sr-only')

    noTrilho.focus()
    await waitFor(
      () => expect(screen.getByRole('tooltip')).toHaveTextContent('Sessões'),
      { timeout: 4000 },
    )
  })

  it('abre a gaveta, navega e devolve o foco ao botão do menu', async () => {
    const { props } = renderizar({ tela: 'inicio' })

    const gatilho = screen.getByRole('button', { name: 'Abrir menu de navegação' })
    await userEvent.click(gatilho)

    const gaveta = await screen.findByRole('dialog')
    expect(
      within(gaveta).getByRole('navigation', { name: 'Navegação principal' }),
    ).toBeInTheDocument()
    // Na gaveta o alvo é de 44 px em qualquer largura abaixo de 1024 px.
    expect(within(gaveta).getByRole('button', { name: 'Início' })).toHaveClass(
      'h-11',
      'md:h-11',
    )
    await waitFor(() => expect(gaveta).toContainElement(document.activeElement as HTMLElement))

    // `Esc` fecha a gaveta e devolve o foco ao botão que a abriu.
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(gatilho).toHaveFocus())

    // Escolher uma tela também fecha a gaveta e navega.
    await userEvent.click(gatilho)
    const reaberta = await screen.findByRole('dialog')
    await userEvent.click(
      within(reaberta)
        .getAllByRole('button', { name: 'Sessões e escalas' })
        .find((botao) => botao.hasAttribute('aria-expanded')) as HTMLElement,
    )
    await userEvent.click(within(reaberta).getByRole('button', { name: 'Sessões' }))

    expect(props.onSelecionarTela).toHaveBeenCalledWith('sessoes')
  })

  it('mostra um único seletor de contexto, no cabeçalho, a partir de 1024 px', async () => {
    simularDesktop(true)
    const { props } = renderizar({
      escopos: [contexto, contextoAuxiliar],
      escopo: contexto,
    })

    const seletores = screen.getAllByRole('combobox', { name: /contexto de atuação/i })
    expect(seletores).toHaveLength(1)
    expect(screen.getByRole('banner')).toContainElement(seletores[0])
    expect(screen.queryByRole('menu')).toBeNull()

    await userEvent.click(seletores[0])
    await userEvent.click(await screen.findByRole('option', { name: /Auxiliar · EBI/ }))

    expect(props.onTrocarEscopo).toHaveBeenCalledWith('auxiliar@ebi:ebi-2')
  })

  it('no celular, o seletor de contexto vive dentro da gaveta', async () => {
    renderizar({ escopos: [contexto] })

    expect(screen.queryByRole('combobox', { name: /contexto de atuação/i })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Abrir menu de navegação' }))
    const gaveta = await screen.findByRole('dialog')

    expect(
      within(gaveta).getAllByRole('combobox', { name: /contexto de atuação/i }),
    ).toHaveLength(1)
  })

  it('não mostra seletor de contexto sem escopos', () => {
    simularDesktop(true)
    renderizar({ escopos: [], escopo: null })

    expect(screen.queryByRole('combobox', { name: /contexto de atuação/i })).toBeNull()
  })

  it('no rodapé da barra (>= 1024 px) há um único gatilho do menu da conta', async () => {
    simularDesktop(true)
    const { props } = renderizar({ tela: 'inicio' })

    const cabecalho = screen.getByRole('banner')
    expect(within(cabecalho).queryByRole('button', { name: /Carla Souza/ })).toBeNull()

    const gatilhos = screen.getAllByRole('button', { name: /Carla Souza/ })
    expect(gatilhos).toHaveLength(1)
    const barra = screen.getByRole('complementary', { name: 'Menu lateral' })
    expect(barra).toContainElement(gatilhos[0])

    await userEvent.click(gatilhos[0])
    const menu = await screen.findByRole('menu')
    for (const nome of [/Editar perfil/, /Dispositivos/, /Privacidade/, /Sair/]) {
      expect(within(menu).getByRole('menuitem', { name: nome })).toBeInTheDocument()
    }

    await userEvent.click(within(menu).getByRole('menuitem', { name: /Editar perfil/ }))
    expect(props.onIrPerfil).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getAllByRole('button', { name: /Carla Souza/ })[0])
    const reaberto = await screen.findByRole('menu')
    await userEvent.click(within(reaberto).getByRole('menuitem', { name: /Dispositivos/ }))
    expect(props.onSelecionarTela).toHaveBeenCalledWith('dispositivos')
  })

  it('no trilho, o gatilho da conta é o avatar com o mesmo nome acessível', async () => {
    simularDesktop(true)
    renderizar({ tela: 'inicio' })

    const barra = screen.getByRole('complementary', { name: 'Menu lateral' })
    await userEvent.click(within(barra).getByRole('button', { name: 'Recolher menu' }))

    const avatar = within(
      screen.getByRole('complementary', { name: 'Menu lateral' }),
    ).getByRole('button', { name: 'Menu da conta de Carla Souza' })
    expect(screen.getAllByRole('button', { name: /Carla Souza/ })).toHaveLength(1)

    await userEvent.click(avatar)
    expect(await screen.findByRole('menu')).toBeInTheDocument()
  })

  it('monta a trilha com o pai clicável e a tela atual marcada', async () => {
    const { props } = renderizar({ titulo: 'Presença', tela: 'presenca' })

    const trilha = screen.getByRole('navigation', { name: 'Trilha' })
    expect(within(trilha).getByText('Sessões e escalas')).toBeInTheDocument()
    expect(within(trilha).getByText('Presença')).toHaveAttribute('aria-current', 'page')

    await userEvent.click(within(trilha).getByRole('button', { name: 'Sessões' }))
    expect(props.onSelecionarTela).toHaveBeenCalledWith('sessoes')
  })

  it('no cabeçalho estreito, trunca a trilha e esconde rótulos auxiliares', () => {
    simularDesktop(true)
    renderizar({ titulo: 'Presença', tela: 'presenca' })

    const trilha = screen.getByRole('navigation', { name: 'Trilha' })
    const niveis = within(trilha).getAllByRole('listitem')
    expect(niveis).toHaveLength(3)
    expect(niveis[0]).toHaveClass('hidden', 'xl:flex')
    expect(niveis[1]).toHaveClass('hidden', 'xl:flex')
    expect(niveis[2]).not.toHaveClass('hidden')

    const busca = screen.getByRole('button', { name: 'Buscar' })
    expect(within(busca).getByText('Buscar')).toHaveClass('hidden', 'xl:inline')

    expect(screen.getByText('Atuando como')).toHaveClass('sr-only', 'xl:not-sr-only')
  })

  it('mostra a dica do atalho conforme a plataforma', () => {
    definirPlataforma('MacIntel')
    renderizar()
    expect(screen.getByText('⌘ K')).toBeInTheDocument()
  })

  it('usa "Ctrl K" fora do macOS', () => {
    definirPlataforma('Win32')
    renderizar()
    expect(screen.getByText('Ctrl K')).toBeInTheDocument()
  })

  // Plano do redesign, passo 7.4: o axe cobre os dois ramos da casca.
  it('não tem violações de acessibilidade na casca em gaveta', async () => {
    const { container } = renderizar()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('não tem violações de acessibilidade na casca em barra lateral', async () => {
    simularDesktop(true)
    const { container } = renderizar({ titulo: 'Presença', tela: 'presenca' })
    expect(await axe(container)).toHaveNoViolations()
  })

  it('não tem violações de acessibilidade com a gaveta aberta', async () => {
    renderizar()

    await userEvent.click(screen.getByRole('button', { name: 'Abrir menu de navegação' }))
    await screen.findByRole('dialog', { name: 'Menu de navegação' })

    expect(await axe(document.body)).toHaveNoViolations()
  })
})
