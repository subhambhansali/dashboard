<?php
declare(strict_types=1);

/**
 * Every list the app keeps, with its columns. This one array creates the tables,
 * checks what the browser sends, and converts values on the way out.
 * To add a column: add it here and raise SCHEMA_VERSION. Existing data is kept.
 *
 * Types: str:N text up to N characters, num money or units, int, big, bool, date (empty allowed),
 *        month (2026-11, empty allowed), or a list of allowed values.
 */
const SCHEMA_VERSION = 14;

const WS = ['personal', 'business'];

const GODOWNS = ['', 'main', 'dubai', 'store'];

const TABLES = [
    'accounts' => ['ws' => WS, 'name' => 'str:120', 'type' => ['Cash', 'Bank', 'Other'], 'opening' => 'num',
        'bank' => 'str:80', 'no' => 'str:30', 'branch' => 'str:80', 'ifsc' => 'str:11', 'kind' => 'str:40',
        'prio' => 'int'], // the holder is the name; prio 1 is shown first, 0 means no fixed place
    'txns' => ['date' => 'date', 'kind' => ['expense', 'income', 'transfer', 'adjust'], 'amount' => 'num', 'category' => 'str:40',
        'account' => 'str:40', 'to' => 'str:40', 'note' => 'str:250', 'bill' => 'str:40', 'prev' => 'date', 'next' => 'date',
        'principal' => 'num', 'meter' => 'str:40'],
    'bills' => ['ws' => WS, 'name' => 'str:120', 'type' => 'str:40', 'amount' => 'num', 'due' => 'date', 'day' => 'int', 'every' => 'str:5',
        'remind' => 'int', 'ref' => 'str:120', 'outstanding' => 'num', 'rate' => 'num', 'done' => 'bool', 'note' => 'str:1000'],
    'todos' => ['ws' => WS, 'list' => 'str:40', 'text' => 'str:500', 'due' => 'date', 'done' => 'bool'],
    'bilties' => ['ws' => WS, 'lr' => 'str:60', 'date' => 'date', 'transporter' => 'str:120', 'party' => 'str:120', 'from' => 'str:80',
        'to' => 'str:80', 'invoice' => 'str:60', 'packages' => 'num', 'freight' => 'num', 'terms' => ['To pay', 'Paid'],
        'status' => ['Pending', 'Received', 'Sent to party', 'Delivered']],
    'meters' => ['ws' => WS, 'name' => 'str:120', 'no' => 'str:12', 'low' => 'num', 'off' => 'bool', 'holder' => 'str:120', 'mno' => 'str:40',
        'load' => 'num', 'solar' => 'date', 'from' => 'month', 'why' => 'str:120', 'note' => 'str:500', 'alert' => 'str:200',
        'prio' => 'int'], // 1 is shown first, 0 means no priority
    'mlog' => ['meter' => 'str:40', 'at' => 'big', 'kind' => ['check', 'recharge'], 'amount' => 'num', 'txn' => 'str:40'],
    'mbills' => ['meter' => 'str:40', 'month' => 'month', 'units' => 'num', 'cost' => 'num', 'days' => 'int', 'recharge' => 'num',
        'exported' => 'num', 'banked' => 'num'],
    // GST returns. filed is empty until it is filed; filing a repeating one adds the next.
    'returns' => ['name' => 'str:40', 'month' => 'month', 'due' => 'date', 'day' => 'int', 'every' => 'str:5', 'remind' => 'int', 'filed' => 'date',
        'amount' => 'num', 'ref' => 'str:60', 'note' => 'str:1000'],
    // Free notes kept on a screen; the id is the screen's name.
    'memos' => ['text' => 'str:5000'],
    // Stock. A challan has one move per item; stock in hand is always the sum of the moves.
    'items' => ['name' => 'str:120', 'pkts' => 'int', 'kg' => 'num'], // packets and kg in one bag, 0 while not known
    'challans' => ['type' => ['received', 'sent', 'transfer', 'opening', 'count'], 'no' => 'int', 'date' => 'date', 'from' => GODOWNS,
        'to' => GODOWNS, 'party' => 'str:120', 'transporter' => 'str:120', 'lr' => 'str:60', 'vehicle' => 'str:40', 'driver' => 'str:120', 'assistant' => 'str:120',
        'note' => 'str:250',
        'at' => 'big', 'off' => 'big', // off: when it was cancelled, 0 while it counts
        'past' => 'bool'], // an old transfer: it left "from", but "to" was counted separately and is not added to
    'moves' => ['challan' => 'str:40', 'item' => 'str:40', 'qty' => 'int'],
];

/** Settings the app may change, with their starting values. */
const SETTINGS = ['lowBal' => 500, 'lowDays' => 5, 'cover' => 60];

