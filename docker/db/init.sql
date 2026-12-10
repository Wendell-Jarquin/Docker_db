-- Bases de datos iniciales, igual que un Laragon recién instalado.
-- Este archivo solo se ejecuta la PRIMERA vez que se inicializa el volumen
-- (es decir, cuando ./data/mysql o ./data/mariadb están vacíos).

CREATE DATABASE IF NOT EXISTS laragon
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS pruebas
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;
