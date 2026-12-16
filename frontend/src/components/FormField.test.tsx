import { render, screen } from '@testing-library/react'
import { MailIcon } from 'lucide-react'
import { describe, expect, it } from 'vitest'

import { FormField } from './FormField'

function Campo({ ajuda, erro }: { ajuda?: string; erro?: string }) {
  return (
    <FormField rotulo="Nome completo" id="nome" ajuda={ajuda} erro={erro} obrigatorio>
      <input />
    </FormField>
  )
}

describe('FormField', () => {
  it('associa rótulo, obrigatoriedade e ajuda ao controle', () => {
    render(<Campo ajuda="Como no documento" />)
    const campo = screen.getByLabelText(/Nome completo/)
    expect(campo).toBeRequired()
    expect(campo).not.toHaveAttribute('aria-invalid')
    expect(campo).toHaveAttribute('aria-describedby', 'nome-ajuda')
    expect(screen.getByText('Como no documento')).toHaveAttribute('id', 'nome-ajuda')
  })

  it('liga o erro ao controle com aria-invalid e aria-describedby', () => {
    render(<Campo ajuda="Como no documento" erro="Informe o nome" />)
    const campo = screen.getByLabelText(/Nome completo/)
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    expect(campo).toHaveAttribute('aria-describedby', 'nome-ajuda nome-erro')
    expect(screen.getByRole('alert')).toHaveTextContent('Informe o nome')
  })

  it('com ícone mantém rótulo, ajuda e erro ligados ao controle', () => {
    render(
      <FormField
        rotulo="E-mail"
        id="email"
        ajuda="Institucional"
        erro="Informe o e-mail"
        icone={MailIcon}
      >
        <input type="email" />
      </FormField>
    )
    const campo = screen.getByLabelText(/E-mail/)
    expect(campo).toHaveAttribute('aria-describedby', 'email-ajuda email-erro')
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    const svg = document.querySelector('[data-slot="campo-com-icone"] svg')
    expect(svg).not.toBeNull()
    expect(svg).toHaveAttribute('aria-hidden', 'true')
  })
})
