<?php
declare(strict_types=1);

class BadInput extends RuntimeException {}

function db(): PDO
{
    static $db = null;
    if ($db === null) {
        try {
            $db = new PDO(
                'mysql:host=' . config('db_host', 'localhost') . ';dbname=' . config('db_name') . ';charset=utf8mb4',
                (string)config('db_user'),
                (string)config('db_pass'),
                [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]
            );
        } catch (PDOException $e) {
            error_log('Dashboard database: ' . $e->getMessage());
            stop(503, 'Cannot reach the database', 'Check the database name, user and password in config.php. The exact reason is in the server error log.');
        }
    }
    return $db;
}

function q(string $sql, array $args = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($args);
    return $st;
}

function get_setting(string $name): ?string
{
    $v = q('SELECT value FROM settings WHERE name = ?', [$name])->fetchColumn();
    return $v === false ? null : (string)$v;
}

function set_setting(string $name, string $value): void
{
    q('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)', [$name, $value]);
}

/** Check and convert one value coming from the browser. */
function clean(string|array $type, mixed $v, string $where): mixed
{
    if (is_array($v)) {
        throw new BadInput("$where is not valid");
    }
    if (is_array($type)) {
        return in_array($v, $type, true) ? $v : throw new BadInput("$where is not valid");
    }
    [$name, $size] = explode(':', $type . ':');
    $text = trim((string)($v ?? ''));
    switch ($name) {
        case 'str':
            return mb_check_encoding($text, 'UTF-8') && mb_strlen($text) <= (int)$size ? $text : throw new BadInput("$where is too long");
        case 'bool':
            return $v ? 1 : 0;
        case 'date':
            if ($text === '') {
                return null;
            }
            $ok = preg_match('/^(\d{4})-(\d\d)-(\d\d)$/', $text, $m) && checkdate((int)$m[2], (int)$m[3], (int)$m[1]);
            return $ok ? $text : throw new BadInput("$where is not a date");
        case 'month':
            return $text === '' || preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $text) ? $text : throw new BadInput("$where is not a month");
    }
    if ($text === '') {
        return 0;
    }
    if (!is_numeric($text) || abs((float)$text) > ($name === 'big' ? 9e15 : ($name === 'int' ? 2e9 : 1e11))) {
        throw new BadInput("$where is not a valid number");
    }
    return $name === 'num' ? number_format((float)$text, 2, '.', '') : (int)$text;
}

/** One saved row, with the types the browser expects. */
function out(string $table, array $row): array
{
    $r = ['id' => $row['id']];
    foreach (TABLES[$table] as $c => $type) {
        $v = $row[$c];
        $r[$c] = match (true) {
            $type === 'num' => (float)$v,
            $type === 'int', $type === 'big' => (int)$v,
            $type === 'bool' => (bool)$v,
            default => (string)$v,
        };
    }
    return $r;
}

function load_state(): array
{
    $state = [];
    foreach (TABLES as $table => $_) {
        $state[$table] = array_map(fn($r) => out($table, $r), q("SELECT * FROM `$table` ORDER BY " . ($table === 'meters' ? 'prio = 0, prio, seq' : 'seq'))->fetchAll());
    }
    foreach (SETTINGS as $name => $default) {
        $state[$name] = (float)(get_setting($name) ?? $default);
    }
    return $state;
}

function put_row(string $table, array $row): void
{
    $columns = TABLES[$table];
    $values = ['id' => clean_id($row['id'] ?? null)];
    foreach ($columns as $c => $type) {
        $values[$c] = clean($type, $row[$c] ?? null, "$table: $c");
    }
    $names = '`' . implode('`, `', array_keys($values)) . '`';
    $marks = implode(', ', array_fill(0, count($values), '?'));
    $update = implode(', ', array_map(fn($c) => "`$c` = VALUES(`$c`)", array_keys($columns)));
    q("INSERT INTO `$table` ($names) VALUES ($marks) ON DUPLICATE KEY UPDATE $update", array_values($values));
}

function clean_id(mixed $id): string
{
    return is_string($id) && preg_match('/^[A-Za-z0-9_-]{1,40}$/', $id) ? $id : throw new BadInput('A record has no valid id');
}

/**
 * Save a set of changes together: either all of them are saved, or none.
 * Each is ['put', table, row], ['del', table, id] or ['set', name, number].
 */
