import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { CelulaPessoa } from './CelulaPessoa'
import { iniciaisDe } from '@/lib/formatos'

describe('CelulaPessoa', () => {
  it('calcula as iniciais do primeiro e do último nome', () => {
    expect(iniciaisDe('Ana Paula Souza')).toBe('AS')
    expect(iniciaisDe('Ana')).toBe('A')
    expect(iniciaisDe('  bianca  ')).toBe('B')
    expect(iniciaisDe('')).toBe('?')
    expect(iniciaisDe('   ')).toBe('?')
  })

  it('mostra avatar com iniciais, nome e identificador secundário', () => {
    render(<CelulaPessoa nome="Ana Paula Souza" detalhe="Matrícula 123" />)
    expect(screen.getByText('AS')).toBeInTheDocument()
    expect(screen.getByText('Ana Paula Souza')).toBeInTheDocument()
    expect(screen.getByText('Matrícula 123')).toBeInTheDocument()
  })

  it('nome vazio não quebra a célula', () => {
    const { container } = render(<CelulaPessoa nome="   " />)
    expect(screen.getByText('?')).toBeInTheDocument()
    expect(container.querySelector('svg') ?? container.querySelector('span')).not.toBeNull()
  })

  it('o avatar é decorativo', () => {
    const { container } = render(<CelulaPessoa nome="Ana Souza" />)
    const avatar = container.querySelector('[data-slot="avatar"]')
    expect(avatar).toHaveAttribute('aria-hidden', 'true')
  })
})
