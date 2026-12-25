<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('log_errors', '1');

const ROOT = __DIR__ . '/..';

function config(string $key, mixed $default = null): mixed
{
    static $config = null;
    if ($config === null) {
        $file = getenv('DASHBOARD_CONFIG') ?: ROOT . '/config.php';
        if (!is_file($file)) {
            stop(503, 'Not set up yet', 'config.php is missing on the server. Copy config.sample.php to config.php and fill it in.');
        }
        $config = require $file;
    }
    return $config[$key] ?? $default;
}

function h(mixed $s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Show a short plain message and end the request. */
function stop(int $status, string $title, string $text): never
{
    if (PHP_SAPI === 'cli') {
        fwrite(STDERR, "$title: $text\n");
        exit(1);
    }
    http_response_code($status);
    page_top($title);
    echo '<h1>' . h($title) . '</h1><p>' . h($text) . '</p>';
    page_end();
    exit;
}

function security_headers(): void
{
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex, nofollow');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
    header("Content-Security-Policy: default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data:; "
        . "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; "
        . "form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
}

function asset(string $name): string
{
    return $name . '?v=' . (@filemtime(ROOT . '/public/' . $name) ?: 1);
}

function page_top(string $title, string $bodyClass = 'plain'): void
{
    security_headers();
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<title>' . h($title) . '</title>'
        . '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..112,400..800&amp;display=swap">'
        . '<link rel="stylesheet" href="' . h(asset('app.css')) . '">'
        . ($bodyClass === 'plain' ? '<script defer src="' . h(asset('password.js')) . '"></script>' : '') . '</head><body class="' . h($bodyClass) . '">'
        . ($bodyClass === 'plain' ? '<header><div class="w"><div class="ws"><a href="./">Dashboard</a></div></div></header><main class="w narrow">' : '');
}

function page_end(): void
{
    echo '</main></body></html>';
}

date_default_timezone_set((string)config('timezone', 'Asia/Kolkata'));

require __DIR__ . '/schema.php';
require __DIR__ . '/store.php';
require __DIR__ . '/auth.php';
