<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BillingSetting extends Model
{
    public const DEFAULT_TEMPLATE = 'Oi, {nome}! Passando para lembrar da mensalidade de {valor} com vencimento em {vencimento}. Chave Pix: {pix}. Qualquer dúvida, me chama. Obrigado!';

    public $incrementing = false;

    protected $primaryKey = 'trainer_id';

    protected $keyType = 'string';

    protected $table = 'billing_settings';

    protected $fillable = ['trainer_id', 'pix_key', 'message_template', 'days_before', 'remind_due_today', 'remind_overdue'];

    protected $casts = ['days_before' => 'integer', 'remind_due_today' => 'boolean', 'remind_overdue' => 'boolean'];

    protected $attributes = ['days_before' => 3, 'remind_due_today' => true, 'remind_overdue' => true];

    /** Preferências do personal (defaults se ainda não salvou). */
    public static function forTrainer(string $trainerId): self
    {
        return self::find($trainerId) ?? new self(['trainer_id' => $trainerId]);
    }

    public function template(): string
    {
        return trim((string) $this->message_template) !== '' ? (string) $this->message_template : self::DEFAULT_TEMPLATE;
    }

    public function present(): array
    {
        return [
            'pixKey' => (string) $this->pix_key,
            'messageTemplate' => $this->template(),
            'daysBefore' => (int) $this->days_before,
            'remindDueToday' => (bool) $this->remind_due_today,
            'remindOverdue' => (bool) $this->remind_overdue,
            'isDefault' => ! $this->exists,
            'updatedAt' => $this->updated_at?->toIso8601String(),
        ];
    }
}
