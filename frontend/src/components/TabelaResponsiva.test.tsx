import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { TabelaResponsiva, type ColunaTabela } from './TabelaResponsiva'

type Linha = { id: string; nome: string; papel: string }

const colunas: ColunaTabela<Linha>[] = [
  { chave: 'nome', rotulo: 'Nome', conteudo: (l) => l.nome, principal: true },
  { chave: 'papel', rotulo: 'Papel', conteudo: (l) => l.papel },
  {
    chave: 'acoes',
    rotulo: 'Ações',
    acao: true,
    conteudo: (l) => <button type="button">Editar {l.nome}</button>,
  },
]

const linhas: Linha[] = [
  { id: 'a', nome: 'Ana', papel: 'Coordenação' },
  { id: 'b', nome: 'Bia', papel: 'Auxiliar' },
]

/**
 * O jsdom informa 1024 px de largura, então a consulta de `md` casa por
 * padrão; para exercitar o celular o teste fixa a resposta da consulta.
 */
const matchMediaOriginal = window.matchMedia

function stubMatchMedia(matches: boolean) {
  window.matchMedia = ((consulta: string) => ({
    matches,
    media: consulta,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

afterEach(() => {
  window.matchMedia = matchMediaOriginal
})

describe('TabelaResponsiva', () => {
  it('no celular mostra cartões com os mesmos dados e ações, sem tabela', () => {
    stubMatchMedia(false)
    render(<TabelaResponsiva colunas={colunas} itens={linhas} mensagemVazio="Nada." testid="t" />)

    expect(screen.getByTestId('t-cartoes')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByText('Ana')).toBeInTheDocument()
    expect(screen.getAllByText('Papel')).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: /Editar/ })).toHaveLength(2)
  })

  it('no celular mostra o esqueleto carregando e o estado vazio', () => {
    stubMatchMedia(false)
    const { rerender } = render(
      <TabelaResponsiva colunas={colunas} itens={[]} carregando mensagemVazio="Nada." />
    )
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')

    rerender(<TabelaResponsiva colunas={colunas} itens={[]} mensagemVazio="Nada por aqui." />)
    expect(screen.getByText('Nada por aqui.')).toBeInTheDocument()
  })

  it('no celular o estado vazio mostra a ilustração junto da mensagem', () => {
    stubMatchMedia(false)
    const { container } = render(
      <TabelaResponsiva colunas={colunas} itens={[]} mensagemVazio="Nada por aqui." />
    )
    expect(screen.getByText('Nada por aqui.')).toBeInTheDocument()
    expect(container.querySelector('svg')).not.toBeNull()
  })

  it('aceita densidade compacta', () => {
    render(
      <TabelaResponsiva
        colunas={colunas}
        itens={linhas}
        mensagemVazio="Nada."
        densidade="compacta"
        testid="t"
      />
    )
    expect(screen.getByTestId('t')).toHaveAttribute('data-densidade', 'compacta')
  })

  it('a partir de md mostra a tabela com cabeçalhos e linhas', () => {
    render(<TabelaResponsiva colunas={colunas} itens={linhas} mensagemVazio="Nada." testid="t" />)

    expect(screen.getByTestId('t')).toBeInTheDocument()
    expect(screen.queryByTestId('t-cartoes')).not.toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Nome' })).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(3)
  })
})
