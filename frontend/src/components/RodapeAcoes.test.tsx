import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { RodapeAcoes } from './RodapeAcoes'
import { Button } from '@/components/ui/button'

describe('RodapeAcoes', () => {
  it('mostra as ações na ordem de leitura, com a primária por último', () => {
    render(
      <RodapeAcoes>
        <Button variant="outline">Cancelar</Button>
        <Button>Salvar</Button>
      </RodapeAcoes>
    )
    const botoes = screen.getAllByRole('button')
    expect(botoes.map((botao) => botao.textContent)).toEqual(['Cancelar', 'Salvar'])
  })

  it('carregando desabilita as ações sem tirá-las do DOM', () => {
    render(
      <RodapeAcoes carregando>
        <Button>Salvar</Button>
      </RodapeAcoes>
    )
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled()
    expect(screen.getByRole('group')).toHaveAttribute('aria-busy', 'true')
  })

  it('sticky mantém as ações focáveis no fluxo de tabulação', () => {
    render(
      <RodapeAcoes sticky>
        <Button>Salvar</Button>
      </RodapeAcoes>
    )
    const botao = screen.getByRole('button', { name: 'Salvar' })
    expect(botao).not.toBeDisabled()
    expect(botao.tabIndex).toBe(0)
  })
})
