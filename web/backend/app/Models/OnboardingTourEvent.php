<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Métrica anônima de tutorial: só módulo + evento (sem usuário). */
class OnboardingTourEvent extends Model
{
    public const UPDATED_AT = null;

    public const EVENTS = ['tour_completed', 'tour_skipped'];

    protected $fillable = ['module', 'event'];
}
