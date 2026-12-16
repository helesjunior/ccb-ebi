import { render } from '@testing-library/react'
import { axe } from 'jest-axe'
import { describe, expect, it, vi } from 'vitest'

import type { Usuario } from '../api/sessao'
import { MeuPerfil } from './MeuPerfil'

const usuario: Usuario = {
  id: 'u-1',
  nome: 'Carla Souza',
  email: 'carla@ebi.test',
  papeis: ['coordenadora', 'auxiliar'],
  mfa_ativo: true,
}

describe('Meu perfil', () => {
  // Plano do redesign, passo 7.4: o módulo de conta entra na varredura do axe.
  it('não tem violações de acessibilidade', async () => {
    const { container } = render(<MeuPerfil usuario={usuario} onAtualizado={vi.fn()} />)
    expect(await axe(container)).toHaveNoViolations()
  })
})
