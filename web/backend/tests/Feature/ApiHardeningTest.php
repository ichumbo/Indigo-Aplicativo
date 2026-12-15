<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\TestCase;

class ApiHardeningTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(string $role): User
    {
        return User::create([
            'id' => strtolower($role).'-'.Str::random(8),
            'name' => 'Teste '.$role,
            'email' => Str::random(8).'@example.com',
            'password' => Hash::make('Senha-teste-123'),
            'role' => $role,
            'status' => 'ACTIVE',
            'is_email_verified' => true,
        ]);
    }

    public function test_excecao_em_producao_nao_vaza_trace(): void
    {
        config(['app.debug' => false, 'app.env' => 'production']);
        Route::get('/api/teste-explode', fn () => throw new \RuntimeException('segredo interno /var/www/arquivo.php'));

        $response = $this->getJson('/api/teste-explode')->assertStatus(500);

        $response->assertExactJson(['message' => 'Erro interno do servidor.']);
        $body = $response->getContent();
        $this->assertStringNotContainsString('segredo', $body);
        $this->assertStringNotContainsString('trace', $body);
        $this->assertStringNotContainsString('.php', $body);
    }

    public function test_404_e_validacao_continuam_legiveis_em_producao(): void
    {
        config(['app.debug' => false]);
        $this->getJson('/api/v1/rota-inexistente')->assertStatus(404)->assertJsonMissingPath('trace');
        $this->postJson('/api/v1/auth/login', [])->assertStatus(422)->assertJsonStructure(['message', 'errors']);
    }

    public function test_cabecalhos_de_seguranca_na_api(): void
    {
        $this->getJson('/api/v1/sync/pull?studentId=x')
            ->assertHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
            ->assertHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    }

    public function test_cors_permite_apenas_origens_configuradas(): void
    {
        config(['cors.allowed_origins' => ['https://dragoncorp.com.br']]);

        $this->withHeaders(['Origin' => 'https://dragoncorp.com.br'])
            ->getJson('/api/v1/sync/pull?studentId=x')
            ->assertHeader('Access-Control-Allow-Origin', 'https://dragoncorp.com.br');

        $malicious = $this->withHeaders(['Origin' => 'https://malicioso.example'])
            ->getJson('/api/v1/sync/pull?studentId=x');
        $this->assertNotContains(
            $malicious->headers->get('Access-Control-Allow-Origin'),
            ['*', 'https://malicioso.example'],
        );

        // App nativo não envia Origin: continua funcionando.
        $this->getJson('/api/v1/sync/pull?studentId=x')->assertOk();
    }

    public function test_cors_config_ignora_curinga_em_producao(): void
    {
        $backup = [getenv('APP_ENV'), getenv('CORS_ALLOWED_ORIGINS')];
        putenv('APP_ENV=production');
        putenv('CORS_ALLOWED_ORIGINS=*');
        $_ENV['APP_ENV'] = $_SERVER['APP_ENV'] = 'production';
        $_ENV['CORS_ALLOWED_ORIGINS'] = $_SERVER['CORS_ALLOWED_ORIGINS'] = '*';
        try {
            $config = require base_path('config/cors.php');
            $this->assertNotContains('*', $config['allowed_origins']);
            $this->assertContains('https://dragoncorp.com.br', $config['allowed_origins']);
        } finally {
            putenv('APP_ENV='.$backup[0]);
            putenv('CORS_ALLOWED_ORIGINS');
            $_ENV['APP_ENV'] = $_SERVER['APP_ENV'] = $backup[0];
            unset($_ENV['CORS_ALLOWED_ORIGINS'], $_SERVER['CORS_ALLOWED_ORIGINS']);
        }
    }

    public function test_sync_sem_token_permitido_quando_flag_desligada(): void
    {
        config(['services.sync.require_auth' => false]);
        $this->getJson('/api/v1/sync/pull?studentId=x')->assertOk();
    }

    public function test_sync_sem_token_bloqueado_quando_flag_ligada(): void
    {
        config(['services.sync.require_auth' => true]);
        $this->getJson('/api/v1/sync/pull?studentId=x')->assertStatus(401);
        $this->postJson('/api/v1/sync/push', ['executedSets' => []])->assertStatus(401);
        $this->postJson('/api/v1/evolution/record-set', ['studentId' => 'x'])->assertStatus(401);
    }

    public function test_token_invalido_retorna_401(): void
    {
        $this->withToken('token-invalido')->getJson('/api/v1/sync/pull?studentId=x')->assertStatus(401);
    }

    public function test_treinador_so_acessa_proprio_trainer_id(): void
    {
        $trainer = $this->makeUser('TRAINER');
        $token = $trainer->createToken('t')->plainTextToken;

        $this->withToken($token)->getJson('/api/v1/sync/pull?trainerId='.$trainer->id)->assertOk();
        $this->withToken($token)->getJson('/api/v1/sync/pull?trainerId=outro-treinador')->assertStatus(403);
        $this->withToken($token)->getJson('/api/v1/sync/pull?studentId=aluno-alheio')->assertStatus(403);
    }

    public function test_aluno_nao_envia_dados_de_outro_aluno(): void
    {
        $student = $this->makeUser('STUDENT');
        $token = $student->createToken('t')->plainTextToken;

        $this->withToken($token)->getJson('/api/v1/sync/pull?studentId='.$student->id)->assertOk();
        $this->withToken($token)->postJson('/api/v1/sync/push', [
            'executedSets' => [['studentId' => 'outro-aluno', 'exerciseId' => 'e', 'exerciseName' => 'E']],
        ])->assertStatus(403);
        $this->withToken($token)->postJson('/api/v1/evolution/record-set', ['studentId' => 'outro-aluno'])
            ->assertStatus(403);
    }
}
