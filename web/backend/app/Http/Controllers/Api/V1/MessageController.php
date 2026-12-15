<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Concerns\ScopesTrainerStudents;
use App\Http\Controllers\Controller;
use App\Models\ChatMessage;
use App\Models\StudentProfile;
use App\Models\TrainerStudent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class MessageController extends Controller
{
    use ScopesTrainerStudents;

    public function index(Request $request): JsonResponse
    {
        $trainer = $request->user();

        // Conversas ativas com os alunos
        $relationships = TrainerStudent::where('trainer_id', $trainer->id)
            ->where('status', 'ACTIVE')
            ->get();
        $studentIds = $relationships->pluck('student_id')->toArray();

        $students = StudentProfile::whereIn('id', $studentIds)->get();

        $conversations = $students->map(function ($student) use ($trainer) {
            $convId = "conv_{$trainer->id}_{$student->id}";
            $lastMsg = ChatMessage::where('conversation_id', $convId)
                ->orderBy('created_at', 'desc')
                ->first();

            $unreadCount = ChatMessage::where('conversation_id', $convId)
                ->where('receiver_id', $trainer->id)
                ->where('read', false)
                ->count();

            return [
                'id' => $convId,
                'student' => [
                    'id' => $student->id,
                    'name' => $student->full_name,
                    'avatar' => $student->avatar,
                    'main_goal' => $student->main_goal,
                    'contact' => $student->contact,
                    'status' => $student->status,
                ],
                'lastMessage' => $lastMsg,
                'unreadCount' => $unreadCount,
            ];
        });

        return response()->json(['conversations' => $conversations]);
    }

    public function messages(Request $request, string $studentId): JsonResponse
    {
        $trainer = $request->user();
        if (! $this->isLinked($trainer, $studentId)) {
            return response()->json(['message' => 'Aluno não vinculado a você.'], 403);
        }
        $convId = "conv_{$trainer->id}_{$studentId}";

        $messages = ChatMessage::where('conversation_id', $convId)
            ->orderBy('created_at', 'asc')
            ->get();

        // Marcar como lidas
        ChatMessage::where('conversation_id', $convId)
            ->where('receiver_id', $trainer->id)
            ->where('read', false)
            ->update(['read' => true]);

        return response()->json(['messages' => $messages]);
    }

    public function send(Request $request): JsonResponse
    {
        $trainer = $request->user();

        $validated = $request->validate([
            'studentId' => 'nullable|string',
            'receiverId' => 'nullable|string',
            'text' => 'required|string|max:1000',
            'tag' => 'nullable|string',
        ]);

        $targetStudentId = $validated['studentId'] ?? $validated['receiverId'];
        if (! $targetStudentId) {
            return response()->json(['message' => 'studentId ou receiverId é obrigatório.'], 422);
        }

        if (! $this->isLinked($trainer, $targetStudentId)) {
            return response()->json(['message' => 'Aluno não vinculado a você.'], 403);
        }
        $student = StudentProfile::findOrFail($targetStudentId);

        $msg = $this->createMessage($trainer, $student, $validated['text'], $validated['tag'] ?? 'geral');

        return response()->json([
            'message' => 'Mensagem enviada com sucesso.',
            'chatMessage' => $msg,
        ], 201);
    }

    /**
     * Envio em massa: mesma mensagem para vários alunos. Tudo ou nada —
     * se algum id não for aluno vinculado (ACTIVE), nada é enviado (403).
     */
    public function broadcast(Request $request): JsonResponse
    {
        $trainer = $request->user();
        if ($deny = $this->trainerOnly($trainer)) {
            return $deny;
        }
        $validated = $request->validate([
            'studentIds' => 'required|array|min:1|max:500',
            'studentIds.*' => 'required|string|distinct',
            'text' => 'required|string|min:1|max:1000',
            'tag' => 'nullable|string|max:40',
        ]);
        if (! $this->allLinked($trainer, $validated['studentIds'])) {
            return response()->json(['message' => 'Um ou mais alunos não estão vinculados a você. Nada foi enviado.'], 403);
        }
        $students = StudentProfile::whereIn('id', $validated['studentIds'])->get();
        $sent = \Illuminate\Support\Facades\DB::transaction(fn () => $students->map(
            fn ($s) => $this->createMessage($trainer, $s, $validated['text'], $validated['tag'] ?? 'aviso')
        ));

        return response()->json([
            'message' => "Mensagem enviada para {$sent->count()} aluno(s).",
            'sent' => $sent->count(),
            'messages' => $sent->values(),
        ], 201);
    }

    private function createMessage($trainer, StudentProfile $student, string $text, string $tag): ChatMessage
    {
        $convId = "conv_{$trainer->id}_{$student->id}";

        return ChatMessage::create([
            'id' => 'msg-' . Str::random(16),
            'conversation_id' => $convId,
            'sender_id' => $trainer->id,
            'sender_name' => $trainer->name,
            'sender_role' => 'TRAINER',
            'receiver_id' => $student->id,
            'receiver_name' => $student->full_name,
            'receiver_role' => 'STUDENT',
            'text' => $text,
            'tag' => $tag,
            'read' => false,
        ]);
    }
}
