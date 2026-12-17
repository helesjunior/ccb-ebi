import type { ReactNode } from 'react'
import { MenuIcon, SearchIcon } from 'lucide-react'

import { TemaToggle } from '@/components/TemaToggle'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import type { ContextoAtuacao, Usuario } from '@/api/sessao'
import { rotuloAtalhoBusca } from '@/lib/atalhos'
import { rotuloPapel, rotuloTipoEscopo } from '@/lib/formatos'
import { cn } from '@/lib/utils'
import type { CaminhoTela, IdTela } from './ListaNav'
import { MenuConta } from './MenuConta'
import { Trilha } from './Trilha'

/** Chave estável de um contexto de atuação (`X-Acting-Scope`). */
function chaveEscopo(e: ContextoAtuacao): string {
  return `${e.papel}@${e.tipo_escopo}:${e.escopo_id}`
}

/** "Coordenação · Igreja" — o ID completo fica no `title` para quem precisar. */
function rotuloEscopo(e: ContextoAtuacao): string {
  return `${rotuloPapel(e.papel)} · ${rotuloTipoEscopo(e.tipo_escopo)}`
}

interface SeletorEscopoProps {
  escopos: ContextoAtuacao[]
  escopo: ContextoAtuacao | null
  onTrocarEscopo: (valor: string) => void
  /**
   * `topo` = pílula compacta no cabeçalho (>= 1024 px); `gaveta` = bloco de
   * largura total no rodapé da gaveta (< 1024 px).
   */
  variante: 'topo' | 'gaveta'
  className?: string
}

/**
 * Seletor de contexto de atuação. O nome acessível é sempre
 * "Atuando como: contexto de atuação" (resolução S-b), com o rótulo visível
 * "Atuando como" ao lado no cabeçalho largo. Os valores enviados a
 * `onTrocarEscopo` continuam iguais aos de antes.
 */
export function SeletorEscopo({
  escopos,
  escopo,
  onTrocarEscopo,
  variante,
  className,
}: SeletorEscopoProps) {
  const naGaveta = variante === 'gaveta'
  return (
    <div className={cn('flex items-center gap-2', naGaveta && 'flex-col items-stretch gap-1.5', className)}>
      <span
        className={cn(
          'text-xs font-medium',
          naGaveta
            ? 'px-1 tracking-wide text-sidebar-muted uppercase'
            : 'sr-only text-muted-foreground xl:not-sr-only xl:whitespace-nowrap',
        )}
      >
        Atuando como
      </span>
      <Select
        value={escopo ? chaveEscopo(escopo) : 'todos'}
        onValueChange={(valor) => onTrocarEscopo(valor === 'todos' ? '' : valor)}
      >
        <SelectTrigger
          aria-label="Atuando como: contexto de atuação"
          size="default"
          className={cn(
            'text-sm',
            naGaveta
              ? 'w-full border-sidebar-foreground/25 bg-transparent text-sidebar-foreground shadow-none hover:bg-sidebar-active/60 focus-visible:border-sidebar-indicator focus-visible:ring-sidebar-indicator dark:bg-transparent dark:hover:bg-sidebar-active/60 [&_svg]:text-sidebar-muted'
              : 'w-[190px] max-w-[38vw] border-border bg-transparent text-foreground',
          )}
        >
          <SelectValue placeholder="Todos os vínculos" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="todos">Todos os vínculos</SelectItem>
          {escopos.map((e) => (
            <SelectItem
              key={chaveEscopo(e)}
              value={chaveEscopo(e)}
              title={`${e.papel} — ${e.tipo_escopo}:${e.escopo_id}`}
            >
              {rotuloEscopo(e)}
              <span className="ml-1 text-xs text-muted-foreground">
                ({e.escopo_id?.slice(-6)})
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

interface CabecalhoProps {
  caminho: CaminhoTela
  /** Resultado de `useDesktop()`; escolhe entre os quatro elementos emparelhados. */
  desktop: boolean
  ativo: IdTela
  gavetaAberta: boolean
  onGavetaChange: (aberta: boolean) => void
  /** Conteúdo da gaveta (a casca monta; o `Sheet` daqui é o dono do gatilho). */
  gaveta: ReactNode
  onSelecionarTela: (tela: IdTela) => void
  onAbrirBusca: () => void
  usuario: Usuario
  papel: string | null
  escopos: ContextoAtuacao[]
  escopo: ContextoAtuacao | null
  onTrocarEscopo: (valor: string) => void
  onIrPerfil: () => void
  onSair: () => void
}

/**
 * Cabeçalho fixo: (abaixo de 1024 px) botão da gaveta; trilha de navegação;
 * busca com atalho; seletor de contexto (>= 1024 px); tema; avatar.
 *
 * O `Sheet` da gaveta mora aqui porque o Radix Dialog devolve o foco ao
 * `SheetTrigger` ao fechar: gatilho e raiz precisam estar no mesmo componente.
 * O conteúdo entra por `gaveta`, então o contexto React da casca continua valendo.
 */
export function Cabecalho({
  caminho,
  desktop,
  ativo,
  gavetaAberta,
  onGavetaChange,
  gaveta,
  onSelecionarTela,
  onAbrirBusca,
  usuario,
  papel,
  escopos,
  escopo,
  onTrocarEscopo,
  onIrPerfil,
  onSair,
}: CabecalhoProps) {
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur lg:h-16 lg:px-6">
      {!desktop && (
        <Sheet open={gavetaAberta} onOpenChange={onGavetaChange}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Abrir menu de navegação"
              className="size-11 shrink-0 -ml-1"
            >
              <MenuIcon className="size-5" aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            className="w-72 gap-0 bg-sidebar p-0 text-sidebar-foreground [&>button:hover]:bg-sidebar-active [&>button:hover]:text-sidebar-foreground"
          >
            {/* A gaveta repete o menu lateral: título e descrição só para o
                leitor de tela, já que o conteúdo visual é a própria navegação. */}
            <SheetTitle className="sr-only">Menu de navegação</SheetTitle>
            <SheetDescription className="sr-only">
              Telas e grupos disponíveis para o seu papel.
            </SheetDescription>
            {gaveta}
          </SheetContent>
        </Sheet>
      )}

      <Trilha caminho={caminho} onSelecionar={onSelecionarTela} />

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={onAbrirBusca}
          aria-label="Buscar"
          className="h-11 gap-2 px-2 text-muted-foreground lg:h-10"
        >
          <SearchIcon className="size-4" aria-hidden="true" />
          <span className="hidden xl:inline">Buscar</span>
          <kbd
            aria-hidden="true"
            className="hidden rounded border bg-muted px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted-foreground xl:inline-block"
          >
            {rotuloAtalhoBusca()}
          </kbd>
        </Button>

        {desktop && escopos.length > 0 && (
          <SeletorEscopo
            escopos={escopos}
            escopo={escopo}
            onTrocarEscopo={onTrocarEscopo}
            variante="topo"
            className="hidden md:flex"
          />
        )}

        <TemaToggle />

        {!desktop && (
          <MenuConta
            usuario={usuario}
            papel={papel}
            ativo={ativo}
            variante="avatar"
            className="size-11"
            onIrPerfil={onIrPerfil}
            onSelecionarTela={onSelecionarTela}
            onSair={onSair}
          />
        )}
      </div>
    </header>
  )
}
