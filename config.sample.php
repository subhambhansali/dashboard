<?php
// Copy this file to config.php on the server and fill it in.
// config.php is ignored by Git, so your password never reaches GitHub.
return [
    'db_host' => 'localhost',
    'db_name' => 'cpaneluser_dashboard',
    'db_user' => 'cpaneluser_dashuser',
    'db_pass' => 'your database password',

    // Any long random text. You type it once, on the setup page.
    'setup_key' => '',

    // Daily reminder email. Leave mail_to empty to switch it off.
    'mail_to'   => '',
    'mail_from' => 'dashboard@yourdomain.com',
    'app_url'   => 'https://dashboard.yourdomain.com',

    'timezone'  => 'Asia/Kolkata',
];
