<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Concerns\ScopesTrainerStudents;
use App\Http\Controllers\Controller;
use App\Models\BillingCharge;
use App\Models\BillingPlan;
use App\Models\StudentProfile;
use App\Models\User;
use App\Services\BillingLogic;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Mensalidades e cobranças do personal (sem gateway: cobrança via link do WhatsApp).
 * Política: só o personal dono do plano/cobrança, e só para alunos vinculados (ACTIVE).
 */
class BillingController extends Controller
{
    use ScopesTrainerStudents;

    private function today(): string
    {
        return now()->toDateString();
    }

    /* ----------------------------- Planos ----------------------------- */

    public function plans(Request $request): JsonResponse
    {
        $trainer = $request->user();
        if ($deny = $this->trainerOnly($trainer)) {
            return $deny;
        }
        $query = BillingPlan::where('trainer_id', $trainer->id)->with('student:id,full_name,avatar,contact');
        if ($sid = $request->query('studentId')) {
            $query->where('student_id', $sid);
        }

        return response()->json(['plans' => $query->get()->map(fn ($p) => $this->presentPlan($p))->values()]);
    }

    public function storePlan(Request $request): JsonResponse
    {
        $trainer = $request->user();
        if ($deny = $this->trainerOnly($trainer)) {
            return $deny;
        }
        $data = $this->validatePlan($request, true);
        if (! $this->isLinked($trainer, $data['studentId'])) {
            return response()->json(['message' => 'Aluno não vinculado a você.'], 403);
        }

        $plan = BillingPlan::firstOrNew(['trainer_id' => $trainer->id, 'student_id' => $data['studentId']]);
        if (! $plan->exists) {
            $plan->id = 'bplan-'.Str::lower(Str::random(12));
        }
        $this->fillPlan($plan, $data);
        $plan->save();
        $this->syncPlan($plan);

        return response()->json(['plan' => $this->presentPlan($plan->load('student')), 'charges' => $this->chargesOf($trainer, ['plan_id' => $plan->id])], 201);
    }

    public function updatePlan(Request $request, string $id): JsonResponse
    {
        $trainer = $request->user();
        $plan = BillingPlan::where('trainer_id', $trainer->id)->find($id);
        if (! $plan) {
            return response()->json(['message' => 'Plano não encontrado.'], 404);
        }
        $data = $this->validatePlan($request, false);
        $amountChanged = isset($data['amountCents']) && $data['amountCents'] !== $plan->amount_cents;
        $this->fillPlan($plan, $data);
        $plan->save();
        if ($amountChanged) {
            // Novo valor vale para cobranças em aberto ainda não vencidas.
            BillingCharge::where('plan_id', $plan->id)->whereNull('paid_at')->whereNull('cancelled_at')
                ->where('due_date', '>=', $this->today())->update(['amount_cents' => $plan->amount_cents]);
        }
        $this->syncPlan($plan);

        return response()->json(['plan' => $this->presentPlan($plan->load('student'))]);
    }

    public function destroyPlan(Request $request, string $id): JsonResponse
    {
        $trainer = $request->user();
        $plan = BillingPlan::where('trainer_id', $trainer->id)->find($id);
        if (! $plan) {
            return response()->json(['message' => 'Plano não encontrado.'], 404);
        }
        // Mantém o histórico pago; remove só o que estava em aberto.
        BillingCharge::where('plan_id', $plan->id)->whereNull('paid_at')->delete();
        $plan->delete();

        return response()->json(['message' => 'Plano removido.']);
    }

    /* ---------------------------- Cobranças ---------------------------- */

    public function charges(Request $request): JsonResponse
    {
        $trainer = $request->user();
        if ($deny = $this->trainerOnly($trainer)) {
            return $deny;
        }
        $this->syncAll($trainer);
        $filters = [];
        if ($m = $request->query('month')) {
            if (! preg_match('/^\d{4}-\d{2}$/', $m)) {
                return response()->json(['message' => 'month inválido (AAAA-MM).'], 422);
            }
            $filters['month'] = $m;
        }
        if ($sid = $request->query('studentId')) {
            $filters['student_id'] = $sid;
        }
        $list = $this->chargesOf($trainer, $filters);
        $filter = $request->query('filter', 'all');
        if ($filter !== 'all') {
            $list = array_values(array_filter($list, function ($c) use ($filter) {
                $k = $c['status']['kind'];

                return match ($filter) {
                    'overdue' => $k === 'overdue',
                    'upcoming' => in_array($k, ['upcoming', 'due_today'], true),
                    'paid' => $k === 'paid',
                    default => true,
                };
            }));
        }

        return response()->json(['charges' => $list, 'today' => $this->today()]);
    }

