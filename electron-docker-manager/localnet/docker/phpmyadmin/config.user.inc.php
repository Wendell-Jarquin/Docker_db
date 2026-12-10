<?php
/**
 * Configuración extra para phpMyAdmin.
 *
 * Permite iniciar sesión como root SIN contraseña.
 * Solo para desarrollo local.
 */

if (!isset($cfg['Servers']) || !is_array($cfg['Servers'])) {
    $cfg['Servers'] = [];
}

foreach ($cfg['Servers'] as $serverIndex => $server) {
    $cfg['Servers'][$serverIndex]['AllowNoPassword'] = true;
}
