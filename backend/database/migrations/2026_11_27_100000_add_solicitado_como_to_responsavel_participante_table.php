<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Papel de quem abriu o pedido de vinculo (`responsavel`, `coordenadora`...).
 * A regra de duplicidade e o diálogo de assumir o vinculo sem conta so valem
 * para pedidos feitos no contexto de responsavel. Linhas antigas ficam nulas.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('responsavel_participante', function (Blueprint $table): void {
            $table->string('solicitado_como', 40)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('responsavel_participante', function (Blueprint $table): void {
            $table->dropColumn('solicitado_como');
        });
    }
};