    /** Gera (idempotente) as cobranças até o fim do mês informado. */
    public function generate(Request $request): JsonResponse
    {
        $trainer = $request->user();
        if ($deny = $this->trainerOnly($trainer)) {
            return $deny;
        }
        $data = $request->validate(['month' => ['nullable', 'regex:/^\d{4}-\d{2}$/']]);
        $month = $data['month'] ?? substr($this->today(), 0, 7);
        $created = $this->syncAll($trainer, BillingLogic::endOfMonth($month.'-01'));

        return response()->json(['created' => $created, 'charges' => $this->chargesOf($trainer, ['month' => $month])]);
    }

    public function pay(Request $request, string $id): JsonResponse
    {
        $data = $request->validate([
            'method' => ['nullable', Rule::in(BillingLogic::METHODS)],
            'paidAt' => ['nullable', 'date_format:Y-m-d'],
        ]);

        return $this->mutate($request, $id, fn (BillingCharge $c) => $c->fill([
            'paid_at' => $data['paidAt'] ?? $this->today(),
            'method' => $data['method'] ?? 'pix',
            'cancelled_at' => null,
        ]));
    }

    public function undo(Request $request, string $id): JsonResponse
    {
        return $this->mutate($request, $id, fn (BillingCharge $c) => $c->fill(['paid_at' => null, 'method' => null]));
    }

    public function cancel(Request $request, string $id): JsonResponse
    {
        return $this->mutate($request, $id, fn (BillingCharge $c) => $c->fill(['cancelled_at' => $this->today(), 'paid_at' => null, 'method' => null]));
    }

    public function restore(Request $request, string $id): JsonResponse
    {
        return $this->mutate($request, $id, fn (BillingCharge $c) => $c->fill(['cancelled_at' => null]));
    }

    public function summary(Request $request): JsonResponse
    {
        $trainer = $request->user();
        if ($deny = $this->trainerOnly($trainer)) {
            return $deny;
        }
        $this->syncAll($trainer);
        $today = $this->today();
        $month = $request->query('month', substr($today, 0, 7));
        if (! preg_match('/^\d{4}-\d{2}$/', (string) $month)) {
            return response()->json(['message' => 'month inválido (AAAA-MM).'], 422);
        }
        $all = BillingCharge::where('trainer_id', $trainer->id)->get();

        $s = ['month' => $month, 'receivedCents' => 0, 'expectedCents' => 0, 'overdueCents' => 0, 'overdueCount' => 0, 'upcomingCount' => 0, 'paidCount' => 0];
        $history = [];
        for ($i = 5; $i >= 0; $i--) {
            $history[BillingLogic::shiftMonth($month, -$i)] = 0;
        }
        $overdueAllCents = 0;
        $overdueAllCount = 0;
        foreach ($all as $c) {
            $due = $c->due_date?->toDateString();
            $paid = $c->paid_at?->toDateString();
            $cancelled = $c->cancelled_at?->toDateString();
            if ($paid && ! $cancelled) {
                $pm = substr($paid, 0, 7);
                if ($pm === $month) {
                    $s['receivedCents'] += $c->amount_cents;
                }
                if (array_key_exists($pm, $history)) {
                    $history[$pm] += $c->amount_cents;
                }
            }
            $st = BillingLogic::status($due, $paid, $cancelled, $today);
            if ($st['kind'] === 'overdue') {
                $overdueAllCents += $c->amount_cents;
                $overdueAllCount++;
            }
            if (substr((string) $due, 0, 7) !== $month || $cancelled) {
                continue;
            }
            $s['expectedCents'] += $c->amount_cents;
            if ($st['kind'] === 'paid') {
                $s['paidCount']++;
            } elseif ($st['kind'] === 'overdue') {
                $s['overdueCents'] += $c->amount_cents;
                $s['overdueCount']++;
            } else {
                $s['upcomingCount']++;
            }
        }
        $max = max(0, ...array_values($history));

        return response()->json([
            'summary' => $s + ['overdueTotalCents' => $overdueAllCents, 'overdueTotalCount' => $overdueAllCount],
            'history' => collect($history)->map(fn ($v, $m) => ['month' => $m, 'receivedCents' => $v, 'ratio' => $max > 0 ? $v / $max : 0])->values(),
            'activePlans' => BillingPlan::where('trainer_id', $trainer->id)->where('status', 'active')->count(),
            'today' => $today,
        ]);
    }

    /* ----------------------------- Internos ---------------------------- */

    private function mutate(Request $request, string $id, callable $fn): JsonResponse
    {
        $trainer = $request->user();
        $charge = BillingCharge::where('trainer_id', $trainer->id)->find($id);
        if (! $charge) {
            return response()->json(['message' => 'Cobrança não encontrada.'], 404);
        }
        $fn($charge);
        $charge->save();

        return response()->json(['charge' => $this->presentCharge($charge->load('student'), $this->today())]);
    }

    private function validatePlan(Request $request, bool $creating): array
    {
        $req = $creating ? 'required' : 'sometimes';

        return $request->validate([
            'studentId' => [$creating ? 'required' : 'prohibited', 'string'],
            'amountCents' => [$req, 'integer', 'min:100', 'max:10000000'],
            'dueDay' => [$req, 'integer', 'min:1', 'max:31'],
            'periodicity' => ['sometimes', Rule::in(BillingLogic::PERIODICITIES)],
            'startDate' => ['sometimes', 'date_format:Y-m-d'],
            'status' => ['sometimes', Rule::in(['active', 'paused'])],
            'lessons' => ['nullable', 'integer', 'min:1', 'max:500'],
        ]);
    }

