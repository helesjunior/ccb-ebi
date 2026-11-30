<?php

namespace App\Http\Requests\Participantes;

use App\Domain\Identidade\Services\ContextoAtuacao;
use App\Support\ProblemException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Cadastro da crianca com pedido de vinculo, so no contexto de responsavel (RF-02, RF-03). */
class CadastrarDependenteRequest extends FormRequest
{
    /** Roda antes das regras: a coordenadora recebe 403 mesmo com corpo invalido. */
    public function authorize(): bool
    {
        $c = $this->attributes->get('contexto_atuacao');
        if (! $c instanceof ContextoAtuacao || $c->papelCodigo !== 'responsavel') {
            throw new ProblemException('acesso_negado', 'Acesso negado', 403, 'Pedido de vínculo é feito no contexto de responsável.');
        }

        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'nome' => ['required', 'string', 'max:255'],
            'nome_social' => ['nullable', 'string', 'max:255'],
            'data_nascimento' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'ebi_id' => ['required', 'string', Rule::exists('ebis', 'id')->where('status', 'ativo')],
            'responsavel_nome' => ['required', 'string', 'max:255'],
            // Obrigatorio: `solicitar` tem default `responsavel`, que esconderia a falta.
            'tipo_relacao' => ['required', 'string', 'max:50'],
            'responsavel_telefone' => ['nullable', 'string', 'max:30'],
        ];
    }
}
