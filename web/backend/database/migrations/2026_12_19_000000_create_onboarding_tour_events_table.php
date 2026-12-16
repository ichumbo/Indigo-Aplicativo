<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Aditiva: métrica anônima dos tutoriais (concluído/pulado por módulo).
 * Sem user_id, sem texto livre: só o id do módulo, o evento e a data.
 * Não altera tabelas existentes.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('onboarding_tour_events')) {
            return;
        }

        Schema::create('onboarding_tour_events', function (Blueprint $table) {
            $table->id();
            $table->string('module', 60);
            $table->string('event', 20);
            $table->timestamp('created_at')->useCurrent();
            $table->index(['module', 'event']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('onboarding_tour_events');
    }
};
