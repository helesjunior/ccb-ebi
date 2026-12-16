import { useEffect, useState } from 'react'

/** Mesmo ponto de quebra do `lg:` do Tailwind: barra lateral a partir de 1024 px. */
const CONSULTA = '(min-width: 1024px)'

/**
 * Diz se a viewport está no regime de barra lateral fixa (>= 1024 px). Segue o
 * mesmo padrão de `useTelaMedia` em `TabelaResponsiva.tsx`: lê a media query no
 * primeiro render (sem piscar) e escuta mudanças de tamanho.
 *
 * Use só para escolher **um** entre dois elementos equivalentes (menu da conta,
 * seletor de contexto, botão de recolher e botão da gaveta). O restante do
 * layout se ajusta por classes `lg:` do Tailwind, não por este hook.
 */
export function useDesktop(): boolean {
  const [desktop, setDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(CONSULTA).matches,
  )

  useEffect(() => {
    const consulta = window.matchMedia(CONSULTA)
    const ouvinte = (evento: MediaQueryListEvent) => setDesktop(evento.matches)
    consulta.addEventListener('change', ouvinte)
    return () => consulta.removeEventListener('change', ouvinte)
  }, [])

  return desktop
}
