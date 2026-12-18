<?php

namespace App\Http\Requests\Escalas;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Corpo das duas transferencias de conducao (ADR-0037): a nova dona e uma
 * coordenadora vigente do EBI. O motivo e um enum fechado, sem texto livre,
 * para o registro de auditoria.
 */
class TransferirDonaRequest extends FormRequest
{
    /** Motivos aceitos na transferencia, iguais aos do dominio. */
    public const MOTIVOS = ['falta_na_sessao', 'afastamento', 'redistribuicao', 'outro'];

    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'coordenadora_id' => ['required', 'string', 'max:26'],
            'motivo' => ['sometimes', 'string', Rule::in(self::MOTIVOS)],
        ];
    }
}
