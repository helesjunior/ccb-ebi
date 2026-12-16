import { useCallback, useEffect, useMemo, useState } from 'react'

import type { GrupoNav } from './ListaNav'

export interface EstadoNav {
  /** Barra lateral no modo trilho (só ícones). */
  recolhida: boolean
  /** Grupos abertos, por nome. Ausente = fechado (o grupo da tela ativa é sempre aberto). */
  grupos: Record<string, boolean>
}

const CHAVE = 'ebi.nav'
const PADRAO: EstadoNav = { recolhida: false, grupos: {} }

function ehBooleano(valor: unknown): valor is boolean {
  return typeof valor === 'boolean'
}

/** Lê a preferência de navegação; qualquer conteúdo inválido cai no padrão. */
export function lerEstadoNav(): EstadoNav {
  try {
    const bruto = localStorage.getItem(CHAVE)
    if (!bruto) return PADRAO
    const dados: unknown = JSON.parse(bruto)
    if (typeof dados !== 'object' || dados === null) return PADRAO
    const { recolhida, grupos } = dados as { recolhida?: unknown; grupos?: unknown }
    const gruposValidos: Record<string, boolean> = {}
    if (typeof grupos === 'object' && grupos !== null) {
      for (const [chave, valor] of Object.entries(grupos)) {
        if (ehBooleano(valor)) gruposValidos[chave] = valor
      }
    }
    return { recolhida: ehBooleano(recolhida) ? recolhida : false, grupos: gruposValidos }
  } catch {
    // Armazenamento indisponível ou JSON corrompido: segue com o padrão.
    return PADRAO
  }
}

function gravar(estado: EstadoNav): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(estado))
  } catch {
    // Sem persistência: o estado vale para esta aba.
  }
}

/**
 * Estado da navegação (grupos abertos + barra recolhida), persistido em
 * `ebi.nav`. O grupo da tela ativa tem precedência: fica sempre aberto e essa
 * abertura é gravada, sem impedir que os outros grupos sigam o que foi salvo.
 */
export function useEstadoNav(grupoAtivo: GrupoNav | null) {
  const [estado, setEstado] = useState<EstadoNav>(lerEstadoNav)

  const grupos = useMemo(
    () => (grupoAtivo ? { ...estado.grupos, [grupoAtivo]: true } : estado.grupos),
    [estado.grupos, grupoAtivo],
  )

  // Grava também o grupo forçado aberto, para a próxima visita já abrir nele.
  useEffect(() => {
    gravar({ recolhida: estado.recolhida, grupos })
  }, [estado.recolhida, grupos])

  const alternarGrupo = useCallback((grupo: GrupoNav) => {
    setEstado((atual) => ({
      ...atual,
      grupos: { ...atual.grupos, [grupo]: !(atual.grupos[grupo] ?? false) },
    }))
  }, [])

  const definirRecolhida = useCallback((recolhida: boolean) => {
    setEstado((atual) => ({ ...atual, recolhida }))
  }, [])

  return {
    recolhida: estado.recolhida,
    grupos,
    alternarGrupo,
    definirRecolhida,
  }
}
