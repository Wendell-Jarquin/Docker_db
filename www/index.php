<?php
declare(strict_types=1);

/**
 * Panel de inicio del entorno Laragon en Docker.
 * Se sirve en http://localhost (Nginx -> Apache/PHP).
 */

function db_info(string $host): array
{
    try {
        $pdo = new PDO(
            "mysql:host={$host};port=3306;charset=utf8mb4",
            'root',
            '',
            [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_TIMEOUT           => 3,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ]
        );

        $version   = (string) $pdo->query('SELECT VERSION()')->fetchColumn();
        $databases = $pdo->query('SHOW DATABASES')->fetchAll(PDO::FETCH_COLUMN);

        return ['ok' => true, 'version' => $version, 'databases' => $databases];
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => $e->getMessage(), 'databases' => []];
    }
}

if (isset($_GET['info'])) {
    phpinfo();
    exit;
}

$mysql   = db_info('mysql');
$mariadb = db_info('mariadb');
$host    = preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? 'localhost');

$phpVersion   = PHP_VERSION;
$server       = $_SERVER['SERVER_SOFTWARE'] ?? 'Apache';
$documentRoot = $_SERVER['DOCUMENT_ROOT'] ?? '/var/www/html';
$timezone     = date_default_timezone_get();
$memoryLimit  = ini_get('memory_limit');
$uploadLimit  = ini_get('upload_max_filesize');
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Laragon Docker · Panel</title>
    <style>
        :root {
            --bg: #0b1120;
            --card: #111c33;
            --card-2: #16233f;
            --border: #223252;
            --text: #e6edf7;
            --muted: #93a4c3;
            --accent: #38bdf8;
            --ok: #34d399;
            --bad: #f87171;
        }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            min-height: 100vh;
            font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
            color: var(--text);
            background:
                radial-gradient(900px 500px at 10% -10%, rgba(56, 189, 248, .16), transparent 60%),
                radial-gradient(800px 450px at 100% 0%, rgba(129, 140, 248, .14), transparent 55%),
                var(--bg);
        }
        .wrap { max-width: 1080px; margin: 0 auto; padding: 40px 20px 64px; }
        header { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; margin-bottom: 28px; }
        .logo {
            width: 52px; height: 52px; border-radius: 14px;
            display: grid; place-items: center;
            font-size: 25px; font-weight: 800;
            background: linear-gradient(135deg, #38bdf8, #818cf8);
            color: #06101f;
        }
        h1 { font-size: 26px; margin: 0; letter-spacing: -.4px; }
        header p { margin: 4px 0 0; color: var(--muted); font-size: 14px; }
        .badge {
            display: inline-flex; align-items: center; gap: 7px;
            padding: 6px 11px; border-radius: 999px;
            background: rgba(52, 211, 153, .12);
            color: var(--ok); font-size: 12px; font-weight: 600;
            border: 1px solid rgba(52, 211, 153, .25);
        }
        .badge .dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
        h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 1.3px; color: var(--muted); margin: 32px 0 12px; }
        .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 14px; }
        .card {
            background: linear-gradient(180deg, var(--card-2), var(--card));
            border: 1px solid var(--border);
            border-radius: 14px;
            padding: 18px;
        }
        .card h3 { margin: 0 0 10px; font-size: 15px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .card p { margin: 0; font-size: 13px; color: var(--muted); line-height: 1.55; }
        .status { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; }
        .status.ok { color: var(--ok); }
        .status.bad { color: var(--bad); }
        .status .dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; box-shadow: 0 0 10px currentColor; }
        code, .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
        .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
        .chip {
            font-size: 11.5px; padding: 3px 8px; border-radius: 6px;
            background: rgba(56, 189, 248, .09);
            border: 1px solid rgba(56, 189, 248, .2);
            color: #bae6fd;
        }
        .links { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
        a.link {
            display: flex; align-items: center; gap: 12px;
            text-decoration: none; color: var(--text);
            background: linear-gradient(180deg, var(--card-2), var(--card));
            border: 1px solid var(--border); border-radius: 12px;
            padding: 14px 16px; transition: .15s ease;
        }
        a.link:hover { border-color: var(--accent); transform: translateY(-2px); }
        a.link .ico {
            width: 34px; height: 34px; border-radius: 9px;
            display: grid; place-items: center; font-size: 15px;
            background: rgba(56, 189, 248, .12); color: var(--accent);
            flex: 0 0 auto;
        }
        a.link strong { display: block; font-size: 13.5px; }
        a.link span.port { font-size: 11.5px; color: var(--muted); }
        .info-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
        .info { background: rgba(255,255,255,.02); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; }
        .info .k { font-size: 11px; text-transform: uppercase; letter-spacing: .8px; color: var(--muted); }
        .info .v { font-size: 13px; margin-top: 4px; word-break: break-word; }
        .alert { margin-top: 10px; font-size: 12px; color: var(--bad); line-height: 1.5; word-break: break-word; }
        footer { margin-top: 40px; font-size: 12.5px; color: var(--muted); line-height: 1.7; border-top: 1px solid var(--border); padding-top: 18px; }
        footer code { color: #bae6fd; }
    </style>
</head>
<body>
<div class="wrap">
    <header>
        <div class="logo">L</div>
        <div>
            <h1>Laragon Docker</h1>
            <p>Nginx · Apache · PHP <?= htmlspecialchars($phpVersion, ENT_QUOTES, 'UTF-8') ?> · MySQL · MariaDB</p>
        </div>
        <span class="badge" style="margin-left:auto"><span class="dot"></span>Entorno activo</span>
    </header>

    <h2>Servicios y herramientas</h2>
    <div class="links">
        <a class="link" href="http://localhost:8080" target="_blank" rel="noopener">
            <span class="ico">A</span>
            <span><strong>Apache directo</strong><span class="port">http://localhost:8080</span></span>
        </a>
        <a class="link" href="http://localhost:8081" target="_blank" rel="noopener">
            <span class="ico">P</span>
            <span><strong>phpMyAdmin</strong><span class="port">http://localhost:8081</span></span>
        </a>
        <a class="link" href="http://localhost:8084" target="_blank" rel="noopener">
            <span class="ico">D</span>
            <span><strong>Adminer</strong><span class="port">http://localhost:8084</span></span>
        </a>
        <a class="link" href="?info=1" target="_blank" rel="noopener">
            <span class="ico">i</span>
            <span><strong>Información de PHP</strong><span class="port">phpinfo()</span></span>
        </a>
    </div>

    <h2>Bases de datos</h2>
    <div class="grid">
        <?php foreach (['MySQL 8' => $mysql, 'MariaDB 11' => $mariadb] as $name => $db): ?>
            <div class="card">
                <h3>
                    <?= htmlspecialchars($name, ENT_QUOTES, 'UTF-8') ?>
                    <span class="status <?= $db['ok'] ? 'ok' : 'bad' ?>">
                        <span class="dot"></span><?= $db['ok'] ? 'Conectada' : 'Sin conexión' ?>
                    </span>
                </h3>
                <?php if ($db['ok']): ?>
                    <p><span class="mono">root</span> / sin contraseña · <?= htmlspecialchars($db['version'], ENT_QUOTES, 'UTF-8') ?></p>
                    <div class="chips">
                        <?php foreach ($db['databases'] as $database): ?>
                            <span class="chip"><?= htmlspecialchars($database, ENT_QUOTES, 'UTF-8') ?></span>
                        <?php endforeach; ?>
                    </div>
                <?php else: ?>
                    <p>No se pudo conectar con <span class="mono"><?= htmlspecialchars($name, ENT_QUOTES, 'UTF-8') ?></span>.</p>
                    <div class="alert"><?= htmlspecialchars(substr($db['error'], 0, 220), ENT_QUOTES, 'UTF-8') ?></div>
                <?php endif; ?>
            </div>
        <?php endforeach; ?>
    </div>

    <h2>Entorno</h2>
    <div class="info-grid">
        <div class="info"><div class="k">Host actual</div><div class="v mono"><?= htmlspecialchars($host, ENT_QUOTES, 'UTF-8') ?></div></div>
        <div class="info"><div class="k">Servidor web</div><div class="v mono"><?= htmlspecialchars($server, ENT_QUOTES, 'UTF-8') ?></div></div>
        <div class="info"><div class="k">Document root</div><div class="v mono"><?= htmlspecialchars($documentRoot, ENT_QUOTES, 'UTF-8') ?></div></div>
        <div class="info"><div class="k">Zona horaria</div><div class="v mono"><?= htmlspecialchars($timezone, ENT_QUOTES, 'UTF-8') ?></div></div>
        <div class="info"><div class="k">Memoria PHP</div><div class="v mono"><?= htmlspecialchars((string) $memoryLimit, ENT_QUOTES, 'UTF-8') ?></div></div>
        <div class="info"><div class="k">Subida máxima</div><div class="v mono"><?= htmlspecialchars((string) $uploadLimit, ENT_QUOTES, 'UTF-8') ?></div></div>
    </div>

    <h2>Proyectos</h2>
    <div class="card">
        <p>
            Crea una carpeta dentro de <span class="mono">www/</span> y ábrela en
            <span class="mono">http://localhost/mi-proyecto</span>.
            Para un dominio estilo Laragon, ejecuta
            <span class="mono">make host NAME=mi-proyecto</span> y visita
            <span class="mono">http://mi-proyecto.test</span>.
        </p>
    </div>

    <footer>
        Datos de MySQL en <code>./data/mysql</code> y de MariaDB en <code>./data/mariadb</code>.<br>
        Conexión desde PHP dentro de Docker: host <code>mysql</code> o <code>mariadb</code>, usuario <code>root</code>, contraseña vacía.<br>
        Conexión desde tu máquina: <code>127.0.0.1:3306</code> (MySQL) y <code>127.0.0.1:3307</code> (MariaDB).<br>
        Si cambias los puertos en <code>.env</code>, ajusta también los enlaces de este panel.
    </footer>
</div>
</body>
</html>
