<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\TrainingPlan;
use App\Models\WorkoutTemplate;
use App\Services\WorkoutBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Biblioteca de modelos de treino do personal (isolada por trainer_id). */
class WorkoutTemplateController extends Controller
{
    private function guardTrainer(Request $request): ?JsonResponse
    {
        return $request->user()->isTrainer()
            ? null
            : response()->json(['message' => 'Apenas personais podem gerenciar modelos de treino.'], 403);
    }

    private function find(Request $request, string $id): ?WorkoutTemplate
    {
        return WorkoutTemplate::where('id', $id)->where('trainer_id', $request->user()->id)->first();
    }

    private function rules(bool $creating): array
    {
        $req = $creating ? 'required' : 'sometimes';

        return [
            'name' => "$req|string|min:3|max:150",
            'objective' => 'nullable|string|max:200',
            'level' => 'nullable|string|max:40',
            'frequencyPerWeek' => 'nullable|integer|min:1|max:7',
            'durationDays' => 'nullable|integer|min:1|max:365',
            'notes' => 'nullable|string',
        ] + WorkoutBuilder::sessionRules('sessions', $creating);
    }

    private function strip(array $sessions): array
    {
        return array_map(function ($s) {
            unset($s['id'], $s['status']);

            return $s;
        }, array_values($sessions));
    }

    public function index(Request $request): JsonResponse
    {
        if ($deny = $this->guardTrainer($request)) {
            return $deny;
        }

        $templates = WorkoutTemplate::where('trainer_id', $request->user()->id)
            ->orderBy('updated_at', 'desc')
            ->get();

        return response()->json(['templates' => $templates, 'total' => $templates->count()]);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        if ($deny = $this->guardTrainer($request)) {
            return $deny;
        }
        $template = $this->find($request, $id);

        return $template
            ? response()->json(['template' => $template])
            : response()->json(['message' => 'Modelo não encontrado.'], 404);
    }

    /** Cria do zero ou a partir de um treino existente ({ fromWorkoutId }). */
    public function store(Request $request): JsonResponse
    {
        if ($deny = $this->guardTrainer($request)) {
            return $deny;
        }
        $trainer = $request->user();

        if ($fromId = $request->input('fromWorkoutId')) {
            $plan = TrainingPlan::find($fromId);
            if (! $plan || $plan->trainer_id !== $trainer->id) {
                return response()->json(['message' => 'Treino de origem não encontrado.'], 404);
            }
            $request->merge([
                'name' => $request->input('name', $plan->name),
                'objective' => $request->input('objective', $plan->objective),
                'frequencyPerWeek' => $plan->frequency_per_week,
                'notes' => $plan->notes,
                'sessions' => WorkoutBuilder::toStructure($plan),
            ]);
        }

        $v = $request->validate($this->rules(true));

        $template = WorkoutTemplate::create([
            'id' => 'tpl-'.Str::random(10),
            'trainer_id' => $trainer->id,
            'name' => $v['name'],
            'objective' => $v['objective'] ?? null,
            'level' => $v['level'] ?? 'intermediario',
            'frequency_per_week' => $v['frequencyPerWeek'] ?? count($v['sessions']),
            'duration_days' => $v['durationDays'] ?? 60,
            'notes' => $v['notes'] ?? null,
            'sessions' => $this->strip($v['sessions']),
        ]);

        return response()->json(['message' => 'Modelo criado.', 'template' => $template], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        if ($deny = $this->guardTrainer($request)) {
            return $deny;
        }
        $template = $this->find($request, $id);
        if (! $template) {
            return response()->json(['message' => 'Modelo não encontrado.'], 404);
        }

        $v = $request->validate($this->rules(false));
        $map = ['name' => 'name', 'objective' => 'objective', 'level' => 'level', 'frequencyPerWeek' => 'frequency_per_week', 'durationDays' => 'duration_days', 'notes' => 'notes'];
        foreach ($map as $in => $col) {
            if (array_key_exists($in, $v)) {
                $template->{$col} = $v[$in];
            }
        }
        if (isset($v['sessions'])) {
            $template->sessions = $this->strip($v['sessions']);
        }
        $template->save();

        return response()->json(['message' => 'Modelo atualizado.', 'template' => $template]);
    }

    public function duplicate(Request $request, string $id): JsonResponse
    {
        if ($deny = $this->guardTrainer($request)) {
            return $deny;
        }
        $template = $this->find($request, $id);
        if (! $template) {
            return response()->json(['message' => 'Modelo não encontrado.'], 404);
        }

        $copy = $template->replicate(['times_applied']);
        $copy->id = 'tpl-'.Str::random(10);
        $copy->name = Str::limit($template->name.' (cópia)', 150, '');
        $copy->times_applied = 0;
        $copy->save();

        return response()->json(['message' => 'Modelo duplicado.', 'template' => $copy], 201);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        if ($deny = $this->guardTrainer($request)) {
            return $deny;
        }
        $template = $this->find($request, $id);
        if (! $template) {
            return response()->json(['message' => 'Modelo não encontrado.'], 404);
        }
        $template->delete();

        return response()->json(['message' => 'Modelo excluído.']);
    }

    /** Cria um plano por aluno a partir do modelo. Corpo: { studentIds[], mode?: draft|release, validUntil? } */
    public function apply(Request $request, string $id): JsonResponse
    {
        if ($deny = $this->guardTrainer($request)) {
            return $deny;
        }
        $trainer = $request->user();
        $template = $this->find($request, $id);
        if (! $template) {
            return response()->json(['message' => 'Modelo não encontrado.'], 404);
        }

        $v = $request->validate([
            'studentIds' => 'required|array|min:1|max:200',
            'studentIds.*' => 'required|string|distinct',
            'mode' => 'nullable|in:draft,release',
            'validUntil' => 'nullable|date|after_or_equal:today',
        ]);

        $unlinked = WorkoutBuilder::unlinkedStudents($trainer->id, $v['studentIds']);
        if ($unlinked) {
            return response()->json([
                'message' => 'Não autorizado: há alunos que não pertencem à sua consultoria.',
                'studentIds' => $unlinked,
            ], 403);
        }

        $status = ($v['mode'] ?? 'draft') === 'release' ? 'ativo' : 'rascunho';
        $validUntil = $v['validUntil'] ?? now()->addDays($template->duration_days ?: 60)->toDateString();

        $created = DB::transaction(function () use ($trainer, $template, $v, $status, $validUntil) {
            $out = [];
            foreach ($v['studentIds'] as $studentId) {
                $out[] = WorkoutBuilder::createPlan($trainer->id, $studentId, [
                    'name' => $template->name,
                    'objective' => $template->objective ?: 'Hipertrofia e Força',
                    'notes' => $template->notes,
                    'frequencyPerWeek' => $template->frequency_per_week,
                    'validUntil' => $validUntil,
                ], $template->sessions ?? [], $status);
            }
            $template->increment('times_applied', count($out));

            return $out;
        });

        AuditLog::create([
            'id' => 'audit-'.Str::random(12),
            'action' => 'workout_template.applied',
            'actor_id' => $trainer->id,
            'actor_role' => 'trainer',
            'target_id' => $template->id,
            'details' => "Modelo '{$template->name}' aplicado a ".count($created)." aluno(s) (status: {$status}).",
        ]);

        return response()->json([
            'message' => count($created).' treino(s) criado(s) a partir do modelo.',
            'workouts' => collect($created)->map->only(['id', 'student_id', 'name', 'status', 'valid_until'])->values(),
        ], 201);
    }
}
