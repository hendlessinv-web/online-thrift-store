<?php
// Online Thrift Store — PHP backend (shared cPanel hosting, no Composer needed).
// All routes mirror the previous Python backend: /api/products, /api/categories,
// /api/orders (checkout), /api/admin/* (login, products, orders).
declare(strict_types=1);

// Built-in server (local testing): let static files through untouched.
if (php_sapi_name() === 'cli-server') {
    $p = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
    if (strpos($p, '/api/') !== 0 && $p !== '/api') return false;
    if ($p === '/api/install.php' || $p === '/api/config.php') return false; // serve the file itself (local testing)
    if ($p === '/admin') { header('Location: /admin.html'); exit; }
}

require __DIR__ . '/config.php';
session_name('ots_session');
session_start();

function db(): PDO {
    if (DB_DRIVER === 'sqlite') {
        $pdo = new PDO('sqlite:' . DB_SQLITE_PATH);
    } else {
        $pdo = new PDO('mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS);
    }
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    return $pdo;
}
function json_out(int $code, $obj): void {
    http_response_code($code);
    header('Content-Type: application/json');
    echo json_encode($obj);
    exit;
}
function body_json(): array {
    $raw = file_get_contents('php://input') ?: '';
    $d = json_decode($raw, true);
    return is_array($d) ? $d : [];
}
function product_row(array $r): array {
    return [
        'id' => (int)$r['id'], 'name' => $r['name'], 'price' => (float)$r['price'],
        'regular_price' => (float)$r['regular_price'], 'sale_price' => (float)$r['sale_price'],
        'on_sale' => (bool)$r['on_sale'], 'in_stock' => (bool)$r['in_stock'],
        'currency' => $r['currency'] ?: 'ZAR', 'type' => $r['type'] ?: 'simple',
        'permalink' => $r['permalink'] ?: '',
        'categories' => json_decode($r['categories'] ?: '[]', true) ?: [],
        'images' => json_decode($r['images'] ?: '[]', true) ?: [],
        'description' => $r['description'] ?: '', 'short_description' => $r['short_description'] ?: '',
        'stock_qty' => $r['stock_qty'] === null ? null : (int)$r['stock_qty'],
        'sold_individually' => (bool)$r['sold_individually'],
    ];
}
function max_per_order(array $r): int {
    if (!$r['in_stock']) return 0;
    if ($r['sold_individually']) return 1;
    return $r['stock_qty'] !== null ? (int)$r['stock_qty'] : 99;
}
function require_admin(): void {
    if (empty($_SESSION['admin_user'])) json_out(401, ['error' => 'admin login required']);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/';
$pdo = db();

try {
    if ($method === 'GET' && $path === '/api/products') {
        $rows = $pdo->query('SELECT * FROM products ORDER BY id DESC')->fetchAll();
        json_out(200, array_map('product_row', $rows));
    }
    if ($method === 'GET' && preg_match('#^/api/products/(\d+)$#', $path, $m)) {
        $st = $pdo->prepare('SELECT * FROM products WHERE id = ?'); $st->execute([(int)$m[1]]);
        $r = $st->fetch();
        if (!$r) json_out(404, ['error' => 'product not found']);
        json_out(200, product_row($r));
    }
    if ($method === 'GET' && $path === '/api/categories') {
        $counts = [];
        foreach ($pdo->query('SELECT categories FROM products')->fetchAll() as $r) {
            foreach (json_decode($r['categories'] ?: '[]', true) ?: [] as $c) {
                $slug = $c['slug'] ?? null; if (!$slug) continue;
                if (!isset($counts[$slug])) $counts[$slug] = ['id' => $c['id'] ?? null, 'name' => $c['name'] ?? $slug, 'slug' => $slug, 'count' => 0];
                $counts[$slug]['count']++;
            }
        }
        $list = array_values($counts); usort($list, fn($a, $b) => strcmp($a['name'], $b['name']));
        json_out(200, $list);
    }
    if ($method === 'POST' && $path === '/api/orders') {
        $d = body_json(); $items = $d['items'] ?? [];
        if (($d['payment_method'] ?? '') !== 'bacs') json_out(400, ['error' => 'only direct bank transfer (bacs) is accepted']);
        if (!$items) json_out(400, ['error' => 'cart is empty']);
        $cust = $d['customer'] ?? [];
        foreach (['billing_first_name','billing_last_name','billing_address_1','billing_city','billing_state','billing_postcode','billing_phone','billing_email'] as $f) {
            if (trim((string)($cust[$f] ?? '')) === '') json_out(400, ['error' => "missing $f"]);
        }
        $wanted = [];
        foreach ($items as $it) { $pid = (int)($it['id'] ?? 0); $wanted[$pid] = ($wanted[$pid] ?? 0) + max(1, (int)($it['qty'] ?? 1)); }
        $lines = []; $sub = 0.0; $st = $pdo->prepare('SELECT * FROM products WHERE id = ?');
        foreach ($wanted as $pid => $qty) {
            $st->execute([$pid]); $r = $st->fetch();
            if (!$r) json_out(400, ['error' => "product $pid not found"]);
            $mx = max_per_order($r);
            if ($qty > $mx) {
                json_out(400, ['error' => $mx === 1
                    ? "Only 1 available of \"{$r['name']}\" — you cannot order $qty. This is a single thrift piece."
                    : "Only $mx available of \"{$r['name']}\" — you tried to order $qty."]);
            }
            $sub += (float)$r['price'] * $qty;
            $lines[] = ['id' => (int)$r['id'], 'name' => $r['name'], 'qty' => $qty, 'price' => (float)$r['price']];
        }
        $shipMethod = (($d['shipping_method'] ?? '') === 'pickup') ? 'pickup' : 'flat';
        $ship = ($shipMethod === 'pickup' || $sub == 0) ? 0.0 : 100.0;
        $oid = 'OTS-' . random_int(100000, 999999);
        $st = $pdo->prepare('INSERT INTO orders VALUES (?,?,?,?,?,?,?,?,?,?)');
        $st->execute([$oid, gmdate('Y-m-d\TH:i:s\Z'), json_encode($cust), json_encode($lines), $sub, $ship, $sub + $ship, 'bacs', $shipMethod, 'pending-payment']);
        json_out(201, ['id' => $oid, 'total' => $sub + $ship, 'subtotal' => $sub, 'shipping' => $ship, 'status' => 'pending-payment', 'payment_method' => 'bacs']);
    }
    if ($method === 'POST' && $path === '/api/admin/login') {
        $d = body_json();
        $st = $pdo->prepare('SELECT * FROM users WHERE username = ?'); $st->execute([(string)($d['username'] ?? '')]);
        $u = $st->fetch();
        if (!$u || !password_verify((string)($d['password'] ?? ''), $u['passhash'])) json_out(401, ['error' => 'invalid username or password']);
        session_regenerate_id(true);
        $_SESSION['admin_user'] = $u['username'];
        json_out(200, ['ok' => true, 'user' => $u['username']]);
    }
    if ($method === 'POST' && $path === '/api/admin/logout') {
        $_SESSION = []; session_destroy();
        json_out(200, ['ok' => true]);
    }
    if ($method === 'GET' && $path === '/api/admin/me') {
        if (empty($_SESSION['admin_user'])) json_out(401, ['error' => 'not logged in']);
        json_out(200, ['user' => $_SESSION['admin_user']]);
    }
    if ($method === 'GET' && $path === '/api/admin/orders') {
        require_admin();
        $rows = $pdo->query('SELECT * FROM orders ORDER BY created_at DESC')->fetchAll();
        foreach ($rows as &$r) {
            $r['customer'] = json_decode($r['customer'] ?: '{}', true);
            $r['items'] = json_decode($r['items'] ?: '[]', true);
            $r['subtotal'] = (float)$r['subtotal']; $r['shipping'] = (float)$r['shipping']; $r['total'] = (float)$r['total'];
        }
        json_out(200, $rows);
    }
    if ($method === 'POST' && preg_match('#^/api/admin/products(?:/(\d+))?$#', $path, $m)) {
        require_admin();
        $d = body_json();
        $pid = isset($m[1]) && $m[1] !== '' ? (int)$m[1] : (int)(($pdo->query('SELECT COALESCE(MAX(id),0) FROM products')->fetchColumn() ?: 0)) + 1;
        $fields = [
            'name' => $d['name'] ?? 'Untitled', 'price' => (float)($d['price'] ?? 0),
            'regular_price' => (float)($d['regular_price'] ?? $d['price'] ?? 0),
            'sale_price' => (float)($d['sale_price'] ?? $d['price'] ?? 0),
            'on_sale' => !empty($d['on_sale']) ? 1 : 0,
            'in_stock' => (($d['in_stock'] ?? 1) === 0 || ($d['in_stock'] ?? 1) === false || ($d['in_stock'] ?? 1) === '0') ? 0 : 1,
            'currency' => $d['currency'] ?? 'ZAR', 'type' => $d['type'] ?? 'simple', 'permalink' => $d['permalink'] ?? '',
            'categories' => json_encode($d['categories'] ?? []), 'images' => json_encode($d['images'] ?? []),
            'description' => $d['description'] ?? '', 'short_description' => $d['short_description'] ?? '',
            'stock_qty' => (isset($d['stock_qty']) && $d['stock_qty'] !== '' && $d['stock_qty'] !== null) ? (int)$d['stock_qty'] : null,
            'sold_individually' => !empty($d['sold_individually']) ? 1 : 0,
        ];
        $cols = implode(',', array_keys($fields)); $qs = implode(',', array_fill(0, count($fields), '?'));
        $st = $pdo->prepare("INSERT OR REPLACE INTO products(id,$cols) VALUES (?,$qs)");
        $st->execute([$pid, ...array_values($fields)]);
        $st = $pdo->prepare('SELECT * FROM products WHERE id = ?'); $st->execute([$pid]);
        json_out(200, product_row($st->fetch()));
    }
    if ($method === 'DELETE' && preg_match('#^/api/admin/products/(\d+)$#', $path, $m)) {
        require_admin();
        $st = $pdo->prepare('DELETE FROM products WHERE id = ?'); $st->execute([(int)$m[1]]);
        json_out(200, ['ok' => true]);
    }
    json_out(404, ['error' => 'unknown endpoint']);
} catch (Throwable $e) {
    json_out(500, ['error' => 'server error', 'detail' => $e->getMessage()]);
}
