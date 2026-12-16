<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\StudentProfile;
use App\Models\TrainerProfile;
use App\Models\TrainerStudent;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class BrandingController extends Controller
{
    private const LOGO_DISK = 'public';

    private const LOGO_MAX_KILOBYTES = 2048;

    private const LOGO_MAX_DIMENSION = 2048;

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

    public function uploadLogo(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user->isTrainer()) {
            return response()->json(['message' => 'Somente o personal pode alterar a identidade visual.'], 403);
        }

        $request->validate([
            'logo' => [
                'required',
                'file',
                'image',
                'mimes:png,jpg,jpeg,webp',
                'mimetypes:image/png,image/jpeg,image/webp',
                'max:'.self::LOGO_MAX_KILOBYTES,
                'dimensions:max_width='.self::LOGO_MAX_DIMENSION.',max_height='.self::LOGO_MAX_DIMENSION,
            ],
        ]);

        $encoded = $this->reencodeLogo($request->file('logo'));
        $disk = Storage::disk(self::LOGO_DISK);
        $path = 'branding/'.Str::random(40).'.webp';

        if (! $disk->put($path, $encoded, 'public')) {
            throw new \RuntimeException('Falha ao gravar a logo no disco público.');
        }

        $profile = TrainerProfile::firstOrCreate(['user_id' => $user->id], ['id' => 'profile-'.$user->id]);
        $previousPath = $this->storedLogoPath($profile->brand_logo_url);

        $profile->brand_logo_url = $disk->url($path);
        $profile->brand_updated_at = now();
        $profile->save();

        if ($previousPath !== null && $previousPath !== $path) {
            $disk->delete($previousPath);
        }

        return response()->json([
            'message' => 'Logo atualizada.',
            'branding' => $this->present($user->id, $profile),
        ]);
    }

    /**
     * Decodifica e re-codifica a imagem com GD para descartar payloads/metadados embutidos.
     */
    private function reencodeLogo(UploadedFile $file): string
    {
        $info = @getimagesize($file->getRealPath());
        $allowedTypes = [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_WEBP];
        $image = ($info !== false && in_array($info[2], $allowedTypes, true))
            ? @imagecreatefromstring((string) file_get_contents($file->getRealPath()))
            : false;

        if ($image === false) {
            throw ValidationException::withMessages(['logo' => 'Imagem inválida.']);
        }

        imagepalettetotruecolor($image);
        imagealphablending($image, false);
        imagesavealpha($image, true);

        ob_start();
        $ok = imagewebp($image, null, 90);
        $binary = (string) ob_get_clean();
        imagedestroy($image);

        if (! $ok || $binary === '') {
            throw new \RuntimeException('Falha ao re-codificar a logo.');
        }

        return $binary;
    }

    /** Caminho relativo no disco público se a URL for uma logo enviada por este endpoint. */
    private function storedLogoPath(?string $url): ?string
    {
        if (! $url) {
            return null;
        }

        $base = rtrim(Storage::disk(self::LOGO_DISK)->url('branding'), '/').'/';
        if (! str_starts_with($url, $base)) {
            return null;
        }

        $name = substr($url, strlen($base));

        return preg_match('/^[A-Za-z0-9]{40}\.webp$/', $name) ? 'branding/'.$name : null;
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

        return TrainerStudent::withAccess()->where('trainer_id', $trainerId)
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