function column_sql(string|array $type): string
{
    if (is_array($type)) {
        return 'VARCHAR(20) NOT NULL';
    }
    [$name, $size] = explode(':', $type . ':');
    return match ($name) {
        'str' => "VARCHAR($size) NOT NULL DEFAULT ''",
        'num' => 'DECIMAL(14,2) NOT NULL DEFAULT 0',
        'int' => 'INT NOT NULL DEFAULT 0',
        'big' => 'BIGINT NOT NULL DEFAULT 0',
        'bool' => 'TINYINT(1) NOT NULL DEFAULT 0',
        'date' => 'DATE NULL',
        'month' => "CHAR(7) NOT NULL DEFAULT ''",
    };
}

/** Create missing tables and columns. Safe to run again at any time. */
function install(): void
{
    $db = db();
    $end = ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    foreach (TABLES as $table => $columns) {
        $sql = '`id` VARCHAR(40) NOT NULL PRIMARY KEY, `seq` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE';
        foreach ($columns as $c => $type) {
            $sql .= ", `$c` " . column_sql($type);
        }
        $db->exec("CREATE TABLE IF NOT EXISTS `$table` ($sql)$end");
        $have = $db->query("SHOW COLUMNS FROM `$table`")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($columns as $c => $type) {
            if (!in_array($c, $have, true)) {
                $db->exec("ALTER TABLE `$table` ADD `$c` " . column_sql($type));
            }
        }
    }
    $db->exec("CREATE TABLE IF NOT EXISTS settings (name VARCHAR(40) NOT NULL PRIMARY KEY, value VARCHAR(250) NOT NULL)$end");
    $db->exec("CREATE TABLE IF NOT EXISTS users (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, login VARCHAR(120) NOT NULL UNIQUE, password VARCHAR(255) NOT NULL)$end");
    $db->exec("CREATE TABLE IF NOT EXISTS sessions (token CHAR(64) NOT NULL PRIMARY KEY, user_id INT UNSIGNED NOT NULL, csrf CHAR(64) NOT NULL, expires INT UNSIGNED NOT NULL)$end");
    $db->exec("CREATE TABLE IF NOT EXISTS login_attempts (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, ip VARCHAR(45) NOT NULL, at INT UNSIGNED NOT NULL, KEY (at))$end");
    $from = (int)get_setting('schema');
    if ($from > 0 && $from < 3) {
        // Version 3: the owner's priority order, and two meters they asked to delete.
        foreach (['PCB', 'MAIN', '4TH', 'GROUND', '1ST', 'OFFICE', 'RETAIL SHOP', 'DUKAN GODOWN', 'JAMBARI SITE'] as $i => $name) {
            q('UPDATE meters SET prio = ? WHERE name = ?', [$i + 1, $name]);
        }
        foreach (['mlog', 'mbills'] as $table) {
            q("DELETE FROM `$table` WHERE meter IN (SELECT id FROM meters WHERE name IN ('AMB', '5TH'))");
        }
        q("DELETE FROM meters WHERE name IN ('AMB', '5TH')");
    }
    if ($from > 0 && $from < 4) {
        q("UPDATE todos SET list = 'Consignment' WHERE list = 'Bilty'");
    }
    if ($from > 0 && $from < 7) {
        foreach (['MAIN' => 'MAIN LINE', '4TH' => '4TH FLOOR', 'GROUND' => 'GROUND FLOOR'] as $old => $new) {
            q('UPDATE meters SET name = ? WHERE name = ?', [$new, $old]);
        }
    }
    if ($from > 0 && $from < 8) {
        q("UPDATE meters SET name = '1ST FLOOR' WHERE name = '1ST'");
    }
    if ($from > 0 && $from < 14) {
        // The list had moved on to January 2027 before the December 2026 returns were filed.
        foreach (['GSTR-1' => 11, 'GSTR-3B' => 20] as $name => $day) {
            if (!q("SELECT 1 FROM returns WHERE name = ? AND month = '2026-12' LIMIT 1", [$name])->fetchColumn()) {
                q("UPDATE returns SET month = '2026-12', due = ? WHERE name = ? AND month = '2027-01' AND filed IS NULL", ["2027-01-$day", $name]);
            }
        }
    }
    set_setting('schema', (string)SCHEMA_VERSION);
}

/** True once setup has created the tables. Also applies updates after a new version is pulled. */
function installed(): bool
{
    try {
        $version = get_setting('schema');
    } catch (PDOException $e) {
        if ($e->getCode() === '42S02') { // table does not exist
            return false;
        }
        throw $e;
    }
    if ($version !== null && (int)$version < SCHEMA_VERSION) {
        install();
    }
    return $version !== null;
}
