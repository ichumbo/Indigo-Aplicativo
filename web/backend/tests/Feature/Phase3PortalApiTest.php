<?php

namespace Tests\Feature;

use App\Models\BillingCharge;
use App\Models\ChatMessage;
use App\Models\StudentProfile;
use App\Models\User;
use App\Services\BillingLogic;
use Carbon\Carbon;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class Phase3PortalApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        Carbon::setTestNow(Carbon::parse('2026-12-15 10:00:00'));
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function main(): User
    {
        return User::find('trainer-main');
    }

    private function other(): User
    {
        return User::find('trainer-secondary');
    }

    /* ---------------------------- Mensagens ---------------------------- */

    public function test_broadcast_sends_to_linked_students_only(): void
    {
        $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/messages/broadcast', [
            'studentIds' => ['student-joao', 'student-mariana'], 'text' => 'Aula coletiva sábado às 9h',
        ])->assertCreated()->assertJsonPath('sent', 2);
        $this->assertSame(1, ChatMessage::where('conversation_id', 'conv_trainer-main_student-mariana')->where('text', 'Aula coletiva sábado às 9h')->count());

        $before = ChatMessage::count();
        $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/messages/broadcast', [
            'studentIds' => ['student-joao', 'student-isolated'], 'text' => 'X',
        ])->assertForbidden();
        $this->assertSame($before, ChatMessage::count(), 'broadcast parcial não pode criar mensagens');

        $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/messages/broadcast', ['studentIds' => [], 'text' => 'x'])->assertStatus(422);
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/messages/broadcast', ['studentIds' => ['student-joao'], 'text' => 'x'])->assertUnauthorized();
    }

    public function test_send_and_read_require_link(): void
    {
        $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/messages/send', ['studentId' => 'student-isolated', 'text' => 'oi'])->assertForbidden();
        $this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/messages/student-isolated')->assertForbidden();
        $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/messages/send', ['studentId' => 'student-joao', 'text' => 'oi'])->assertCreated();
    }

    /* ------------------------------ Agenda ----------------------------- */

    public function test_agenda_crud_is_persisted_and_scoped(): void
    {
        $t = $this->main();
        $id = $this->actingAs($t, 'sanctum')->postJson('/api/v1/agenda', [
            'title' => 'Treino A', 'type' => 'training', 'date' => '2026-12-17', 'time' => '07:30', 'studentId' => 'student-joao',
        ])->assertCreated()->assertJsonPath('event.time', '07:30')->json('event.id');

        $this->actingAs($t, 'sanctum')->getJson('/api/v1/agenda')->assertOk()->assertJsonCount(1, 'events')->assertJsonPath('events.0.studentName', 'Joao Silva');

        $this->actingAs($t, 'sanctum')->putJson("/api/v1/agenda/$id", ['date' => '2026-12-18'])
            ->assertOk()->assertJsonPath('event.date', '2026-12-18')->assertJsonPath('event.time', '07:30');

        $this->actingAs($this->other(), 'sanctum')->putJson("/api/v1/agenda/$id", ['title' => 'hack'])->assertNotFound();
        $this->actingAs($this->other(), 'sanctum')->deleteJson("/api/v1/agenda/$id")->assertNotFound();
        $this->actingAs($t, 'sanctum')->postJson('/api/v1/agenda', ['title' => 'x', 'type' => 'training', 'studentId' => 'student-isolated'])->assertForbidden();

        $this->actingAs($t, 'sanctum')->deleteJson("/api/v1/agenda/$id")->assertOk();
        $this->actingAs($t, 'sanctum')->getJson('/api/v1/agenda')->assertJsonCount(0, 'events');
    }

    /* ---------------------------- Financeiro --------------------------- */

    public function test_plan_created_after_due_day_bills_current_month(): void
    {
        // Hoje 15/12, vencimento dia 5: a cobrança de dezembro existe (vence hoje), não some para janeiro.
        $res = $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/billing/plans', [
            'studentId' => 'student-joao', 'amountCents' => 25000, 'dueDay' => 5, 'periodicity' => 'monthly', 'startDate' => '2026-12-15',
        ])->assertCreated();
        $res->assertJsonCount(1, 'charges')->assertJsonPath('charges.0.dueDate', '2026-12-15')->assertJsonPath('charges.0.status.kind', 'due_today');

        $this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/billing/summary?month=2026-12')
            ->assertOk()->assertJsonPath('summary.expectedCents', 25000)->assertJsonPath('summary.upcomingCount', 1);
    }

    public function test_billing_flow_generate_pay_undo_and_overdue(): void
    {
        $t = $this->main();
        $planId = $this->actingAs($t, 'sanctum')->postJson('/api/v1/billing/plans', [
            'studentId' => 'student-mariana', 'amountCents' => 30000, 'dueDay' => 10, 'startDate' => '2026-11-01',
        ])->assertCreated()->json('plan.id');

        // nov/10 (atrasada) + dez/10 (atrasada 5 dias)
        $charges = $this->actingAs($t, 'sanctum')->getJson('/api/v1/billing/charges')->assertOk()->json('charges');
        $this->assertCount(2, $charges);
        $this->actingAs($t, 'sanctum')->getJson('/api/v1/billing/charges?month=2026-12&filter=overdue')
            ->assertJsonCount(1, 'charges')->assertJsonPath('charges.0.status.days', 5);

        // gerar janeiro é idempotente
        $this->actingAs($t, 'sanctum')->postJson('/api/v1/billing/charges/generate', ['month' => '2027-01'])->assertOk()->assertJsonPath('created', 1);
        $this->actingAs($t, 'sanctum')->postJson('/api/v1/billing/charges/generate', ['month' => '2027-01'])->assertOk()->assertJsonPath('created', 0);

        $cid = BillingLogic::chargeId($planId, '2026-12-10');
        $this->actingAs($t, 'sanctum')->postJson('/api/v1/billing/charges/'.rawurlencode($cid).'/pay', ['method' => 'pix'])
            ->assertOk()->assertJsonPath('charge.status.kind', 'paid')->assertJsonPath('charge.paidAt', '2026-12-15');
        $this->actingAs($t, 'sanctum')->getJson('/api/v1/billing/summary?month=2026-12')
            ->assertJsonPath('summary.receivedCents', 30000)->assertJsonPath('summary.overdueTotalCount', 1);

        $this->actingAs($t, 'sanctum')->postJson('/api/v1/billing/charges/'.rawurlencode($cid).'/undo')
            ->assertOk()->assertJsonPath('charge.status.kind', 'overdue');
        $this->assertNull(BillingCharge::find($cid)->paid_at);
    }

    public function test_billing_is_owner_scoped(): void
    {
        $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/billing/plans', [
            'studentId' => 'student-isolated', 'amountCents' => 1000, 'dueDay' => 5,
        ])->assertForbidden();

        $planId = $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/billing/plans', [
            'studentId' => 'student-joao', 'amountCents' => 20000, 'dueDay' => 20, 'startDate' => '2026-12-01',
        ])->json('plan.id');
        $cid = BillingLogic::chargeId($planId, '2026-12-20');

        $o = $this->other();
        $this->actingAs($o, 'sanctum')->getJson('/api/v1/billing/charges')->assertOk()->assertJsonCount(0, 'charges');
        $this->actingAs($o, 'sanctum')->postJson('/api/v1/billing/charges/'.rawurlencode($cid).'/pay')->assertNotFound();
        $this->actingAs($o, 'sanctum')->putJson("/api/v1/billing/plans/$planId", ['amountCents' => 1])->assertNotFound();
        $this->actingAs(User::find('student-joao'), 'sanctum')->getJson('/api/v1/billing/charges')->assertForbidden();
    }

    public function test_billing_logic_matches_app_rules(): void
    {
        $this->assertSame('2027-02-28', BillingLogic::dueDateIn(2027, 2, 31));
        $this->assertSame(['2026-11-30', '2026-12-31'], BillingLogic::planDueDates(['dueDay' => 31, 'periodicity' => 'monthly', 'startDate' => '2026-11-01'], '2026-12-31'));
        $this->assertSame(['2026-12-20'], BillingLogic::planDueDates(['dueDay' => 1, 'periodicity' => 'single', 'startDate' => '2026-12-20'], '2026-12-31'));
        $this->assertSame('overdue', BillingLogic::status('2026-12-10', null, null, '2026-12-15')['kind']);
    }

    /* ----------------------------- Check-ins ---------------------------- */

    public function test_student_sends_checkin_and_trainer_reads_with_alerts(): void
    {
        $student = User::find('student-joao');
        $payload = ['sleep' => 4, 'energy' => 4, 'stress' => 2, 'diet' => 4, 'training' => 5];
        Carbon::setTestNow(Carbon::parse('2026-12-08 10:00:00'));
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/checkins', $payload)->assertCreated()->assertJsonPath('checkin.weekKey', '2026-W50');
        Carbon::setTestNow(Carbon::parse('2026-12-15 10:00:00'));
        $this->actingAs($student, 'sanctum')->postJson('/api/v1/checkins', ['sleep' => 1, 'energy' => 3, 'stress' => 5, 'diet' => 4, 'training' => 4, 'pain' => ['has' => true, 'location' => 'Joelho', 'intensity' => 6]])
            ->assertCreated()->assertJsonPath('checkin.weekKey', '2026-W51');

        $res = $this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/checkins')->assertOk()
            ->assertJsonPath('summary.students', 2)->assertJsonPath('summary.answered', 1)->assertJsonPath('summary.responseRate', 50);
        $joao = collect($res->json('students'))->firstWhere('studentId', 'student-joao');
        $metrics = array_column($joao['alerts'], 'metric');
        $this->assertContains('pain', $metrics);
        $this->assertContains('sleep', $metrics);
        $this->assertContains('stress', $metrics);

        $this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/checkins?studentId=student-isolated')->assertForbidden();
        $this->actingAs($this->other(), 'sanctum')->getJson('/api/v1/checkins?studentId=student-joao')->assertForbidden();
        $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/checkins', $payload)->assertForbidden();
    }

    /* ----------------------------- Rankings ----------------------------- */

    public function test_rankings_only_include_linked_students(): void
    {
        foreach (['frequency', 'evolution'] as $metric) {
            $items = $this->actingAs($this->main(), 'sanctum')->getJson("/api/v1/rankings?metric=$metric&period=year")->assertOk()->json('items');
            $ids = array_column($items, 'studentId');
            sort($ids);
            $this->assertSame(['student-joao', 'student-mariana'], $ids);
            $this->assertSame(1, $items[0]['position']);
        }
        $this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/rankings?metric=x')->assertStatus(422);
    }

    /* ----------------------------- Dashboard ---------------------------- */

    public function test_dashboard_average_adherence_is_computed(): void
    {
        StudentProfile::where('id', 'student-joao')->update(['follow_up_summary' => json_encode(['adherencePercent' => 80])]);
        StudentProfile::where('id', 'student-mariana')->update(['follow_up_summary' => json_encode(['adherencePercent' => 61])]);
        $this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/dashboard')->assertOk()
            ->assertJsonPath('stats.averageAdherence', 71)->assertJsonPath('stats.adherenceSample', 2);
    }
}
