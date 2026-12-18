import { useCallback, useEffect, useState } from 'react'
import { UserCheckIcon, UserPlusIcon, UsersIcon, UsersRoundIcon } from 'lucide-react'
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
  type MotivoTransferencia,
  transferirDonaEquipe,
} from '../api/escalas'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CelulaPessoa } from '../components/CelulaPessoa'
import { ConfirmarAcao } from '../components/ConfirmarAcao'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { StatusBadge } from '../components/StatusBadge'
import { TabelaResponsiva, type ColunaTabela } from '../components/TabelaResponsiva'

import { TransferirConducao } from './escalas/TransferirConducao'

type Usuario = components['schemas']['Usuario']

/** Por que uma escala do lote ficou com a coordenação anterior (02-spec 5.6). */
const MOTIVOS_IGNORADA: Record<string, string> = {
  membro_ja_escalado:
    'a nova coordenadora já é auxiliar na escala, que continua com a coordenação anterior',
  coordenadora_invalida:
    'a nova coordenadora não tem vínculo na data da sessão, que continua com a coordenação anterior',
}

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
  // Escalas do lote que ficaram com a coordenação anterior, por equipe.
  const [ignoradas, setIgnoradas] = useState<{
    equipeId: string
    itens: { escala_id: string; motivo: string }[]
  } | null>(null)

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
  // Coordenadoras vigentes do EBI que podem assumir, sem a dona atual.
  const coordenadoras = candidatos
    .filter((pessoa) => pessoa.papeis.some((papel) => ['coordenadora', 'coordenadora_chefe'].includes(papel)))
    .filter((pessoa) => pessoa.usuario_id !== equipe?.coordenadora_id)
    .map((pessoa) => ({ id: pessoa.usuario_id, nome: pessoa.nome }))

  /**
   * Registra as escalas que o lote não moveu e recarrega a tela pela equipe
   * transferida — `carregarEquipes` sozinho abriria a primeira da lista.
   */
  async function aposTransferir(
    equipeId: string,
    escalasIgnoradas: { escala_id: string; motivo: string }[] | undefined,
  ) {
    setIgnoradas(
      escalasIgnoradas && escalasIgnoradas.length > 0
        ? { equipeId, itens: escalasIgnoradas }
        : null,
    )
    await Promise.all([carregarEquipes(), carregarCandidatos()])
    await abrirEquipe(equipeId)
  }

  /** Transfere a equipe e as escalas futuras (ADR-0037). */
  async function transferirEquipe(
    coordenadoraId: string,
    motivo: MotivoTransferencia,
  ): Promise<boolean> {
    const id = equipe?.id
    if (!id || enviando) return false
    setEnviando(true)
    setErro(null)
    const { escalasIgnoradas, error } = await transferirDonaEquipe(id, coordenadoraId, motivo)
    setEnviando(false)
    if (error) {
      setErro(lerErro(error, 'Não foi possível transferir a equipe.').detail)
      return false
    }
    toast.success('Equipe transferida.')
    await aposTransferir(id, escalasIgnoradas)
    return true
  }

  /** A coordenadora vigente sem equipe assume esta equipe para si. */
  async function assumirEquipe() {
    const id = equipe?.id
    if (!id || !eu || enviando) return
    setEnviando(true)
    setErro(null)
    const { escalasIgnoradas, error } = await transferirDonaEquipe(id, eu, 'outro')
    setEnviando(false)
    if (error) {
      setErro(lerErro(error, 'Não foi possível assumir a equipe.').detail)
      return
    }
    toast.success('Você assumiu a equipe.')
    await aposTransferir(id, escalasIgnoradas)
  }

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

            {ignoradas && ignoradas.equipeId === equipe.id && (
              <Alert>
                <AlertDescription>
                  <p className="font-medium">
                    {ignoradas.itens.length === 1
                      ? '1 escala continua com a coordenação anterior:'
                      : `${ignoradas.itens.length} escalas continuam com a coordenação anterior:`}
                  </p>
                  <ul className="mt-1 list-disc pl-5">
                    {ignoradas.itens.map((item) => (
                      <li key={item.escala_id}>{MOTIVOS_IGNORADA[item.motivo] ?? item.motivo}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {(equipe.pode_transferir || (equipe.pode_assumir && eu !== '')) && (
              <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                {equipe.pode_transferir && (
                  <TransferirConducao
                    rotulo="Transferir equipe"
                    titulo="Transferir esta equipe?"
                    impacto="A equipe e as escalas futuras passam para a nova coordenadora; a aprovação das escalas é mantida."
                    aviso="As escalas que ela não puder assumir continuam com a coordenação atual."
                    candidatas={coordenadoras}
                    enviando={enviando}
                    aoTransferir={transferirEquipe}
                  />
                )}
                {equipe.pode_assumir && eu !== '' && (
                  <ConfirmarAcao
                    titulo="Assumir esta equipe?"
                    descricao="Você passa a ser a dona desta equipe e das escalas futuras dela. As escalas que você não puder assumir continuam com a coordenação atual; a aprovação é mantida."
                    rotuloConfirmar="Assumir equipe"
                    destrutiva={false}
                    onConfirmar={() => void assumirEquipe()}
                  >
                    <Button type="button" variant="outline" disabled={enviando}>
                      <UserCheckIcon aria-hidden="true" />
                      Assumir equipe
                    </Button>
                  </ConfirmarAcao>
                )}
              </div>
            )}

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
