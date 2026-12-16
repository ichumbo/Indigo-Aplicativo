<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\TrainerStudent;
use App\Models\TrainingExercisePrescription;
use App\Models\TrainingPlan;
use App\Models\TrainingSession;
use App\Models\TrainingSessionVersion;
use Illuminate\Support\Str;

/**
 * Montagem de planos de treino a partir de uma estrutura neutra de sessões
 * (a mesma usada pelo editor web, pelos modelos e pela aplicação em massa).
 */
class WorkoutBuilder
{
    public const SESSION_STATUSES = ['liberado', 'bloqueado', 'rascunho'];

    /** Regras de validação compartilhadas para a estrutura de sessões. */
    public static function sessionRules(string $prefix = 'sessions', bool $required = true): array
    {
        return [
            $prefix => ($required ? 'required' : 'sometimes').'|array|min:1|max:14',
            "$prefix.*.id" => 'nullable|string',
            "$prefix.*.name" => 'required|string|max:150',
            "$prefix.*.identifier" => 'nullable|string|max:40',
            "$prefix.*.objective" => 'nullable|string|max:200',
            "$prefix.*.status" => 'nullable|in:liberado,bloqueado,rascunho',
            "$prefix.*.muscleGroups" => 'nullable|array',
            "$prefix.*.level" => 'nullable|string',
            "$prefix.*.estimatedDurationMinutes" => 'nullable|integer|min:1|max:600',
            "$prefix.*.instructions" => 'nullable|string',
            "$prefix.*.exercises" => 'required|array|min:1',
            "$prefix.*.exercises.*.name" => 'required|string|max:150',
            "$prefix.*.exercises.*.exerciseCatalogId" => 'nullable|string',
            "$prefix.*.exercises.*.type" => 'nullable|string',
            "$prefix.*.exercises.*.muscleGroup" => 'required|string',
            "$prefix.*.exercises.*.sectionId" => 'nullable|string',
            "$prefix.*.exercises.*.combinationId" => 'nullable|string',
            "$prefix.*.exercises.*.combinationLabel" => 'nullable|string',
            "$prefix.*.exercises.*.plannedSets" => 'required|integer|min:1|max:30',
            "$prefix.*.exercises.*.plannedSetDetails" => 'nullable|array',
            "$prefix.*.exercises.*.plannedReps" => 'nullable|integer',
            "$prefix.*.exercises.*.plannedLoad" => 'nullable|numeric',
            "$prefix.*.exercises.*.loadUnit" => 'nullable|string',
            "$prefix.*.exercises.*.restSeconds" => 'nullable|integer',
            "$prefix.*.exercises.*.tempo" => 'nullable|string|max:20',
            "$prefix.*.exercises.*.observation" => 'nullable|string',
            "$prefix.*.exercises.*.videoUrl" => 'nullable|string',
            "$prefix.*.exercises.*.unilateral" => 'nullable|boolean',
        ];
    }

    public static function trainerOwnsStudent(string $trainerId, string $studentId): bool
    {
        return TrainerStudent::withAccess()->where('trainer_id', $trainerId)->where('student_id', $studentId)->exists();
    }

    /** IDs (de $studentIds) que NÃO estão vinculados ao personal. */
    public static function unlinkedStudents(string $trainerId, array $studentIds): array
    {
        $linked = TrainerStudent::withAccess()->where('trainer_id', $trainerId)
            ->whereIn('student_id', $studentIds)
            ->pluck('student_id')
            ->all();

        return array_values(array_diff($studentIds, $linked));
    }

    /** Cria sessões + versões + prescrições para o plano. Retorna os IDs das sessões. */
    public static function createSessions(TrainingPlan $plan, array $sessions, string $planStatus): array
    {
        $ids = [];
        foreach (array_values($sessions) as $index => $data) {
            $ids[] = self::createSession($plan, $data, $index, $planStatus)->id;
        }

        return $ids;
    }

