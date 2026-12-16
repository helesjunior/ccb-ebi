import { useState, type FormEvent } from 'react'
import { ClipboardListIcon, PencilIcon, SearchIcon, UserPlusIcon } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { cabecalhos, type ContextoAtuacao } from '../api/sessao'
import { CelulaPessoa } from '../components/CelulaPessoa'
import { CorrigirParticipante } from '../components/CorrigirParticipante'
import { EmptyState } from '../components/EmptyState'
import {
  FormularioParticipante,
  type Participante,
} from '../components/FormularioParticipante'
import { FormField } from '../components/FormField'
import { HistoricoPresencas } from '../components/HistoricoPresencas'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { Sugestoes } from '../components/Sugestoes'
import { TabelaResponsiva, type ColunaTabela } from '../components/TabelaResponsiva'
import { formatarData, SUGESTOES_FINALIDADE } from '@/lib/formatos'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/**
 * Participantes: cadastra um participante e busca por nome (dedup, CA-27).
 *
 * A leitura identificável exige uma **finalidade declarada** (matriz `*` da
 * leitura): ela vai no parâmetro `finalidade` e é registrada na auditoria do
 * servidor. Sem ela, a API recusa a busca (422).
 */
export function Participantes({ escopo }: { escopo: ContextoAtuacao | null }) {
  const [criado, setCriado] = useState<Participante | null>(null)
  const [termo, setTermo] = useState('')
  const [finalidade, setFinalidade] = useState('confirmacao_cadastro')
  const [resultados, setResultados] = useState<Participante[]>([])
  const [suprimido, setSuprimido] = useState(false)
  const [erroBusca, setErroBusca] = useState<string | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [buscou, setBuscou] = useState(false)
  // O servidor confere o papel do contexto (ParticipantController::update), nao usuario.papeis.
  const podeCorrigir = ['coordenadora', 'coordenadora_chefe', 'super_admin'].includes(escopo?.papel ?? '')

  const colunas: ColunaTabela<Participante>[] = [
    {
      chave: 'nome',
      rotulo: 'Nome',
      principal: true,
      conteudo: (p) => (
        <CelulaPessoa
          nome={p.nome}
          detalhe={
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
              {p.matricula}
            </code>
          }
        />
      ),
    },
    {
      chave: 'nascimento',
      rotulo: 'Nascimento',
      conteudo: (p) => formatarData(p.data_nascimento),
    },
    {
      chave: 'acoes',
      rotulo: 'Ações',
      acao: true,
      conteudo: (p) => (
        <div className="flex flex-wrap items-center justify-end gap-1">
          <HistoricoPresencas participanteId={p.id} rota="operador" />
          {podeCorrigir ? (
            <CorrigirParticipante
              participante={p}
              onCorrigido={(novo) =>
                setResultados((atuais) => atuais.map((r) => (r.id === novo.id ? novo : r)))
              }
            >
              <Button type="button" variant="ghost" size="sm">
                <PencilIcon aria-hidden="true" />
                Corrigir
              </Button>
            </CorrigirParticipante>
          ) : null}
        </div>
      ),
    },
  ]

  function aoCriar(p: Participante) {
    setCriado(p)
    toast.success(`${p.nome} cadastrado(a).`)
  }

  async function buscar(evento?: FormEvent) {
    evento?.preventDefault()
    if (!termo.trim() || !finalidade.trim()) return
    setErroBusca(null)
    setBuscando(true)
    const { data, error } = await api.GET('/participants', {
      params: { query: { q: termo, finalidade } },
      headers: cabecalhos(),
    })
    setBuscando(false)
    setSuprimido(false)
    if (error || !data) {
      setErroBusca(lerErro(error, 'Não foi possível buscar participantes.').detail)
      return
    }
    // Acima da igreja, um grupo de 1 a 4 vem escondido (ADR-0020): dizer
    // "ninguém encontrado" aqui seria mentira e revelaria o grupo.
    setSuprimido(data.suprimido === true)
    setResultados(data.data ?? [])
    setBuscou(true)
  }

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        preTitulo="Participantes"
        titulo="Buscar e cadastrar"
        descricao="Antes de cadastrar, confira se a pessoa já existe para evitar duplicidade."
      />

      <SectionCard
        titulo="Buscar participante"
        descricao="A busca mostra dados pessoais e por isso exige uma finalidade declarada."
        icone={SearchIcon}
        tom="pessoas"
      >
        <div className="flex flex-col gap-4">
          <form
            onSubmit={buscar}
            role="search"
            noValidate
            className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start"
          >
            <FormField rotulo="Nome" id="busca-termo" icone={SearchIcon}>
              <Input
                type="search"
                placeholder="Digite parte do nome"
                autoComplete="off"
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
              />
            </FormField>
            <FormField
              rotulo="Finalidade da leitura"
              id="busca-finalidade"
              ajuda="Fica registrada na auditoria, porque a busca mostra dados pessoais."
              icone={ClipboardListIcon}
            >
              <Input
                list="busca-finalidade-sugestoes"
                value={finalidade}
                onChange={(e) => setFinalidade(e.target.value)}
                required
              />
            </FormField>
            <Button
              type="submit"
              className="sm:mt-7"
              disabled={buscando || !termo.trim() || !finalidade.trim()}
            >
              <SearchIcon className="size-4" aria-hidden="true" />
              {buscando ? 'Buscando…' : 'Buscar'}
            </Button>
            <Sugestoes id="busca-finalidade-sugestoes" opcoes={SUGESTOES_FINALIDADE} />
          </form>

          {erroBusca ? (
            <Alert variant="destructive">
              <AlertDescription>{erroBusca}</AlertDescription>
            </Alert>
          ) : null}

          {buscou && !erroBusca && !buscando && !suprimido ? (
            <p role="status" className="text-sm text-muted-foreground">
              {resultados.length === 1
                ? '1 participante encontrado.'
                : `${resultados.length} participantes encontrados.`}
            </p>
          ) : null}

          {suprimido && !erroBusca && !buscando ? (
            <Alert variant="info" role="status" data-testid="busca-suprimida">
              <AlertDescription>
                Para proteger as pessoas, o sistema não divulga listas de menos de 5 resultados.
                Ajuste a busca ou consulte a igreja responsável.
              </AlertDescription>
            </Alert>
          ) : null}

          {suprimido ? null : buscou && !buscando && !erroBusca && resultados.length === 0 ? (
            <EmptyState
              icone={SearchIcon}
              titulo="Ninguém encontrado com esse nome."
              descricao="Você pode cadastrar a pessoa logo abaixo."
            />
          ) : (
            <TabelaResponsiva
              colunas={colunas}
              itens={resultados}
              carregando={buscando}
              mensagemVazio={
                buscou
                  ? 'Ninguém encontrado com esse nome. Você pode cadastrar logo abaixo.'
                  : 'Faça uma busca para ver os resultados.'
              }
              testid="resultados"
            />
          )}
        </div>
      </SectionCard>

      <SectionCard
        titulo="Cadastrar"
        descricao="Cadastre um participante sob sua responsabilidade."
        icone={UserPlusIcon}
        tom="pessoas"
      >
        <div className="flex flex-col gap-4">
          <FormularioParticipante onCriado={aoCriar} />
          {criado ? (
            <Alert variant="success" role="status" data-testid="participante-criado">
              <AlertDescription>
                Cadastrado: {criado.nome} — matrícula <code>{criado.matricula}</code>
              </AlertDescription>
            </Alert>
          ) : null}
        </div>
      </SectionCard>
    </section>
  )
}
