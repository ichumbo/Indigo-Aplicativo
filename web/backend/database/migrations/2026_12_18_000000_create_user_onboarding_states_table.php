<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Aditiva: só cria tabela nova para o progresso dos tutoriais guiados
 * (sincronização entre app e portal). Não altera tabelas existentes.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('user_onboarding_states')) {
            return;
        }

        Schema::create('user_onboarding_states', function (Blueprint $table) {
            $table->string('user_id')->primary();
            $table->json('state');
            $table->timestamps();
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_onboarding_states');
    }
};
