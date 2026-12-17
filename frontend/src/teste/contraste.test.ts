import { describe, expect, it } from 'vitest'

// O teste roda no Node e lê o CSS direto do disco (o Vitest substitui imports
// de CSS por módulo vazio). `tsconfig.app` declara só `vite/client`, daí a
// supressão pontual dos tipos do Node.
// @ts-expect-error -- `node:fs` não faz parte dos tipos do app.
import { readFileSync, readdirSync } from 'node:fs'

/**
 * Contraste WCAG (razão de luminância) dos pares semânticos usados na
 * interface. Lê os tokens direto de `src/index.css` — por isso os valores ficam
 * em hex: o teste não precisa converter OKLCH.
 *
 * Tabela de referência: `docs/esteira/2026-12-15-redesign-visual-interface/02-spec.md`
 * (seção 3.4). Mínimos: 4,5:1 para texto, 3:1 para borda de campo e anel de foco.
 */

type Tema = 'claro' | 'escuro'

interface Par {
  /** Nome legível do par, como aparece na spec. */
  nome: string
  /** Token do texto/elemento da frente (sem o prefixo `--`). */
  frente: string
  /** Token do fundo (sem o prefixo `--`). */
  fundo: string
  tema: Tema
  minimo: number
}

function declaracoes(fonte: string, seletor: string): Record<string, string> {
  const limpo = fonte.replace(/\/\*[\s\S]*?\*\//g, '')
  const escapado = seletor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const bloco = limpo.match(new RegExp(`${escapado}\\s*\\{([^}]*)\\}`))
  if (!bloco) throw new Error(`Bloco ${seletor} não encontrado em index.css`)
  const saida: Record<string, string> = {}
  for (const linha of bloco[1].split(';')) {
    const corte = linha.indexOf(':')
    if (corte < 0) continue
    const nome = linha.slice(0, corte).trim()
    const valor = linha.slice(corte + 1).trim()
    if (nome.startsWith('--') && valor) saida[nome] = valor
  }
  return saida
}

interface Tokens {
  raiz: Record<string, string>
  escuro: Record<string, string>
}

let cache: Tokens | null = null

/** Lê e interpreta o `index.css` na primeira chamada (fora do escopo do módulo:
 *  o `import.meta.url` só é confiável quando o teste está rodando). */
function tokens(): Tokens {
  if (cache) return cache
  // `import.meta.url` não é confiável sob o jsdom; `dirname` é injetado pelo
  // Vite no transform e aponta para esta pasta.
  const { dirname } = import.meta as ImportMeta & { dirname: string }
  const css = readFileSync(`${dirname}/../index.css`, 'utf8') as string
  const raiz = declaracoes(css, ':root')
  cache = { raiz, escuro: { ...raiz, ...declaracoes(css, '.dark') } }
  return cache
}

function resolver(valor: string, escopo: Record<string, string>): string {
  const referencia = valor.match(/^var\((--[\w-]+)\)$/)
  if (!referencia) return valor
  const alvo = escopo[referencia[1]] ?? tokens().raiz[referencia[1]]
  if (!alvo) throw new Error(`Token ${referencia[1]} não definido`)
  return resolver(alvo, escopo)
}

function valorDoToken(token: string, tema: Tema): string {
  const escopo = tema === 'claro' ? tokens().raiz : tokens().escuro
  const bruto = escopo[`--${token}`]
  if (!bruto) throw new Error(`Token --${token} não definido no tema ${tema}`)
  const hex = resolver(bruto, escopo)
  if (!/^#[0-9a-f]{6}$/i.test(hex)) {
    throw new Error(`Token --${token} (${tema}) não é hex: ${hex}`)
  }
  return hex
}

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [r, g, b] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function razaoDeContraste(frente: string, fundo: string): number {
  const a = luminancia(frente)
  const b = luminancia(fundo)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** Pares exigidos pela spec 3.4. Todo par é conferido nos dois temas: a paleta
 *  escura redefine os mesmos tokens, e nenhum par pode reprovar em nenhum tema. */
const PARES_BASE: Omit<Par, 'tema'>[] = [
  // Texto e superfícies
  { nome: 'foreground sobre background', frente: 'foreground', fundo: 'background', minimo: 4.5 },
  {
    nome: 'card-foreground sobre card',
    frente: 'card-foreground',
    fundo: 'card',
    minimo: 4.5,
  },
  {
    nome: 'popover-foreground sobre popover',
    frente: 'popover-foreground',
    fundo: 'popover',
    minimo: 4.5,
  },
  {
    nome: 'muted-foreground sobre background',
    frente: 'muted-foreground',
    fundo: 'background',
    minimo: 4.5,
  },
  { nome: 'muted-foreground sobre muted', frente: 'muted-foreground', fundo: 'muted', minimo: 4.5 },
  { nome: 'muted-foreground sobre card', frente: 'muted-foreground', fundo: 'card', minimo: 4.5 },
  {
    nome: 'secondary-foreground sobre secondary',
    frente: 'secondary-foreground',
    fundo: 'secondary',
    minimo: 4.5,
  },
  // Marca e acento
  {
    nome: 'primary-foreground sobre primary',
    frente: 'primary-foreground',
    fundo: 'primary',
    minimo: 4.5,
  },
  { nome: 'primary sobre background', frente: 'primary', fundo: 'background', minimo: 4.5 },
  { nome: 'primary sobre primary-soft', frente: 'primary', fundo: 'primary-soft', minimo: 4.5 },
  { nome: 'primary sobre card', frente: 'primary', fundo: 'card', minimo: 4.5 },
  {
    nome: 'accent-foreground sobre accent',
    frente: 'accent-foreground',
    fundo: 'accent',
    minimo: 4.5,
  },
  // Estados: pares sólidos `X-foreground` sobre `X` (review-1, M3)
  { nome: 'destructive sobre card', frente: 'destructive', fundo: 'card', minimo: 4.5 },
  { nome: 'destructive sobre background', frente: 'destructive', fundo: 'background', minimo: 4.5 },
  {
    nome: 'destructive-foreground sobre destructive',
    frente: 'destructive-foreground',
    fundo: 'destructive',
    minimo: 4.5,
  },
  { nome: 'success sobre success-soft', frente: 'success', fundo: 'success-soft', minimo: 4.5 },
  { nome: 'success sobre card', frente: 'success', fundo: 'card', minimo: 4.5 },
  {
    nome: 'success-foreground sobre success',
    frente: 'success-foreground',
    fundo: 'success',
    minimo: 4.5,
  },
  { nome: 'warning sobre warning-soft', frente: 'warning', fundo: 'warning-soft', minimo: 4.5 },
  { nome: 'warning sobre card', frente: 'warning', fundo: 'card', minimo: 4.5 },
  {
    nome: 'warning-foreground sobre warning',
    frente: 'warning-foreground',
    fundo: 'warning',
    minimo: 4.5,
  },
  { nome: 'info sobre info-soft', frente: 'info', fundo: 'info-soft', minimo: 4.5 },
  { nome: 'info sobre card', frente: 'info', fundo: 'card', minimo: 4.5 },
  { nome: 'info-foreground sobre info', frente: 'info-foreground', fundo: 'info', minimo: 4.5 },
  // Bordas de campo e anel de foco (3:1)
  { nome: 'input sobre background', frente: 'input', fundo: 'background', minimo: 3 },
  { nome: 'input sobre card', frente: 'input', fundo: 'card', minimo: 3 },
  { nome: 'ring sobre background', frente: 'ring', fundo: 'background', minimo: 3 },
  { nome: 'ring sobre card', frente: 'ring', fundo: 'card', minimo: 3 },
  // Menu lateral
  {
    nome: 'sidebar-foreground sobre sidebar',
    frente: 'sidebar-foreground',
    fundo: 'sidebar',
    minimo: 4.5,
  },
  { nome: 'sidebar-muted sobre sidebar', frente: 'sidebar-muted', fundo: 'sidebar', minimo: 4.5 },
  {
    nome: 'sidebar-indicator sobre sidebar',
    frente: 'sidebar-indicator',
    fundo: 'sidebar',
    minimo: 3,
  },
  {
    nome: 'sidebar-foreground sobre sidebar-active',
    frente: 'sidebar-foreground',
    fundo: 'sidebar-active',
    minimo: 4.5,
  },
  {
    nome: 'sidebar-indicator sobre sidebar-active',
    frente: 'sidebar-indicator',
    fundo: 'sidebar-active',
    minimo: 3,
  },
  // Gradiente da barra: o texto também precisa passar no extremo mais claro.
  {
    nome: 'sidebar-foreground sobre sidebar-to',
    frente: 'sidebar-foreground',
    fundo: 'sidebar-to',
    minimo: 4.5,
  },
  {
    nome: 'sidebar-muted sobre sidebar-to',
    frente: 'sidebar-muted',
    fundo: 'sidebar-to',
    minimo: 4.5,
  },
  // Ouro: ícone escuro sobre o tile ativo.
  {
    nome: 'accent-gold-foreground sobre accent-gold',
    frente: 'accent-gold-foreground',
    fundo: 'accent-gold',
    minimo: 4.5,
  },
  // Ouro como preenchimento não carrega informação sozinho (cor nunca é o
  // único sinal): só precisa se destacar da barra, onde marca o item ativo.
  { nome: 'accent-gold sobre sidebar', frente: 'accent-gold', fundo: 'sidebar', minimo: 3 },
  // Selos: texto `-strong` sobre fundo `-soft`.
  { nome: 'success-strong sobre success-soft', frente: 'success-strong', fundo: 'success-soft', minimo: 4.5 },
  {
    nome: 'warning-strong sobre warning-soft',
    frente: 'warning-strong',
    fundo: 'warning-soft',
    minimo: 4.5,
  },
  { nome: 'info-strong sobre info-soft', frente: 'info-strong', fundo: 'info-soft', minimo: 4.5 },
  {
    nome: 'destructive-strong sobre destructive-soft',
    frente: 'destructive-strong',
    fundo: 'destructive-soft',
    minimo: 4.5,
  },
  // Séries de gráfico contra o cartão (3:1).
  ...([1, 2, 3, 4, 5] as const).map((n) => ({
    nome: `chart-${n} sobre card`,
    frente: `chart-${n}`,
    fundo: 'card',
    minimo: 3,
  })),
  // Tons dos grupos: ícone `-strong` sobre tile `-soft`.
  {
    nome: 'tone-sessoes-strong sobre tone-sessoes-soft',
    frente: 'tone-sessoes-strong',
    fundo: 'tone-sessoes-soft',
    minimo: 4.5,
  },
  {
    nome: 'tone-pessoas-strong sobre tone-pessoas-soft',
    frente: 'tone-pessoas-strong',
    fundo: 'tone-pessoas-soft',
    minimo: 4.5,
  },
  {
    nome: 'tone-admin-strong sobre tone-admin-soft',
    frente: 'tone-admin-strong',
    fundo: 'tone-admin-soft',
    minimo: 4.5,
  },
  {
    nome: 'tone-conta-strong sobre tone-conta-soft',
    frente: 'tone-conta-strong',
    fundo: 'tone-conta-soft',
    minimo: 4.5,
  },
]

const TEMAS: Tema[] = ['claro', 'escuro']

const PARES: Par[] = TEMAS.flatMap((tema) => PARES_BASE.map((par) => ({ ...par, tema })))

describe('contraste dos tokens (WCAG 2.2 AA)', () => {
  for (const par of PARES) {
    it(`${par.tema}: ${par.nome}`, () => {
      const razao = razaoDeContraste(
        valorDoToken(par.frente, par.tema),
        valorDoToken(par.fundo, par.tema),
      )
      const medida = `${razao.toFixed(2)}:1 (mínimo ${par.minimo}:1)`

      expect(razao, `${par.nome}: ${medida}`).toBeGreaterThanOrEqual(par.minimo)
    })
  }
})

/**
 * S3: o anel de foco é sólido. Com alfa (`ring-ring/50`) o halo media ~2,5:1 no
 * tema claro e ~2,9:1 no escuro, abaixo do mínimo de 3:1 para indicador de foco.
 * Os pares `ring sobre background`/`ring sobre card` garantem o token sólido;
 * esta varredura impede que o alfa volte em qualquer primitivo ou tela.
 */
describe('anel de foco (S3)', () => {
  it('não usa `focus-visible:ring-ring` com alfa', () => {
    const { dirname } = import.meta as ImportMeta & { dirname: string }
    const raiz = `${dirname}/..`
    const arquivos = readdirSync(raiz, { recursive: true, encoding: 'utf8' }) as string[]
    const comAlfa = arquivos
      .filter((arquivo) => /\.(css|tsx?)$/.test(arquivo))
      .filter((arquivo) => !arquivo.includes('.test.'))
      .filter((arquivo) =>
        readFileSync(`${raiz}/${arquivo}`, 'utf8').includes('focus-visible:ring-ring/'),
      )

    expect(comAlfa).toEqual([])
  })
})
