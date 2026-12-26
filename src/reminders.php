<?php
declare(strict_types=1);

/**
 * How a prepaid meter stands now. This follows meter() in public/app.js:
 * change both together.
 */
function meter_status(array $m, array $log, array $bills, array $settings, int $nowMs): array
{
    $day = 864e5;
    usort($log, fn($a, $b) => $a['at'] <=> $b['at']);
    $bal = $last = null;
    $add = 0.0;
    $periods = [];
    foreach ($log as $x) {
        if ($x['kind'] === 'recharge') {
            $add += $x['amount'];
            $bal = $bal === null ? null : $bal + $x['amount'];
            continue;
        }
        if ($last) {
            $used = $last['amount'] + $add - $x['amount'];
            if ($used >= -0.01) {
                $periods[] = [$used, ($x['at'] - $last['at']) / $day];
            }
        }
        $last = $x;
        $bal = $x['amount'];
        $add = 0.0;
    }
    $recent = array_slice($periods, -6);
    $d = array_sum(array_column($recent, 1));
    $rate = $d >= .5 ? array_sum(array_column($recent, 0)) / $d : 0.0;
    $age = $last ? ($nowMs - $last['at']) / $day : 0.0;
    $now = $bal === null ? null : $bal - $rate * $age;
    $left = $rate > 0 && $now !== null ? max(0, (int)floor($now / $rate)) : null;
    $want = $rate > 0 ? max(0, ceil(($rate * $settings['cover'] - $now) / 100) * 100) : 0;

    usort($bills, fn($a, $b) => strcmp($a['month'], $b['month']));
    $bills = array_slice(array_values(array_filter($bills, fn($b) => $b['month'] >= $m['from'] && $b['days'] > 0)), -12);
    if ($bills) {
        $average = array_sum(array_column($bills, 'cost')) / array_sum(array_column($bills, 'days'));
        $byMonth = [];
        foreach ($bills as $b) {
            $byMonth[(int)substr($b['month'], 5)] = $b['cost'] / $b['days'];
        }
        $today = (new DateTimeImmutable('@' . intdiv($nowMs, 1000)))->setTimezone(new DateTimeZone(date_default_timezone_get()));
        $on = fn(int $n) => $byMonth[(int)$today->modify("$n days")->format('n')] ?? $average;
        $scale = $d >= 7 && $rate > 0 ? $rate / $on(0) : 1.0;
        $cost = function (int $a, int $b) use ($on, $scale) {
            $c = 0.0;
            for ($n = $a; $n < $b; $n++) {
                $c += $on($n) * $scale;
            }
            return $c;
        };
        $rate = $on(0) * $scale;
        if ($bal !== null) {
            $now = $bal - $cost(-(int)round($age), 0);
            $left = 0;
            $c = $now;
            while ($left < 400 && ($c -= $on($left) * $scale) >= 0) {
                $left++;
            }
        }
        $want = max(0, ceil(($cost(0, (int)$settings['cover']) * 1.1 - ($age > 30 ? max(0, $now) : ($now ?? 0))) / 100) * 100);
    }
    $low = $m['low'] ?: $settings['lowBal'];
    $status = $bal === null ? 'none' : ($now <= $low || ($left !== null && $left <= $settings['lowDays']) ? 'now' : ($age > 3 ? 'old' : 'ok'));
    return ['status' => $status, 'now' => $now, 'left' => $left, 'want' => (int)$want, 'age' => $age];
}

/** What is still to come back on money given, with interest. This follows lentNow() in public/app.js. */
function lent_due(array $l, array $back, string $today): float
{
    $left = $l['amount'];
    $interest = 0.0;
    $from = $l['date'];
    usort($back, fn($a, $b) => strcmp($a['date'], $b['date']));
    foreach ([...$back, ['date' => $today, 'amount' => 0]] as $x) {
        $days = (int)(new DateTimeImmutable($from))->diff(new DateTimeImmutable($x['date']))->format('%r%a');
        $interest += $left * $l['rate'] / 100 * max(0, $days) / 365;
        $from = max($from, $x['date']);
        $part = min($interest, $x['amount']);
        $interest -= $part;
        $left = max(0, $left - ($x['amount'] - $part));
        if ($left + $interest < 1) {
            return 0.0;
        }
    }
    return round($left + $interest, 2);
}

function rupees(float $n): string
{
    $whole = (string)(int)round(abs($n));
    $head = substr($whole, 0, -3);
    return ($n < 0 ? '-' : '') . 'Rs ' . ($head === '' ? '' : preg_replace('/\B(?=(\d\d)+$)/', ',', $head) . ',') . substr($whole, -3);
}

/** The reminder email for one day as plain text, or null when nothing needs doing. */
function reminder_text(array $s, int $nowMs): ?string
{
    $today = date('Y-m-d', intdiv($nowMs, 1000));
    $until = fn(string $due) => (int)(new DateTimeImmutable($today))->diff(new DateTimeImmutable($due))->format('%r%a');
    $when = fn(int $n) => match (true) {
        $n < 0 => -$n . ($n === -1 ? ' day late' : ' days late'),
        $n === 0 => 'due today',
        default => "due in $n " . ($n === 1 ? 'day' : 'days'),
    };
    $out = [];
    foreach (WS as $ws) {
        $lines = [];
        foreach ($s['bills'] as $b) {
            if ($b['ws'] === $ws && !$b['done'] && $b['due'] !== '' && $until($b['due']) <= $b['remind']) {
                $lines[] = [$until($b['due']), "{$b['name']}, " . rupees($b['amount']) . ', ' . $when($until($b['due']))];
            }
        }
        foreach ($ws === 'business' ? $s['returns'] : [] as $r) {
            if ($r['filed'] === '' && $r['due'] !== '' && $until($r['due']) <= $r['remind']) {
                $lines[] = [$until($r['due']), "File {$r['name']} for " . date('M Y', strtotime($r['month'] . '-01')) . ', ' . $when($until($r['due']))];
            }
        }
        foreach ($s['lent'] as $l) {
            if ($l['ws'] === $ws && $l['due'] !== '' && $until($l['due']) <= 0) {
                $left = lent_due($l, array_filter($s['lentback'], fn($x) => $x['lent'] === $l['id']), $today);
                if ($left > 0) {
                    $lines[] = [$until($l['due']), "Collect from {$l['name']}, " . rupees($left) . ', ' . $when($until($l['due']))];
                }
            }
        }
        $check = [];
        foreach ($s['meters'] as $m) {
            if ($m['ws'] !== $ws || $m['off']) {
                continue;
            }
            $x = meter_status($m, array_filter($s['mlog'], fn($l) => $l['meter'] === $m['id']), array_filter($s['mbills'], fn($l) => $l['meter'] === $m['id']), $s, $nowMs);
            if ($x['status'] === 'now') {
                $lines[] = [0, "Recharge {$m['name']} electricity ({$m['no']}): about " . rupees($x['now']) . ' left'
                    . ($x['want'] ? ', add ' . rupees($x['want']) . " to last {$s['cover']} days" : '')
                    . ($x['age'] > 3 ? '. Estimate, so check the balance first' : '')];
            } elseif ($x['status'] !== 'ok') {
                $check[] = $m['name'];
            }
        }
        usort($lines, fn($a, $b) => $a[0] <=> $b[0]);
        $lines = array_column($lines, 1);
        if ($check) {
            $lines[] = 'Check electricity balance: ' . implode(', ', $check);
        }
        if ($lines) {
            $out[] = strtoupper($ws) . "\n- " . implode("\n- ", $lines);
        }
    }
    return $out ? implode("\n\n", $out) : null;
}
