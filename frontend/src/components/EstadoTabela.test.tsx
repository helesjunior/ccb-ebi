import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { EstadoTabela } from './EstadoTabela'

function Tabela({ carregando, vazio }: { carregando: boolean; vazio: boolean }) {
  return (
    <table>
      <tbody>
        <EstadoTabela colunas={3} carregando={carregando} vazio={vazio} mensagemVazio="Nenhuma vaga" />
      </tbody>
    </table>
  )
}

describe('EstadoTabela', () => {
  it('mostra esqueleto enquanto carrega', () => {
    render(<Tabela carregando vazio={false} />)
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
  })

  it('mostra o estado vazio com a mensagem recebida', () => {
    render(<Tabela carregando={false} vazio />)
    expect(screen.getByText('Nenhuma vaga')).toBeInTheDocument()
  })

  it('não ocupa linha quando há dados', () => {
    const { container } = render(<Tabela carregando={false} vazio={false} />)
    expect(container.querySelector('tr')).toBeNull()
  })
})
