<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Concerns\ScopesTrainerStudents;
use App\Http\Controllers\Controller;
use App\Models\StudentProfile;
use App\Models\TrainerStudent;
use App\Models\WeeklyCheckin;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Check-in semanal (porte de services/checkin-logic.ts).
 * Aluno envia (1 por semana ISO; domingo/segunda fecham a semana que termina no domingo);
 * personal lê apenas de alunos vinculados.
 */
class CheckinController extends Controller
{
    use ScopesTrainerStudents;

    public static function weekKey(?Carbon $date = null): string
    {
        return ($date ?? now())->copy()->subDay()->format('o-\WW');
    }

    public static function previousWeekKey(string $key): string
    {
        [$y, $w] = array_map('intval', explode('-W', $key));

        return Carbon::now()->setISODate($y, $w)->subWeek()->format('o-\WW');
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $profile = StudentProfile::where('user_id', $user->id)->first();
        if (! $user->isStudent() || ! $profile) {
            return response()->json(['message' => 'Somente o aluno envia check-in.'], 403);
        }
        $linked = TrainerStudent::where('student_id', $profile->id)->where('status', 'ACTIVE')->exists();
        if (! $linked) {
            return response()->json(['message' => 'Você não está vinculado a um personal.'], 403);
        }
        $d = $request->validate([
            'sleep' => 'required|integer|min:1|max:5',
            'energy' => 'required|integer|min:1|max:5',
            'stress' => 'required|integer|min:1|max:5',
            'diet' => 'required|integer|min:1|max:5',
            'training' => 'required|integer|min:1|max:5',
            'pain' => 'nullable|array',
            'pain.has' => 'nullable|boolean',
            'pain.location' => 'nullable|string|max:60',
            'pain.intensity' => 'nullable|integer|min:0|max:10',
            'weightKg' => 'nullable|numeric|min:25|max:350',
            'comment' => 'nullable|string|max:500',
        ]);
        $week = self::weekKey();
        $hasPain = (bool) ($d['pain']['has'] ?? false);
        $checkin = WeeklyCheckin::updateOrCreate(
            ['student_id' => $profile->id, 'week_key' => $week],
            [
                'id' => "chk_{$profile->id}_{$week}",
                'sleep' => $d['sleep'], 'energy' => $d['energy'], 'stress' => $d['stress'],
                'diet' => $d['diet'], 'training' => $d['training'],
                'pain_has' => $hasPain,
                'pain_location' => $hasPain ? trim((string) ($d['pain']['location'] ?? '')) ?: null : null,
                'pain_intensity' => $hasPain ? (int) ($d['pain']['intensity'] ?? 0) : null,
                'weight_kg' => isset($d['weightKg']) ? round((float) $d['weightKg'], 1) : null,
                'comment' => isset($d['comment']) ? trim($d['comment']) ?: null : null,
            ]
        );

        return response()->json(['checkin' => $this->present($checkin)], 201);
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->isStudent()) {
            $profile = StudentProfile::where('user_id', $user->id)->first();
            $list = $profile ? WeeklyCheckin::where('student_id', $profile->id)->orderBy('week_key')->get() : collect();

            return response()->json(['checkins' => $list->map(fn ($c) => $this->present($c))->values(), 'currentWeek' => self::weekKey()]);
        }
        if ($deny = $this->trainerOnly($user)) {
            return $deny;
        }

        $linked = $this->linkedStudentIds($user);
        $sid = $request->query('studentId');
        if ($sid && ! in_array($sid, $linked, true)) {
            return response()->json(['message' => 'Aluno não vinculado a você.'], 403);
        }
        $ids = $sid ? [$sid] : $linked;
        $weeks = min(52, max(1, (int) $request->query('weeks', 12)));
        $current = self::weekKey();
        $from = Carbon::now()->subWeeks($weeks)->format('o-\WW');

        $rows = WeeklyCheckin::whereIn('student_id', $ids)->where('week_key', '>=', $from)
            ->orderBy('week_key')->get()->groupBy('student_id');
        $students = StudentProfile::whereIn('id', $ids)->get(['id', 'full_name', 'avatar'])->keyBy('id');

