/** Rótulo do atalho de busca: `⌘ K` no macOS, `Ctrl K` nos demais sistemas. */
export function rotuloAtalhoBusca(): string {
  const plataforma =
    typeof navigator === 'undefined' ? '' : navigator.platform || navigator.userAgent || ''
  return /mac|iphone|ipad|ipod/i.test(plataforma) ? '⌘ K' : 'Ctrl K'
}
