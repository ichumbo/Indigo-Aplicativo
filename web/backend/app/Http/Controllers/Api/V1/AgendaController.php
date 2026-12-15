<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Concerns\ScopesTrainerStudents;
use App\Http\Controllers\Controller;
use App\Models\AgendaEvent;
use App\Models\StudentProfile;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Agenda do personal persistida em agenda_events.
 * Política: só o dono lê/edita; aluno vinculado (ACTIVE) quando informado.
 */
class AgendaController extends Controller
{
    use ScopesTrainerStudents;

    private const TYPES = 'session,training,assessment,reassessment,consultation,expiration,manual';

    private const STATUS_LABEL = ['scheduled' => 'Agendado', 'confirmed' => 'Confirmado', 'done' => 'Concluído', 'cancelled' => 'Cancelado'];

    public function index(Request $request): JsonResponse
    {
        $trainer = $request->user();
        $from = $request->query('from') ? Carbon::parse($request->query('from'))->startOfDay() : now()->subDays(31)->startOfDay();
        $to = $request->query('to') ? Carbon::parse($request->query('to'))->endOfDay() : now()->addDays(92)->endOfDay();

        $events = AgendaEvent::where('trainer_id', $trainer->id)
            ->whereBetween('start_at', [$from, $to])
            ->with('student:id,full_name,avatar')
            ->orderBy('start_at')
            ->get()
            ->map(fn ($e) => $this->present($e))
            ->values();

        $today = now()->toDateString();

        return response()->json([
            'events' => $events,
            'data' => $events,
            'summary' => [
                'totalAppointments' => $events->count(),
                'assessmentsThisWeek' => $events->filter(fn ($e) => in_array($e['type'], ['assessment', 'reassessment'], true)
                    && $e['date'] >= $today && $e['date'] <= now()->addDays(7)->toDateString())->count(),
                'sessionsToday' => $events->where('date', $today)->count(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $trainer = $request->user();
        if ($deny = $this->trainerOnly($trainer)) {
            return $deny;
        }
        $v = $this->validated($request, true);
        $studentId = $v['studentId'] ?? $v['student_id'] ?? null;
        if ($studentId && ! $this->isLinked($trainer, $studentId)) {
            return response()->json(['message' => 'Aluno não vinculado a você.'], 403);
        }

        $event = AgendaEvent::create([
            'id' => 'evt-'.Str::lower(Str::random(14)),
            'trainer_id' => $trainer->id,
            'student_id' => $studentId,
            'type' => $v['type'] === 'session' ? 'training' : $v['type'],
            'title' => $v['title'],
            'notes' => $v['notes'] ?? $v['detail'] ?? null,
            'start_at' => $this->startFrom($v) ?? now()->addDay()->setTime(9, 0),
            'duration_minutes' => $v['durationMinutes'] ?? 60,
            'status' => $v['status'] ?? 'scheduled',
        ]);

        $out = $this->present($event->load('student'));

        return response()->json(['message' => 'Compromisso agendado com sucesso!', 'event' => $out, 'data' => $out], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $trainer = $request->user();
        $event = AgendaEvent::where('trainer_id', $trainer->id)->find($id);
        if (! $event) {
            return response()->json(['message' => 'Compromisso não encontrado.'], 404);
        }
        $v = $this->validated($request, false);
        if (array_key_exists('studentId', $v)) {
            if ($v['studentId'] && ! $this->isLinked($trainer, $v['studentId'])) {
                return response()->json(['message' => 'Aluno não vinculado a você.'], 403);
            }
            $event->student_id = $v['studentId'];
        }
        foreach (['title' => 'title', 'notes' => 'notes', 'status' => 'status', 'durationMinutes' => 'duration_minutes'] as $in => $col) {
            if (array_key_exists($in, $v)) {
                $event->{$col} = $v[$in];
            }
        }
        if (isset($v['type'])) {
            $event->type = $v['type'] === 'session' ? 'training' : $v['type'];
        }
        if ($start = $this->startFrom($v, $event->start_at)) {
            $event->start_at = $start;
        }
        $event->save();
        $out = $this->present($event->load('student'));

        return response()->json(['message' => 'Compromisso atualizado.', 'event' => $out, 'data' => $out]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $deleted = AgendaEvent::where('trainer_id', $request->user()->id)->where('id', $id)->delete();

        return $deleted
            ? response()->json(['message' => 'Compromisso removido.'])
            : response()->json(['message' => 'Compromisso não encontrado.'], 404);
    }

    private function validated(Request $request, bool $creating): array
    {
        $req = $creating ? 'required' : 'sometimes';

        return $request->validate([
            'title' => [$req, 'string', 'max:255'],
            'detail' => 'nullable|string|max:2000',
            'notes' => 'nullable|string|max:2000',
            'type' => [$req, 'string', 'in:'.self::TYPES],
            'startAt' => 'nullable|date',
            'date' => 'nullable|date_format:Y-m-d',
            'time' => ['nullable', 'regex:/^\d{2}:\d{2}$/'],
            'durationMinutes' => 'nullable|integer|min:5|max:720',
            'status' => 'nullable|in:scheduled,confirmed,done,cancelled',
            'studentId' => 'nullable|string',
            'student_id' => 'nullable|string',
        ]);
    }

    private function startFrom(array $v, ?Carbon $current = null): ?Carbon
    {
        if (! empty($v['startAt'])) {
            return Carbon::parse($v['startAt'])->setTimezone(config('app.timezone'));
        }
        if (! empty($v['date']) || ! empty($v['time'])) {
            $date = $v['date'] ?? $current?->format('Y-m-d') ?? now()->addDay()->toDateString();
            $time = $v['time'] ?? $current?->format('H:i') ?? '09:00';

            return Carbon::parse("{$date} {$time}");
        }

        return null;
    }

    private function present(AgendaEvent $e): array
    {
        $start = $e->start_at;
        $name = $e->student?->full_name;
        $tone = in_array($e->type, ['assessment', 'reassessment'], true) ? 'attention' : 'default';

        return [
            'id' => $e->id,
            'trainerId' => $e->trainer_id,
            'type' => $e->type,
            'title' => $e->title,
            'detail' => $e->notes,
            'notes' => $e->notes,
            'startAt' => $start->toIso8601String(),
            'endAt' => $start->copy()->addMinutes($e->duration_minutes)->toIso8601String(),
            'durationMinutes' => $e->duration_minutes,
            'date' => $start->format('Y-m-d'),
            'time' => $start->format('H:i'),
            'studentId' => $e->student_id,
            'student_id' => $e->student_id,
            'studentName' => $name,
            'student_name' => $name,
            'studentAvatar' => $e->student?->avatar,
            'status' => $e->status,
            'statusLabel' => self::STATUS_LABEL[$e->status] ?? 'Agendado',
            'tone' => $tone,
            'createdAt' => $e->created_at?->toIso8601String(),
            'updatedAt' => $e->updated_at?->toIso8601String(),
        ];
    }
}
