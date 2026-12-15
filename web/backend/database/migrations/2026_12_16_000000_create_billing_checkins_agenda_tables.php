<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Fase 3 do portal do personal: financeiro (planos + cobranças), check-ins semanais
 * e agenda persistida. Valores em centavos; datas como DATE (sem fuso).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('billing_plans', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->string('trainer_id')->index();
            $table->string('student_id')->index();
            $table->unsignedInteger('amount_cents');
            $table->unsignedTinyInteger('due_day');
            $table->string('periodicity', 20)->default('monthly');
            $table->date('start_date');
            $table->string('status', 20)->default('active');
            $table->unsignedSmallInteger('lessons')->nullable();
            $table->timestamps();
            $table->unique(['trainer_id', 'student_id']);
        });

        Schema::create('billing_charges', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->string('trainer_id')->index();
            $table->string('plan_id')->index();
            $table->string('student_id')->index();
            $table->unsignedInteger('amount_cents');
            $table->date('due_date');
            $table->date('paid_at')->nullable();
            $table->string('method', 20)->nullable();
            $table->date('cancelled_at')->nullable();
            $table->timestamps();
            $table->index(['trainer_id', 'due_date']);
        });

        Schema::create('weekly_checkins', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->string('student_id')->index();
            $table->string('week_key', 10);
            $table->unsignedTinyInteger('sleep');
            $table->unsignedTinyInteger('energy');
            $table->unsignedTinyInteger('stress');
            $table->boolean('pain_has')->default(false);
            $table->string('pain_location', 60)->nullable();
            $table->unsignedTinyInteger('pain_intensity')->nullable();
            $table->unsignedTinyInteger('diet');
            $table->unsignedTinyInteger('training');
            $table->decimal('weight_kg', 5, 1)->nullable();
            $table->text('comment')->nullable();
            $table->timestamps();
            $table->unique(['student_id', 'week_key']);
        });

        Schema::create('agenda_events', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->string('trainer_id')->index();
            $table->string('student_id')->nullable()->index();
            $table->string('type', 30)->default('training');
            $table->string('title');
            $table->text('notes')->nullable();
            $table->dateTime('start_at');
            $table->unsignedSmallInteger('duration_minutes')->default(60);
            $table->string('status', 20)->default('scheduled');
            $table->timestamps();
            $table->index(['trainer_id', 'start_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('agenda_events');
        Schema::dropIfExists('weekly_checkins');
        Schema::dropIfExists('billing_charges');
        Schema::dropIfExists('billing_plans');
    }
};