    public static function createSession(TrainingPlan $plan, array $data, int $index, string $planStatus): TrainingSession
    {
        $status = $planStatus === 'rascunho' ? 'rascunho' : ($data['status'] ?? 'liberado');
        if ($planStatus !== 'rascunho' && $status === 'rascunho') {
            $status = 'liberado';
        }

        $sessionId = 'session-'.Str::random(10);
        $versionId = 'version-'.Str::random(10);

        $session = TrainingSession::create([
            'id' => $sessionId,
            'plan_id' => $plan->id,
            'student_id' => $plan->student_id,
            'trainer_id' => $plan->trainer_id,
            'status' => $status,
            'active_version_id' => $versionId,
        ]);

        $version = TrainingSessionVersion::create([
            'id' => $versionId,
            'session_id' => $session->id,
            'version' => 1,
            'status' => $status === 'rascunho' ? 'draft' : 'published',
            'name' => $data['name'],
            'identifier' => $data['identifier'] ?? ('Treino '.chr(65 + $index)),
            'objective' => $data['objective'] ?? $plan->objective,
            'muscle_groups' => $data['muscleGroups'] ?? [],
            'level' => $data['level'] ?? 'intermediario',
            'estimated_duration_minutes' => $data['estimatedDurationMinutes'] ?? 60,
            'valid_until' => $plan->valid_until,
            'order' => $index + 1,
            'instructions' => $data['instructions'] ?? null,
            'show_when_locked' => true,
        ]);

        self::writeExercises($version->id, $data['exercises'] ?? []);

        return $session;
    }

    public static function writeExercises(string $versionId, array $exercises): void
    {
        TrainingExercisePrescription::where('version_id', $versionId)->delete();

        foreach (array_values($exercises) as $i => $e) {
            TrainingExercisePrescription::create([
                'id' => 'presc-'.Str::random(10),
                'version_id' => $versionId,
                'exercise_catalog_id' => $e['exerciseCatalogId'] ?? null,
                'name' => $e['name'],
                'type' => $e['type'] ?? 'main',
                'muscle_group' => $e['muscleGroup'] ?? 'Geral',
                'order' => $i + 1,
                'section_id' => $e['sectionId'] ?? null,
                'combination_id' => $e['combinationId'] ?? null,
                'combination_label' => $e['combinationLabel'] ?? null,
                'planned_sets' => $e['plannedSets'] ?? 3,
                'planned_set_details' => $e['plannedSetDetails'] ?? null,
                'planned_reps' => $e['plannedReps'] ?? 10,
                'planned_load' => $e['plannedLoad'] ?? null,
                'load_unit' => $e['loadUnit'] ?? 'kg',
                'rest_seconds' => $e['restSeconds'] ?? 60,
                'tempo' => $e['tempo'] ?? null,
                'observation' => $e['observation'] ?? null,
                'video_url' => $e['videoUrl'] ?? null,
                'unilateral' => $e['unilateral'] ?? false,
            ]);
        }
    }

    /**
     * Sincroniza as sessões de um plano existente com a estrutura enviada:
     * atualiza as que têm id conhecido (ou a mesma posição), cria as novas e remove as que sumiram.
     */
    public static function syncSessions(TrainingPlan $plan, array $sessions): array
    {
        $existing = TrainingSession::where('plan_id', $plan->id)->get();
        $byId = $existing->keyBy('id');
        $ordered = $existing->values();
        $kept = [];

        foreach (array_values($sessions) as $index => $data) {
            $session = null;
            if (! empty($data['id']) && $byId->has($data['id'])) {
                $session = $byId->get($data['id']);
            } elseif (empty($data['id']) && isset($ordered[$index]) && ! in_array($ordered[$index]->id, $kept, true) && ! self::idClaimed($sessions, $ordered[$index]->id)) {
                $session = $ordered[$index];
            }

            if (! $session) {
                $session = self::createSession($plan, $data, $index, $plan->status);
                $kept[] = $session->id;
                continue;
            }

            if (! empty($data['status'])) {
                $session->status = $data['status'];
                $session->save();
            }

            $version = TrainingSessionVersion::find($session->active_version_id);
            if (! $version) {
                $version = TrainingSessionVersion::create([
                    'id' => 'version-'.Str::random(10),
                    'session_id' => $session->id,
                    'version' => 1,
                    'name' => $data['name'],
                ]);
                $session->active_version_id = $version->id;
                $session->save();
            }

            $version->fill([
                'name' => $data['name'],
                'identifier' => $data['identifier'] ?? $version->identifier,
                'objective' => $data['objective'] ?? $version->objective,
                'muscle_groups' => $data['muscleGroups'] ?? $version->muscle_groups,
                'estimated_duration_minutes' => $data['estimatedDurationMinutes'] ?? $version->estimated_duration_minutes,
                'instructions' => $data['instructions'] ?? $version->instructions,
                'valid_until' => $plan->valid_until,
                'order' => $index + 1,
            ]);
            $version->save();

            self::writeExercises($version->id, $data['exercises'] ?? []);
            $kept[] = $session->id;
        }

        foreach ($existing as $old) {
            if (! in_array($old->id, $kept, true)) {
                $versionIds = TrainingSessionVersion::where('session_id', $old->id)->pluck('id');
                TrainingExercisePrescription::whereIn('version_id', $versionIds)->delete();
                TrainingSessionVersion::where('session_id', $old->id)->delete();
                $old->delete();
            }
        }

        return $kept;
    }

