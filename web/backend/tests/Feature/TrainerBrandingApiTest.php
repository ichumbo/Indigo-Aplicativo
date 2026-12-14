<?php

namespace Tests\Feature;

use App\Models\StudentProfile;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TrainerBrandingApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function validPayload(): array
    {
        return [
            'primaryColor' => '#ff5500',
            'logoUrl' => 'https://cdn.example.com/logo.png',
            'brandName' => 'Consultoria Dragon',
            'slogan' => 'Forca todo dia',
            'motivationalPhrase' => 'Bora treinar!',
        ];
    }

    public function test_trainer_can_save_and_read_own_branding(): void
    {
        $trainer = User::find('trainer-main');

        $this->actingAs($trainer, 'sanctum')->putJson('/api/v1/branding', $this->validPayload())
            ->assertOk()
            ->assertJsonPath('branding.primaryColor', '#FF5500');

        $this->actingAs($trainer, 'sanctum')->getJson('/api/v1/branding/trainer-main')
            ->assertOk()
            ->assertJsonPath('branding.brandName', 'Consultoria Dragon')
            ->assertJsonPath('branding.logoUrl', 'https://cdn.example.com/logo.png');
    }

    public function test_linked_student_can_read_trainer_branding(): void
    {
        $this->actingAs(User::find('trainer-main'), 'sanctum')->putJson('/api/v1/branding', $this->validPayload())->assertOk();

        $this->actingAs(User::find('student-joao'), 'sanctum')->getJson('/api/v1/branding/trainer-main')
            ->assertOk()
            ->assertJsonPath('branding.primaryColor', '#FF5500')
            ->assertJsonPath('branding.slogan', 'Forca todo dia');
    }

    public function test_student_of_other_trainer_gets_forbidden(): void
    {
        $outsider = User::create([
            'id' => 'student-isolated-user',
            'name' => 'Aluno Isolado',
            'email' => 'isolado@example.test',
            'password' => bcrypt('secret123'),
            'role' => 'STUDENT',
        ]);
        StudentProfile::where('id', 'student-isolated')->update(['user_id' => $outsider->id]);

        $this->actingAs($outsider, 'sanctum')->getJson('/api/v1/branding/trainer-main')->assertForbidden();
        $this->actingAs($outsider, 'sanctum')->getJson('/api/v1/branding/trainer-secondary')->assertOk();
    }

    public function test_trainer_cannot_read_other_trainer_branding(): void
    {
        $this->actingAs(User::find('trainer-secondary'), 'sanctum')->getJson('/api/v1/branding/trainer-main')->assertForbidden();
    }

    public function test_student_cannot_write_branding(): void
    {
        $this->actingAs(User::find('student-joao'), 'sanctum')->putJson('/api/v1/branding', $this->validPayload())
            ->assertForbidden();
    }

    public function test_guest_cannot_read_branding(): void
    {
        $this->getJson('/api/v1/branding/trainer-main')->assertUnauthorized();
    }

    public function test_invalid_color_is_rejected(): void
    {
        $trainer = User::find('trainer-main');
        foreach (['red', '#FFF', '#GGGGGG', 'FF5500'] as $color) {
            $this->actingAs($trainer, 'sanctum')->putJson('/api/v1/branding', ['primaryColor' => $color])
                ->assertStatus(422)->assertJsonValidationErrors('primaryColor');
        }
    }

    public function test_brand_texts_reject_html(): void
    {
        $trainer = User::find('trainer-main');
        $this->actingAs($trainer, 'sanctum')->putJson('/api/v1/branding', ['brandName' => '<img src=https://x.test/a>'])
            ->assertStatus(422)->assertJsonValidationErrors('brandName');
    }

    public function test_logo_must_be_https_url_and_not_data_uri(): void
    {
        $trainer = User::find('trainer-main');
        foreach (['http://x.com/a.png', 'data:image/png;base64,AAAA', str_repeat('a', 3000)] as $logo) {
            $this->actingAs($trainer, 'sanctum')->putJson('/api/v1/branding', ['logoUrl' => $logo])
                ->assertStatus(422)->assertJsonValidationErrors('logoUrl');
        }
        $this->actingAs($trainer, 'sanctum')->putJson('/api/v1/branding', ['brandName' => str_repeat('x', 81)])
            ->assertStatus(422)->assertJsonValidationErrors('brandName');
    }
}
