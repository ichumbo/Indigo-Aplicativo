<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workout_templates', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->string('trainer_id')->index();
            $table->string('name');
            $table->string('objective')->nullable();
            $table->string('level')->default('intermediario');
            $table->integer('frequency_per_week')->default(3);
            $table->integer('duration_days')->default(60);
            $table->text('notes')->nullable();
            $table->json('sessions');
            $table->unsignedInteger('times_applied')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('workout_templates');
    }
};
