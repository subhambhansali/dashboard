<?php
require __DIR__ . '/../src/bootstrap.php';
$session = require_session();
$done = isset($_GET['new']) && $_SERVER['REQUEST_METHOD'] !== 'POST' ? 'You are set up. Load your electricity data file below, or go straight to the dashboard.' : null;
$error = null;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    check_csrf($session, $_POST['csrf'] ?? null);
    $act = $_POST['act'] ?? '';
    if ($act === 'out') {
        sign_out($session);
        go('login.php');
    } elseif ($act === 'backup') {
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('Content-Disposition: attachment; filename="dashboard-' . date('Y-m-d') . '.json"');
        echo json_encode(['format' => 'dashboard-1', 'data' => load_state()], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        exit;
    } elseif ($act === 'load') {
        $file = $_FILES['file'] ?? null;
        if (!$file || $file['error'] !== UPLOAD_ERR_OK || $file['size'] > 10_000_000) {
            $error = 'Choose a data file first.';
        } else {
            try {
                $changes = changes_from_file((string)file_get_contents($file['tmp_name']));
                apply_changes($changes);
                $done = count($changes) . ' records loaded.';
            } catch (BadInput $e) {
                $error = 'Nothing was loaded. ' . $e->getMessage() . '.';
            }
        }
    } elseif ($act === 'password') {
        $new = (string)($_POST['new'] ?? '');
        $hash = (string)q('SELECT password FROM users WHERE id = ?', [$session['user_id']])->fetchColumn();
        if (!password_verify((string)($_POST['old'] ?? ''), $hash)) {
            sleep(1);
            $error = 'The current password is not right.';
        } elseif (strlen($new) < 10) {
            $error = 'Use a new password of at least 10 characters.';
        } elseif ($new !== (string)($_POST['again'] ?? '')) {
            $error = 'The new password and the confirmation are not the same.';
        } else {
            q('UPDATE users SET password = ? WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), $session['user_id']]);
            q('DELETE FROM sessions WHERE user_id = ? AND token <> ?', [$session['user_id'], $session['token']]);
            $done = 'Password changed. Other devices are signed out.';
        }
    }
}
$csrf = '<input type="hidden" name="csrf" value="' . h($session['csrf']) . '">';
page_top('Settings');
?>
<h1>Settings</h1>
<?php if ($done): ?><p class="ok" role="status"><?= h($done) ?></p><?php endif ?>
<?php if ($error): ?><p class="err" role="alert"><?= h($error) ?></p><?php endif ?>
<p><a class="site" href="./">Open the dashboard</a></p>
<section><h2>Load a data file</h2><p class="m">Adds the records in the file. A record that already exists is updated; nothing is removed.</p>
<form method="post" enctype="multipart/form-data" class="stack"><?= $csrf ?><input type="hidden" name="act" value="load">
<label>File<input type="file" name="file" accept=".json,application/json" required></label><button>Load file</button></form></section>
<section><h2>Backup</h2><p class="m">Downloads everything as one file. You can load it back above.</p>
<form method="post"><?= $csrf ?><input type="hidden" name="act" value="backup"><button>Download backup</button></form></section>
<section><h2>Change password</h2>
<form method="post" class="stack"><?= $csrf ?><input type="hidden" name="act" value="password">
<label>Current password<input type="password" name="old" autocomplete="current-password" required></label>
<label>New password, 10 characters or more<input type="password" name="new" autocomplete="new-password" minlength="10" required></label>
<label>Confirm new password<input type="password" name="again" autocomplete="new-password" minlength="10" required></label><button>Change password</button></form></section>
<section><h2>Signed in as <span style="text-transform:none"><?= h($session['login']) ?></span></h2>
<form method="post"><?= $csrf ?><input type="hidden" name="act" value="out"><button>Sign out</button></form></section>
<script src="<?= h(asset('idle.js')) ?>"></script>
<?php page_end();
