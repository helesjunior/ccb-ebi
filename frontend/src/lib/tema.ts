export type Tema = 'light' | 'dark' | 'system'

const CHAVE = 'ebi.tema'
/** Aviso interno para quem exibe o tema (ex.: `TemaToggle`) quando outro componente o troca. */
const EVENTO_TEMA = 'ebi:tema'

export function lerTema(): Tema {
  try {
    const bruto = localStorage.getItem(CHAVE)
    return bruto === 'light' || bruto === 'dark' || bruto === 'system' ? bruto : 'system'
  } catch {
    // Armazenamento indisponível (modo privado, política do navegador): usa o padrão.
    return 'system'
  }
}

/** Grava e aplica um tema escolhido fora do botão de alternância (paleta de comandos). */
export function definirTema(tema: Tema): Tema {
  try {
    localStorage.setItem(CHAVE, tema)
  } catch {
    // Sem persistência: o tema vale para esta aba.
  }
  aplicarTema(tema)
  window.dispatchEvent(new Event(EVENTO_TEMA))
  return tema
}

/** Reage a `definirTema` chamado por outro componente. Devolve a função de limpeza. */
export function observarTemaEscolhido(aoMudar: () => void): () => void {
  window.addEventListener(EVENTO_TEMA, aoMudar)
  return () => window.removeEventListener(EVENTO_TEMA, aoMudar)
}

export function aplicarTema(tema: Tema): void {
  const escuro =
    tema === 'dark' ||
    (tema === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', escuro)
  atualizarCorDoTema(escuro)
}

/**
 * Mantém a barra do navegador coerente com o tema efetivo. As duas tags
 * `theme-color` de `index.html` (uma por `prefers-color-scheme`) continuam
 * valendo como padrão; a que não corresponde ao tema escolhido é desligada.
 */
function atualizarCorDoTema(escuro: boolean): void {
  const metas = document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"][data-tema]',
  )
  metas.forEach((meta) => {
    const doEscuro = meta.dataset.tema === 'escuro'
    meta.media =
      doEscuro === escuro
        ? doEscuro
          ? '(prefers-color-scheme: dark)'
          : '(prefers-color-scheme: light)'
        : 'not all'
  })
}

/**
 * Passa a reagir à mudança do tema do sistema quando a preferência é
 * `system` (o padrão). Devolve a função de limpeza; o callback deixa o
 * consumidor re-renderizar (o toaster lê `.dark` no render).
 */
export function observarTemaSistema(aoMudar: () => void): () => void {
  const consulta = window.matchMedia('(prefers-color-scheme: dark)')
  const ouvinte = () => {
    if (lerTema() === 'system') {
      aplicarTema('system')
      aoMudar()
    }
  }
  consulta.addEventListener('change', ouvinte)
  return () => consulta.removeEventListener('change', ouvinte)
}

export function alternarTema(): Tema {
  const atual = lerTema()
  const proximo: Tema =
    atual === 'dark'
      ? 'light'
      : atual === 'light'
        ? 'system'
        : window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'light'
          : 'dark'
  try {
    localStorage.setItem(CHAVE, proximo)
  } catch {
    // Sem persistência: a alternância continua valendo para esta aba.
  }
  aplicarTema(proximo)
  return proximo
}

/** Rótulo humano do tema, para o botão de alternância. */
export function rotuloTema(tema: Tema): string {
  return tema === 'dark' ? 'Escuro' : tema === 'light' ? 'Claro' : 'Automático'
}