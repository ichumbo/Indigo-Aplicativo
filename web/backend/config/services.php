<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'revenuecat' => [
        'enabled' => env('REVENUECAT_ENABLED', false),
        'secret_key' => env('REVENUECAT_SECRET_API_KEY'),
        'webhook_authorization' => env('REVENUECAT_WEBHOOK_AUTHORIZATION'),
        'app_id' => env('REVENUECAT_APP_ID'),
        'entitlement' => env('REVENUECAT_ENTITLEMENT', 'tier_pro'),
        'environment' => env('REVENUECAT_ENVIRONMENT', 'production'),
    ],

    'apple' => [
        'issuer_id' => env('APPLE_IAP_ISSUER_ID'),
        'key_id' => env('APPLE_IAP_KEY_ID'),
        'private_key_path' => env('APPLE_IAP_PRIVATE_KEY_PATH'),
        'bundle_id' => env('APPLE_IAP_BUNDLE_ID', 'com.dragoncorp.app'),
        'root_certificate_path' => env('APPLE_IAP_ROOT_CERTIFICATE_PATH'),
    ],

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    // Exigir token Sanctum em sync/pull, sync/push e evolution/record-set.
    // Manter false até todos os apps em uso enviarem o token (compatibilidade com versões antigas).
    'sync' => [
        'require_auth' => (bool) env('SYNC_REQUIRE_AUTH', false),
    ],

];
