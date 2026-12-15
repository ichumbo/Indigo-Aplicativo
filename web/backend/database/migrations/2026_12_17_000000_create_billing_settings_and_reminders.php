<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('billing_settings', function (Blueprint $table) {
            $table->string('trainer_id')->primary();
            $table->string('pix_key', 140)->nullable();
            $table->text('message_template')->nullable();
            $table->unsignedTinyInteger('days_before')->default(3);
            $table->boolean('remind_due_today')->default(true);
            $table->boolean('remind_overdue')->default(true);
            $table->timestamps();
        });
        Schema::table('billing_charges', function (Blueprint $table) {
            $table->date('reminded_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('billing_charges', function (Blueprint $table) {
            $table->dropColumn('reminded_at');
        });
        Schema::dropIfExists('billing_settings');
    }
};
