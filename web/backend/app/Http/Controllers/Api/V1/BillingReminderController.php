<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Concerns\ScopesTrainerStudents;
use App\Http\Controllers\Controller;
use App\Models\BillingCharge;
use App\Models\BillingSetting;
use App\Services\BillingReminderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Preferências de cobrança e lembretes de vencimento do personal (dono). */
class BillingReminderController extends Controller
{
    use ScopesTrainerStudents;

    public function showSettings(Request $request): JsonResponse
    {
        if ($deny = $this->trainerOnly($request->user())) {
            return $deny;
        }

        return response()->json(['settings' => BillingSetting::forTrainer($request->user()->id)->present()]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $trainer = $request->user();
        if ($deny = $this->trainerOnly($trainer)) {
            return $deny;
        }
        $data = $request->validate([
            'pixKey' => ['present', 'nullable', 'string', 'max:140'],
            'messageTemplate' => ['present', 'nullable', 'string', 'max:1000'],
            'daysBefore' => ['required', 'integer', 'min:0', 'max:15'],
            'remindDueToday' => ['required', 'boolean'],
            'remindOverdue' => ['required', 'boolean'],
        ]);
        $settings = BillingSetting::forTrainer($trainer->id);
        $settings->fill([
            'pix_key' => trim((string) $data['pixKey']) ?: null,
            'message_template' => trim((string) $data['messageTemplate']) ?: null,
            'days_before' => $data['daysBefore'],
            'remind_due_today' => $data['remindDueToday'],
            'remind_overdue' => $data['remindOverdue'],
        ])->save();

        return response()->json(['settings' => $settings->refresh()->present()]);
    }

    public function reminders(Request $request, BillingReminderService $service): JsonResponse
    {
        $trainer = $request->user();
        if ($deny = $this->trainerOnly($trainer)) {
            return $deny;
        }

        return response()->json([
            'today' => now()->toDateString(),
            'reminders' => $service->dueReminders($trainer),
            'settings' => BillingSetting::forTrainer($trainer->id)->present(),
        ]);
    }

    /** Marca (ou desmarca com remembered=false) a cobrança como lembrada hoje. */
    public function markReminded(Request $request, string $id): JsonResponse
    {
        $trainer = $request->user();
        if ($deny = $this->trainerOnly($trainer)) {
            return $deny;
        }
        $data = $request->validate(['reminded' => ['sometimes', 'boolean']]);
        $charge = BillingCharge::where('trainer_id', $trainer->id)->find($id);
        if (! $charge || ! $this->isLinked($trainer, $charge->student_id)) {
            return response()->json(['message' => 'Cobrança não encontrada.'], 404);
        }
        if ($charge->paid_at || $charge->cancelled_at) {
            return response()->json(['message' => 'Cobrança já paga ou cancelada.'], 422);
        }
        $charge->reminded_at = ($data['reminded'] ?? true) ? now()->toDateString() : null;
        $charge->save();

        return response()->json(['chargeId' => $charge->id, 'remindedAt' => $charge->reminded_at?->toDateString()]);
    }
}
