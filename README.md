# Dashboard

Personal and business dashboard: consignments (transporter bilty), stock in three godowns with challans, bills, GST returns, loans taken and money given, prepaid electricity meters, cash, bank and to-dos.
Plain PHP and MySQL, no build step. Needs PHP 8.1 or newer and MySQL 5.7+ or MariaDB 10.3+.

## Set up on cPanel

1. **Get the code.** Git Version Control > Create. Clone URL `git@github.com:OWNER/dashboard.git`,
   repository path `dashboard` (in your home folder, not inside `public_html`).
2. **Address.** Domains > Create a new domain, for example `dashboard.yourdomain.com`.
   Set its document root to `dashboard/public`.
3. **PHP.** MultiPHP Manager > choose PHP 8.1 or newer for that address.
4. **HTTPS.** SSL/TLS Status > Run AutoSSL. The app always redirects to https.
5. **Database.** MySQL Databases > create a database and a user, then add the user to the database with All Privileges.
6. **Settings file.** File Manager > `dashboard` > copy `config.sample.php` to `config.php`, then fill in
   the database details and a long random `setup_key`. Never put this file in Git.
7. **Create your sign-in.** Open the address, type the setup key, choose a name and password.
8. **Load data.** Settings > Load a data file.
9. **Daily email (optional).** Fill in the `mail_to`, `mail_from` and `app_url` lines in `config.php`.
   Cron Jobs > once a day, with the full path to PHP 8.1+ your host gives you:
   `/usr/local/bin/ea-php83 /home/CPANELUSER/dashboard/cron/reminders.php`
   Add `--show` at the end to print the email without sending it. The run time follows the server's clock.

## Update

Git Version Control > Manage > Pull or Deploy > Update from Remote. Database changes are applied on the next visit.

## If the site must live in public_html

Keep the repository in `dashboard` and press Deploy HEAD Commit (after each Update from Remote).
It copies the app to `public_html/dashboard`. Set the document root to `public_html/dashboard/public`
and put `config.php` in `public_html/dashboard`. `.htaccess` then does the blocking, so check that
`yourdomain.com/dashboard/README.md` says "not found" before you fill in `config.php`.

## Where things are

| Path | What it does |
| --- | --- |
| `public/` | The only folder the web can reach |
| `public/app.js` | All screens |
| `public/api.php` | Loads everything, saves changes |
| `src/schema.php` | Every table and column, in one list |
| `src/reminders.php` | The daily email. Its meter sums follow `meter()` in `app.js`; change both together |
| `private-data/`, `config.php` | Ignored by Git |

Download a backup from Settings now and then. If the only password is lost, delete the row in the `users`
table with phpMyAdmin and open the address again: setup reopens with the setup key, and the data stays.
