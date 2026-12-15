<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BillingPlan extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'billing_plans';

    protected $fillable = ['id', 'trainer_id', 'student_id', 'amount_cents', 'due_day', 'periodicity', 'start_date', 'status', 'lessons'];

    protected $casts = ['amount_cents' => 'integer', 'due_day' => 'integer', 'lessons' => 'integer', 'start_date' => 'date:Y-m-d'];

    public function student()
    {
        return $this->belongsTo(StudentProfile::class, 'student_id', 'id');
    }
}
