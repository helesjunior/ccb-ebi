import { useEffect, useLayoutEffect, useRef } from 'react'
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
  onSelecionarTela: (tela: IdTela) => void
  onSair: () => void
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
  onSelecionarTela,
  onSair,
}: PaletaComandosProps) {
  // A paleta abre por atalho e não tem `DialogTrigger`: guardamos o elemento que
  // tinha o foco para devolvê-lo no `Esc`/fechamento (o Radix só devolve sozinho
  // quando existe gatilho). O `useLayoutEffect` roda antes do foco automático do
  // `FocusScope`, então `activeElement` ainda é a origem.
  const origemFoco = useRef<HTMLElement | null>(null)
  const estavaAberta = useRef(false)

  useLayoutEffect(() => {
    if (aberta && !estavaAberta.current) {
      const ativo = document.activeElement
      origemFoco.current = ativo instanceof HTMLElement && ativo !== document.body ? ativo : null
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
        onCloseAutoFocus: () => {
          origemFoco.current?.focus()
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