        $perStudent = [];
        $answered = 0;
        $alertsCount = 0;
        foreach ($ids as $id) {
            $list = $rows->get($id, collect())->values();
            $latest = $list->last();
            $prev = $latest ? $list->firstWhere('week_key', self::previousWeekKey($latest->week_key)) : null;
            $alerts = $latest ? $this->alerts($latest, $prev) : [];
            if ($latest && $latest->week_key === $current) {
                $answered++;
            }
            $alertsCount += count(array_filter($alerts, fn ($a) => in_array($a['metric'], ['pain', 'sleep', 'stress', 'energy'], true)));
            $perStudent[] = [
                'studentId' => $id,
                'studentName' => $students[$id]->full_name ?? 'Aluno',
                'avatar' => $students[$id]->avatar ?? null,
                'answeredThisWeek' => (bool) ($latest && $latest->week_key === $current),
                'latest' => $latest ? $this->present($latest) : null,
                'previous' => $prev ? $this->present($prev) : null,
                'alerts' => $alerts,
                'history' => $list->map(fn ($c) => $this->present($c))->all(),
            ];
        }

        return response()->json([
            'currentWeek' => $current,
            'summary' => [
                'students' => count($ids),
                'answered' => $answered,
                'responseRate' => count($ids) ? (int) round($answered * 100 / count($ids)) : 0,
                'alerts' => $alertsCount,
            ],
            'students' => $perStudent,
        ]);
    }

    /** Alertas de piora (mesmas regras de compareCheckins). */
    private function alerts(WeeklyCheckin $l, ?WeeklyCheckin $p): array
    {
        $a = [];
        if ($p) {
            if ($p->sleep - $l->sleep >= 2) {
                $a[] = ['metric' => 'sleep', 'message' => "Sono caiu de {$p->sleep} para {$l->sleep}"];
            }
            if ($p->energy - $l->energy >= 2) {
                $a[] = ['metric' => 'energy', 'message' => "Energia caiu de {$p->energy} para {$l->energy}"];
            }
            if ($l->stress - $p->stress >= 2) {
                $a[] = ['metric' => 'stress', 'message' => "Estresse subiu de {$p->stress} para {$l->stress}"];
            }
        }
        if ($l->stress >= 5 && ! $p) {
            $a[] = ['metric' => 'stress', 'message' => "Estresse alto ({$l->stress}/5)"];
        }
        if ($l->sleep <= 1 && ! $p) {
            $a[] = ['metric' => 'sleep', 'message' => "Sono muito ruim ({$l->sleep}/5)"];
        }
        if ($l->pain_has) {
            $where = $l->pain_location ? " ({$l->pain_location})" : '';
            $now = (int) $l->pain_intensity;
            if (! $p || ! $p->pain_has) {
                $a[] = ['metric' => 'pain', 'message' => "Dor nova{$where}: {$now}/10"];
            } elseif ($now > (int) $p->pain_intensity) {
                $a[] = ['metric' => 'pain', 'message' => "Dor aumentou{$where}: {$p->pain_intensity} → {$now}/10"];
            }
        }
        if ($l->diet < 3) {
            $a[] = ['metric' => 'diet', 'message' => "Aderência à dieta baixa ({$l->diet}/5)"];
        }
        if ($l->training < 3) {
            $a[] = ['metric' => 'training', 'message' => "Aderência ao treino baixa ({$l->training}/5)"];
        }

        return $a;
    }

    private function present(WeeklyCheckin $c): array
    {
        return [
            'id' => $c->id,
            'studentId' => $c->student_id,
            'weekKey' => $c->week_key,
            'sleep' => $c->sleep, 'energy' => $c->energy, 'stress' => $c->stress,
            'diet' => $c->diet, 'training' => $c->training,
            'pain' => $c->pain_has ? ['has' => true, 'location' => $c->pain_location, 'intensity' => $c->pain_intensity] : ['has' => false],
            'weightKg' => $c->weight_kg,
            'comment' => $c->comment,
            'createdAt' => $c->created_at?->toIso8601String(),
            'updatedAt' => $c->updated_at?->toIso8601String(),
        ];
    }
}
