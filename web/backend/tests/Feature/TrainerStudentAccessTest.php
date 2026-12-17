<?php

namespace Tests\Feature;

use App\Models\TrainerStudent;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Vínculo encerrado (desvinculado/transferido) tira o acesso do personal ao aluno. */
class TrainerStudentAccessTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        Sanctum::actingAs(User::findOrFail('trainer-main'));
    }

    public function test_personal_acessa_aluno_com_vinculo_ativo(): void
    {
        $this->getJson('/api/v1/students/student-joao')->assertOk();
        $ids = collect($this->getJson('/api/v1/students')->json('students'))->pluck('id');
        $this->assertContains('student-joao', $ids);
    }

    public function test_desvincular_remove_aluno_da_lista_e_bloqueia_acesso(): void
    {
        $this->deleteJson('/api/v1/students/student-joao')->assertOk();

        $this->getJson('/api/v1/students/student-joao')->assertForbidden();
        $ids = collect($this->getJson('/api/v1/students')->json('students'))->pluck('id');
        $this->assertNotContains('student-joao', $ids);
        $this->getJson('/api/v1/evolution/student-joao')->assertForbidden();
    }

    public function test_vinculo_transferido_bloqueia_acesso(): void
    {
        TrainerStudent::where('trainer_id', 'trainer-main')->where('student_id', 'student-joao')
            ->update(['status' => 'transferred']);

        $this->getJson('/api/v1/students/student-joao')->assertForbidden();
        $this->getJson('/api/v1/students/student-joao/legacy-files')->assertForbidden();
    }

    public function test_status_em_caixa_mista_continua_dando_acesso(): void
    {
        TrainerStudent::where('trainer_id', 'trainer-main')->where('student_id', 'student-joao')
            ->update(['status' => 'active']);

        $this->getJson('/api/v1/students/student-joao')->assertOk();
    }
}
