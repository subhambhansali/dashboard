<?php
require __DIR__ . '/../src/bootstrap.php';
if (!installed() || !has_user()) {
    go('setup.php');
}
if (session()) {
    go('./');
}
$error = null;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $error = same_site() ? try_login(trim((string)($_POST['login'] ?? '')), (string)($_POST['password'] ?? '')) : 'Please try again.';
    if ($error === null) {
        go('./');
    }
}
page_top('Sign in');
?>
<h1>Sign in</h1>
<?php if (isset($_GET['idle']) && !$error): ?><p role="status">You were signed out after 5 minutes without use.</p><?php endif ?>
<form method="post" class="stack">
<label>Name<input name="login" autocomplete="username" required autofocus value="<?= h($_POST['login'] ?? '') ?>"></label>
<label>Password<input name="password" type="password" autocomplete="current-password" required></label>
<p class="err" role="alert"><?= h($error) ?></p>
<button class="go">Sign in</button>
</form>
<?php page_end();
