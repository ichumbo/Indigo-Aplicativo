<?php

namespace App\Services;

use App\Http\Controllers\Concerns\ScopesTrainerStudents;
use App\Models\BillingCharge;
use App\Models\BillingPlan;
use App\Models\User;

/** Geração idempotente das cobranças dos planos (compartilhada por API e comando agendado). */
class BillingChargeSync
{
    use ScopesTrainerStudents;

    /** Gera cobranças faltantes de um plano (nunca altera as existentes). */
    public function syncPlan(BillingPlan $plan, ?string $until = null): int
    {
        if ($plan->status !== 'active') {
            return 0;
        }
        $until ??= BillingLogic::endOfMonth(now()->toDateString());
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

    /** Sincroniza só planos ativos de alunos com vínculo ACTIVE. */
    public function syncAll(User $trainer, ?string $until = null): int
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

    /** @return array<int, string> */
    public function linkedIds(User $trainer): array
    {
        return $this->linkedStudentIds($trainer);
    }
}
