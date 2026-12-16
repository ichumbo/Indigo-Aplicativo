<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UserOnboardingState extends Model
{
    protected $primaryKey = 'user_id';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'user_id',
        'state',
    ];

    protected function casts(): array
    {
        return [
            'state' => 'array',
        ];
    }
}
