import { describe, expect, it } from 'vitest'

import {
  caminhoDaTela,
  gruposVisiveis,
  itensVisiveis,
  type IdTela,
} from './ListaNav'

const ids = (papeis: string[]) => itensVisiveis(papeis).map((item) => item.id)

const PAPEIS = [
  'super_admin',
  'adm_regional',
  'adm_setor',
  'adm_igreja',
  'coordenadora',
  'coordenadora_chefe',
  'auxiliar',
  'ministerio_central',
  'ministerio_regional',
  'ministerio_setorial',
  'ministerio_local',
  'responsavel',
]

/** Itens que aparecem na barra/gaveta (sem "Minha conta"). */
const idsDoMenu = (papeis: string[]) =>
  gruposVisiveis(papeis).flatMap((grupo) => grupo.itens.map((item) => item.id))

describe('navegacao', () => {
  it('a chefe enxerga tudo o que a coordenadora enxerga', () => {
    const daCoordenadora = new Set(ids(['coordenadora']))
    for (const id of ids(['coordenadora_chefe'])) {
      if (!daCoordenadora.has(id)) {
        // Escalas tambem e da chefe; o resto tem de estar contido.
        expect(['escalas']).toContain(id)
      }
    }
    for (const id of daCoordenadora) {
      expect(ids(['coordenadora_chefe'])).toContain(id)
    }
  })

  it('Escalas aparece para a chefe e nao para o ministerio regional', () => {
    expect(ids(['coordenadora_chefe'])).toContain('escalas')
    expect(ids(['ministerio_regional'])).not.toContain('escalas')
  })

  it('Minhas escalas nao aparece para quem so le a escala', () => {
    expect(ids(['auxiliar'])).toContain('minhas-escalas')
    expect(ids(['ministerio_local'])).not.toContain('minhas-escalas')
  })

  it('Equipes de escala aparece para coordenadora, chefe e adm_igreja', () => {
    for (const papel of ['coordenadora', 'coordenadora_chefe', 'adm_igreja']) {
      expect(ids([papel])).toContain('equipes-escala')
    }
    // O auxiliar se oferece as vagas, mas nao gerencia equipes.
    expect(ids(['auxiliar'])).not.toContain('equipes-escala')
  })

  it('Cadastro assistido nao aparece para o responsavel', () => {
    expect(ids(['responsavel'])).not.toContain('cadastro-assistido')
    for (const papel of ['super_admin', 'adm_igreja', 'coordenadora', 'coordenadora_chefe', 'auxiliar']) {
      expect(ids([papel])).toContain('cadastro-assistido')
    }
  })
})

describe('gruposVisiveis', () => {
  it('mantem a ordem dos grupos e omite grupo sem item (T2)', () => {
    expect(gruposVisiveis(['coordenadora']).map((grupo) => grupo.grupo)).toEqual([
      'Geral',
      'Sessões e escalas',
      'Participantes',
      'Administração',
    ])

    // O responsável vê Geral, Participantes ("Meus dependentes") e
    // Administração ("Vínculos", aberto a todos).
    expect(gruposVisiveis(['responsavel']).map((grupo) => grupo.grupo)).toEqual([
      'Geral',
      'Participantes',
      'Administração',
    ])

    // Sem papel nenhum, "Sessões e escalas" fica sem item e é omitido.
    expect(gruposVisiveis([]).map((grupo) => grupo.grupo)).toEqual([
      'Geral',
      'Participantes',
      'Administração',
    ])

    // O grupo "Geral" nao tem rotulo visivel.
    expect(gruposVisiveis(['responsavel'])[0].rotulo).toBeNull()
  })

  it('cada papel isolado ve no maximo 12 itens; a uniao, no maximo 14 (T2)', () => {
    for (const papel of PAPEIS) {
      expect(idsDoMenu([papel]).length).toBeLessThanOrEqual(12)
    }

    const uniao = new Set(PAPEIS.flatMap((papel) => idsDoMenu([papel])))
    expect(uniao.size).toBeLessThanOrEqual(14)
  })

  it('mantem perfil, dispositivos e privacidade fora da barra e dentro do menu da conta (T3)', () => {
    for (const id of ['perfil', 'dispositivos', 'privacidade']) {
      expect(ids([])).toContain(id)
      expect(idsDoMenu([])).not.toContain(id)
      expect(
        gruposVisiveis([], true).flatMap((grupo) => grupo.itens.map((item) => item.id)),
      ).toContain(id)
    }

    const minhaConta = gruposVisiveis([], true).find((grupo) => grupo.grupo === 'Minha conta')
    expect(minhaConta?.rotulo).toBe('Minha conta')
  })
})

describe('caminhoDaTela', () => {
  it('resolve presenca pelo pai Sessoes com tres niveis (T4)', () => {
    expect(caminhoDaTela('presenca')).toEqual({
      grupo: 'Sessões e escalas',
      grupoRotulo: 'Sessões e escalas',
      rotulo: 'Presença',
      pai: { id: 'sessoes', rotulo: 'Sessões' },
    })
  })

  it('resolve uma tela do menu com dois niveis', () => {
    expect(caminhoDaTela('sessoes')).toEqual({
      grupo: 'Sessões e escalas',
      grupoRotulo: 'Sessões e escalas',
      rotulo: 'Sessões',
      pai: null,
    })

    // "Geral" nao mostra o nivel do grupo na trilha.
    expect(caminhoDaTela('inicio')).toEqual({
      grupo: 'Geral',
      grupoRotulo: null,
      rotulo: 'Início',
      pai: null,
    })
  })

  it('nao quebra com id desconhecido', () => {
    expect(caminhoDaTela('nao-existe' as IdTela)).toEqual({
      grupo: null,
      grupoRotulo: null,
      rotulo: '',
      pai: null,
    })
  })
})
