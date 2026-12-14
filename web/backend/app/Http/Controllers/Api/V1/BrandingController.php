<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\StudentProfile;
use App\Models\TrainerProfile;
use App\Models\TrainerStudent;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BrandingController extends Controller
{
    public function show(Request $request, string $trainerId): JsonResponse
    {
        $user = $request->user();

        if (! $this->canReadBranding($user, $trainerId)) {
            return response()->json(['message' => 'Acesso negado à identidade visual deste personal.'], 403);
        }

        $profile = TrainerProfile::where('user_id', $trainerId)->first();

        return response()->json(['branding' => $this->present($trainerId, $profile)]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user->isTrainer()) {
            return response()->json(['message' => 'Somente o personal pode alterar a identidade visual.'], 403);
        }

        $validated = $request->validate([
            'primaryColor' => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'logoUrl' => ['nullable', 'string', 'max:2048', 'url:https', 'not_regex:/^data:/i'],
            'brandName' => ['nullable', 'string', 'max:80', 'not_regex:/[<>]/'],
            'slogan' => ['nullable', 'string', 'max:120', 'not_regex:/[<>]/'],
            'motivationalPhrase' => ['nullable', 'string', 'max:200', 'not_regex:/[<>]/'],
        ]);

        $profile = TrainerProfile::firstOrCreate(['user_id' => $user->id], ['id' => 'profile-'.$user->id]);

        $map = [
            'primaryColor' => 'brand_primary_color',
            'logoUrl' => 'brand_logo_url',
            'brandName' => 'brand_name',
            'slogan' => 'brand_slogan',
            'motivationalPhrase' => 'brand_motivational_phrase',
        ];
        foreach ($map as $input => $column) {
            if (array_key_exists($input, $validated)) {
                $value = $validated[$input];
                $profile->{$column} = $input === 'primaryColor' && $value !== null ? strtoupper($value) : $value;
            }
        }
        $profile->brand_updated_at = now();
        $profile->save();

        return response()->json([
            'message' => 'Identidade visual atualizada.',
            'branding' => $this->present($user->id, $profile),
        ]);
    }

    private function canReadBranding(User $user, string $trainerId): bool
    {
        if ($user->id === $trainerId) {
            return $user->isTrainer();
        }

        if (! $user->isStudent()) {
            return false;
        }

        $studentProfileIds = StudentProfile::where('user_id', $user->id)->pluck('id');
        if ($studentProfileIds->isEmpty()) {
            return false;
        }

        return TrainerStudent::where('trainer_id', $trainerId)
            ->whereIn('student_id', $studentProfileIds)
            ->whereRaw('UPPER(status) = ?', ['ACTIVE'])
            ->exists();
    }

    private function present(string $trainerId, ?TrainerProfile $profile): array
    {
        return [
            'trainerId' => $trainerId,
            'primaryColor' => $profile?->brand_primary_color,
            'logoUrl' => $profile?->brand_logo_url,
            'brandName' => $profile?->brand_name,
            'slogan' => $profile?->brand_slogan,
            'motivationalPhrase' => $profile?->brand_motivational_phrase,
            'updatedAt' => $profile?->brand_updated_at?->toIso8601String(),
        ];
    }
}
