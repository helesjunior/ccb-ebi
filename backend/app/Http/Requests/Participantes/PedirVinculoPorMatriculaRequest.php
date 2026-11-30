<?php

namespace App\Http\Requests\Participantes;

use App\Domain\Identidade\Services\ContextoAtuacao;
use App\Support\ProblemException;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Pedido de vinculo por matricula e data de nascimento (RF-03). So no contexto
 * de responsavel; o formato da matricula e conferido no servico, nao aqui.
 */
class PedirVinculoPorMatriculaRequest extends FormRequest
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

    /** Maiusculas, sem espaco nem hifen. Tambem usada pelo limite por matricula. */
    public static function normalizarMatricula(string $v): string
    {
        return strtoupper((string) preg_replace('/[\s-]/', '', $v));
    }

    protected function prepareForValidation(): void
    {
        $v = $this->input('matricula');
        if (is_string($v)) {
            $this->merge(['matricula' => self::normalizarMatricula($v)]);
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'matricula' => ['required', 'string', 'max:32'],
            'data_nascimento' => ['required', 'date_format:Y-m-d'],
            'responsavel_nome' => ['required', 'string', 'max:255'],
            'tipo_relacao' => ['required', 'string', 'max:50'],
            'responsavel_telefone' => ['nullable', 'string', 'max:30'],
        ];
    }
}
