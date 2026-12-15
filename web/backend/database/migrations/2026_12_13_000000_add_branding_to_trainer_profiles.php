<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('trainer_profiles', function (Blueprint $table) {
            $table->string('brand_primary_color', 7)->nullable();
            $table->string('brand_logo_url', 2048)->nullable();
            $table->string('brand_name', 80)->nullable();
            $table->string('brand_slogan', 120)->nullable();
            $table->string('brand_motivational_phrase', 200)->nullable();
            $table->timestamp('brand_updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('trainer_profiles', function (Blueprint $table) {
            $table->dropColumn([
                'brand_primary_color',
                'brand_logo_url',
                'brand_name',
                'brand_slogan',
                'brand_motivational_phrase',
                'brand_updated_at',
            ]);
        });
    }
};
