import { useEffect, useRef, useState, type ReactNode } from 'react'

import { Marca } from '@/components/Marca'
import { BarraLateral } from '@/components/layout/BarraLateral'
import { Cabecalho, SeletorEscopo } from '@/components/layout/Cabecalho'
import { ListaNav, caminhoDaTela, type IdTela } from '@/components/layout/ListaNav'
import { PaletaComandos } from '@/components/layout/PaletaComandos'
import { useDesktop } from '@/components/layout/useDesktop'
import { useEstadoNav } from '@/components/layout/useEstadoNav'
import { SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { ContextoAtuacao, Usuario } from '@/api/sessao'

interface AppShellProps {
  titulo: string
  tela: IdTela
  usuario: Usuario
  escopos: ContextoAtuacao[]
  escopo: ContextoAtuacao | null
  onSelecionarTela: (tela: IdTela) => void
  onTrocarEscopo: (valor: string) => void
  onIrPerfil: () => void
  onSair: () => void
  children: ReactNode
}

/**
 * Casca de aplicação: barra lateral fixa a partir de 1024 px, gaveta abaixo
 * disso, cabeçalho com trilha, busca, contexto, tema e conta, e a busca global
 * (⌘K / Ctrl+K). Todas as telas autenticadas são renderizadas dentro dela.
 */
export function AppShell({
  titulo,
  tela,
  usuario,
  escopos,
  escopo,
  onSelecionarTela,
  onTrocarEscopo,
  onIrPerfil,
  onSair,
  children,
}: AppShellProps) {
  const desktop = useDesktop()
  const caminho = caminhoDaTela(tela)
  const nav = useEstadoNav(caminho.grupo)
  const [gavetaAberta, setGavetaAberta] = useState(false)
  const [paletaAberta, setPaletaAberta] = useState(false)
  const tituloRef = useRef<HTMLHeadingElement>(null)
  const primeiraTela = useRef(true)

  const papeis = usuario.papeis ?? []
  const papel = escopo?.papel ?? null

  // Ao trocar de tela: volta ao topo e leva o foco ao título, para quem usa
  // teclado ou leitor de tela saber que o conteúdo mudou (RNF-05).
  useEffect(() => {
    if (primeiraTela.current) {
      primeiraTela.current = false
      return
    }
    window.scrollTo({ top: 0 })
    tituloRef.current?.focus()
  }, [tela])

  useEffect(() => {
    document.title = `${titulo} · EBI`
  }, [titulo])

  function selecionar(id: IdTela) {
    onSelecionarTela(id)
    setGavetaAberta(false)
    setPaletaAberta(false)
  }

  // Conteúdo da gaveta: o `Sheet` é do cabeçalho (dono do gatilho, que recebe o
  // foco de volta ao fechar), mas o conteúdo vem daqui para reusar estado e
  // callbacks da casca.
  const gaveta = (
    <>
      <SheetHeader className="shrink-0 px-4 pt-3 pb-2">
        <SheetTitle className="sr-only">Menu de navegação</SheetTitle>
        <Marca />
      </SheetHeader>
      <div className="rolagem-discreta min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <ListaNav
          ativo={tela}
          papeis={papeis}
          onSelecionar={selecionar}
          abertos={nav.grupos}
          onAlternarGrupo={nav.alternarGrupo}
          gaveta
        />
      </div>
      {escopos.length > 0 && (
        <div className="shrink-0 border-t border-sidebar-foreground/10 p-3">
          <SeletorEscopo
            escopos={escopos}
            escopo={escopo}
            onTrocarEscopo={onTrocarEscopo}
            variante="gaveta"
          />
        </div>
      )}
    </>
  )

  return (
    <TooltipProvider>
      <div className="min-h-dvh bg-background text-foreground">
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Pular para o conteúdo
        </a>
        <div className="flex w-full">
          <BarraLateral
            ativo={tela}
            papeis={papeis}
            onSelecionar={selecionar}
            desktop={desktop}
            recolhida={nav.recolhida}
            onAlternarRecolhida={() => nav.definirRecolhida(!nav.recolhida)}
            gruposAbertos={nav.grupos}
            onAlternarGrupo={nav.alternarGrupo}
            usuario={usuario}
            papel={papel}
            onIrPerfil={onIrPerfil}
            onSair={onSair}
          />

          <div className="flex min-w-0 flex-1 flex-col">
            <Cabecalho
              caminho={caminho}
              desktop={desktop}
              ativo={tela}
              gavetaAberta={gavetaAberta}
              onGavetaChange={setGavetaAberta}
              gaveta={gaveta}
              onSelecionarTela={selecionar}
              onAbrirBusca={() => setPaletaAberta(true)}
              usuario={usuario}
              papel={papel}
              escopos={escopos}
              escopo={escopo}
              onTrocarEscopo={onTrocarEscopo}
              onIrPerfil={onIrPerfil}
              onSair={onSair}
            />

            <main
              id="conteudo"
              className="mx-auto w-full max-w-[1440px] flex-1 p-4 pb-12 md:p-6 lg:p-8"
            >
              <h1 ref={tituloRef} tabIndex={-1} className="sr-only outline-none">
                {titulo}
              </h1>
              {children}
            </main>
          </div>
        </div>

        <PaletaComandos
          aberta={paletaAberta}
          onAbertaChange={setPaletaAberta}
          papeis={papeis}
          telaAtual={tela}
          onSelecionarTela={selecionar}
          onSair={onSair}
          focoReserva={tituloRef}
        />

        <Toaster richColors closeButton />
      </div>
    </TooltipProvider>
  )
}
