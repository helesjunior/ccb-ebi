import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CalendarIcon, ScrollTextIcon, SlidersHorizontalIcon, TagIcon, UserIcon } from 'lucide-react'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { FormField } from '../components/FormField'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { TabelaResponsiva, type ColunaTabela } from '../components/TabelaResponsiva'
import { formatarDataHora } from '@/lib/formatos'
import { cabecalhos } from '../api/sessao'
import type { components } from '../api/schema'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type EventoAuditoria = components['schemas']['EventoAuditoria']

/** Filtros do formulário de consulta da trilha. */
interface Filtros {
  recurso: string
  ator_id: string
  de: string
  ate: string
}

const FILTROS_VAZIOS: Filtros = { recurso: '', ator_id: '', de: '', ate: '' }

/**
 * Auditoria: consulta a trilha append-only com filtros e paginação por cursor
 * (`meta.proximo_cursor`). Visível apenas a perfis com a operação `auditoria.ler`;
 * o servidor revalida a autoridade por papel e escopo, devolvendo 403 caso o
 * perfil não tenha a operação — tratado aqui com uma mensagem própria.
 */
export function Auditoria() {
  const [eventos, setEventos] = useState<EventoAuditoria[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS)
  const [aplicados, setAplicados] = useState<Filtros>(FILTROS_VAZIOS)
  const [erro, setErro] = useState<string | null>(null)
  const [semPermissao, setSemPermissao] = useState(false)
  const [carregando, setCarregando] = useState(true)
  // No celular os filtros começam recolhidos; a partir de `sm` ficam sempre à vista.
  const [filtrosAbertos, setFiltrosAbertos] = useState(false)

  /** Monta a query omitindo filtros vazios e o cursor quando ausente. */
  const carregar = useCallback(async (base: Filtros, proximo: string | null, acumular: boolean) => {
    setCarregando(true)
    setErro(null)
    const { data, error } = await api.GET('/audit-events', {
      params: {
        query: {
          recurso: base.recurso || undefined,
          ator_id: base.ator_id || undefined,
          de: base.de || undefined,
          ate: base.ate || undefined,
          cursor: proximo ?? undefined,
        },
      },
      headers: cabecalhos(),
    })
    setCarregando(false)
    if (error || !data) {
      const problema = lerErro(error, 'Não foi possível carregar os eventos de auditoria.')
      if (problema.status === 403) {
        setSemPermissao(true)
        return
      }
      setErro(problema.detail)
      return
    }
    setSemPermissao(false)
    const pagina = data.data ?? []
    setEventos((anteriores) => (acumular ? [...anteriores, ...pagina] : pagina))
    setCursor(data.meta?.proximo_cursor ?? null)
  }, [])

  useEffect(() => {
    void carregar(FILTROS_VAZIOS, null, false)
  }, [carregar])

  function filtrar(evento: FormEvent) {
    evento.preventDefault()
    const base: Filtros = {
      recurso: filtros.recurso.trim(),
      ator_id: filtros.ator_id.trim(),
      de: filtros.de,
      ate: filtros.ate,
    }
    setAplicados(base)
    void carregar(base, null, false)
  }

  if (semPermissao) {
    return (
      <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <PageHeader
          preTitulo="Administração"
          descricao="Trilha append-only de eventos do sistema, do mais recente para o mais antigo."
        />
        <Alert variant="destructive" role="alert" data-testid="auditoria-sem-permissao">
          <AlertDescription>
            Você não tem permissão para consultar a trilha de auditoria.
          </AlertDescription>
        </Alert>
      </section>
    )
  }

  const colunas: ColunaTabela<EventoAuditoria>[] = [
    {
      chave: 'data',
      rotulo: 'Data',
      principal: true,
      conteudo: (ev) => formatarDataHora(ev.ocorrido_em),
    },
    {
      chave: 'acao',
      rotulo: 'Ação',
      conteudo: (ev) => <span className="font-medium">{ev.acao}</span>,
    },
    { chave: 'recurso', rotulo: 'Recurso', conteudo: (ev) => ev.recurso },
    {
      chave: 'sequencia',
      rotulo: 'Seq.',
      conteudo: (ev) => (
        <span className="text-muted-foreground tabular-nums">#{ev.sequencia}</span>
      ),
    },
    {
      chave: 'origem',
      rotulo: 'Origem',
      conteudo: (ev) => <span className="text-muted-foreground">{ev.origem}</span>,
    },
  ]

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        preTitulo="Administração"
        descricao="Trilha append-only de eventos do sistema, do mais recente para o mais antigo."
      />

      <SectionCard
        titulo="Eventos"
        descricao="Consulte por recurso, ator e período. A lista carrega em páginas."
        icone={ScrollTextIcon}
        tom="admin"
      >
        <div className="flex flex-col gap-4">
          <Button
            type="button"
            variant="outline"
            className="self-start sm:hidden"
            aria-expanded={filtrosAbertos}
            aria-controls="auditoria-filtros"
            onClick={() => setFiltrosAbertos((aberto) => !aberto)}
          >
            <SlidersHorizontalIcon className="size-4" aria-hidden="true" />
            {filtrosAbertos ? 'Ocultar filtros' : 'Filtros'}
          </Button>

          <form
            id="auditoria-filtros"
            onSubmit={filtrar}
            noValidate
            className={
              filtrosAbertos
                ? 'grid gap-4 sm:grid-cols-2'
                : 'hidden gap-4 sm:grid sm:grid-cols-2'
            }
          >
            <FormField rotulo="Recurso" id="auditoria-recurso" icone={TagIcon}>
              <Input
                value={filtros.recurso}
                onChange={(e) => setFiltros({ ...filtros, recurso: e.target.value })}
              />
            </FormField>
            <FormField rotulo="Ator" id="auditoria-ator" icone={UserIcon}>
              <Input
                value={filtros.ator_id}
                onChange={(e) => setFiltros({ ...filtros, ator_id: e.target.value })}
              />
            </FormField>
            <FormField rotulo="De" id="auditoria-de" icone={CalendarIcon}>
              <Input
                type="datetime-local"
                value={filtros.de}
                onChange={(e) => setFiltros({ ...filtros, de: e.target.value })}
              />
            </FormField>
            <FormField rotulo="Até" id="auditoria-ate" icone={CalendarIcon}>
              <Input
                type="datetime-local"
                value={filtros.ate}
                onChange={(e) => setFiltros({ ...filtros, ate: e.target.value })}
              />
            </FormField>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" disabled={carregando}>
                Filtrar
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={carregando}
                onClick={() => {
                  setFiltros(FILTROS_VAZIOS)
                  setAplicados(FILTROS_VAZIOS)
                  void carregar(FILTROS_VAZIOS, null, false)
                }}
              >
                Limpar filtros
              </Button>
            </div>
          </form>

          {erro && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{erro}</AlertDescription>
            </Alert>
          )}

          <TabelaResponsiva
            colunas={colunas}
            itens={eventos}
            carregando={carregando && eventos.length === 0}
            mensagemVazio="Nenhum evento encontrado com esses filtros."
            testid="eventos-auditoria"
          />

          {cursor && (
            <Button
              type="button"
              variant="outline"
              onClick={() => carregar(aplicados, cursor, true)}
              disabled={carregando}
              className="self-start"
            >
              {carregando ? 'Carregando…' : 'Carregar mais'}
            </Button>
          )}
        </div>
      </SectionCard>
    </section>
  )
}
