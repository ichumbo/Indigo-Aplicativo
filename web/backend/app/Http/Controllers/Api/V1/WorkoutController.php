<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\AuditLog;
use App\Models\TrainerStudent;
use App\Models\TrainingPlan;
use App\Models\TrainingSession;
use App\Services\WorkoutBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class WorkoutController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $trainer = $request->user();

        $query = TrainingPlan::where('trainer_id', $trainer->id)
            ->with(['student', 'sessions.versions.exercises']);

        if ($studentId = $request->query('studentId')) {
            $query->where('student_id', $studentId);
        }

        if ($status = $request->query('status')) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }

        $plans = $query->orderBy('created_at', 'desc')->get();

        return response()->json([
            'workouts' => $plans,
            'total' => $plans->count(),
        ]);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $trainer = $request->user();

        $plan = TrainingPlan::with([
            'student',
            'sessions.versions.exercises' => function ($q) {
                $q->orderBy('order', 'asc');
            }
        ])->find($id);

        if (! $plan) {
            return response()->json(['message' => 'Treino não encontrado.'], 404);
        }

        // Verificação estrita de autorização IDOR
        if ($plan->trainer_id !== $trainer->id) {
            return response()->json([
                'message' => 'Acesso proibido. Você não possui permissão para visualizar este treino.',
            ], 403);
        }

        return response()->json(['workout' => $plan]);
    }

    public function store(Request $request): JsonResponse
    {
        $trainer = $request->user();

        // Normalização resiliente: se o cliente enviar 'exercises' na raiz sem 'sessions'
        if ($request->has('exercises') && !$request->has('sessions')) {
            $rawExercises = $request->input('exercises');
            if (is_array($rawExercises)) {
                $normalizedExercises = array_map(function ($ex) {
                    if (is_array($ex)) {
                        if (!isset($ex['muscleGroup']) && isset($ex['category'])) {
                            $ex['muscleGroup'] = $ex['category'];
                        } elseif (!isset($ex['muscleGroup'])) {
                            $ex['muscleGroup'] = 'Geral';
                        }
                        if (!isset($ex['plannedSets'])) {
                            $ex['plannedSets'] = 3;
                        }
                    }
                    return $ex;
                }, $rawExercises);

                $request->merge([
                    'sessions' => [
                        [
                            'name' => $request->input('name', 'Treino Principal'),
                            'identifier' => 'Treino A',
                            'objective' => $request->input('objective', 'Hipertrofia e Força'),
                            'level' => 'intermediario',
                            'exercises' => $normalizedExercises,
                        ],
                    ],
                ]);
            }
        }

        $validated = $request->validate([
            'studentId' => 'required|string',
            'name' => 'required|string|min:3|max:150',
            'objective' => 'required|string|max:200',
            'status' => 'nullable|string',
            'notes' => 'nullable|string',
            'validUntil' => 'nullable|date',
            'frequencyPerWeek' => 'nullable|integer|min:1|max:7',
        ] + WorkoutBuilder::sessionRules());

        // Validar vínculo do treinador com o aluno (Proteção IDOR)
        $hasStudent = TrainerStudent::withAccess()->where('trainer_id', $trainer->id)
            ->where('student_id', $validated['studentId'])
            ->exists();

        if (! $hasStudent) {
            return response()->json([
                'message' => 'Não autorizado: o aluno indicado não pertence à sua consultoria.',
            ], 403);
        }

        DB::beginTransaction();

        try {
            $planId = 'plan-' . Str::random(10);
            $planStatus = $validated['status'] ?? 'ativo';

            $plan = TrainingPlan::create([
                'id' => $planId,
                'student_id' => $validated['studentId'],
                'trainer_id' => $trainer->id,
                'name' => $validated['name'],
                'objective' => $validated['objective'],
                'status' => $planStatus,
                'version' => 1,
                'start_at' => now()->toDateString(),
                'valid_until' => $validated['validUntil'] ?? now()->addDays(60)->toDateString(),
                'frequency_per_week' => $validated['frequencyPerWeek'] ?? 4,
                'notes' => $validated['notes'] ?? null,
            ]);

            $sessionIds = WorkoutBuilder::createSessions($plan, $validated['sessions'], $planStatus);

            $plan->session_ids = $sessionIds;
            $plan->save();

            // Notificação instantânea para o aluno no aplicativo mobile (apenas se publicado)
            if ($planStatus !== 'rascunho') {
                AppNotification::create([
                    'id' => 'notif-' . Str::random(10),
                    'user_id' => $plan->student_id,
                    'audience' => 'student',
                    'type' => 'workout',
                    'title' => 'Novo Treino Liberado!',
                    'message' => "Seu treinador liberou o treino: {$plan->name}.",
                    'read' => false,
                ]);
            }

            AuditLog::create([
                'id' => 'audit-' . Str::random(12),
                'action' => 'workout.created',
                'actor_id' => $trainer->id,
                'actor_role' => 'trainer',
                'target_id' => $plan->id,
                'details' => "Plano '{$plan->name}' criado com " . count($sessionIds) . " sessões (status: {$planStatus}).",
            ]);

            DB::commit();

            return response()->json([
                'message' => $planStatus === 'rascunho'
                    ? 'Rascunho de treino salvo com sucesso!'
                    : 'Treino criado e sincronizado com o aplicativo com sucesso!',
                'workout' => $plan->load('sessions.versions.exercises'),
            ], 201);

        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Falha ao salvar o treino. Nenhuma alteração foi persistida.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $trainer = $request->user();

        $plan = TrainingPlan::with('sessions.versions.exercises')->find($id);

        if (! $plan || $plan->trainer_id !== $trainer->id) {
            return response()->json(['message' => 'Treino não encontrado ou acesso não autorizado.'], 403);
        }

        // Normalização resiliente se vier 'exercises' na raiz
        if ($request->has('exercises') && !$request->has('sessions')) {
            $rawExercises = $request->input('exercises');
            if (is_array($rawExercises)) {
                $normalizedExercises = array_map(function ($ex) {
                    if (is_array($ex)) {
                        if (!isset($ex['muscleGroup']) && isset($ex['category'])) {
                            $ex['muscleGroup'] = $ex['category'];
                        } elseif (!isset($ex['muscleGroup'])) {
                            $ex['muscleGroup'] = 'Geral';
                        }
                        if (!isset($ex['plannedSets'])) {
                            $ex['plannedSets'] = 3;
                        }
                    }
                    return $ex;
                }, $rawExercises);

                $request->merge([
                    'sessions' => [
                        [
                            'name' => $request->input('name', $plan->name),
                            'identifier' => 'Treino A',
                            'objective' => $request->input('objective', $plan->objective),
                            'level' => 'intermediario',
                            'exercises' => $normalizedExercises,
                        ],
                    ],
                ]);
            }
        }

        $validated = $request->validate([
            'name' => 'sometimes|string|min:3',
            'objective' => 'sometimes|string',
            'status' => 'sometimes|string',
            'notes' => 'nullable|string',
            'validUntil' => 'nullable|date',
        ] + WorkoutBuilder::sessionRules('sessions', false));

        DB::beginTransaction();

        try {
            $previousStatus = $plan->status;
            if (isset($validated['name'])) $plan->name = $validated['name'];
            if (isset($validated['objective'])) $plan->objective = $validated['objective'];
            if (isset($validated['status'])) $plan->status = $validated['status'];
            if (isset($validated['notes'])) $plan->notes = $validated['notes'];
            if (isset($validated['validUntil'])) $plan->valid_until = $validated['validUntil'];
            $plan->version = $plan->version + 1;
            $plan->save();

            // Notifica o aluno se transicionou de rascunho para ativo
            if ($previousStatus === 'rascunho' && $plan->status === 'ativo') {
                AppNotification::create([
                    'id' => 'notif-' . Str::random(10),
                    'user_id' => $plan->student_id,
                    'audience' => 'student',
                    'type' => 'workout',
                    'title' => 'Novo Treino Liberado!',
                    'message' => "Seu treinador liberou o treino: {$plan->name}.",
                    'read' => false,
                ]);
            }

            if (! empty($validated['sessions'])) {
                $plan->session_ids = WorkoutBuilder::syncSessions($plan, $validated['sessions']);
                $plan->save();
            }
            if ($plan->status === 'ativo') {
                TrainingSession::where('plan_id', $plan->id)->where('status', 'rascunho')->update(['status' => 'liberado']);
            }

            DB::commit();

            return response()->json([
                'message' => 'Treino atualizado com sucesso!',
                'workout' => $plan->fresh(['sessions.versions.exercises']),
            ]);

        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json(['message' => 'Falha ao atualizar o treino.', 'error' => $e->getMessage()], 500);
        }
    }

    public function duplicate(Request $request, string $id): JsonResponse
    {
        $trainer = $request->user();

        $original = TrainingPlan::with('sessions.versions.exercises')->find($id);

        if (! $original || $original->trainer_id !== $trainer->id) {
            return response()->json(['message' => 'Treino não encontrado.'], 403);
        }

        $targetStudentId = $request->input('targetStudentId', $original->student_id);

        DB::beginTransaction();

        try {
            $newPlan = $original->replicate();
            $newPlan->id = 'plan-' . Str::random(10);
            $newPlan->student_id = $targetStudentId;
            $newPlan->name = $original->name . ' (Cópia)';
            $newPlan->created_at = now();
            $newPlan->updated_at = now();
            $newPlan->save();

            $newSessionIds = [];

            foreach ($original->sessions as $origSession) {
                $newSession = $origSession->replicate();
                $newSession->id = 'session-' . Str::random(10);
                $newSession->plan_id = $newPlan->id;
                $newSession->student_id = $targetStudentId;

                $newVersion = $origSession->activeVersion ? $origSession->activeVersion->replicate() : null;
                if ($newVersion) {
                    $newVersion->id = 'version-' . Str::random(10);
                    $newVersion->session_id = $newSession->id;
                    $newVersion->save();

                    $newSession->active_version_id = $newVersion->id;
                    $newSession->save();

                    foreach ($origSession->activeVersion->exercises as $origExercise) {
                        $newExercise = $origExercise->replicate();
                        $newExercise->id = 'presc-' . Str::random(10);
                        $newExercise->version_id = $newVersion->id;
                        $newExercise->save();
                    }
                } else {
                    $newSession->save();
                }

                $newSessionIds[] = $newSession->id;
            }

            $newPlan->session_ids = $newSessionIds;
            $newPlan->save();

            DB::commit();

            return response()->json([
                'message' => 'Treino duplicado com sucesso!',
                'workout' => $newPlan->load('sessions.versions.exercises'),
            ], 201);

        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json(['message' => 'Falha ao duplicar treino.'], 500);
        }
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $trainer = $request->user();

        $plan = TrainingPlan::find($id);

        if (! $plan || $plan->trainer_id !== $trainer->id) {
            return response()->json(['message' => 'Treino não encontrado.'], 403);
        }

        $plan->status = 'arquivado';
        $plan->save();

        return response()->json(['message' => 'Treino arquivado com sucesso.']);
    }

    /**
     * Aplica (copia) um treino existente a vários alunos do personal.
     * Corpo: { studentIds: string[], mode?: 'draft'|'release', validUntil?: date }
     */
    public function apply(Request $request, string $id): JsonResponse
    {
        $trainer = $request->user();
        $plan = TrainingPlan::with('sessions.activeVersion.exercises')->find($id);

        if (! $plan || $plan->trainer_id !== $trainer->id) {
            return response()->json(['message' => 'Treino não encontrado.'], 404);
        }

        $validated = $request->validate([
            'studentIds' => 'required|array|min:1|max:200',
            'studentIds.*' => 'required|string|distinct',
            'mode' => 'nullable|in:draft,release',
            'validUntil' => 'nullable|date|after_or_equal:today',
        ]);

        $unlinked = WorkoutBuilder::unlinkedStudents($trainer->id, $validated['studentIds']);
        if ($unlinked) {
            return response()->json([
                'message' => 'Não autorizado: há alunos que não pertencem à sua consultoria.',
                'studentIds' => $unlinked,
            ], 403);
        }

        $structure = WorkoutBuilder::toStructure($plan);
        if (! $structure) {
            return response()->json(['message' => 'Este treino não tem sessões para aplicar.'], 422);
        }

        $status = ($validated['mode'] ?? 'draft') === 'release' ? 'ativo' : 'rascunho';

        $created = DB::transaction(function () use ($trainer, $plan, $validated, $structure, $status) {
            $out = [];
            foreach ($validated['studentIds'] as $studentId) {
                $out[] = WorkoutBuilder::createPlan($trainer->id, $studentId, [
                    'name' => $plan->name,
                    'objective' => $plan->objective,
                    'notes' => $plan->notes,
                    'frequencyPerWeek' => $plan->frequency_per_week,
                    'validUntil' => $validated['validUntil'] ?? null,
                ], $structure, $status);
            }

            return $out;
        });

        AuditLog::create([
            'id' => 'audit-'.Str::random(12),
            'action' => 'workout.applied',
            'actor_id' => $trainer->id,
            'actor_role' => 'trainer',
            'target_id' => $plan->id,
            'details' => "Treino '{$plan->name}' aplicado a ".count($created)." aluno(s) (status: {$status}).",
        ]);

        return response()->json([
            'message' => count($created).' treino(s) criado(s).',
            'workouts' => collect($created)->map->only(['id', 'student_id', 'name', 'status', 'valid_until'])->values(),
        ], 201);
    }

    /** Renova a validade. Corpo: { validUntil?: date } ou { days?: int } (padrão 30 dias a partir de hoje ou do vencimento futuro). */
    public function renew(Request $request, string $id): JsonResponse
    {
        $trainer = $request->user();
        $plan = TrainingPlan::find($id);

        if (! $plan || $plan->trainer_id !== $trainer->id) {
            return response()->json(['message' => 'Treino não encontrado.'], 404);
        }

        $validated = $request->validate([
            'validUntil' => 'nullable|date|after_or_equal:today',
            'days' => 'nullable|integer|min:1|max:365',
        ]);

        if (! empty($validated['validUntil'])) {
            $plan->valid_until = $validated['validUntil'];
        } else {
            $base = $plan->valid_until && $plan->valid_until->isFuture() ? $plan->valid_until->copy() : now();
            $plan->valid_until = $base->addDays($validated['days'] ?? 30)->toDateString();
        }
        if ($plan->status === 'vencido') {
            $plan->status = 'ativo';
        }
        $plan->save();

        return response()->json([
            'message' => 'Validade renovada.',
            'workout' => $plan->fresh(['sessions.versions.exercises']),
        ]);
    }

    /** Libera / bloqueia uma sessão (dia) do plano. Corpo: { status: liberado|bloqueado|rascunho } */
    public function sessionStatus(Request $request, string $id, string $sessionId): JsonResponse
    {
        $trainer = $request->user();
        $plan = TrainingPlan::find($id);

        if (! $plan || $plan->trainer_id !== $trainer->id) {
            return response()->json(['message' => 'Treino não encontrado.'], 404);
        }

        $session = TrainingSession::where('plan_id', $plan->id)->where('id', $sessionId)->first();
        if (! $session) {
            return response()->json(['message' => 'Sessão não encontrada.'], 404);
        }

        $validated = $request->validate(['status' => 'required|in:'.implode(',', WorkoutBuilder::SESSION_STATUSES)]);

        $session->status = $validated['status'];
        $session->save();

        if ($validated['status'] === 'liberado' && $plan->status === 'rascunho') {
            $plan->status = 'ativo';
            $plan->save();
            WorkoutBuilder::notifyReleased($plan);
        }

        return response()->json([
            'message' => $validated['status'] === 'liberado' ? 'Sessão liberada.' : ($validated['status'] === 'bloqueado' ? 'Sessão bloqueada.' : 'Sessão em rascunho.'),
            'session' => $session,
            'planStatus' => $plan->status,
        ]);
    }
}
