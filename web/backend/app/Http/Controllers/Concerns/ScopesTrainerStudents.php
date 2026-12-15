<?php

namespace App\Http\Controllers\Concerns;

use App\Models\TrainerStudent;
use App\Models\User;

/**
 * Política de acesso compartilhada da fase 3: o personal só enxerga/age sobre
 * alunos com vínculo ACTIVE com ele (dono do vínculo).
 */
trait ScopesTrainerStudents
{
    /** @return array<int, string> */
    protected function linkedStudentIds(User $trainer): array
    {
        return TrainerStudent::where('trainer_id', $trainer->id)
            ->where('status', 'ACTIVE')
            ->pluck('student_id')
            ->all();
    }

    protected function isLinked(User $trainer, ?string $studentId): bool
    {
        if (! $studentId) {
            return false;
        }

        return TrainerStudent::where('trainer_id', $trainer->id)
            ->where('student_id', $studentId)
            ->where('status', 'ACTIVE')
            ->exists();
    }

    /** Todos os ids da lista precisam ser alunos vinculados. */
    protected function allLinked(User $trainer, array $studentIds): bool
    {
        $ids = array_values(array_unique(array_map('strval', $studentIds)));

        return $ids !== [] && count(array_diff($ids, $this->linkedStudentIds($trainer))) === 0;
    }

    protected function trainerOnly(User $user): ?\Illuminate\Http\JsonResponse
    {
        return $user->isTrainer() ? null : response()->json(['message' => 'Somente o personal pode acessar este recurso.'], 403);
    }
}
