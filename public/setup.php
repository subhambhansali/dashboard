<?php
// First visit only: creates the tables and your sign-in. Closed once a sign-in exists.
require __DIR__ . '/../src/bootstrap.php';
if (installed() && has_user()) {
    go('login.php');
}
$key = (string)config('setup_key', '');
if (strlen($key) < 12) {
    stop(503, 'One more step', 'Open config.php on the server and set setup_key to a long random text of at least 12 characters. Then reload this page.');
}
$error = null;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $login = trim((string)($_POST['login'] ?? ''));
    $password = (string)($_POST['password'] ?? '');
    if (!same_site() || !hash_equals($key, (string)($_POST['key'] ?? ''))) {
        sleep(1);
        $error = 'The setup key does not match the one in config.php.';
    } elseif ($login === '' || mb_strlen($login) > 120) {
        $error = 'Choose a name to sign in with.';
    } elseif (strlen($password) < 10) {
        $error = 'Use a password of at least 10 characters.';
    } elseif ($password !== (string)($_POST['again'] ?? '')) {
        $error = 'The two passwords are not the same.';
    } else {
        install();
        if (!q('SELECT 1 FROM accounts LIMIT 1')->fetchColumn()) {
            apply_changes([
                ['put', 'accounts', ['id' => 'a1', 'ws' => 'personal', 'name' => 'Cash in hand', 'type' => 'Cash']],
                ['put', 'accounts', ['id' => 'a2', 'ws' => 'personal', 'name' => 'Savings account', 'type' => 'Bank']],
                ['put', 'accounts', ['id' => 'a3', 'ws' => 'business', 'name' => 'Office cash', 'type' => 'Cash']],
                ['put', 'accounts', ['id' => 'a4', 'ws' => 'business', 'name' => 'Current account', 'type' => 'Bank']],
            ]);
        }
        q('INSERT INTO users (login, password) VALUES (?, ?)', [$login, password_hash($password, PASSWORD_DEFAULT)]);
        sign_in((int)db()->lastInsertId());
        go('settings.php?new=1');
    }
}
page_top('Set up');
?>
<h1>Set up your dashboard</h1>
<form method="post" class="stack">
<label>Setup key, from config.php<input name="key" type="password" autocomplete="off" required></label>
<label>Name to sign in with<input name="login" autocomplete="username" required value="<?= h($_POST['login'] ?? '') ?>"></label>
<label>Password, 10 characters or more<input name="password" type="password" autocomplete="new-password" minlength="10" required></label>
<label>Password again<input name="again" type="password" autocomplete="new-password" required></label>
<p class="err" role="alert"><?= h($error) ?></p>
<button class="go">Create</button>
</form>
<?php page_end();
