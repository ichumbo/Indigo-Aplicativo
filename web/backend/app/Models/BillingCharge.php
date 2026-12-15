<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BillingCharge extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'billing_charges';

    protected $fillable = ['id', 'trainer_id', 'plan_id', 'student_id', 'amount_cents', 'due_date', 'paid_at', 'method', 'cancelled_at', 'reminded_at'];

    protected $casts = ['amount_cents' => 'integer', 'due_date' => 'date:Y-m-d', 'paid_at' => 'date:Y-m-d', 'cancelled_at' => 'date:Y-m-d', 'reminded_at' => 'date:Y-m-d'];

    public function student()
    {
        return $this->belongsTo(StudentProfile::class, 'student_id', 'id');
    }
}
