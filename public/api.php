<?php
// GET returns everything saved. POST saves a list of changes, all or nothing.
require __DIR__ . '/../src/bootstrap.php';

function reply(int $status, array $body): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $session = installed() ? session() : null;
    if (!$session) {
        reply(401, ['error' => 'Signed out']);
    }
    if (isset($_GET['ping'])) { // only keeps the session open
        reply(200, ['ok' => true]);
    }
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        reply(200, load_state());
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        reply(405, ['error' => 'Not allowed']);
    }
    if (!hash_equals($session['csrf'], (string)($_SERVER['HTTP_X_CSRF'] ?? ''))) {
        reply(401, ['error' => 'Signed out']);
    }
    $changes = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($changes) || !array_is_list($changes) || count($changes) > 5000) {
        reply(400, ['error' => 'The change was not understood']);
    }
    apply_changes($changes);
    reply(200, ['ok' => true]);
} catch (BadInput $e) {
    reply(422, ['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('Dashboard API: ' . $e->getMessage());
    reply(500, ['error' => 'The server had a problem']);
}
