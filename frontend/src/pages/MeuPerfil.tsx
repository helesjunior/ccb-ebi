import type { Usuario } from '../api/sessao'
import { PageHeader } from '../components/PageHeader'
import { rotuloPapel } from '@/lib/formatos'
import { Badge } from '@/components/ui/badge'
import { DadosForm } from './perfil/DadosForm'
import { SenhaForm } from './perfil/SenhaForm'
import { SegurancaMfa } from './perfil/SegurancaMfa'

interface MeuPerfilProps {
  usuario: Usuario
  onAtualizado: (usuario: Usuario) => void
}

/**
 * Meu perfil: dados pessoais, troca de senha e segurança (MFA). O cabeçalho
 * resume a identidade; os três cartões cuidam da auto-gestão do usuário.
 */
export function MeuPerfil({ usuario, onAtualizado }: MeuPerfilProps) {
  const papeis = usuario.papeis ?? []

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        preTitulo="Minha conta"
        titulo={
          <span data-testid="perfil-nome" className="text-xl">
            {usuario.nome}
          </span>
        }
        descricao={usuario.email}
        acoes={
          <div className="flex flex-wrap gap-2">
            {papeis.length > 0 ? (
              papeis.map((p) => (
                <Badge key={p} variant="secondary">
                  {rotuloPapel(p)}
                </Badge>
              ))
            ) : (
              <Badge variant="outline">sem papéis</Badge>
            )}
          </div>
        }
      />

      <div className="grid items-start gap-6 md:grid-cols-2">
        <DadosForm usuario={usuario} onAtualizado={onAtualizado} />
        <SenhaForm />
        <div className="md:col-span-2">
          <SegurancaMfa usuario={usuario} onAtualizado={onAtualizado} />
        </div>
      </div>
    </section>
  )
}
