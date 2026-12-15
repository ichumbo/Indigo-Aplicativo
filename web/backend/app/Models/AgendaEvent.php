<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AgendaEvent extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $table = 'agenda_events';

    protected $fillable = ['id', 'trainer_id', 'student_id', 'type', 'title', 'notes', 'start_at', 'duration_minutes', 'status'];

    protected $casts = ['start_at' => 'datetime', 'duration_minutes' => 'integer'];

    public function student()
    {
        return $this->belongsTo(StudentProfile::class, 'student_id', 'id');
    }
}
