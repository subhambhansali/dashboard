<?php
// Run once a day by cPanel Cron Jobs. Sends one email when something needs doing.
// Add --show to print the email instead of sending it.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/reminders.php';

if (!installed()) {
    exit("Not set up yet\n");
}
$text = reminder_text(load_state(), time() * 1000);
$to = (string)config('mail_to', '');
if (in_array('--show', $argv, true)) {
    exit(($text ?? 'Nothing needs doing today.') . "\n");
}
if ($text === null || $to === '' || get_setting('reminded') === date('Y-m-d')) {
    exit;
}
$from = (string)config('mail_from', '');
$headers = ['Content-Type' => 'text/plain; charset=utf-8', 'Content-Transfer-Encoding' => 'base64'];
if (filter_var($from, FILTER_VALIDATE_EMAIL)) {
    $headers['From'] = "Dashboard <$from>";
}
$body = $text . "\n\n" . config('app_url', '');
if (mail($to, 'Your dashboard for ' . date('j F'), chunk_split(base64_encode($body)), $headers)) {
    set_setting('reminded', date('Y-m-d'));
} else {
    fwrite(STDERR, "The reminder email could not be sent\n");
    exit(1);
}
