<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Concerns\ScopesTrainerStudents;
use App\Http\Controllers\Controller;
use App\Models\StudentProfile;
use App\Models\TrainingExecutedSet;
use App\Models\TrainingFeedback;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Rankings da carteira (somente alunos vinculados ao personal).
 * frequency = dias com treino registrado (séries executadas ou feedback pós-treino) no período.
 * evolution = exercícios com carga em alta (última carga > primeira no período) e ganho médio %.
 */
class RankingController extends Controller
{
    use ScopesTrainerStudents;

    public function index(Request $request): JsonResponse
    {
        $trainer = $request->user();
        if ($deny = $this->trainerOnly($trainer)) {
            return $deny;
        }
        $data = $request->validate([
            'metric' => 'nullable|in:frequency,evolution',
            'period' => 'nullable|in:month,quarter,year',
        ]);
        $metric = $data['metric'] ?? 'frequency';
        $period = $data['period'] ?? 'month';
        $since = match ($period) {
            'year' => now()->subYear(),
            'quarter' => now()->subMonths(3),
            default => now()->subDays(30),
        };
        $ids = $this->linkedStudentIds($trainer);
        $students = StudentProfile::whereIn('id', $ids)->get(['id', 'full_name', 'avatar', 'follow_up_summary'])->keyBy('id');

        $items = $metric === 'frequency'
            ? $this->frequency($ids, $since, $students)
            : $this->evolution($ids, $since, $students);

        usort($items, fn ($a, $b) => [$b['value'], $a['name']] <=> [$a['value'], $b['name']]);
        foreach ($items as $i => &$it) {
            $it['position'] = $i + 1;
        }

        return response()->json(['metric' => $metric, 'period' => $period, 'since' => $since->toDateString(), 'items' => $items]);
    }

    private function frequency(array $ids, $since, $students): array
    {
        $days = [];
        TrainingExecutedSet::whereIn('student_id', $ids)->where('executed_at', '>=', $since)
            ->get(['student_id', 'executed_at'])
            ->each(function ($s) use (&$days) {
                $days[$s->student_id][substr((string) $s->executed_at, 0, 10)] = true;
            });
        TrainingFeedback::whereIn('student_id', $ids)->where('created_at', '>=', $since)
            ->get(['student_id', 'created_at'])
            ->each(function ($f) use (&$days) {
                $days[$f->student_id][$f->created_at->toDateString()] = true;
            });
        $weeks = max(1, $since->diffInDays(now()) / 7);

        return array_map(function ($id) use ($days, $students, $weeks) {
            $n = count($days[$id] ?? []);

            return [
                'studentId' => $id,
                'name' => $students[$id]->full_name ?? 'Aluno',
                'avatar' => $students[$id]->avatar ?? null,
                'value' => $n,
                'display' => (string) $n,
                'unit' => $n === 1 ? 'treino' : 'treinos',
                'subtitle' => number_format($n / $weeks, 1, ',', '').' por semana',
            ];
        }, $ids);
    }

    private function evolution(array $ids, $since, $students): array
    {
        $sets = TrainingExecutedSet::whereIn('student_id', $ids)->where('executed_at', '>=', $since)
            ->where('executed_load', '>', 0)->orderBy('executed_at')
            ->get(['student_id', 'exercise_name', 'executed_load', 'executed_at']);
        $byStudent = [];
        foreach ($sets as $s) {
            $key = mb_strtolower((string) $s->exercise_name);
            $byStudent[$s->student_id][$key]['first'] ??= (float) $s->executed_load;
            $byStudent[$s->student_id][$key]['last'] = (float) $s->executed_load;
            $byStudent[$s->student_id][$key]['name'] = $s->exercise_name;
        }

        return array_map(function ($id) use ($byStudent, $students) {
            $up = 0;
            $gains = [];
            $best = null;
            foreach ($byStudent[$id] ?? [] as $ex) {
                if ($ex['first'] <= 0) {
                    continue;
                }
                $g = ($ex['last'] - $ex['first']) / $ex['first'] * 100;
                $gains[] = $g;
                if ($ex['last'] > $ex['first']) {
                    $up++;
                    if (! $best || $g > $best['gain']) {
                        $best = ['name' => $ex['name'], 'gain' => $g];
                    }
                }
            }
            $avg = $gains ? array_sum($gains) / count($gains) : 0;

            return [
                'studentId' => $id,
                'name' => $students[$id]->full_name ?? 'Aluno',
                'avatar' => $students[$id]->avatar ?? null,
                'value' => $up,
                'display' => (string) $up,
                'unit' => $up === 1 ? 'exercício em alta' : 'exercícios em alta',
                'gainPercent' => round($avg, 1),
                'subtitle' => $best ? str_replace('.', ',', sprintf('Ganho médio %+.1f%%', $avg)).' · destaque: '.$best['name'] : 'Sem cargas registradas no período',
            ];
        }, $ids);
    }
}
