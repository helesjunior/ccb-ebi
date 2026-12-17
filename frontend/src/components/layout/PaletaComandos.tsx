import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { LogOutIcon, MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from 'lucide-react'

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/components/ui/command'
import { rotuloAtalhoBusca } from '@/lib/atalhos'
import { definirTema, type Tema } from '@/lib/tema'
import { gruposVisiveis, type IdTela } from './ListaNav'

const ACOES_TEMA: { tema: Tema; rotulo: string; Icone: LucideIcon }[] = [
  { tema: 'light', rotulo: 'Tema claro', Icone: SunIcon },
  { tema: 'dark', rotulo: 'Tema escuro', Icone: MoonIcon },
  { tema: 'system', rotulo: 'Tema automático', Icone: MonitorIcon },
]

/**
 * Divisor puramente visual. O `role="separator"` do primitivo do cmdk não é
 * aceito dentro do `listbox` (viola `aria-required-children`), então o divisor
 * fica fora da árvore de acessibilidade.
 */
function Separador() {
  return <div aria-hidden="true" className="-mx-1 h-px bg-border" />
}

interface PaletaComandosProps {
  aberta: boolean
  onAbertaChange: (aberta: boolean) => void
  papeis: string[]
  /** Tela atual, para distinguir navegação real de escolher a tela já ativa. */
  telaAtual: IdTela
  onSelecionarTela: (tela: IdTela) => void
  onSair: () => void
  /**
   * Recebe o foco quando a paleta fecha sem navegação e sem origem válida (por
   * exemplo, aberta por Ctrl+K com a página recém-carregada, `activeElement` no
   * `body`). A casca passa o título da tela (`h1`), que também é o destino do
   * foco ao trocar de tela.
   */
  focoReserva?: RefObject<HTMLElement | null>
}

/**
 * Busca global (⌘K / Ctrl+K): telas visíveis para os papéis do usuário, temas e
 * sair. Não é rota nem altera dados: escolher uma tela só chama
 * `onSelecionarTela`, como um clique no menu.
 *
 * O atalho é ignorado enquanto qualquer diálogo estiver aberto (`data-state`) e
 * o `preventDefault` só acontece quando a paleta vai abrir, para não roubar
 * Ctrl+K de campos de texto dentro de um diálogo.
 */
export function PaletaComandos({
  aberta,
  onAbertaChange,
  papeis,
  telaAtual,
  onSelecionarTela,
  onSair,
  focoReserva,
}: PaletaComandosProps) {
  // A paleta abre por atalho e não tem `DialogTrigger`: guardamos o elemento que
  // tinha o foco para devolvê-lo no `Esc`/fechamento (o Radix só devolve sozinho
  // quando existe gatilho). O `useLayoutEffect` roda antes do foco automático do
  // `FocusScope`, então `activeElement` ainda é a origem.
  const origemFoco = useRef<HTMLElement | null>(null)
  const estavaAberta = useRef(false)
  // Ao escolher uma tela diferente da atual, a casca entrega o foco ao título da
  // nova tela (`useEffect([tela])`); devolver o foco à origem por cima desse
  // efeito o deixaria no botão "Buscar" (S1), então nesse caso o
  // `onCloseAutoFocus` é cancelado. Escolher a própria tela atual não dispara
  // aquele efeito, então mantém o retorno de foco à origem.
  const navegou = useRef(false)

  useLayoutEffect(() => {
    if (aberta && !estavaAberta.current) {
      const ativo = document.activeElement
      origemFoco.current = ativo instanceof HTMLElement && ativo !== document.body ? ativo : null
      navegou.current = false
    }
    estavaAberta.current = aberta
  }, [aberta])

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (!(evento.metaKey || evento.ctrlKey) || evento.key.toLowerCase() !== 'k') return
      if (document.querySelector('[role="dialog"][data-state="open"]')) return
      evento.preventDefault()
      onAbertaChange(true)
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [onAbertaChange])

  function irPara(tela: IdTela) {
    // Só há navegação quando a tela muda: aí a casca refoca o título em
    // `useEffect([tela])` e o retorno de foco não pode competir com isso. Ao
    // escolher a tela que já está ativa nada muda (o efeito não roda), então
    // deixamos o `onCloseAutoFocus` devolver o foco à origem — nunca ao `body`.
    navegou.current = tela !== telaAtual
    onSelecionarTela(tela)
    onAbertaChange(false)
  }

  function escolherTema(tema: Tema) {
    definirTema(tema)
    onAbertaChange(false)
  }

  const grupos = gruposVisiveis(papeis, true)

  return (
    <CommandDialog
      open={aberta}
      onOpenChange={onAbertaChange}
      title="Buscar"
      description="Busque uma tela ou uma ação do portal."
      contentProps={{
        onCloseAutoFocus: (evento) => {
          if (navegou.current) {
            navegou.current = false
            origemFoco.current = null
            evento.preventDefault()
            return
          }
          // Sem origem válida (paleta aberta por atalho com o foco no `body`, ou
          // origem já fora do documento), o foco iria para o `body`. Nesse caso
          // usa o destino reserva da casca (o título da tela), nunca o `body`.
          const origem = origemFoco.current
          const destino = origem?.isConnected ? origem : focoReserva?.current
          destino?.focus()
          origemFoco.current = null
        },
      }}
    >
      <CommandInput placeholder="Buscar tela ou ação…" aria-label="Buscar tela ou ação" />
      <CommandList>
        <CommandEmpty>Nada encontrado.</CommandEmpty>
        {grupos.map((grupo) => (
          <CommandGroup key={grupo.grupo} heading={grupo.rotulo ?? 'Geral'}>
            {grupo.itens.map((item) => {
              const Icone = item.icone
              return (
                <CommandItem
                  key={item.id}
                  value={item.rotulo}
                  keywords={item.descricao ? [item.descricao] : undefined}
                  onSelect={() => irPara(item.id)}
                >
                  <Icone className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {/* O rótulo tem prioridade: fica com o espaço livre e só ele
                      não encolhe por causa da descrição. Em telas estreitas a
                      descrição sai de cena para o rótulo não virar "Esc…". */}
                  <span className="min-w-0 flex-1 truncate">{item.rotulo}</span>
                  {item.descricao && (
                    <CommandShortcut className="ml-auto hidden max-w-[45%] truncate tracking-normal sm:block">
                      {item.descricao}
                    </CommandShortcut>
                  )}
                </CommandItem>
              )
            })}
          </CommandGroup>
        ))}
        <Separador />
        <CommandGroup heading="Tema">
          {ACOES_TEMA.map(({ tema, rotulo, Icone }) => (
            <CommandItem key={tema} value={rotulo} onSelect={() => escolherTema(tema)}>
              <Icone className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>{rotulo}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <Separador />
        <CommandGroup heading="Conta">
          <CommandItem
            value="sair"
            keywords={['encerrar sessão', 'logout']}
            onSelect={() => {
              onSair()
              onAbertaChange(false)
            }}
          >
            <LogOutIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>Sair</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
      <div className="border-t px-3 py-2 text-xs text-muted-foreground">
        <kbd aria-hidden="true" className="rounded border bg-muted px-1.5 py-0.5 font-sans text-[10px]">
          {rotuloAtalhoBusca()}
        </kbd>{' '}
        abre esta busca · <kbd aria-hidden="true" className="rounded border bg-muted px-1.5 py-0.5 font-sans text-[10px]">Esc</kbd>{' '}
        fecha
      </div>
    </CommandDialog>
  )
}
