<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SecurityHardeningTest extends TestCase
{
    use RefreshDatabase;

    public function test_sync_pull_sem_filtro_nao_expoe_todos_os_dados(): void
    {
        $this->getJson('/api/v1/sync/pull')->assertStatus(422);
    }

    public function test_sync_pull_com_filtro_continua_funcionando(): void
    {
        $this->getJson('/api/v1/sync/pull?studentId=inexistente')
            ->assertOk()
            ->assertJsonStructure(['workouts', 'assessments']);
    }

    public function test_login_publico_tem_rate_limit(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/v1/auth/login', ['email' => 'x@example.com', 'password' => 'errada']);
        }

        $this->postJson('/api/v1/auth/login', ['email' => 'x@example.com', 'password' => 'errada'])
            ->assertStatus(429);
    }

    public function test_config_debug_desligado_em_producao(): void
    {
        $original = getenv('APP_ENV');
        putenv('APP_ENV=production');
        putenv('APP_DEBUG=true');
        $_ENV['APP_ENV'] = $_SERVER['APP_ENV'] = 'production';
        $_ENV['APP_DEBUG'] = $_SERVER['APP_DEBUG'] = 'true';
        try {
            $config = require base_path('config/app.php');
            $this->assertFalse($config['debug']);
        } finally {
            putenv('APP_ENV='.$original);
            putenv('APP_DEBUG');
            $_ENV['APP_ENV'] = $_SERVER['APP_ENV'] = $original;
            unset($_ENV['APP_DEBUG'], $_SERVER['APP_DEBUG']);
        }
    }
}
