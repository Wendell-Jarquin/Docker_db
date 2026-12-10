# Laragon en Docker

Entorno de desarrollo local equivalente a **Laragon**, pero con Docker:

- **Nginx** como entrada principal en `http://localhost`
- **Apache + PHP 8.3** ejecutando tus proyectos (`.htaccess` incluido)
- **MySQL 8** y **MariaDB 11.4** con usuario `root` **sin contraseña**
- **phpMyAdmin** y **Adminer** para administrar las bases de datos
- Dominios automáticos tipo Laragon: `mi-proyecto.test` → `www/mi-proyecto`

Todo pensado para desarrollo local. **No lo expongas a Internet**: root sin contraseña no es seguro.

---

## 1. Requisitos

- Docker Engine 20.10+ (o Docker Desktop)
- Docker Compose v2 (`docker compose`, sin guion)
- Linux, macOS o Windows con WSL2

Comprueba que todo esté listo:

```bash
docker --version
docker compose version
```

---

## 2. Arranque rápido

```bash
# Construir y levantar todo
make up

# o, sin Make:
docker compose up -d --build
```

Verifica el estado:

```bash
make status
```

Abre el panel: **http://localhost**

> La primera vez tarda un poco porque descarga imágenes y compila la extensión de PHP.

---

## 3. URLs disponibles

| Servicio              | URL                        | Notas                                   |
|-----------------------|----------------------------|-----------------------------------------|
| Panel / proyectos     | http://localhost           | Nginx → Apache + PHP                    |
| Apache directo        | http://localhost:8080      | Útil para comparar con Nginx            |
| phpMyAdmin (MySQL)    | http://localhost:8081      | root / sin contraseña                   |
| Adminer (MySQL/MariaDB)| http://localhost:8084     | Servidor: `mysql` o `mariadb`           |
| MySQL                 | `127.0.0.1:3306`           | root / sin contraseña                   |
| MariaDB               | `127.0.0.1:3307`           | root / sin contraseña                   |
| Prueba JSON de BD     | http://localhost/db-test.php | Verifica ambas conexiones              |

Arquitectura:

```
Tu navegador
   │
   ├── http://localhost:80 ──► Nginx ──proxy──► Apache + PHP 8.3 ──► ./www
   ├── http://localhost:8080 ─────────────────► Apache + PHP 8.3 ──► ./www
   ├── http://localhost:8081 ─────────────────► phpMyAdmin ──► MySQL
   └── http://localhost:8084 ─────────────────► Adminer ──► MySQL / MariaDB
```

---

## 4. Credenciales

| Motor   | Host (desde tu PC) | Host (desde contenedores) | Usuario | Contraseña |
|---------|--------------------|---------------------------|---------|------------|
| MySQL   | `127.0.0.1:3306`   | `mysql`                   | `root`  | *(vacía)*  |
| MariaDB | `127.0.0.1:3307`   | `mariadb`                 | `root`  | *(vacía)*  |

Bases de datos creadas en el primer arranque: `laragon` y `pruebas`.

Desde la terminal:

```bash
mysql -h 127.0.0.1 -P 3306 -u root          # MySQL
mysql -h 127.0.0.1 -P 3307 -u root          # MariaDB

make mysql                                   # consola dentro de Docker
make mariadb
```

Desde PHP dentro de Docker (por ejemplo un `.env` de Laravel):

```dotenv
DB_CONNECTION=mysql
DB_HOST=mysql
DB_PORT=3306
DB_DATABASE=laragon
DB_USERNAME=root
DB_PASSWORD=
```

Si ejecutas PHP en tu máquina (no en Docker), usa `DB_HOST=127.0.0.1`.

---

## 5. Crear un proyecto

1. Crea la carpeta dentro de `www/`:

```bash
mkdir -p www/mi-proyecto
echo '<?php echo "Hola desde mi-proyecto";' > www/mi-proyecto/index.php
```

2. Ábrelo en **http://localhost/mi-proyecto** (funciona sin configuración).

3. Opcional: dominio estilo Laragon.

```bash
make host NAME=mi-proyecto
```

Esto agrega `127.0.0.1 mi-proyecto.test` a `/etc/hosts`. Luego abre:

**http://mi-proyecto.test**

> En Windows, edita `C:\Windows\System32\drivers\etc\hosts` como administrador
> y agrega la misma línea. En WSL puedes usar `make host` dentro de la distro.

### Proyectos con carpeta `public/` (Laravel, Symfony…)

El dominio automático apunta a la raíz del proyecto. Para apuntar a `public/`,
descomenta el bloque de ejemplo al final de `docker/apache/000-default.conf`,
ajusta el nombre y reinicia:

```bash
make restart
```

---

## 6. Comandos útiles

```bash
make help                 # lista todos los comandos
make up                   # levantar (construye si hace falta)
make down                 # apagar
make restart              # reiniciar
make status               # estado de contenedores
make logs                 # seguir logs
make shell                # bash dentro de Apache/PHP
make mysql                # consola MySQL
make mariadb              # consola MariaDB
make composer CMD="install"   # Composer dentro del contenedor
make host NAME=mi-proyecto    # dominio .test
make rebuild              # reconstruir imagen PHP/Apache
make clean                # apagar y BORRAR bases de datos
```

También puedes usar Docker Compose directamente:

```bash
docker compose up -d
docker compose ps
docker compose logs -f apache
docker compose exec apache php -v
```

