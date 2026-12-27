<?php
// Copy this file to config.php on the server and fill in your real values.
// config.php is git-ignored — never commit it with real credentials.
// Direct web access to this file is blocked by api/.htaccess + the guard below.
if (isset($_SERVER['SCRIPT_FILENAME']) && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) { http_response_code(403); exit('Forbidden'); }

// Database: 'mysql' on RegisterDomain cPanel hosting, 'sqlite' for local testing only.
define('DB_DRIVER', 'mysql');
define('DB_HOST', 'localhost');
define('DB_NAME', 'YOUR_CPANEL_USER_store');     // created in cPanel > MySQL Databases
define('DB_USER', 'YOUR_CPANEL_USER_store');     // MySQL user granted ALL on that DB
define('DB_PASS', 'CHANGE_ME_DB_PASSWORD');
define('DB_SQLITE_PATH', __DIR__ . '/store.sqlite'); // local dev only

// Admin account seeded by install.php on first run (change both!).
define('ADMIN_USER', 'admin');
define('ADMIN_PASS', 'CHANGE_ME_ADMIN_PASSWORD');

// One-time installer key: run /api/install.php?key=THIS_VALUE once, then DELETE install.php.
define('INSTALL_KEY', 'change-me-install-key');
