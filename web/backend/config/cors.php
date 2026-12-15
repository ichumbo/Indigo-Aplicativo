<?php

$defaultOrigins = 'https://dragoncorp.com.br,https://www.dragoncorp.com.br';

$origins = array_values(array_filter(array_map(
    'trim',
    explode(',', (string) env('CORS_ALLOWED_ORIGINS', $defaultOrigins))
)));

// Nunca aceitar curinga em produção (o app mobile nativo não envia Origin).
if (env('APP_ENV', 'production') === 'production') {
    $origins = array_values(array_filter($origins, fn ($origin) => $origin !== '*'));
    if ($origins === []) {
        $origins = explode(',', $defaultOrigins);
    }
}

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['*'],
    'allowed_origins' => $origins,
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => false,
];