    private function fillPlan(BillingPlan $plan, array $d): void
    {
        $map = ['amountCents' => 'amount_cents', 'dueDay' => 'due_day', 'periodicity' => 'periodicity', 'startDate' => 'start_date', 'status' => 'status', 'lessons' => 'lessons'];
        foreach ($map as $in => $col) {
            if (array_key_exists($in, $d)) {
                $plan->{$col} = $d[$in];
            }
        }
        $plan->periodicity ??= 'monthly';
        $plan->status ??= 'active';
        $plan->start_date ??= $this->today();
    }

    /** Gera cobranças faltantes de um plano (nunca altera as existentes). */
    private function syncPlan(BillingPlan $plan, ?string $until = null): int
    {
        if ($plan->status !== 'active') {
            return 0;
        }
        $until ??= BillingLogic::endOfMonth($this->today());
        $dates = BillingLogic::planDueDates([
            'dueDay' => (int) $plan->due_day,
            'periodicity' => $plan->periodicity,
            'startDate' => $plan->start_date->toDateString(),
        ], $until);
        $have = BillingCharge::where('plan_id', $plan->id)->pluck('id')->flip();
        $created = 0;
        foreach ($dates as $due) {
            $cid = BillingLogic::chargeId($plan->id, $due);
            if (isset($have[$cid])) {
                continue;
            }
            BillingCharge::create([
                'id' => $cid, 'trainer_id' => $plan->trainer_id, 'plan_id' => $plan->id,
                'student_id' => $plan->student_id, 'amount_cents' => $plan->amount_cents, 'due_date' => $due,
            ]);
            $created++;
        }

        return $created;
    }

    private function syncAll(User $trainer, ?string $until = null): int
    {
        $linked = array_flip($this->linkedStudentIds($trainer));
        $n = 0;
        foreach (BillingPlan::where('trainer_id', $trainer->id)->where('status', 'active')->get() as $plan) {
            if (isset($linked[$plan->student_id])) {
                $n += $this->syncPlan($plan, $until);
            }
        }

        return $n;
    }

    private function chargesOf(User $trainer, array $f): array
    {
        $q = BillingCharge::where('trainer_id', $trainer->id)->with('student:id,full_name,avatar,contact');
        if (isset($f['month'])) {
            $q->whereBetween('due_date', [$f['month'].'-01', BillingLogic::endOfMonth($f['month'].'-01').' 23:59:59']);
        }
        if (isset($f['student_id'])) {
            $q->where('student_id', $f['student_id']);
        }
        if (isset($f['plan_id'])) {
            $q->where('plan_id', $f['plan_id']);
        }
        $today = $this->today();
        $rank = ['overdue' => 0, 'due_today' => 1, 'upcoming' => 2, 'paid' => 3, 'cancelled' => 4];

        return $q->get()->map(fn ($c) => $this->presentCharge($c, $today))
            ->sort(fn ($a, $b) => [$rank[$a['status']['kind']], $a['dueDate'], $a['studentName']] <=> [$rank[$b['status']['kind']], $b['dueDate'], $b['studentName']])
            ->values()->all();
    }

    private function phoneOf(?StudentProfile $s): ?string
    {
        $c = $s?->contact;

        return is_array($c) ? ($c['whatsapp'] ?? $c['phone'] ?? null) : null;
    }

    private function presentPlan(BillingPlan $p): array
    {
        return [
            'id' => $p->id,
            'studentId' => $p->student_id,
            'studentName' => $p->student?->full_name ?? 'Aluno',
            'phone' => $this->phoneOf($p->student),
            'amountCents' => $p->amount_cents,
            'dueDay' => $p->due_day,
            'periodicity' => $p->periodicity,
            'startDate' => $p->start_date?->toDateString(),
            'status' => $p->status,
            'lessons' => $p->lessons,
            'updatedAt' => $p->updated_at?->toIso8601String(),
        ];
    }

    private function presentCharge(BillingCharge $c, string $today): array
    {
        $due = $c->due_date?->toDateString();
        $paid = $c->paid_at?->toDateString();
        $cancelled = $c->cancelled_at?->toDateString();

        return [
            'id' => $c->id,
            'planId' => $c->plan_id,
            'studentId' => $c->student_id,
            'studentName' => $c->student?->full_name ?? 'Aluno',
            'studentAvatar' => $c->student?->avatar,
            'phone' => $this->phoneOf($c->student),
            'amountCents' => $c->amount_cents,
            'dueDate' => $due,
            'paidAt' => $paid,
            'method' => $c->method,
            'cancelledAt' => $cancelled,
            'status' => BillingLogic::status($due, $paid, $cancelled, $today),
        ];
    }
}
