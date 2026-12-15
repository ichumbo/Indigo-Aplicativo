<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\BillingCharge;
use App\Models\BillingSetting;
use App\Models\StudentProfile;
use App\Models\User;
use Illuminate\Support\Str;

/**
 * Lembretes de vencimento das mensalidades para o PERSONAL.
 * Nada é enviado ao aluno: o texto e o link wa.me são para o personal cobrar manualmente.
 */
class BillingReminderService
{
    public function __construct(private readonly BillingChargeSync $sync) {}

    /**
     * Lembretes devidos em $today: vence em N dias (N = days_before), vence hoje, atrasados.
     *
     * @return array<int, array<string, mixed>>
     */
    public function dueReminders(User $trainer, ?string $today = null): array
    {
        $today ??= now()->toDateString();
        $settings = BillingSetting::forTrainer($trainer->id);
        $this->sync->syncAll($trainer);
        $linked = $this->sync->linkedIds($trainer);
        if ($linked === []) {
            return [];
        }

        $daysBefore = (int) $settings->days_before;
        $charges = BillingCharge::where('trainer_id', $trainer->id)
            ->whereIn('student_id', $linked)
            ->whereNull('paid_at')->whereNull('cancelled_at')
            ->where('due_date', '<=', date('Y-m-d', strtotime($today.' +'.max(0, $daysBefore).' days')))
            ->with('student:id,full_name,avatar,contact')
            ->get();

        $out = [];
        foreach ($charges as $c) {
            $due = $c->due_date->toDateString();
            $st = BillingLogic::status($due, null, null, $today);
            $wanted = match ($st['kind']) {
                'overdue' => $settings->remind_overdue,
                'due_today' => $settings->remind_due_today,
                'upcoming' => $daysBefore > 0 && ($st['days'] ?? -1) === $daysBefore,
                default => false,
            };
            if (! $wanted) {
                continue;
            }
            $name = $c->student?->full_name ?? 'Aluno';
            $phone = $this->phoneOf($c->student);
            $message = self::buildMessage($settings->template(), [
                'nome' => $name,
                'valor' => self::formatBRL($c->amount_cents),
                'vencimento' => self::formatDateBR($due),
                'pix' => (string) $settings->pix_key,
            ]);
            $reminded = $c->reminded_at?->toDateString();
            $out[] = [
                'chargeId' => $c->id,
                'studentId' => $c->student_id,
                'studentName' => $name,
                'studentAvatar' => $c->student?->avatar,
                'phone' => $phone,
                'amountCents' => $c->amount_cents,
                'dueDate' => $due,
                'kind' => $st['kind'],
                'days' => $st['days'] ?? 0,
                'label' => $st['label'],
                'message' => $message,
                'whatsappUrl' => self::whatsappUrl($phone, $message),
                'remindedAt' => $reminded,
                'remindedToday' => $reminded === $today,
            ];
        }
        $rank = ['overdue' => 0, 'due_today' => 1, 'upcoming' => 2];
        usort($out, fn ($a, $b) => [$a['remindedToday'], $rank[$a['kind']], $a['dueDate'], $a['studentName']]
            <=> [$b['remindedToday'], $rank[$b['kind']], $b['dueDate'], $b['studentName']]);

        return $out;
    }

    /**
     * Cria (no máximo uma por dia) a notificação interna do personal com o resumo.
     * Retorna a notificação criada ou null se não havia lembretes / já existia.
     */
    public function notifyTrainer(User $trainer, ?string $today = null): ?AppNotification
    {
        $today ??= now()->toDateString();
        $items = array_values(array_filter($this->dueReminders($trainer, $today), fn ($r) => ! $r['remindedToday']));
        if ($items === []) {
            return null;
        }
        $dedupe = 'billing_reminders_'.$trainer->id.'_'.$today;
        if (AppNotification::where('dedupe_key', $dedupe)->exists()) {
            return null;
        }
        $count = fn (string $k) => count(array_filter($items, fn ($r) => $r['kind'] === $k));
        $parts = array_filter([
            $count('overdue') ? $count('overdue').' em atraso' : null,
            $count('due_today') ? $count('due_today').' vence(m) hoje' : null,
            $count('upcoming') ? $count('upcoming').' a vencer' : null,
        ]);
        $total = array_sum(array_column($items, 'amountCents'));
        $names = implode(', ', array_slice(array_unique(array_map(fn ($r) => Str::before(trim($r['studentName']), ' '), $items)), 0, 3));

        return AppNotification::create([
            'id' => 'notif_'.Str::uuid(),
            'user_id' => $trainer->id,
            'recipient_id' => $trainer->id,
            'personal_id' => $trainer->id,
            'audience' => 'trainer',
            'type' => 'billing.reminders',
            'category' => 'finance',
            'priority' => $count('overdue') ? 'high' : 'normal',
            'title' => count($items) === 1 ? '1 mensalidade para cobrar hoje' : count($items).' mensalidades para cobrar hoje',
            'message' => implode(' · ', $parts).' · '.self::formatBRL($total),
            'body' => $names.(count($items) > 3 ? ' e outros' : '').'. Abra o Financeiro para cobrar pelo WhatsApp.',
            'data' => ['url' => '/financeiro', 'date' => $today, 'chargeIds' => array_column($items, 'chargeId')],
            'deep_link' => 'dragoncorp://trainer-finance',
            'source_type' => 'billing',
            'dedupe_key' => $dedupe,
            'status' => 'delivered',
            'read' => false,
        ]);
    }

    /* ------------------------------ Helpers ------------------------------ */

    /** Porte de buildChargeMessage (services/finance-logic.ts). */
    public static function buildMessage(string $template, array $vars): string
    {
        $first = Str::before(trim($vars['nome']).' ', ' ') ?: $vars['nome'];
        $map = ['nome' => $first, 'valor' => $vars['valor'], 'vencimento' => $vars['vencimento'],
            'pix' => $vars['pix'] !== '' ? $vars['pix'] : '(informe sua chave Pix)', 'personal' => $vars['personal'] ?? ''];

        return preg_replace_callback('/\{(nome|valor|vencimento|pix|personal)\}/', fn ($m) => $map[$m[1]], $template ?: BillingSetting::DEFAULT_TEMPLATE);
    }

    public static function normalizePhone(?string $phone): ?string
    {
        $d = ltrim(preg_replace('/\D/', '', (string) $phone), '0');
        if ($d === '') {
            return null;
        }
        if (strlen($d) === 10 || strlen($d) === 11) {
            $d = '55'.$d;
        }

        return strlen($d) >= 12 && strlen($d) <= 13 ? $d : null;
    }

    public static function whatsappUrl(?string $phone, string $text): string
    {
        return 'https://wa.me/'.(self::normalizePhone($phone) ?? '').'?text='.rawurlencode($text);
    }

    public static function formatBRL(int $cents): string
    {
        return 'R$ '.number_format($cents / 100, 2, ',', '.');
    }

    public static function formatDateBR(string $date): string
    {
        [$y, $m, $d] = explode('-', $date);

        return "{$d}/{$m}/{$y}";
    }

    private function phoneOf(?StudentProfile $s): ?string
    {
        $c = $s?->contact;

        return is_array($c) ? ($c['whatsapp'] ?? $c['phone'] ?? null) : null;
    }
}
