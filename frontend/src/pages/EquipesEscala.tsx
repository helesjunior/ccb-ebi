import { useCallback, useEffect, useState } from 'react'
import { UserPlusIcon, UsersIcon, UsersRoundIcon } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '../api/client'
import { lerErro } from '../api/erro'
import type { components } from '../api/schema'
import { cabecalhos, type ContextoAtuacao } from '../api/sessao'
import {
  criarEquipe,
  equipeDoEbi,
  incluirMembroEquipe,
  listarEquipes,
  obterEquipe,
  retirarMembroEquipe,
  type Equipe,
  type EquipeResumo,
} from '../api/escalas'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CelulaPessoa } from '../components/CelulaPessoa'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { StatusBadge } from '../components/StatusBadge'
import { TabelaResponsiva, type ColunaTabela } from '../components/TabelaResponsiva'

type Usuario = components['schemas']['Usuario']

/**
 * Equipes de escala: cada coordenadora tem a própria equipe de auxiliares e a
 * escala nasce de uma delas. A tela lista as equipes do EBI e abre o detalhe;
 * cada pessoa só edita os membros da equipe da qual é dona — o resto é o
 * servidor quem decide (aqui o botão apenas evita um pedido que já seria 403).
 */
export function EquipesEscala({
  contexto,
  papeis,
  usuario,
}: {
  contexto: ContextoAtuacao | null
  papeis: string[]
  usuario: Usuario | null
}) {
  const [ebis, setEbis] = useState<components['schemas']['EbiResumo'][]>([])
  const [ebiId, setEbiId] = useState('')
  const [equipes, setEquipes] = useState<EquipeResumo[]>([])
  const [equipe, setEquipe] = useState<Equipe | null>(null)
  const [candidatos, setCandidatos] = useState<components['schemas']['MembroEquipe'][]>([])
  const [carregando, setCarregando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const eu = usuario?.id ?? ''
  const papeisEfetivos = usuario?.papeis ?? papeis
  const podeGerir = papeisEfetivos.some((p: string) => ['coordenadora', 'coordenadora_chefe', 'adm_igreja'].includes(p))
  const ebiDoContexto = contexto?.tipo_escopo === 'ebi' ? contexto.escopo_id : ''

  useEffect(() => {
    let vivo = true
    async function carregarEbis() {
      const { data } = await api.GET('/me/ebis', { headers: cabecalhos() })
      if (!vivo) return
      const lista = data?.data ?? []
      setEbis(lista)
      const inicial = ebiDoContexto || lista[0]?.id || ''
      if (inicial) setEbiId(inicial)
      if (lista.length === 0) setCarregando(false)
    }
    void carregarEbis()
    return () => { vivo = false }
  }, [ebiDoContexto])

  const carregarEquipes = useCallback(async () => {
    if (!ebiId) return
    setErro(null)
    const { data, error } = await listarEquipes(ebiId)
    if (error) setErro(lerErro(error, 'Não foi possível carregar as equipes.').detail)
    setEquipes(data ?? [])
    setCarregando(false)
    // Abre a primeira equipe (ou a que já estava aberta) sem pedir clique.
    const alvo = equipe?.id ?? data?.[0]?.id
    if (alvo) await abrirEquipe(alvo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ebiId])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void carregarEquipes() }, [carregarEquipes]) // eslint-disable-line react-hooks/exhaustive-deps

  async function abrirEquipe(equipeId: string) {
    const { data, error } = await obterEquipe(equipeId)
    if (error) {
      setErro(lerErro(error, 'Não foi possível carregar a equipe.').detail)
      return
    }
    setEquipe(data ?? null)
    await carregarCandidatos()
  }

  /** Quem ainda pode entrar: a equipe do EBI menos quem já está nesta equipe. */
  async function carregarCandidatos() {
    if (!ebiId) return
    const { data } = await equipeDoEbi(ebiId)
    setCandidatos(data ?? [])
  }

  async function executar(acao: () => Promise<{ data?: Equipe; error?: unknown }>, sucesso: string) {
    setEnviando(true)
    setErro(null)
    const { data, error } = await acao()
    setEnviando(false)
    if (error) {
      setErro(lerErro(error, 'Não foi possível salvar.').detail)
      return
    }
    setEquipe(data ?? equipe)
    setEquipes((lista) => lista.map((item) => (item.id === data?.id
      ? { ...item, quantidade_membros: data?.membros?.length ?? item.quantidade_membros }
      : item)))
    await carregarCandidatos()
    toast.success(sucesso)
  }

  async function criarMinha() {
    if (!ebiId) return
    setEnviando(true)
    setErro(null)
    const { data, error } = await criarEquipe(ebiId, eu)
    setEnviando(false)
    if (error) {
      setErro(lerErro(error, 'Não foi possível criar a equipe.').detail)
      return
    }
    toast.success('Equipe criada.')
    await carregarEquipes()
    if (data?.id) await abrirEquipe(data.id)
  }

  /** Quem está aberto nesta tela; escreve só a dona dela (e só se gerencia). */
  const escreve = podeGerir && equipe !== null && equipe.coordenadora_id === eu
  const daEquipe = new Set((equipe?.membros ?? []).map((m) => m.usuario_id))
  const disponiveis = candidatos.filter((c) => c.usuario_id && !daEquipe.has(c.usuario_id))
  const temEquipeMinha = equipes.some((e) => e.coordenadora_id === eu)
  const podeCriar = podeGerir && !temEquipeMinha && eu !== ''

  const colunasEquipes: ColunaTabela<EquipeResumo>[] = [
    {
      chave: 'coordenacao',
      rotulo: 'Coordenação',
      principal: true,
      conteudo: (item) => <CelulaPessoa nome={item.coordenadora_nome ?? 'Coordenadora'} />,
    },
    {
      chave: 'membros',
      rotulo: 'Membros',
      conteudo: (item) => `${item.quantidade_membros ?? 0} ${(item.quantidade_membros ?? 0) === 1 ? 'membro' : 'membros'}`,
    },
    {
      chave: 'situacao',
      rotulo: 'Situação',
      conteudo: (item) =>
        item.coordenadora_sem_vinculo ? (
          <StatusBadge estado="bloqueado" icone>coordenadora sem vínculo</StatusBadge>
        ) : (
          '—'
        ),
    },
    {
      chave: 'acoes',
      rotulo: 'Ações',
      acao: true,
      conteudo: (item) => (
        <Button
          type="button"
          variant={item.id === equipe?.id ? 'secondary' : 'outline'}
          size="sm"
          onClick={() => void abrirEquipe(item.id ?? '')}
        >
          Abrir
        </Button>
      ),
    },
  ]

  const colunasMembros: ColunaTabela<NonNullable<Equipe['membros']>[number]>[] = [
    {
      chave: 'pessoa',
      rotulo: 'Pessoa',
      principal: true,
      conteudo: (membro) => <CelulaPessoa nome={membro.nome ?? '—'} />,
    },
    {
      chave: 'situacao',
      rotulo: 'Situação',
      conteudo: (membro) =>
        membro.sem_vinculo ? (
          <StatusBadge estado="bloqueado" icone>sem vínculo</StatusBadge>
        ) : (
          <StatusBadge estado="vigente" />
        ),
    },
  ]

  if (escreve) {
    colunasMembros.push({
      chave: 'acoes',
      rotulo: 'Ações',
      acao: true,
      conteudo: (membro) => (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={enviando}
          onClick={() => void executar(
            () => retirarMembroEquipe(equipe?.id ?? '', membro.usuario_id ?? ''),
            'Membro retirado da equipe.',
          )}
        >
          Retirar
        </Button>
      ),
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        preTitulo="Sessões e escalas"
        descricao="Cada coordenadora monta a própria equipe de auxiliares; a escala de uma sessão nasce de uma delas. Uma auxiliar pode estar em mais de uma equipe."
      />

      {erro && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      )}

      {ebis.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {ebis.map((ebi) => (
            <Button
              key={ebi.id}
              type="button"
              size="sm"
              variant={ebi.id === ebiId ? 'default' : 'outline'}
              onClick={() => setEbiId(ebi.id ?? '')}
            >
              {ebi.nome}
            </Button>
          ))}
        </div>
      )}

      <SectionCard
        titulo="Equipes do EBI"
        descricao="Abra uma equipe para ver e ajustar os membros."
        icone={UsersRoundIcon}
      >
        <div className="flex flex-col gap-4">
          <TabelaResponsiva
            colunas={colunasEquipes}
            itens={equipes}
            carregando={carregando}
            mensagemVazio="Nenhuma equipe criada neste EBI."
            rotulo="Equipes do EBI"
          />
          {podeCriar && (
            <Button type="button" className="self-start" disabled={enviando} onClick={() => void criarMinha()}>
              <UserPlusIcon aria-hidden="true" />
              Criar minha equipe
            </Button>
          )}
        </div>
      </SectionCard>

      {equipe && (
        <SectionCard
          icone={UsersIcon}
          titulo={(
            <span className="flex flex-wrap items-center gap-2">
              Equipe de {equipe.coordenadora_nome ?? 'coordenadora'}
              {equipe.coordenadora_sem_vinculo && (
                <StatusBadge estado="bloqueado" icone>coordenadora sem vínculo</StatusBadge>
              )}
            </span>
          )}
          descricao={
            escreve
              ? 'Você é a dona desta equipe e pode incluir e retirar pessoas.'
              : 'Somente a dona da equipe inclui e retira pessoas.'
          }
        >
          <div className="flex flex-col gap-4">
            <TabelaResponsiva
              colunas={colunasMembros}
              itens={equipe.membros ?? []}
              mensagemVazio="Equipe ainda sem membros."
              rotulo="Membros da equipe"
            />

            {escreve && (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium">Incluir da equipe do EBI</p>
                {disponiveis.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Ninguém disponível para incluir.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {disponiveis.map((pessoa) => (
                      <Button
                        key={pessoa.usuario_id}
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={enviando}
                        onClick={() => void executar(
                          () => incluirMembroEquipe(equipe.id ?? '', pessoa.usuario_id ?? ''),
                          'Membro incluído na equipe.',
                        )}
                      >
                        {pessoa.nome}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </SectionCard>
      )}
    </div>
  )
}
