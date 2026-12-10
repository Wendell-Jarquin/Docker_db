-- Bases de datos iniciales para desarrollo local.
-- Este archivo solo se ejecuta la PRIMERA vez que se inicializa el volumen
-- (es decir, cuando ./data/mysql o ./data/mariadb están vacíos).

CREATE DATABASE IF NOT EXISTS local_net
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS pruebas
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;