function apply_changes(array $changes): void
{
    db()->beginTransaction();
    try {
        foreach ($changes as $change) {
            [$op, $target, $value] = is_array($change) && array_is_list($change) && count($change) === 3 ? $change : ['', '', null];
            if ($op === 'set' && is_string($target) && isset(SETTINGS[$target])) {
                set_setting($target, (string)clean('num', $value, $target));
            } elseif ($op === 'put' && is_string($target) && isset(TABLES[$target]) && is_array($value)) {
                put_row($target, $value);
            } elseif ($op === 'del' && is_string($target) && isset(TABLES[$target])) {
                q("DELETE FROM `$target` WHERE id = ?", [clean_id($value)]);
            } elseif ($op === 'clear' && $target === 'challans') {
                q('DELETE FROM moves WHERE challan = ?', [clean_id($value)]);
            } else {
                throw new BadInput('The change was not understood');
            }
        }
        $stock = array_filter($changes, fn($c) => in_array($c[1], ['challans', 'moves', 'items'], true));
        if ($stock) {
            check_stock($stock);
        }
        db()->commit();
    } catch (Throwable $e) {
        db()->rollBack();
        throw $e;
    }
}

/** Rules that keep the stock trail trustworthy, checked on every stock change before it is saved. */
function check_stock(array $changes): void
{
    foreach ($changes as [$op, $table, $value]) {
        if ($op === 'del' && $table === 'items' && q('SELECT 1 FROM moves WHERE item = ? LIMIT 1', [$value])->fetchColumn()) {
            throw new BadInput('That item still has stock entries');
        }
    }
    // A deleted challan takes its lines with it.
    q('DELETE m FROM moves m LEFT JOIN challans c ON c.id = m.challan WHERE c.id IS NULL');
    if (q('SELECT 1 FROM challans WHERE no > 0 GROUP BY `date`, no HAVING COUNT(*) > 1 LIMIT 1')->fetchColumn()) {
        throw new BadInput('That challan number was just used on another device. Please enter it again');
    }
    $short = q("SELECT i.name FROM (
            SELECT c.`to` AS place, m.item, m.qty FROM moves m JOIN challans c ON c.id = m.challan WHERE c.off = 0 AND c.past = 0 AND c.`to` <> ''
            UNION ALL
            SELECT c.`from`, m.item, -m.qty FROM moves m JOIN challans c ON c.id = m.challan WHERE c.off = 0 AND c.`from` <> ''
        ) s JOIN items i ON i.id = s.item GROUP BY s.place, s.item, i.name HAVING SUM(s.qty) < 0 LIMIT 1")->fetchColumn();
    if ($short !== false) {
        throw new BadInput("There is not enough stock of $short");
    }
}

/** Turn a backup or data file into changes that add to, or update, what is saved. */
function changes_from_file(string $json): array
{
    $data = json_decode($json, true);
    if (!is_array($data) || ($data['format'] ?? '') !== 'dashboard-1' || !is_array($data['data'] ?? null)) {
        throw new BadInput('This is not a dashboard data file');
    }
    $changes = [];
    // An item already saved under another id is the same item, and a known weight or packet count is never replaced by an unknown one.
    $same = [];
    foreach (is_array($data['data']['items'] ?? null) ? $data['data']['items'] : [] as $n => $row) {
        $id = clean_id($row['id'] ?? null);
        $saved = q('SELECT id, kg, pkts FROM items WHERE id = ? OR name = ? ORDER BY id = ? DESC LIMIT 1', [$id, clean('str:120', $row['name'] ?? '', 'items: name'), $id])->fetch();
        if ($saved) {
            $same[$id] = $data['data']['items'][$n]['id'] = $saved['id'];
            foreach (['kg', 'pkts'] as $c) {
                $data['data']['items'][$n][$c] = (float)($row[$c] ?? 0) ?: $saved[$c];
            }
        }
    }
    foreach (is_array($data['data']['moves'] ?? null) ? $data['data']['moves'] : [] as $n => $row) {
        $data['data']['moves'][$n]['item'] = $same[$row['item'] ?? ''] ?? $row['item'] ?? '';
    }
    // The lines of a challan in the file replace the lines it has now.
    if (isset($data['data']['moves'])) {
        foreach (is_array($data['data']['challans'] ?? null) ? $data['data']['challans'] : [] as $row) {
            $changes[] = ['clear', 'challans', $row['id'] ?? null];
        }
    }
    foreach ($data['data'] as $key => $value) {
        if (isset(SETTINGS[$key])) {
            $changes[] = ['set', $key, $value];
        } elseif (isset(TABLES[$key]) && is_array($value)) {
            foreach ($value as $row) {
                $changes[] = ['put', $key, $row];
            }
        } elseif (in_array($key, ['lent', 'lentback'], true)) {
            continue; // from the Loan screen, which was removed
        } else {
            throw new BadInput('The file has a part this version does not know');
        }
    }
    return $changes;
}
