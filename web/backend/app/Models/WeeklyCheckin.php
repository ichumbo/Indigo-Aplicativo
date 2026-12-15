<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WeeklyCheckin extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'weekly_checkins';

    protected $fillable = ['id', 'student_id', 'week_key', 'sleep', 'energy', 'stress', 'pain_has', 'pain_location', 'pain_intensity', 'diet', 'training', 'weight_kg', 'comment'];

    protected $casts = ['sleep' => 'integer', 'energy' => 'integer', 'stress' => 'integer', 'pain_has' => 'boolean', 'pain_intensity' => 'integer', 'diet' => 'integer', 'training' => 'integer', 'weight_kg' => 'float'];

    public function student()
    {
        return $this->belongsTo(StudentProfile::class, 'student_id', 'id');
    }
}
