<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WorkoutTemplate extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'trainer_id',
        'name',
        'objective',
        'level',
        'frequency_per_week',
        'duration_days',
        'notes',
        'sessions',
        'times_applied',
    ];

    protected $casts = [
        'sessions' => 'array',
        'frequency_per_week' => 'integer',
        'duration_days' => 'integer',
        'times_applied' => 'integer',
    ];
}
