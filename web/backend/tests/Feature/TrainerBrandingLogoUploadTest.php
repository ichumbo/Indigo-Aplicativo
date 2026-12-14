<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class TrainerBrandingLogoUploadTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        Storage::fake('public');
    }

    private function upload(User $user, UploadedFile $file)
    {
        return $this->actingAs($user, 'sanctum')->post('/api/v1/branding/logo', ['logo' => $file], ['Accept' => 'application/json']);
    }

    private function storedPath(string $url): string
    {
        return 'branding/'.basename(parse_url($url, PHP_URL_PATH));
    }

    public function test_trainer_uploads_logo_and_url_is_saved(): void
    {
        $response = $this->upload(User::find('trainer-main'), UploadedFile::fake()->image('logo.png', 400, 400))
            ->assertOk()
            ->assertJsonPath('branding.trainerId', 'trainer-main');

        $url = $response->json('branding.logoUrl');
        $this->assertMatchesRegularExpression('#/storage/branding/[A-Za-z0-9]{40}\.webp$#', $url);
        Storage::disk('public')->assertExists($this->storedPath($url));
        $this->assertSame('image/webp', getimagesizefromstring(Storage::disk('public')->get($this->storedPath($url)))['mime']);

        $this->actingAs(User::find('student-joao'), 'sanctum')->getJson('/api/v1/branding/trainer-main')
            ->assertOk()
            ->assertJsonPath('branding.logoUrl', $url);
    }

    public function test_student_cannot_upload_logo(): void
    {
        $this->upload(User::find('student-joao'), UploadedFile::fake()->image('logo.png'))->assertForbidden();
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_non_image_is_rejected(): void
    {
        $this->upload(User::find('trainer-main'), UploadedFile::fake()->createWithContent('logo.png', '<?php echo 1;'))
            ->assertStatus(422)->assertJsonValidationErrors('logo');

        $svg = UploadedFile::fake()->createWithContent('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
        $this->upload(User::find('trainer-main'), $svg)->assertStatus(422)->assertJsonValidationErrors('logo');
    }

    public function test_too_large_logo_is_rejected(): void
    {
        $this->upload(User::find('trainer-main'), UploadedFile::fake()->image('logo.png', 100, 100)->size(3000))
            ->assertStatus(422)->assertJsonValidationErrors('logo');

        $this->upload(User::find('trainer-main'), UploadedFile::fake()->image('big.png', 3000, 100))
            ->assertStatus(422)->assertJsonValidationErrors('logo');
    }

    public function test_previous_logo_is_deleted(): void
    {
        $trainer = User::find('trainer-main');
        $first = $this->upload($trainer, UploadedFile::fake()->image('a.jpg', 200, 200))->assertOk()->json('branding.logoUrl');
        $second = $this->upload($trainer, UploadedFile::fake()->image('b.webp', 200, 200))->assertOk()->json('branding.logoUrl');

        $this->assertNotSame($first, $second);
        Storage::disk('public')->assertMissing($this->storedPath($first));
        Storage::disk('public')->assertExists($this->storedPath($second));
    }
}
