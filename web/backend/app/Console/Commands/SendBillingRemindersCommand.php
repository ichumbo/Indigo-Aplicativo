<?php

namespace App\Console\Commands;

use App\Models\BillingPlan;
use App\Models\User;
use App\Services\BillingReminderService;
use Illuminate\Console\Command;
use Throwable;

/** Gera notificações internas (app/portal) ao personal. Não envia WhatsApp nem e-mail. */
class SendBillingRemindersCommand extends Command
{
    protected $signature = 'billing:reminders {--date= : Data de referência AAAA-MM-DD (padrão: hoje)}';

    protected $description = 'Cria notificações internas de mensalidades a vencer/atrasadas para cada personal';

    public function handle(BillingReminderService $service): int
    {
        $date = $this->option('date') ?: now()->toDateString();
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            $this->error('Data inválida (use AAAA-MM-DD).');

            return self::INVALID;
        }
        $trainerIds = BillingPlan::where('status', 'active')->distinct()->pluck('trainer_id');
        $created = 0;
        $failed = 0;
        foreach (User::whereIn('id', $trainerIds)->get() as $trainer) {
            if (! $trainer->isTrainer()) {
                continue;
            }
            try {
                if ($service->notifyTrainer($trainer, $date)) {
                    $created++;
                }
            } catch (Throwable $e) {
                $failed++;
                report($e);
                $this->error("Falha ao gerar lembretes do personal {$trainer->id}: {$e->getMessage()}");
            }
        }
        $this->info("Notificações criadas: {$created}".($failed ? " · falhas: {$failed}" : ''));

        return $failed ? self::FAILURE : self::SUCCESS;
    }
}
