<?php

namespace Tests\Feature;

use App\Models\PhysicalAssessment;
use App\Models\TrainingPlan;
use App\Models\TrainingSession;
use App\Models\User;
use App\Models\WorkoutTemplate;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WorkoutTemplatesApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function trainer(): User
    {
        return User::find('trainer-main');
    }

    private function sessions(int $count = 2): array
    {
        $out = [];
        for ($i = 0; $i < $count; $i++) {
            $out[] = [
                'name' => 'Treino '.chr(65 + $i),
                'exercises' => [
                    ['name' => 'Supino reto', 'muscleGroup' => 'Peito', 'plannedSets' => 3, 'plannedSetDetails' => [['reps' => '10', 'load' => '40', 'restSeconds' => 90, 'rpe' => '8']], 'combinationId' => 'combo-1', 'combinationLabel' => 'Bi-set'],
                    ['name' => 'Crucifixo', 'muscleGroup' => 'Peito', 'plannedSets' => 3, 'combinationId' => 'combo-1', 'combinationLabel' => 'Bi-set'],
                ],
            ];
        }

        return $out;
    }

    public function test_trainer_crud_and_duplicate_templates(): void
    {
        $t = $this->trainer();
        $id = $this->actingAs($t, 'sanctum')->postJson('/api/v1/workout-templates', [
            'name' => 'Hipertrofia ABC', 'objective' => 'Hipertrofia', 'sessions' => $this->sessions(3),
        ])->assertCreated()->json('template.id');

        $this->actingAs($t, 'sanctum')->getJson('/api/v1/workout-templates')->assertOk()->assertJsonPath('total', 1);

        $this->actingAs($t, 'sanctum')->putJson("/api/v1/workout-templates/$id", ['name' => 'Hipertrofia ABC v2'])
            ->assertOk()->assertJsonPath('template.name', 'Hipertrofia ABC v2');

        $copyId = $this->actingAs($t, 'sanctum')->postJson("/api/v1/workout-templates/$id/duplicate")
            ->assertCreated()->json('template.id');
        $this->assertCount(3, WorkoutTemplate::find($copyId)->sessions);

        $this->actingAs($t, 'sanctum')->deleteJson("/api/v1/workout-templates/$copyId")->assertOk();
        $this->assertNull(WorkoutTemplate::find($copyId));
    }

    public function test_template_from_existing_workout(): void
    {
        $this->actingAs($this->trainer(), 'sanctum')->postJson('/api/v1/workout-templates', ['fromWorkoutId' => 'plan-elite-joao'])
            ->assertCreated()
            ->assertJsonCount(1, 'template.sessions')
            ->assertJsonPath('template.sessions.0.exercises.0.name', 'Supino Reto com Barra');
    }

    public function test_other_trainer_cannot_see_or_apply_template(): void
    {
        $id = $this->actingAs($this->trainer(), 'sanctum')->postJson('/api/v1/workout-templates', ['name' => 'Privado', 'sessions' => $this->sessions(1)])->json('template.id');
        $other = User::find('trainer-secondary');

        $this->actingAs($other, 'sanctum')->getJson("/api/v1/workout-templates/$id")->assertNotFound();
        $this->actingAs($other, 'sanctum')->deleteJson("/api/v1/workout-templates/$id")->assertNotFound();
        $this->actingAs($other, 'sanctum')->postJson("/api/v1/workout-templates/$id/apply", ['studentIds' => ['student-isolated']])->assertNotFound();
    }

    public function test_student_cannot_manage_templates(): void
    {
        $this->actingAs(User::find('student-joao'), 'sanctum')->getJson('/api/v1/workout-templates')->assertForbidden();
    }

    public function test_apply_template_to_many_students_as_draft_and_release(): void
    {
        $t = $this->trainer();
        $id = $this->actingAs($t, 'sanctum')->postJson('/api/v1/workout-templates', ['name' => 'Full body', 'sessions' => $this->sessions(2)])->json('template.id');

        $res = $this->actingAs($t, 'sanctum')->postJson("/api/v1/workout-templates/$id/apply", [
            'studentIds' => ['student-joao', 'student-mariana'], 'mode' => 'draft',
        ])->assertCreated()->assertJsonCount(2, 'workouts');

        foreach ($res->json('workouts') as $w) {
            $this->assertSame('rascunho', $w['status']);
            $this->assertSame(2, TrainingSession::where('plan_id', $w['id'])->where('status', 'rascunho')->count());
        }

        $this->actingAs($t, 'sanctum')->postJson("/api/v1/workout-templates/$id/apply", [
            'studentIds' => ['student-mariana'], 'mode' => 'release',
        ])->assertCreated()->assertJsonPath('workouts.0.status', 'ativo');

        $this->assertSame(3, WorkoutTemplate::find($id)->times_applied);
    }

    public function test_apply_rejects_unlinked_student_without_creating_anything(): void
    {
        $t = $this->trainer();
        $id = $this->actingAs($t, 'sanctum')->postJson('/api/v1/workout-templates', ['name' => 'Full body', 'sessions' => $this->sessions(1)])->json('template.id');
        $before = TrainingPlan::count();

        $this->actingAs($t, 'sanctum')->postJson("/api/v1/workout-templates/$id/apply", [
            'studentIds' => ['student-joao', 'student-isolated'],
        ])->assertForbidden()->assertJsonPath('studentIds.0', 'student-isolated');

        $this->actingAs($t, 'sanctum')->postJson('/api/v1/workouts/plan-elite-joao/apply', [
            'studentIds' => ['student-isolated'],
        ])->assertForbidden();

        $this->assertSame($before, TrainingPlan::count());
    }

    public function test_apply_existing_workout_copies_sessions(): void
    {
        $this->actingAs($this->trainer(), 'sanctum')->postJson('/api/v1/workouts/plan-elite-joao/apply', [
            'studentIds' => ['student-mariana'], 'mode' => 'release',
        ])->assertCreated();

        $plan = TrainingPlan::where('student_id', 'student-mariana')->latest('created_at')->first();
        $this->assertSame(1, TrainingSession::where('plan_id', $plan->id)->where('status', 'liberado')->count());
    }

    public function test_session_release_block_and_renew(): void
    {
        $t = $this->trainer();
        $this->actingAs($t, 'sanctum')->patchJson('/api/v1/workouts/plan-elite-joao/sessions/session-elite-a', ['status' => 'bloqueado'])
            ->assertOk()->assertJsonPath('session.status', 'bloqueado');
        $this->actingAs($t, 'sanctum')->patchJson('/api/v1/workouts/plan-elite-joao/sessions/session-elite-a', ['status' => 'liberado'])
            ->assertOk()->assertJsonPath('session.status', 'liberado');
        $this->actingAs($t, 'sanctum')->patchJson('/api/v1/workouts/plan-elite-joao/sessions/session-elite-a', ['status' => 'xpto'])
            ->assertUnprocessable();
        $this->actingAs(User::find('trainer-secondary'), 'sanctum')->patchJson('/api/v1/workouts/plan-elite-joao/sessions/session-elite-a', ['status' => 'bloqueado'])
            ->assertNotFound();

        $date = now()->addDays(45)->toDateString();
        $this->actingAs($t, 'sanctum')->postJson('/api/v1/workouts/plan-elite-joao/renew', ['validUntil' => $date])->assertOk();
        $this->assertSame($date, TrainingPlan::find('plan-elite-joao')->valid_until->toDateString());

        $this->actingAs($t, 'sanctum')->postJson('/api/v1/workouts/plan-elite-joao/renew', ['days' => 30])->assertOk();
        $this->assertSame(now()->addDays(75)->toDateString(), TrainingPlan::find('plan-elite-joao')->valid_until->toDateString());
    }

    public function test_update_syncs_multiple_sessions(): void
    {
        $t = $this->trainer();
        $id = $this->actingAs($t, 'sanctum')->postJson('/api/v1/workouts', [
            'studentId' => 'student-mariana', 'name' => 'ABC novo', 'objective' => 'Força', 'sessions' => $this->sessions(2), 'status' => 'rascunho',
        ])->assertCreated()->json('workout.id');

        $sessions = $this->sessions(3);
        $sessions[2]['exercises'][] = ['name' => 'Agachamento', 'muscleGroup' => 'Pernas', 'plannedSets' => 4];
        $this->actingAs($t, 'sanctum')->putJson("/api/v1/workouts/$id", ['sessions' => $sessions, 'status' => 'ativo'])->assertOk();

        $plan = TrainingPlan::with('sessions.activeVersion.exercises')->find($id);
        $this->assertCount(3, $plan->sessions);
        $this->assertSame(0, $plan->sessions->where('status', 'rascunho')->count());
        $counts = $plan->sessions->map(fn ($s) => $s->activeVersion->exercises->count())->sort()->values()->all();
        $this->assertSame([2, 2, 3], $counts);

        $this->actingAs($t, 'sanctum')->putJson("/api/v1/workouts/$id", ['sessions' => [$sessions[0]]])->assertOk();
        $this->assertSame(1, TrainingSession::where('plan_id', $id)->count());
    }

    public function test_assessment_update_and_delete_respect_owner(): void
    {
        $t = $this->trainer();
        $id = $this->actingAs($t, 'sanctum')->postJson('/api/v1/assessments', [
            'studentId' => 'student-joao', 'assessmentDate' => now()->toDateString(), 'bodyComposition' => ['weightKg' => 80, 'heightCm' => 180],
        ])->assertCreated()->json('assessment.id');

        $this->actingAs(User::find('trainer-secondary'), 'sanctum')->putJson("/api/v1/assessments/$id", ['conclusion' => 'x'])->assertNotFound();
        $this->actingAs(User::find('trainer-secondary'), 'sanctum')->deleteJson("/api/v1/assessments/$id")->assertNotFound();

        $this->actingAs($t, 'sanctum')->putJson("/api/v1/assessments/$id", ['bodyComposition' => ['weightKg' => 81, 'heightCm' => 180, 'bodyFatPercent' => 20], 'conclusion' => 'Ok'])
            ->assertOk()->assertJsonPath('assessment.conclusion', 'Ok')->assertJsonPath('assessment.body_composition.leanMassKg', 64.8);

        $this->actingAs($t, 'sanctum')->deleteJson("/api/v1/assessments/$id")->assertOk();
        $this->assertNull(PhysicalAssessment::find($id));
    }
}
