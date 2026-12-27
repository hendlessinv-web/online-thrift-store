<?php
// One-time installer: creates tables, seeds 550 products, creates the admin user.
// Usage: /api/install.php?key=YOUR_INSTALL_KEY  (set INSTALL_KEY in api/config.php first)
// DELETE THIS FILE from the server after running it.
declare(strict_types=1);
require __DIR__ . '/config.php';
header('Content-Type: text/plain; charset=utf-8');
if (!defined('INSTALL_KEY') || INSTALL_KEY === 'change-me-install-key' || (($_GET['key'] ?? '') !== INSTALL_KEY)) {
    http_response_code(403); exit("Forbidden. Set a private INSTALL_KEY in api/config.php, then open /api/install.php?key=YOUR_KEY\n");
}
try {
    if (DB_DRIVER === 'sqlite') {
        $pdo = new PDO('sqlite:' . DB_SQLITE_PATH);
        $ddl = [
            "CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, name TEXT, price REAL, regular_price REAL, sale_price REAL, on_sale INTEGER DEFAULT 0, in_stock INTEGER DEFAULT 1, currency TEXT DEFAULT 'ZAR', type TEXT DEFAULT 'simple', permalink TEXT, categories TEXT, images TEXT, description TEXT, short_description TEXT, stock_qty INTEGER, sold_individually INTEGER DEFAULT 0)",
            "CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, created_at TEXT, customer TEXT, items TEXT, subtotal REAL, shipping REAL, total REAL, payment_method TEXT, shipping_method TEXT, status TEXT DEFAULT 'pending-payment')",
            "CREATE TABLE IF NOT EXISTS users(username TEXT PRIMARY KEY, passhash TEXT)",
        ];
    } else {
        $pdo = new PDO('mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $ddl = [
            "CREATE TABLE IF NOT EXISTS products(id INT PRIMARY KEY, name VARCHAR(255), price DECIMAL(10,2) DEFAULT 0, regular_price DECIMAL(10,2) DEFAULT 0, sale_price DECIMAL(10,2) DEFAULT 0, on_sale TINYINT DEFAULT 0, in_stock TINYINT DEFAULT 1, currency VARCHAR(10) DEFAULT 'ZAR', type VARCHAR(50) DEFAULT 'simple', permalink VARCHAR(500), categories MEDIUMTEXT, images MEDIUMTEXT, description MEDIUMTEXT, short_description MEDIUMTEXT, stock_qty INT NULL, sold_individually TINYINT DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS orders(id VARCHAR(32) PRIMARY KEY, created_at VARCHAR(32), customer MEDIUMTEXT, items MEDIUMTEXT, subtotal DECIMAL(10,2), shipping DECIMAL(10,2), total DECIMAL(10,2), payment_method VARCHAR(50), shipping_method VARCHAR(50), status VARCHAR(50) DEFAULT 'pending-payment') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS users(username VARCHAR(100) PRIMARY KEY, passhash VARCHAR(255)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        ];
    }
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    foreach ($ddl as $sql) $pdo->exec($sql);

    $count = (int)$pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
    if ($count === 0) {
        $file = __DIR__ . '/../data/products.json';
        $rows = json_decode(file_get_contents($file), true) ?: [];
        $st = $pdo->prepare('INSERT OR REPLACE INTO products VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
        foreach ($rows as $p) {
            $st->execute([$p['id'], $p['name'] ?? '', $p['price'] ?? 0, $p['regular_price'] ?? 0, $p['sale_price'] ?? 0,
                !empty($p['on_sale']) ? 1 : 0, !empty($p['in_stock']) ? 1 : 0, $p['currency'] ?? 'ZAR', $p['type'] ?? 'simple',
                $p['permalink'] ?? '', json_encode($p['categories'] ?? []), json_encode($p['images'] ?? []),
                $p['description'] ?? '', $p['short_description'] ?? '', $p['stock_qty'] ?? null, !empty($p['sold_individually']) ? 1 : 0]);
        }
        echo 'Seeded ' . count($rows) . " products.\n";
    } else {
        echo "Products already present ($count) — skipped seeding.\n";
    }
    $users = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
    if ($users === 0) {
        $st = $pdo->prepare('INSERT INTO users VALUES (?,?)');
        $st->execute([ADMIN_USER, password_hash(ADMIN_PASS, PASSWORD_DEFAULT)]);
        echo 'Created admin user: ' . ADMIN_USER . "\n";
    }
    echo "Install complete. DELETE api/install.php now, then open /admin.html\n";
} catch (Throwable $e) {
    http_response_code(500);
    echo "Install failed: " . $e->getMessage() . "\nCheck api/config.php database settings (cPanel MySQL database name/user/password).\n";
}