---

## 7. Configuración

### Puertos

Edita `.env` y reinicia:

```dotenv
HTTP_PORT=80
APACHE_PORT=8080
MYSQL_PORT=3306
MARIADB_PORT=3307
PHPMYADMIN_PORT=8081
ADMINER_PORT=8084
```

Si el puerto 80 está ocupado (por ejemplo, Laragon local u otro Nginx), cambia
`HTTP_PORT=8000` y usa `http://localhost:8000`.

### PHP

- Ajustes de desarrollo: `php/php.ini` (errores, memoria, subidas, zona horaria, opcache).
- Extensiones incluidas: `pdo_mysql`, `mysqli`, `gd`, `zip`, `intl`, `mbstring`,
  `bcmath`, `exif`, `opcache`, `xsl`, `soap`, además de Composer, git, unzip y el cliente MySQL.
- Versión de PHP: cambia `FROM php:8.3-apache` en `docker/apache/Dockerfile`
  y ejecuta `make rebuild`.
- Cambios en `php/php.ini` requieren `make restart` (no rebuild).

### Zona horaria

`TZ` en `.env` afecta a MySQL y MariaDB. Para PHP, ajusta `date.timezone`
en `php/php.ini`.

### Bases de datos

- Configuración: `docker/mysql/local.cnf` y `docker/mariadb/local.cnf`.
- Datos persistentes: `./data/mysql` y `./data/mariadb`.
- Script inicial: `docker/db/init.sql`. **Solo se ejecuta cuando el volumen está vacío.**
- Para reiniciar desde cero: `make clean` y luego `make up`.

---

## 8. Equivalencias con Laragon

| Laragon                    | Este entorno                                      |
|----------------------------|---------------------------------------------------|
| `localhost`                | `http://localhost`                                |
| Apache o Nginx (a elegir)  | Nginx al frente + Apache con PHP (ambos activos)  |
| MySQL / MariaDB            | MySQL 8 en `:3306` y MariaDB 11 en `:3307`        |
| root sin contraseña        | Igual en ambos motores                            |
| `www/`                     | `./www/`                                          |
| `proyecto.test` automático | `make host NAME=proyecto` + `www/proyecto`        |
| phpMyAdmin                 | phpMyAdmin en `:8081` y Adminer en `:8084`        |
| Composer                   | `make composer CMD="..."`                         |

Diferencias a tener en cuenta:

- Los dominios `.test` se agregan manualmente a `/etc/hosts` (Docker no puede
  modificarlo solo).
- Nginx hace de proxy hacia Apache; PHP se ejecuta en Apache. Así funcionan
  `.htaccess` y las reglas de reescritura de siempre.
- HTTPS local no está configurado (puedes añadir mkcert si lo necesitas).

---

## 9. Seguridad

Este stack está pensado **solo para desarrollo local**:

- `root` sin contraseña en MySQL y MariaDB.
- Los puertos de base de datos y herramientas están atados a `127.0.0.1`.
- El puerto HTTP sí escucha en todas las interfaces para que funcione `localhost`.
- No publiques estos puertos en un servidor ni en una red no confiable.

Para un entorno con contraseña, cambia en `docker-compose.yml`:

```yaml
MYSQL_ALLOW_EMPTY_PASSWORD: "no"
MYSQL_ROOT_PASSWORD: "tu_clave"
```

y borra `./data/mysql` para reinicializar. Lo mismo aplica a MariaDB.

---

## 10. Solución de problemas

**El puerto 80/3306 ya está en uso**

Otro servicio (Laragon, XAMPP, MySQL del sistema) está escuchando. Apágalo o
cambia los puertos en `.env` y ejecuta `make restart`.

**Nginx responde 502**

Apache aún no está listo o falló. Revisa:

```bash
make status
make logs
docker compose logs apache --tail=100
```

**Permisos al escribir archivos (uploads, cache, storage)**

Apache corre como `www-data` (UID 33). Si tu proyecto necesita escribir:

```bash
sudo chown -R $USER:33 www/mi-proyecto
sudo chmod -R g+w www/mi-proyecto
```

**Cambié `init.sql` y no se aplica**

Solo corre con el volumen vacío. Ejecuta `make clean && make up`
(o crea las bases desde phpMyAdmin).

**`make host` no funciona en Windows**

Edita el archivo `hosts` de Windows manualmente (ver sección 5).

**Quiero ver errores de PHP**

Ya están activados (`display_errors=On`) y se muestran en pantalla y en
`docker compose logs apache`.

---

## 11. Estructura del proyecto

```
.
├── docker-compose.yml
├── .env                      # puertos y zona horaria
├── Makefile                  # atajos de comandos
├── docker/
│   ├── apache/
│   │   ├── Dockerfile        # PHP 8.3 + extensiones + Composer
│   │   └── 000-default.conf  # vhosts y dominios .test
│   ├── nginx/
│   │   └── default.conf      # Nginx → Apache
│   ├── mysql/local.cnf
│   ├── mariadb/local.cnf
│   ├── db/init.sql           # bases iniciales
│   └── phpmyadmin/config.user.inc.php
├── php/
│   └── php.ini               # configuración de desarrollo
├── www/                      # tus proyectos
│   ├── index.php             # panel de inicio
│   └── db-test.php           # prueba de conexiones
└── data/                     # datos de las BD (se crea al arrancar)
```
# Docker_db
