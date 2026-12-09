<?php

use App\Http\Middleware\AdminRoleMiddleware;
use App\Http\Middleware\SecurityHeaders;
use App\Http\Middleware\SyncOwnership;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->redirectGuestsTo(fn () => null);
        $middleware->alias([
            'admin.role' => AdminRoleMiddleware::class,
            'sync.owner' => SyncOwnership::class,
        ]);
        $middleware->append(SecurityHeaders::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // Em produção (debug off) nunca vazar trace/arquivo/linha/mensagem interna na API.
        $exceptions->render(function (Throwable $e, Request $request) {
            if (config('app.debug') || ! $request->is('api/*')) {
                return null;
            }
            if ($e instanceof ValidationException
                || $e instanceof AuthenticationException
                || $e instanceof AuthorizationException
                || $e instanceof HttpResponseException) {
                return null; // respostas padrão do Laravel já são seguras
            }
            if ($e instanceof ModelNotFoundException) {
                return response()->json(['message' => 'Recurso não encontrado.'], 404);
            }
            if ($e instanceof HttpExceptionInterface) {
                $status = $e->getStatusCode();

                return response()->json(
                    ['message' => $status === 429 ? 'Muitas requisições.' : ($status < 500 ? 'Requisição inválida.' : 'Erro interno do servidor.')],
                    $status,
                    $e->getHeaders(),
                );
            }

            return response()->json(['message' => 'Erro interno do servidor.'], 500);
        });
    })->create();
