<?php

namespace Tests\Feature;

use App\Models\AppNotification;
use App\Models\BillingCharge;
use App\Models\User;
use App\Services\BillingLogic;
use Carbon\Carbon;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class BillingRemindersTest extends TestCase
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

    /** joao: 18/11 atrasado + 18/12 (vence em 3 dias); mariana: 15/12 vence hoje. */
    private function seedPlans(): array
    {
        $joao = $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/billing/plans', [
            'studentId' => 'student-joao', 'amountCents' => 25000, 'dueDay' => 18, 'periodicity' => 'monthly', 'startDate' => '2026-11-01',
        ])->assertCreated()->json('plan.id');
        $mariana = $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/billing/plans', [
            'studentId' => 'student-mariana', 'amountCents' => 18000, 'dueDay' => 15, 'periodicity' => 'monthly', 'startDate' => '2026-12-01',
        ])->assertCreated()->json('plan.id');

        return [$joao, $mariana];
    }

    public function test_settings_default_then_persist_per_owner(): void
    {
        $this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/billing/settings')->assertOk()
            ->assertJsonPath('settings.isDefault', true)->assertJsonPath('settings.daysBefore', 3)
            ->assertJsonPath('settings.remindDueToday', true)->assertJsonPath('settings.remindOverdue', true);

        $this->actingAs($this->main(), 'sanctum')->putJson('/api/v1/billing/settings', [
            'pixKey' => 'pix@personal.com', 'messageTemplate' => 'Oi {nome}, {valor} vence {vencimento}. Pix {pix}',
            'daysBefore' => 2, 'remindDueToday' => true, 'remindOverdue' => false,
        ])->assertOk()->assertJsonPath('settings.isDefault', false)->assertJsonPath('settings.pixKey', 'pix@personal.com');

        $this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/billing/settings')
            ->assertJsonPath('settings.daysBefore', 2)->assertJsonPath('settings.remindOverdue', false);

        // Outro personal não vê as preferências do primeiro.
        $this->actingAs(User::find('trainer-secondary'), 'sanctum')->getJson('/api/v1/billing/settings')
            ->assertJsonPath('settings.isDefault', true)->assertJsonPath('settings.pixKey', '');
    }

    public function test_settings_validation_auth_and_role(): void
    {
        $this->actingAs($this->main(), 'sanctum')->putJson('/api/v1/billing/settings', [
            'pixKey' => '', 'messageTemplate' => str_repeat('x', 1001), 'daysBefore' => 40, 'remindDueToday' => 'talvez', 'remindOverdue' => true,
        ])->assertStatus(422)->assertJsonValidationErrors(['messageTemplate', 'daysBefore', 'remindDueToday']);

        $this->actingAs(User::whereHas('studentProfile')->first() ?? User::where('role', 'STUDENT')->first(), 'sanctum')
            ->getJson('/api/v1/billing/reminders')->assertForbidden();

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/billing/settings')->assertUnauthorized();
        $this->putJson('/api/v1/billing/settings', [])->assertUnauthorized();
        $this->getJson('/api/v1/billing/reminders')->assertUnauthorized();
    }

    public function test_reminders_list_due_in_n_days_today_and_overdue_with_message(): void
    {
        $this->seedPlans();
        $this->actingAs($this->main(), 'sanctum')->putJson('/api/v1/billing/settings', [
            'pixKey' => 'pix@personal.com', 'messageTemplate' => null, 'daysBefore' => 3, 'remindDueToday' => true, 'remindOverdue' => true,
        ])->assertOk();

        $list = $this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/billing/reminders')->assertOk()
            ->assertJsonPath('today', '2026-12-15')->json('reminders');

        $this->assertSame(['overdue', 'due_today', 'upcoming'], array_column($list, 'kind'));
        $this->assertSame('Em atraso há 27 dias', $list[0]['label']);
        $this->assertSame(3, $list[2]['days']);
        $this->assertStringContainsString('Oi, Joao!', $list[0]['message']);
        $this->assertStringContainsString('R$ 250,00', $list[0]['message']);
        $this->assertStringContainsString('18/11/2026', $list[0]['message']);
        $this->assertStringContainsString('pix@personal.com', $list[0]['message']);
        $this->assertStringStartsWith('https://wa.me/5511987654321?text=Oi%2C%20Joao', $list[0]['whatsappUrl']);
        $this->assertStringStartsWith('https://wa.me/5511912345678?text=', $list[1]['whatsappUrl']);

        // Dias de antecedência diferentes do vencimento → não lembra o "a vencer"; atraso desligado.
        $this->actingAs($this->main(), 'sanctum')->putJson('/api/v1/billing/settings', [
            'pixKey' => null, 'messageTemplate' => null, 'daysBefore' => 2, 'remindDueToday' => true, 'remindOverdue' => false,
        ])->assertOk();
        $only = $this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/billing/reminders')->json('reminders');
        $this->assertSame(['due_today'], array_column($only, 'kind'));
        $this->assertStringContainsString('(informe sua chave Pix)', $only[0]['message']);
    }

    public function test_paid_cancelled_and_other_trainers_charges_are_excluded(): void
    {
        [$joao] = $this->seedPlans();
        $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/billing/charges/'.rawurlencode(BillingLogic::chargeId($joao, '2026-11-18')).'/pay')->assertOk();
        $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/billing/charges/'.rawurlencode(BillingLogic::chargeId($joao, '2026-12-18')).'/cancel')->assertOk();

        $list = $this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/billing/reminders')->json('reminders');
        $this->assertSame(['student-mariana'], array_column($list, 'studentId'));

        $this->actingAs(User::find('trainer-secondary'), 'sanctum')->getJson('/api/v1/billing/reminders')->assertOk()->assertJsonCount(0, 'reminders');
    }

    public function test_mark_reminded_is_owner_scoped(): void
    {
        [, $mariana] = $this->seedPlans();
        $cid = BillingLogic::chargeId($mariana, '2026-12-15');

        $this->actingAs(User::find('trainer-secondary'), 'sanctum')->postJson('/api/v1/billing/charges/'.rawurlencode($cid).'/reminded')->assertNotFound();
        $this->assertNull(BillingCharge::find($cid)->reminded_at);

        $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/billing/charges/'.rawurlencode($cid).'/reminded')
            ->assertOk()->assertJsonPath('remindedAt', '2026-12-15');
        $item = collect($this->actingAs($this->main(), 'sanctum')->getJson('/api/v1/billing/reminders')->json('reminders'))->firstWhere('chargeId', $cid);
        $this->assertTrue($item['remindedToday']);

        $this->actingAs($this->main(), 'sanctum')->postJson('/api/v1/billing/charges/'.rawurlencode($cid).'/reminded', ['reminded' => false])
            ->assertOk()->assertJsonPath('remindedAt', null);
    }

    public function test_command_creates_one_internal_notification_per_trainer_per_day_without_sending(): void
    {
        Http::preventStrayRequests();
        Mail::fake();
        $this->seedPlans();

        $this->artisan('billing:reminders')->assertSuccessful()->expectsOutputToContain('Notificações criadas: 1');
        $n = AppNotification::where('type', 'billing.reminders')->where('recipient_id', 'trainer-main')->sole();
        $this->assertSame('3 mensalidades para cobrar hoje', $n->title);
        $this->assertSame('high', $n->priority);
        $this->assertStringContainsString('1 em atraso', $n->message);

        // Idempotente no mesmo dia.
        $this->artisan('billing:reminders')->assertSuccessful()->expectsOutputToContain('Notificações criadas: 0');
        $this->assertSame(1, AppNotification::where('type', 'billing.reminders')->count());
        Mail::assertNothingSent();

        $this->artisan('billing:reminders', ['--date' => '15/12/2026'])->assertExitCode(2);
    }

    public function test_command_skips_when_everything_was_already_reminded(): void
    {
        $this->seedPlans();
        BillingCharge::query()->update(['reminded_at' => '2026-12-15']);
        $this->artisan('billing:reminders')->assertSuccessful()->expectsOutputToContain('Notificações criadas: 0');
        $this->assertSame(0, AppNotification::where('type', 'billing.reminders')->count());
    }

    public function test_command_is_scheduled(): void
    {
        $events = collect(app(Schedule::class)->events())
            ->filter(fn ($e) => str_contains((string) $e->command, 'billing:reminders'));
        $this->assertCount(1, $events);
    }
}
