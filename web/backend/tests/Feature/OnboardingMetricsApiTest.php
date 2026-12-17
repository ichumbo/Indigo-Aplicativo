<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class OnboardingMetricsApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_requires_authentication(): void
    {
        $this->postJson('/api/v1/onboarding/events', ['event' => 'tour_completed', 'module' => 'alunos'])->assertUnauthorized();
        $this->getJson('/api/v1/admin/onboarding/metrics')->assertUnauthorized();
    }

    public function test_stores_only_module_and_event_without_user(): void
    {
        $this->actingAs(User::find('trainer-main'), 'sanctum')
            ->postJson('/api/v1/onboarding/events', [
                'event' => 'tour_completed',
                'module' => 'alunos',
                'userId' => 'trainer-main',
                'email' => 'x@example.com',
            ])
            ->assertStatus(202);

        $this->assertSame(['id', 'module', 'event', 'created_at'], Schema::getColumnListing('onboarding_tour_events'));
        $row = DB::table('onboarding_tour_events')->first();
        $this->assertSame('alunos', $row->module);
        $this->assertSame('tour_completed', $row->event);
    }

    public function test_rejects_other_events_and_invalid_module(): void
    {
        $trainer = User::find('trainer-main');
        foreach ([
            ['event' => 'step_viewed', 'module' => 'alunos'],
            ['event' => 'tour_started', 'module' => 'alunos'],
            ['event' => 'tour_skipped', 'module' => 'Alunos <script>'],
            ['event' => 'tour_skipped', 'module' => str_repeat('a', 61)],
            ['event' => 'tour_skipped'],
        ] as $payload) {
            $this->actingAs($trainer, 'sanctum')->postJson('/api/v1/onboarding/events', $payload)->assertStatus(422);
        }
        $this->assertSame(0, DB::table('onboarding_tour_events')->count());
    }

    public function test_admin_sees_aggregates_by_module(): void
    {
        $trainer = User::find('trainer-main');
        foreach (['tour_completed', 'tour_completed', 'tour_completed', 'tour_skipped'] as $event) {
            $this->actingAs($trainer, 'sanctum')->postJson('/api/v1/onboarding/events', ['event' => $event, 'module' => 'alunos'])->assertStatus(202);
        }
        $this->actingAs($trainer, 'sanctum')->postJson('/api/v1/onboarding/events', ['event' => 'tour_skipped', 'module' => 'admin-vinculos'])->assertStatus(202);

        $this->actingAs(User::find('admin-master-user'), 'sanctum')
            ->getJson('/api/v1/admin/onboarding/metrics')
            ->assertOk()
            ->assertExactJson(['data' => [
                ['module' => 'admin-vinculos', 'completed' => 0, 'skipped' => 1, 'completionRate' => 0],
                ['module' => 'alunos', 'completed' => 3, 'skipped' => 1, 'completionRate' => 0.75],
            ]]);
    }

    public function test_admin_panel_route_records_metric(): void
    {
        $this->actingAs(User::find('admin-master-user'), 'sanctum')
            ->postJson('/api/v1/admin/onboarding/events', ['event' => 'tour_completed', 'module' => 'admin-seguranca'])
            ->assertStatus(202);
        $this->assertSame(1, DB::table('onboarding_tour_events')->where('module', 'admin-seguranca')->count());
    }

    public function test_non_admin_cannot_read_metrics(): void
    {
        $this->actingAs(User::find('trainer-main'), 'sanctum')
            ->getJson('/api/v1/admin/onboarding/metrics')
            ->assertForbidden();
    }
}
