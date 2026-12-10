<?php
declare(strict_types=1);

/**
 * Prueba rápida de conexión a las bases de datos.
 * Abre: http://localhost/db-test.php
 */

header('Content-Type: application/json; charset=utf-8');

$result = [
    'php' => PHP_VERSION,
    'timezone' => date_default_timezone_get(),
    'databases' => [],
];

foreach (['mysql', 'mariadb'] as $host) {
    try {
        $pdo = new PDO(
            "mysql:host={$host};port=3306;charset=utf8mb4",
            'root',
            '',
            [
                PDO::ATTR_ERRMODE  => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_TIMEOUT => 3,
            ]
        );

        $result['databases'][$host] = [
            'ok'        => true,
            'version'   => $pdo->query('SELECT VERSION()')->fetchColumn(),
            'databases' => $pdo->query('SHOW DATABASES')->fetchAll(PDO::FETCH_COLUMN),
        ];
    } catch (Throwable $e) {
        $result['databases'][$host] = [
            'ok'    => false,
            'error' => $e->getMessage(),
        ];
    }
}

echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . PHP_EOL;
