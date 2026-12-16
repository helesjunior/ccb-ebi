import { useCallback, useEffect, useState } from 'react'
import { UsersIcon } from 'lucide-react'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import { Badge } from '@/components/ui/badge'
import { CelulaPessoa } from '@/components/CelulaPessoa'
import { EmptyState } from '@/components/EmptyState'
import { HistoricoPresencas } from '@/components/HistoricoPresencas'
import { PageHeader } from '@/components/PageHeader'
import { SectionCard } from '@/components/SectionCard'
import { TabelaResponsiva, type ColunaTabela } from '@/components/TabelaResponsiva'
import { formatarData } from '@/lib/formatos'
import { cabecalhos } from '../api/sessao'
import type { components } from '../api/schema'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

type Participante = components['schemas']['Dependente']

const COLUNAS: ColunaTabela<Participante>[] = [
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
  { chave: 'nascimento', rotulo: 'Nascimento', conteudo: (p) => formatarData(p.data_nascimento) },
  {
    chave: 'acoes',
    rotulo: 'Ações',
    acao: true,
    conteudo: (p) => <HistoricoPresencas participanteId={p.id} rota="responsavel" />,
  },
]

/**
 * Dependentes: participantes que o usuário representa (autorização por
 * propriedade, CA-04). Só aparecem vínculos `aprovada` e vigentes — o servidor
 * decide, a tela apenas exibe. Nunca depende de território nem da matrícula.
 */
export function Dependentes() {
  const [dependentes, setDependentes] = useState<Participante[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)

  const carregar = useCallback(async () => {
    const { data, error } = await api.GET('/me/participants', { headers: cabecalhos() })
    setCarregando(false)
    if (error || !data) {
      setErro(lerErro(error, 'Não foi possível carregar seus dependentes.').detail)
      return
    }
    setDependentes(data.data ?? [])
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const avisos = dependentes.filter((p) => p.faz_12_em)

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        preTitulo="Participantes"
        titulo="Meus dependentes"
        descricao="Participantes que você representa. Aparecem aqui apenas os vínculos aprovados e vigentes."
      />

      {erro ? (
        <Alert variant="destructive">
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      ) : null}

      {avisos.map((p) => (
        <Alert key={p.id} variant="warning" role="status" data-testid="aviso-12-anos">
          <AlertTitle>Faz 12 anos em breve</AlertTitle>
          <AlertDescription>
            {p.nome} faz 12 anos em {formatarData(p.faz_12_em)}. Sem exceção inclusiva aprovada, a
            presença fica bloqueada a partir dessa data. Se for o caso, peça a exceção à
            coordenação do EBI.
          </AlertDescription>
        </Alert>
      ))}

      <SectionCard
        titulo="Crianças e adolescentes"
        descricao="Toque em Histórico para ver as presenças registradas."
        icone={UsersIcon}
        tom="pessoas"
        acoes={
          !carregando && !erro && dependentes.length > 0 ? (
            <Badge variant="secondary">{dependentes.length}</Badge>
          ) : null
        }
      >
        {dependentes.length === 0 && !erro && !carregando ? (
          <div data-testid="sem-dependentes">
            <EmptyState
              icone={UsersIcon}
              titulo="Nenhum dependente vinculado."
              descricao="Peça o vínculo em Vínculos → Pedir vínculo. Quando a coordenação aprovar, a criança aparecerá aqui."
            />
          </div>
        ) : (
          <TabelaResponsiva
            colunas={COLUNAS}
            itens={dependentes}
            carregando={carregando}
            mensagemVazio="Nenhum dependente vinculado."
            testid="dependentes"
          />
        )}
      </SectionCard>
    </section>
  )
}
