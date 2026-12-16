<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\OnboardingTourEvent;
use App\Models\UserOnboardingState;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Progresso dos tutoriais guiados por usuário (só o próprio usuário lê/grava).
 * O cliente mescla local x remoto; o servidor guarda o último estado válido.
 */
class OnboardingController extends Controller
{
    private const MAX_TOURS = 200;

    public function show(Request $request): JsonResponse
    {
        $record = UserOnboardingState::find($request->user()->id);

        return response()->json(['state' => $record?->state]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'state' => ['required', 'array'],
            'state.schema' => ['required', 'integer', 'in:1'],
            'state.userId' => ['required', 'string', 'max:191'],
            'state.updatedAt' => ['required', 'integer', 'min:0'],
            'state.lastSeenAppVersion' => ['nullable', 'string', 'max:20', 'regex:/^[0-9.]+$/'],
            'state.autoStartDisabled' => ['nullable', 'boolean'],
            'state.tours' => ['present', 'array', 'max:'.self::MAX_TOURS],
            'state.tours.*.status' => ['required', 'string', 'in:not_started,in_progress,paused,completed,skipped'],
            'state.tours.*.stepIndex' => ['required', 'integer', 'min:0', 'max:100'],
            'state.tours.*.version' => ['required', 'integer', 'min:1', 'max:1000'],
            'state.tours.*.updatedAt' => ['required', 'integer', 'min:0'],
        ]);

        if ($validated['state']['userId'] !== (string) $user->id) {
            return response()->json(['message' => 'Estado de outro usuário.'], 403);
        }

        foreach (array_keys($validated['state']['tours']) as $tourId) {
            if (! is_string($tourId) || ! preg_match('/^[A-Za-z0-9._-]{1,80}$/', $tourId)) {
                return response()->json(['message' => 'Identificador de tutorial inválido.'], 422);
            }
        }

        $state = [
            'schema' => 1,
            'userId' => (string) $user->id,
            'updatedAt' => (int) $validated['state']['updatedAt'],
            'lastSeenAppVersion' => $validated['state']['lastSeenAppVersion'] ?? null,
            'autoStartDisabled' => (bool) ($validated['state']['autoStartDisabled'] ?? false),
            'tours' => array_map(fn (array $tour) => [
                'status' => $tour['status'],
                'stepIndex' => (int) $tour['stepIndex'],
                'version' => (int) $tour['version'],
                'updatedAt' => (int) $tour['updatedAt'],
            ], $validated['state']['tours']),
        ];

        UserOnboardingState::updateOrCreate(['user_id' => $user->id], ['state' => $state]);

        return response()->json(['state' => $state]);
    }

    /**
     * Registra "tutorial concluído/pulado" sem identificar quem: só o id do módulo.
     * Qualquer outro campo enviado é ignorado.
     */
    public function storeEvent(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'event' => ['required', 'string', 'in:'.implode(',', OnboardingTourEvent::EVENTS)],
            'module' => ['required', 'string', 'max:60', 'regex:/^[a-z0-9][a-z0-9._-]*$/'],
        ]);

        OnboardingTourEvent::create(['module' => $validated['module'], 'event' => $validated['event']]);

        return response()->json(['ok' => true], 202);
    }

    /** Totais por módulo para o painel admin (concluídos, pulados e taxa de conclusão). */
    public function metrics(): JsonResponse
    {
        $rows = OnboardingTourEvent::query()
            ->selectRaw('module, event, COUNT(*) as total')
            ->groupBy('module', 'event')
            ->get();

        $modules = [];
        foreach ($rows as $row) {
            $modules[$row->module] ??= ['module' => $row->module, 'completed' => 0, 'skipped' => 0];
            $key = $row->event === 'tour_completed' ? 'completed' : 'skipped';
            $modules[$row->module][$key] = (int) $row->total;
        }
        $data = array_values(array_map(function (array $m) {
            $sum = $m['completed'] + $m['skipped'];
            $m['completionRate'] = $sum > 0 ? round($m['completed'] / $sum, 3) : null;

            return $m;
        }, $modules));
        usort($data, fn ($a, $b) => strcmp($a['module'], $b['module']));

        return response()->json(['data' => $data]);
    }
}