    private static function idClaimed(array $sessions, string $id): bool
    {
        foreach ($sessions as $s) {
            if (($s['id'] ?? null) === $id) {
                return true;
            }
        }

        return false;
    }

    /** Converte um plano carregado em estrutura neutra (para modelos e cópias). */
    public static function toStructure(TrainingPlan $plan): array
    {
        $plan->loadMissing('sessions.activeVersion.exercises');

        return $plan->sessions
            ->sortBy(fn ($s) => $s->activeVersion?->order ?? 0)
            ->values()
            ->map(function (TrainingSession $s) {
                $v = $s->activeVersion;

                return [
                    'name' => $v?->name ?? 'Treino',
                    'identifier' => $v?->identifier,
                    'objective' => $v?->objective,
                    'muscleGroups' => $v?->muscle_groups ?? [],
                    'level' => $v?->level,
                    'estimatedDurationMinutes' => $v?->estimated_duration_minutes,
                    'instructions' => $v?->instructions,
                    'exercises' => ($v?->exercises ?? collect())->map(fn ($e) => [
                        'name' => $e->name,
                        'exerciseCatalogId' => $e->exercise_catalog_id,
                        'type' => $e->type,
                        'muscleGroup' => $e->muscle_group,
                        'sectionId' => $e->section_id,
                        'combinationId' => $e->combination_id,
                        'combinationLabel' => $e->combination_label,
                        'plannedSets' => $e->planned_sets,
                        'plannedSetDetails' => $e->planned_set_details,
                        'plannedReps' => $e->planned_reps,
                        'plannedLoad' => $e->planned_load !== null ? (float) $e->planned_load : null,
                        'loadUnit' => $e->load_unit,
                        'restSeconds' => $e->rest_seconds,
                        'tempo' => $e->tempo,
                        'observation' => $e->observation,
                        'videoUrl' => $e->video_url,
                        'unilateral' => (bool) $e->unilateral,
                    ])->values()->all(),
                ];
            })
            ->all();
    }

    /** Cria um plano completo para um aluno (usado por aplicar modelo / aplicar treino). */
    public static function createPlan(string $trainerId, string $studentId, array $attrs, array $sessions, string $status): TrainingPlan
    {
        $plan = TrainingPlan::create([
            'id' => 'plan-'.Str::random(10),
            'student_id' => $studentId,
            'trainer_id' => $trainerId,
            'name' => $attrs['name'],
            'objective' => $attrs['objective'] ?? 'Hipertrofia e Força',
            'status' => $status,
            'version' => 1,
            'start_at' => now()->toDateString(),
            'valid_until' => $attrs['validUntil'] ?? now()->addDays(60)->toDateString(),
            'frequency_per_week' => $attrs['frequencyPerWeek'] ?? max(1, min(7, count($sessions))),
            'notes' => $attrs['notes'] ?? null,
        ]);

        $plan->session_ids = self::createSessions($plan, $sessions, $status);
        $plan->save();

        if ($status !== 'rascunho') {
            self::notifyReleased($plan);
        }

        return $plan;
    }

    public static function notifyReleased(TrainingPlan $plan): void
    {
        AppNotification::create([
            'id' => 'notif-'.Str::random(10),
            'user_id' => $plan->student_id,
            'audience' => 'student',
            'type' => 'workout',
            'title' => 'Novo Treino Liberado!',
            'message' => "Seu treinador liberou o treino: {$plan->name}.",
            'read' => false,
        ]);
    }
}
