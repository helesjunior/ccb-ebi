import { useEffect, useState, type ReactNode } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { EstadoTabela } from '@/components/EstadoTabela'
import { IlustracaoListaVazia } from '@/components/ilustracoes'
import { LoadingState } from '@/components/LoadingState'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

/** Uma coluna da tabela, com o mesmo conteúdo nas duas apresentações. */
export type ColunaTabela<T> = {
  chave: string
  rotulo: string
  conteudo: (item: T) => ReactNode
  /** Vira o título do cartão no celular (uma coluna por tabela). */
  principal?: boolean
  /** Ações da linha: no cartão ficam no rodapé, fora da lista de rótulos. */
  acao?: boolean
}

/**
 * A partir de `md` a tabela é de verdade (com rolagem horizontal contida no
 * `Table`); abaixo disso a mesma definição de colunas vira uma lista de
 * cartões, para a tabela larga não espremer o conteúdo no celular. A troca é
 * feita por `matchMedia` e não por classes `md:hidden`: assim só existe uma
 * cópia do conteúdo no DOM (leitores de tela e testes não veem a linha duas
 * vezes).
 */
function useTelaMedia(): boolean {
  const consulta = '(min-width: 768px)'
  const [combina, setCombina] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(consulta).matches
  )

  useEffect(() => {
    const lista = window.matchMedia(consulta)
    const aoMudar = (evento: MediaQueryListEvent) => setCombina(evento.matches)
    setCombina(lista.matches)
    lista.addEventListener('change', aoMudar)
    return () => lista.removeEventListener('change', aoMudar)
  }, [])

  return combina
}

function chaveDoItem(item: unknown, indice: number): string {
  const id = (item as { id?: string | null }).id
  return id ?? `linha-${indice}`
}

/**
 * Tabela que vira cartões no celular, a partir da mesma lista de colunas
 * (spec 5.2). Carregamento e vazio são os mesmos da tabela, adaptados ao
 * formato. Só apresentação: não calcula nem filtra nada.
 */
export function TabelaResponsiva<T>({
  colunas,
  itens,
  carregando = false,
  mensagemVazio,
  densidade = 'padrao',
  testid,
  rotulo,
  className,
}: {
  colunas: ColunaTabela<T>[]
  itens: T[]
  carregando?: boolean
  mensagemVazio: string
  /** `compacta` reduz a altura das linhas em listas longas. */
  densidade?: 'padrao' | 'compacta'
  /** `data-testid` da tabela; os cartões usam o mesmo valor com sufixo `-cartoes`. */
  testid?: string
  /**
   * Nome acessível da região rolável. Duas tabelas na mesma tela precisam de
   * rótulos diferentes para não haver dois landmarks com o mesmo nome.
   */
  rotulo?: string
  className?: string
}) {
  const telaMedia = useTelaMedia()
  const vazio = itens.length === 0

  if (telaMedia) {
    return (
      <Table
        data-testid={testid}
        data-densidade={densidade}
        rotuloRolagem={rotulo}
        className={cn(
          densidade === 'compacta' && '[&_tr]:h-11 [&_td]:py-2',
          className
        )}
      >
        <TableHeader>
          <TableRow>
            {colunas.map((coluna) => (
              <TableHead key={coluna.chave}>{coluna.rotulo}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          <EstadoTabela
            colunas={colunas.length}
            carregando={carregando}
            vazio={vazio}
            mensagemVazio={mensagemVazio}
          />
          {!carregando &&
            itens.map((item, indice) => (
              <TableRow key={chaveDoItem(item, indice)}>
                {colunas.map((coluna) => (
                  <TableCell
                    key={coluna.chave}
                    className={cn(coluna.principal && 'font-medium whitespace-normal')}
                  >
                    {coluna.conteudo(item)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
        </TableBody>
      </Table>
    )
  }

  if (carregando) {
    return <LoadingState variante="lista" className={className} />
  }

  if (vazio) {
    return (
      <EmptyState
        ilustracao={<IlustracaoListaVazia />}
        titulo={mensagemVazio}
        className={className}
      />
    )
  }

  const principal = colunas.find((coluna) => coluna.principal)
  const detalhes = colunas.filter((coluna) => !coluna.principal && !coluna.acao)
  const acao = colunas.find((coluna) => coluna.acao)

  return (
    <ul
      data-testid={testid ? `${testid}-cartoes` : undefined}
      className={cn('flex flex-col gap-3', className)}
    >
      {itens.map((item, indice) => (
        <li
          key={chaveDoItem(item, indice)}
          className="rounded-xl border bg-card p-4 shadow-sm"
        >
          {principal ? (
            <div className="font-medium text-balance">{principal.conteudo(item)}</div>
          ) : null}
          {detalhes.length > 0 ? (
            <dl className="mt-3 flex flex-col gap-2 text-sm">
              {detalhes.map((coluna) => (
                <div
                  key={coluna.chave}
                  className="flex items-start justify-between gap-3"
                >
                  <dt className="text-muted-foreground">{coluna.rotulo}</dt>
                  <dd className="min-w-0 text-right">{coluna.conteudo(item)}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {acao ? <div className="mt-3 flex flex-wrap gap-2">{acao.conteudo(item)}</div> : null}
        </li>
      ))}
    </ul>
  )
}
