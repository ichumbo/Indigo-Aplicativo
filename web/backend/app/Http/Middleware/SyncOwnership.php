<?php

namespace App\Http\Middleware;

use App\Models\StudentProfile;
use App\Models\TrainerStudent;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Protege sync/pull, sync/push e evolution/record-set.
 * - Com token Sanctum: valida que o usuário é dono dos studentId/trainerId enviados.
 * - Sem token: aceito apenas enquanto SYNC_REQUIRE_AUTH=false (compatibilidade com app antigo).
 */
class SyncOwnership
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->bearerToken() ? Auth::guard('sanctum')->user() : null;

        if (! $user) {
            if ($request->bearerToken() || config('services.sync.require_auth')) {
                return response()->json(['message' => 'Não autenticado.'], 401);
            }

            return $next($request);
        }

        [$studentIds, $trainerIds] = $this->collectIds($request);

        foreach ($trainerIds as $trainerId) {
            if ((string) $trainerId !== (string) $user->id) {
                return $this->forbidden();
            }
        }

        foreach ($studentIds as $studentId) {
            if (! $this->canAccessStudent($user, (string) $studentId)) {
                return $this->forbidden();
            }
        }

        return $next($request);
    }

    /** @return array{0: array<int, string>, 1: array<int, string>} */
    private function collectIds(Request $request): array
    {
        $students = [];
        $trainers = [];

        $items = array_merge(
            [$request->query()],
            [$request->only(['studentId', 'trainerId'])],
            (array) $request->input('executedSets', []),
            (array) $request->input('feedbacks', []),
        );

        foreach ($items as $item) {
            if (! is_array($item)) {
                continue;
            }
            if (! empty($item['studentId']) && is_scalar($item['studentId'])) {
                $students[] = (string) $item['studentId'];
            }
            if (! empty($item['trainerId']) && is_scalar($item['trainerId'])) {
                $trainers[] = (string) $item['trainerId'];
            }
        }

        return [array_unique($students), array_unique($trainers)];
    }

    private function canAccessStudent(User $user, string $studentId): bool
    {
        if ($studentId === (string) $user->id) {
            return true;
        }

        if (StudentProfile::where('id', $studentId)->where('user_id', $user->id)->exists()) {
            return true;
        }

        return TrainerStudent::withAccess()->where('trainer_id', $user->id)
            ->where('student_id', $studentId)
            ->exists();
    }

    private function forbidden(): Response
    {
        return response()->json(['message' => 'Acesso não autorizado a estes dados.'], 403);
    }
}
