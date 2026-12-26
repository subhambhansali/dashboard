<?php
declare(strict_types=1);

const COOKIE = 'dash';
const IDLE = 60 * 5 + 90; // signed out after 5 minutes without use; the 90 seconds cover the gap between pings from public/idle.js
const MAX_TRIES = 8;            // wrong passwords per address in 15 minutes

function cookie_options(int $expires): array
{
    $local = in_array(explode(':', $_SERVER['HTTP_HOST'] ?? '')[0], ['localhost', '127.0.0.1'], true);
    return ['expires' => $expires, 'path' => '/', 'secure' => !$local, 'httponly' => true, 'samesite' => 'Strict'];
}

/** The signed-in session, or null. Each request keeps it open for another IDLE seconds. */
function session(): ?array
{
    $token = $_COOKIE[COOKIE] ?? '';
    if (!is_string($token) || strlen($token) !== 64) {
        return null;
    }
    $row = q('SELECT s.token, s.user_id, s.csrf, u.login FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires BETWEEN ? AND ?',
        [hash('sha256', $token), time(), time() + IDLE])->fetch();
    if (!$row) {
        return null;
    }
    q('UPDATE sessions SET expires = ? WHERE token = ?', [time() + IDLE, $row['token']]);
    return $row;
}

function sign_in(int $userId): void
{
    $token = bin2hex(random_bytes(32));
    q('DELETE FROM sessions WHERE expires < ?', [time()]);
    q('INSERT INTO sessions (token, user_id, csrf, expires) VALUES (?, ?, ?, ?)',
        [hash('sha256', $token), $userId, bin2hex(random_bytes(32)), time() + IDLE]);
    setcookie(COOKIE, $token, cookie_options(0)); // the server decides when it ends
}

function sign_out(array $session): void
{
    q('DELETE FROM sessions WHERE token = ?', [$session['token']]);
    setcookie(COOKIE, '', cookie_options(1));
}

/** Returns an error message, or null when signed in. */
function try_login(string $login, string $password): ?string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    q('DELETE FROM login_attempts WHERE at < ?', [time() - 900]);
    if ((int)q('SELECT COUNT(*) FROM login_attempts WHERE ip = ?', [$ip])->fetchColumn() >= MAX_TRIES) {
        return 'Too many wrong tries. Wait 15 minutes, then try again.';
    }
    $user = q('SELECT id, password FROM users WHERE login = ?', [$login])->fetch();
    // Check against a dummy hash too, so the time taken does not reveal whether the name exists.
    $ok = password_verify($password, $user['password'] ?? '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG');
    if (!$user || !$ok) {
        q('INSERT INTO login_attempts (ip, at) VALUES (?, ?)', [$ip, time()]);
        return 'That name and password do not match.';
    }
    q('DELETE FROM login_attempts WHERE ip = ?', [$ip]);
    sign_in((int)$user['id']);
    return null;
}

function has_user(): bool
{
    return (bool)q('SELECT 1 FROM users LIMIT 1')->fetchColumn();
}

function go(string $to): never
{
    header('Location: ' . $to);
    exit;
}

/** For pages: send people to setup or sign-in when needed. */
function require_session(): array
{
    if (!installed() || !has_user()) {
        go('setup.php');
    }
    return session() ?? go('login.php');
}

function check_csrf(array $session, mixed $sent): void
{
    if (!is_string($sent) || !hash_equals($session['csrf'], $sent)) {
        stop(403, 'Please try again', 'The page was open too long. Go back, reload it and try again.');
    }
}

/** Forms used before sign-in: accept them only from this site. */
function same_site(): bool
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    return $origin === '' || parse_url($origin, PHP_URL_HOST) === explode(':', $_SERVER['HTTP_HOST'] ?? '')[0];
}
