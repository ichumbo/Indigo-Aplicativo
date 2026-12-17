<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OnboardingProgressApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function state(string $userId): array
    {
        return [
            'schema' => 1,
            'userId' => $userId,
            'updatedAt' => 1700000000000,
            'lastSeenAppVersion' => '1.0.0',
            'tours' => [
                'web.dashboard' => ['status' => 'completed', 'stepIndex' => 2, 'version' => 1, 'updatedAt' => 1700000000000],
                'app.students' => ['status' => 'paused', 'stepIndex' => 1, 'version' => 1, 'updatedAt' => 1700000000001],
            ],
        ];
    }

    public function test_requires_authentication(): void
    {
        $this->getJson('/api/v1/onboarding/progress')->assertUnauthorized();
        $this->putJson('/api/v1/onboarding/progress', ['state' => $this->state('trainer-main')])->assertUnauthorized();
    }

    public function test_user_saves_and_reads_own_progress(): void
    {
        $trainer = User::find('trainer-main');

        $this->actingAs($trainer, 'sanctum')->getJson('/api/v1/onboarding/progress')
            ->assertOk()
            ->assertJsonPath('state', null);

        $this->actingAs($trainer, 'sanctum')->putJson('/api/v1/onboarding/progress', ['state' => $this->state('trainer-main')])
            ->assertOk()
            ->assertJson(['state' => ['tours' => ['app.students' => ['stepIndex' => 1]]]]);

        $this->actingAs($trainer, 'sanctum')->getJson('/api/v1/onboarding/progress')
            ->assertOk()
            ->assertJsonPath('state.userId', 'trainer-main')
            ->assertJson(['state' => ['tours' => ['web.dashboard' => ['status' => 'completed']]]]);
    }

    public function test_progress_is_isolated_per_user(): void
    {
        $this->actingAs(User::find('trainer-main'), 'sanctum')
            ->putJson('/api/v1/onboarding/progress', ['state' => $this->state('trainer-main')])->assertOk();

        $this->actingAs(User::find('student-joao'), 'sanctum')->getJson('/api/v1/onboarding/progress')
            ->assertOk()
            ->assertJsonPath('state', null);

        $this->actingAs(User::find('student-joao'), 'sanctum')
            ->putJson('/api/v1/onboarding/progress', ['state' => $this->state('trainer-main')])
            ->assertForbidden();
    }

    public function test_rejects_invalid_payload(): void
    {
        $trainer = User::find('trainer-main');
        $bad = $this->state('trainer-main');
        $bad['tours']['web.dashboard']['status'] = 'hacked';
        $this->actingAs($trainer, 'sanctum')->putJson('/api/v1/onboarding/progress', ['state' => $bad])->assertUnprocessable();

        $badId = $this->state('trainer-main');
        $badId['tours']['<script>'] = ['status' => 'completed', 'stepIndex' => 0, 'version' => 1, 'updatedAt' => 1];
        $this->actingAs($trainer, 'sanctum')->putJson('/api/v1/onboarding/progress', ['state' => $badId])->assertUnprocessable();
    }
}
